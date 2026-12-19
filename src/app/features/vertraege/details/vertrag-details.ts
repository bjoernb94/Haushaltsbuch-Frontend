import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  untracked,
  viewChild,
} from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { VertragAntwort } from '../../../core/api/api';
import { dezimalVergleichen } from '../../../core/dezimal/dezimal';
import { Schluessel } from '../../../core/sprache/schluessel';
import { SpracheZustand } from '../../../core/sprache/sprache-zustand';
import { waehrungText } from '../../../core/waehrung/waehrung';
import { geldText } from '../../../shared/format/betrag.pipe';
import { datumText } from '../../../shared/format/datum.pipe';
import { HinweisBox } from '../../../shared/hinweis-box/hinweis-box';
import { InfoKnopf } from '../../../shared/info-knopf/info-knopf';
import { Tabliste } from '../../../shared/tabliste/tabliste';
import { VertragEinmalkosten } from './vertrag-einmalkosten/vertrag-einmalkosten';
import { VertragPreise } from './vertrag-preise/vertrag-preise';
import { VertragUnterbrechungen } from './vertrag-unterbrechungen/vertrag-unterbrechungen';
import { WiederaufnahmeLeiste } from './wiederaufnahme-leiste/wiederaufnahme-leiste';
import { VertraegeSeite } from '../liste/vertraege-seite';
import { VertragNavigation } from '../liste/vertrag-navigation';
import {
  aktuelleDarstellung,
  Darstellung,
  endeText,
  ERRECHNET_TEXT,
  fristDauerText,
  INFO_RUNDUNG_DETAILS,
  kategorieText,
  JETZT_KUENDIGEN,
  kuendigungAnzeige,
  kuendigungText,
  PREISAENDERUNG_ART_TEXT,
  prozentText,
  seitText,
  STATUS_TEXT,
  steigerungText,
  VERLAENGERUNG_TEXT,
  vertragName,
  ZAHLUNGSWEG_TEXT,
  ZAHLWEISE_TEXT,
} from '../vertrag-texte';
import { TextPipe } from '../../../core/sprache/text.pipe';

const NICHT_HINTERLEGT: Schluessel = 'vertrag.details.nichtHinterlegt';

/**
 * Kachel „Laufzeit“: „Seit …“ bzw. „Ab …“ (noch nicht begonnen oder unterbrochen), nach einer
 * Wiederaufnahme „Wieder seit …“ (groß wie in der Liste), jeweils ab {@code aktuellerBeginn}; darunter die Mindestlaufzeit
 * (ohne Verlängerung das Ende). Beendete zeigen „Beginn – Ende“, stornierte nur das; beide ohne
 * Zusatz, nicht kündbare auch.
 */
function laufzeitKachel(v: VertragAntwort, d: Darstellung): { wert: string; zusatz: string } {
  const { text, format } = d;
  const { status, vertragsende, aktuellerBeginn } = v.berechnet;
  switch (status) {
    case 'BEENDET':
      return {
        wert: `${datumText(v.beginn, format)} – ${datumText(vertragsende, format)}`,
        zusatz: '',
      };
    case 'STORNIERT':
      return { wert: text(STATUS_TEXT.STORNIERT), zusatz: '' };
  }
  const wert =
    status === 'NICHT_BEGONNEN' || status === 'UNTERBROCHEN'
      ? text('vertrag.laufzeit.ab', { datum: datumText(aktuellerBeginn, format) })
      : seitText(v.beginn, aktuellerBeginn, d);
  if (!v.kuendbar) {
    return { wert, zusatz: '' };
  }
  if (!v.laufzeitende) {
    return { wert, zusatz: text('vertrag.laufzeit.keineMindestlaufzeit') };
  }
  const ende = { datum: datumText(v.laufzeitende, format) };
  return {
    wert,
    zusatz:
      v.verlaengerung === 'KEINE'
        ? text('gemeinsam.kuendigung.endetAm', ende)
        : text('vertrag.laufzeit.mindestlaufzeitBis', ende),
  };
}

const TABS = [
  { key: 'allgemein', label: 'vertrag.tab.allgemein' },
  { key: 'kosten', label: 'vertrag.tab.kosten' },
  { key: 'preise', label: 'vertrag.tab.preise' },
  { key: 'laufzeit', label: 'vertrag.tab.laufzeit' },
] as const;

type Tab = (typeof TABS)[number]['key'];

interface Eintrag {
  label: string;
  wert: string;
  /** Längerer Freitext: volle Breite, Zeilenumbrüche bleiben. */
  breit?: boolean;
}

/**
 * Kennzahl über den Tabs. {@code hinweis}: Handlungsbedarf (dringende Frist, Preisänderung) als kleine Zeile mit
 * Symbol in Warnfarbe über dem Wert, der selbst ruhig bleibt; nie nur über die Farbe (Baustein Kennzahl, DS-01).
 */
interface DetailKachel {
  label: string;
  hinweis?: string;
  wert: string;
  zusatz: string;
  info: string[];
}

/**
 * Details eines Vertrags (Route {@code :id}, Tab in {@code ?tab=}): am Desktop ein Panel neben der
 * Liste, bis 900 px Vollbild über der Liste. Die Daten kommen aus der Liste der {@link VertraegeSeite};
 * Bearbeiten und Wieder aufnehmen öffnen sich als Kind-Route darüber.
 */
@Component({
  selector: 'app-vertrag-details',
  imports: [
    HinweisBox,
    RouterOutlet,
    InfoKnopf,
    Tabliste,
    VertragEinmalkosten,
    VertragPreise,
    VertragUnterbrechungen,
    WiederaufnahmeLeiste,
    TextPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './vertrag-details.html',
  styleUrl: './vertrag-details.scss',
})
export class VertragDetails {
  private readonly darstellung = aktuelleDarstellung();
  private readonly sprache = inject(SpracheZustand);
  private readonly injector = inject(Injector);
  protected readonly seite = inject(VertraegeSeite);
  private readonly navigation = inject(VertragNavigation);

  /** Aus der Route. */
  readonly id = input.required<string>();
  /** Aus {@code ?tab=}; Unbekanntes zeigt „Allgemein“. */
  readonly tab = input<string | undefined>();

  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');

  readonly vertrag = computed(
    () => this.seite.daten()?.vertraege.find(({ id }) => id === this.id()) ?? null,
  );

  protected readonly tabs = computed(() =>
    TABS.map(({ key, label }) => ({ key, label: this.darstellung().text(label) })),
  );
  protected readonly aktiverTab = computed<Tab>(
    () => TABS.find(({ key }) => key === this.tab())?.key ?? 'allgemein',
  );

  protected readonly name = computed(() => {
    const vertrag = this.vertrag();
    return vertrag ? vertragName(vertrag) : '';
  });

  /** „Gekündigt zum …“ bzw. „Beendet am …“, nur wenn das Backend die Wiederaufnahme anbietet. */
  protected readonly ende = computed(() => {
    const v = this.vertrag();
    return v?.berechnet.wiederaufnahme ? endeText(v.berechnet, this.darstellung()) : null;
  });

  protected readonly kacheln = computed<DetailKachel[]>(() => {
    const v = this.vertrag();
    if (!v) {
      return [];
    }
    const { kostenProMonat, kuendigung, naechstePreisaenderung, eigenerAnteil } = v.berechnet;
    const d = this.darstellung();
    const { text, format } = d;
    const anzeige = kuendigungAnzeige(kuendigung, d);
    return [
      {
        label: text('vertrag.kennzahl.kostenProMonat'),
        wert: geldText(kostenProMonat, v.waehrung, format),
        zusatz:
          eigenerAnteil && v.anteilProzent !== null
            ? text('vertrag.details.deinAnteil', {
                betrag: geldText(eigenerAnteil.kostenProMonat, v.waehrung, format),
                prozent: prozentText(v.anteilProzent, format),
              })
            : '',
        // Die Kachel steht in jedem Tab; der Satz gilt auch für den Tab Kosten.
        info: [text(INFO_RUNDUNG_DETAILS)],
      },
      { label: text('vertrag.kennzahl.laufzeit'), ...laufzeitKachel(v, d), info: [] },
      // Dringend wie in Liste und Startseite: Warnung, Symbol und „Jetzt kündigen“, hier als Hinweis (DS-01).
      anzeige.symbol === 'warnung'
        ? {
            label: text('vertrag.feld.kuendigung'),
            hinweis: text(JETZT_KUENDIGEN),
            wert: text('vertrag.details.bis', {
              datum: datumText(kuendigung.kuendigenBis, format),
            }),
            zusatz: anzeige.zusatz,
            info: [],
          }
        : {
            label: text('vertrag.feld.kuendigung'),
            wert: anzeige.text,
            zusatz: anzeige.zusatz,
            info: [],
          },
      naechstePreisaenderung
        ? {
            label: text('vertrag.kennzahl.naechstePreisaenderung'),
            // Richtung wie „Preis ↑ ab …“ in der Liste: vergleicht nur die beiden Beträge des Backends, genau (#325).
            hinweis: text(
              dezimalVergleichen(naechstePreisaenderung.betrag, v.betrag) < 0
                ? 'vertrag.details.preisSinkt'
                : 'vertrag.details.preisSteigt',
            ),
            wert: text('vertrag.details.ab', {
              datum: datumText(naechstePreisaenderung.ab, format),
            }),
            zusatz: `${geldText(naechstePreisaenderung.betrag, v.waehrung, format)} · ${text(PREISAENDERUNG_ART_TEXT[naechstePreisaenderung.art])}`,
            info: [],
          }
        : {
            label: text('vertrag.kennzahl.naechstePreisaenderung'),
            wert: text('vertrag.details.keineBekannt'),
            zusatz: '',
            info: [],
          },
    ];
  });

  protected readonly eintraege = computed<Eintrag[]>(() => {
    const v = this.vertrag();
    if (!v) {
      return [];
    }
    switch (this.aktiverTab()) {
      case 'allgemein':
        return this.allgemein(v);
      case 'kosten':
        return this.kosten(v);
      case 'laufzeit':
        return this.laufzeit(v);
      case 'preise':
        return this.preise(v);
    }
  });

  constructor() {
    // Ein Link auf einen Vertrag, den es nicht (mehr) gibt.
    effect(() => {
      if (
        this.seite.daten() &&
        !this.seite.fehler() &&
        !this.vertrag() &&
        !this.navigation.schliesst()
      ) {
        untracked(() => this.seite.nichtGefunden());
      }
    });

    // Beim Öffnen und beim Wechsel zu einem anderen Vertrag in die Details; liegt ein Sheet darüber
    // (z. B. ein geteilter Link), behält es den Fokus.
    effect(() => {
      this.id();
      if (this.vertrag() && !untracked(this.navigation.ansicht)?.sheet) {
        untracked(() =>
          afterNextRender(() => this.panel()?.nativeElement.focus({ preventScroll: true }), {
            injector: this.injector,
          }),
        );
      }
    });
  }

  protected schliessen(): void {
    this.navigation.schliessen(['/vertraege']);
  }

  protected bearbeiten(): void {
    this.navigation.bearbeiten(this.id());
  }

  protected wiederaufnehmen(): void {
    this.navigation.wiederaufnehmen(this.id());
  }

  protected preisHinzufuegen(): void {
    this.navigation.bearbeiten(this.id(), true);
  }

  protected loeschen(vertrag: VertragAntwort): void {
    this.seite.loeschenFragen(vertrag);
  }

  protected tabWaehlen(tab: string): void {
    this.navigation.tabWaehlen(tab === 'allgemein' ? null : tab);
  }

  private allgemein(v: VertragAntwort): Eintrag[] {
    const { text } = this.darstellung();
    return [
      { label: text('vertrag.feld.anbieter'), wert: v.anbieter },
      v.bezeichnung && { label: text('vertrag.feld.bezeichnung'), wert: v.bezeichnung },
      { label: text('vertrag.feld.kategorie'), wert: kategorieText(v.kategorie, text) },
      { label: text('vertrag.feld.nummer'), wert: v.vertragsnummer || text(NICHT_HINTERLEGT) },
      v.notiz && { label: text('vertrag.feld.notiz'), wert: v.notiz, breit: true },
    ].filter((eintrag) => !!eintrag);
  }

  private kosten(v: VertragAntwort): Eintrag[] {
    const { text, format } = this.darstellung();
    const { kostenProMonat, kostenImJahr, kostenImJahrMitPrognose, jahr, eigenerAnteil } =
      v.berechnet;
    // Nur, wenn sie von der des Haushalts abweicht; sonst zeigen die Beträge sie.
    const haushalt = this.seite.daten()?.waehrung;
    const imJahr = geldText(kostenImJahr, v.waehrung, format);
    return [
      v.waehrung !== haushalt && {
        label: text('vertrag.feld.waehrung'),
        wert: waehrungText(v.waehrung, this.sprache),
      },
      {
        label: text('vertrag.feld.aktuellerBetrag'),
        wert:
          `${geldText(v.betrag, v.waehrung, format)} ${text(ZAHLWEISE_TEXT[v.zahlweise])}` +
          (v.betragErrechnet ? ` · ${text(ERRECHNET_TEXT)}` : ''),
      },
      {
        label: text('vertrag.kennzahl.proMonat'),
        wert: geldText(kostenProMonat, v.waehrung, format),
      },
      {
        label: text('vertrag.kennzahl.kostenImJahr', { jahr }),
        wert: kostenImJahrMitPrognose
          ? text('vertrag.details.inklPrognose', { betrag: imJahr })
          : imJahr,
      },
      eigenerAnteil &&
        v.anteilProzent !== null && {
          label: text('vertrag.feld.deinAnteil'),
          wert: text('vertrag.details.anteilProMonat', {
            prozent: prozentText(v.anteilProzent, format),
            betrag: geldText(eigenerAnteil.kostenProMonat, v.waehrung, format),
          }),
        },
      {
        label: text('vertrag.feld.zahlungsweg'),
        wert: text(v.zahlungsweg ? ZAHLUNGSWEG_TEXT[v.zahlungsweg] : NICHT_HINTERLEGT),
      },
    ].filter((eintrag) => !!eintrag);
  }

  /**
   * Unter dem Preisverlauf. Die Erinnerung wie im Design nur bei kündbaren Verträgen mit Regel oder
   * angekündigtem Preis.
   */
  private preise(v: VertragAntwort): Eintrag[] {
    const d = this.darstellung();
    const { text, format } = d;
    const erinnerung =
      v.kuendbar && (!!v.preissteigerung || v.preise.some(({ art }) => art === 'ANGEKUENDIGT'));
    return [
      {
        label: text('vertrag.feld.preisgarantieBis'),
        wert: datumText(v.preisgarantieBis, format) || text('vertrag.details.keine'),
      },
      {
        label: text('vertrag.details.regelmaessigeErhoehung'),
        wert: v.preissteigerung
          ? steigerungText(v.preissteigerung, v.waehrung, d)
          : text('vertrag.details.nein'),
      },
      erinnerung && {
        label: text('vertrag.details.erinnerung'),
        wert: text(v.erinnerungSonderkuendigung ? 'vertrag.details.an' : 'vertrag.details.aus'),
      },
    ].filter((eintrag) => !!eintrag);
  }

  private laufzeit(v: VertragAntwort): Eintrag[] {
    const d = this.darstellung();
    const { text, format } = d;
    return [
      { label: text('vertrag.feld.beginn'), wert: datumText(v.beginn, format) },
      (v.kuendbar || v.laufzeitende) && {
        label: text('vertrag.feld.laufzeitende'),
        wert: datumText(v.laufzeitende, format) || text('vertrag.laufzeit.keineMindestlaufzeit'),
      },
      v.kuendbar && {
        label: text('vertrag.feld.verlaengerung'),
        wert: text(v.verlaengerung ? VERLAENGERUNG_TEXT[v.verlaengerung] : NICHT_HINTERLEGT),
      },
      v.kuendbar && {
        label: text('vertrag.feld.kuendigungsfrist'),
        wert: fristDauerText(v.kuendigungsfristMonate, text) ?? text(NICHT_HINTERLEGT),
      },
      { label: text('vertrag.feld.kuendigung'), wert: kuendigungText(v.berechnet.kuendigung, d) },
      { label: text('vertrag.feld.status'), wert: text(STATUS_TEXT[v.berechnet.status]) },
    ].filter((eintrag) => !!eintrag);
  }
}
