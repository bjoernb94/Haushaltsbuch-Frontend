import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  Injector,
  input,
  linkedSignal,
  signal,
  Signal,
  untracked,
} from '@angular/core';
import { rxResource, takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router, RouterLink, RouterOutlet } from '@angular/router';
import { debounce, distinctUntilChanged, of, timer } from 'rxjs';
import {
  BankkontoDetailsAntwort,
  BuchungslisteAntwort,
  BuchungsmonatAntwort,
  MonatsbuchungAntwort,
} from '../../../core/api/api';
import { istNegativ } from '../../../core/dezimal/dezimal';
import { problemCode } from '../../../core/fehler/problem';
import { FormatZustand } from '../../../core/sprache/format-zustand';
import { SpracheZustand } from '../../../core/sprache/sprache-zustand';
import { TextPipe } from '../../../core/sprache/text.pipe';
import { Auswahlleiste } from '../../../shared/auswahlleiste/auswahlleiste';
import { Chip } from '../../../shared/chip/chip';
import { BetragPipe, geldMitVorzeichenText } from '../../../shared/format/betrag.pipe';
import { DatumPipe } from '../../../shared/format/datum.pipe';
import { monatAus, monatText } from '../../../shared/format/monat';
import { prozentText } from '../../../shared/format/prozent';
import { zahlEingabeText } from '../../../shared/format/zahl-eingabe';
import { HinweisBox } from '../../../shared/hinweis-box/hinweis-box';
import { InfoTitel } from '../../../shared/info-knopf/info-titel';
import { KontoFilter } from './konto-filter';
import { KontoOffene } from './konto-offene';
import { Kategoriemenue } from '../../../shared/kategoriemenue/kategoriemenue';
import { Monatswahl } from '../../../shared/monatswahl/monatswahl';
import { seitenaktionenMelden } from '../../../shared/seitenaktionen/seitenaktionen';
import { geladen, ladefehler } from '../../../shared/zustaende/ladezustand';
import { BankkontoService } from '../bankkonto.service';
import { BuchungLoeschen } from '../buchung-dialog/buchung-loeschen';
import { Buchungsfilter, BuchungService, OHNE_KATEGORIE } from '../buchung.service';
import { buchungErfassenPfad, kontoBearbeitenPfad } from '../finanzen-pfade';
import { KONTOTYP_TEXT } from '../kontotyp-texte';
import { buchungssuche, SUCHE_VERZOEGERUNG } from './buchung-suche';
import { BuchungZeile } from './buchung-zeile';
import { importAktion, offenerImportHinweis } from './konto-import';
import { AUSWAHL_BEENDEN, kontoAuswahl } from './konto-auswahl';
import { bilanzKennzahlen, kontostandInfo } from './konto-info-texte';
import { kontoFilterzustaende } from './konto-filterzustaende';
import { kategorieAusAdresse, kontoKategorien } from './konto-kategorien';
import { kontoMonat } from './konto-monat';
import { KontoWischen } from './konto-wischen';
import { KontoNavigation } from './konto-navigation';
import { Aenderung, monatFuerFokus, Nachladeziel, nachladeziel } from './nach-aenderung';

const UEBERSICHT = '/finanzen';

/** Ein Monat, wie die Seite ihn zeigt: Name in der Sprache, Summe fertig formatiert. */
interface Monat {
  id: string;
  name: string;
  summe: string | null;
  antwort: BuchungsmonatAntwort;
}

/**
 * Seite eines Kontos (KO-1 bis KO-12): oben Bank, Kontotyp und Zinssatz mit den Labels zur Sichtbarkeit, daneben
 * ab 901 px „Konto bearbeiten“ (bis 900 px hinter „…“ im Kopf), darunter die Kennzahlen Kontostand, Stand und
 * Einnahmen und Ausgaben des gewählten Monats, die Suche mit der Monatswahl und eine Karte mit den Buchungen des
 * Monats. Welcher Monat, wie er lädt und in der Adresse steht ({@code ?monat=}), hält {@link kontoMonat}. Die Suche
 * geht über alle Monate (eigene Ressource, Treffer nach Monaten); solange sie läuft, ist die Monatswahl weg, die
 * Kennzahlen bleiben beim Monat. Sie fragt erst, wenn eine Weile nichts getippt wurde, und schickt die Eingabe als
 * Text, Betrag und Datum ({@link buchungssuche}). Ein Konto eines anderen Mitglieds ({@code bearbeitbar}
 * {@code false}) ist nur zum Ansehen da, mit „Konto von …“, ohne „Buchung erfassen“ und ohne Stifte. „Buchung
 * erfassen“ (Hauptaktion) und der Stift an einer Buchung öffnen den Dialog als Kind-Route ({@code BuchungDialog}),
 * ab 901 px „…“ an der Buchung mit denselben Aktionen; „Löschen“ dort fragt gleich auf der Seite
 * ({@code BuchungLoeschen}). Nach einer Änderung lädt die Seite Konto und Liste neu ({@link nachAenderung}).
 * „Importieren“ ({@link importAktion}) und der Hinweis auf einen offenen Import kommen aus {@code konto-import.ts}.
 *
 * Neben der Suche filtert eine Kategorieauswahl nach Kategorie ({@link kontoKategorien}, {@code ?kategorie=}, AN-15):
 * Der Monat bleibt, auch Einnahmen und Ausgaben oben, die Liste zeigt nur die Buchungen der Kategorie; mit Suchtext
 * gilt beides zusammen über alle Monate. Am eigenen Konto startet „Auswählen“ die Mehrfachauswahl
 * ({@link kontoAuswahl}, AN-16); solange steht ab 901 px die Auswahlleiste an der Stelle der Werkzeuge, bis 900 px
 * unten anstelle der Tab-Leiste, die Werkzeuge bleiben gesperrt stehen und Wischen ist aus.
 */
@Component({
  selector: 'app-konto-seite',
  imports: [
    Auswahlleiste,
    BetragPipe,
    BuchungLoeschen,
    BuchungZeile,
    Chip,
    DatumPipe,
    HinweisBox,
    InfoTitel,
    Kategoriemenue,
    KontoFilter,
    KontoOffene,
    KontoWischen,
    Monatswahl,
    RouterLink,
    RouterOutlet,
    TextPipe,
  ],
  providers: [KontoNavigation],
  // Esc beendet die Mehrfachauswahl, wo auch immer der Fokus auf der Seite steht; Menü und Dialog fangen ihr Esc ab.
  host: { '(keydown.escape)': 'escape($event)' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './konto-seite.html',
  styleUrl: './konto-seite.scss',
})
export class KontoSeite {
  private readonly bankkonten = inject(BankkontoService);
  private readonly buchungen = inject(BuchungService);
  private readonly sprache = inject(SpracheZustand);
  private readonly format = inject(FormatZustand).aktuell;
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  protected readonly navigation = inject(KontoNavigation);

  /** Aus der Route ({@code konten/:id}). */
  readonly id = input.required<string>();
  /** {@code ?monat=JJJJ-MM} (KO-12); ohne der laufende Monat. */
  readonly monat = input<string>();
  /** {@code ?kategorie=OHNE} oder die ID einer Kategorie (AN-15); ohne alle Kategorien. */
  readonly kategorie = input<string>();

  /** Jedes „Erneut versuchen“ zählt hoch und lädt Konto und Buchungen neu. */
  private readonly stand = signal(0);

  private readonly kontoLadung = rxResource({
    params: () => ({ id: this.id(), stand: this.stand() }),
    stream: ({ params }) => this.bankkonten.abrufen(params.id),
  });
  /** Das Konto; {@code null}, solange es zum ersten Mal lädt. Der Dialog liest es von hier. */
  readonly konto: Signal<BankkontoDetailsAntwort | null> = geladen(this.kontoLadung);

  /** Nach einer Änderung im Dialog: welcher Monat danach gilt und wohin der Fokus geht. */
  private readonly ziel = signal<Nachladeziel | null>(null);

  protected readonly wahl = kontoMonat({
    id: this.id,
    stand: this.stand,
    adresse: this.monat,
    wartet: computed(() => this.ziel() !== null),
    kategorie: computed(() => kategorieAusAdresse(this.kategorie()) || undefined),
  });

  protected readonly kategorien = kontoKategorien({
    adresse: this.kategorie,
    stand: this.stand,
    daten: this.wahl.daten,
  });

  /** Was im Suchfeld steht; gefragt wird erst nach {@link SUCHE_VERZOEGERUNG}, Leeren gilt sofort. */
  protected readonly eingabe = signal('');
  /** Gesucht wird mit diesem Text; nach dem Erfassen leert die Seite ihn sofort, ohne auf die Verzögerung zu warten. */
  private readonly suchtext = signal('');
  /**
   * Suche über alle Monate (mit dem Filter nach Kategorie) oder, nach „Alle zuordnen“, die offenen aller Monate;
   * {@code null}: der Monat.
   */
  protected readonly filter = computed<Buchungsfilter | null>(() => {
    const suche = buchungssuche(this.suchtext(), this.format());
    if (suche) {
      return { ...suche, kategorie: this.kategorien.anfrage() };
    }
    return this.auswahl.alleMonate() ? { kategorie: OHNE_KATEGORIE, alleMonate: true } : null;
  });

  /** Die Suche über alle Monate (KO-5); ohne Eingabe fragt sie nicht. */
  private readonly sucheLadung = rxResource({
    params: () => {
      const filter = this.filter();
      return filter ? { id: this.id(), stand: this.stand(), filter } : undefined;
    },
    stream: ({ params }) => this.buchungen.auflisten(params.id, params.filter),
  });
  /** Treffer der Suche; bleiben stehen, während sie neu lädt, und fallen beim Leeren weg. */
  private readonly treffer = linkedSignal<
    { suche: boolean; wert: BuchungslisteAntwort | undefined },
    BuchungslisteAntwort | null
  >({
    source: () => ({
      suche: !!this.filter(),
      wert: this.sucheLadung.hasValue() ? this.sucheLadung.value() : undefined,
    }),
    computation: ({ suche, wert }, vorher) => (suche ? (wert ?? vorher?.value ?? null) : null),
  });

  private readonly kontoFehler = ladefehler(this.kontoLadung);
  private readonly sucheFehler = ladefehler(this.sucheLadung);
  protected readonly fehler = computed(
    () =>
      this.kontoFehler() ??
      this.wahl.fehler() ??
      this.kategorien.fehler() ??
      (this.filter() ? this.sucheFehler() : null),
  );
  /** Gelöscht oder nicht (mehr) sichtbar: statt „Erneut versuchen“ zurück zur Übersicht. */
  protected readonly nichtGefunden = computed(
    () =>
      !this.kontoLadung.isLoading() && problemCode(this.kontoLadung.error()) === 'NICHT_GEFUNDEN',
  );

  /** Mit Suche ihre Treffer (bis sie da sind, der Monat), sonst der Monat. */
  private readonly liste = computed(() => this.treffer() ?? this.wahl.daten());
  /** Die Karten der Liste; ein Monat ohne Buchungen hat seine eigene ({@link leererMonat}). */
  protected readonly monate = computed<Monat[]>(() => {
    const liste = this.liste();
    const sprache = this.sprache.aktuell();
    const format = this.format();
    return (liste?.monate ?? [])
      .filter((antwort) => antwort.buchungen.length)
      .map((antwort) => ({
        id: `monat-${antwort.monat}`,
        name: monatText(monatAus(antwort.monat), sprache),
        summe:
          antwort.summe === null
            ? null
            : geldMitVorzeichenText(antwort.summe, liste!.waehrung, format),
        antwort,
      }));
  });
  protected readonly auswahl = kontoAuswahl({
    id: this.id,
    monate: computed(() => this.liste()?.monate ?? []),
    ohne: this.kategorien.ohne,
    katalog: this.kategorien.katalog,
    laedt: computed(
      () =>
        this.kontoLadung.isLoading() ||
        this.wahl.ladung.isLoading() ||
        this.sucheLadung.isLoading(),
    ),
    neuLaden: () => this.laden(),
  });
  protected readonly auswahlBeenden = AUSWAHL_BEENDEN;

  /** Leere Zustände und Hinweise nach Filter und Auswahl (AN-15). */
  protected readonly zustaende = kontoFilterzustaende({
    kategorien: this.kategorien,
    auswahl: this.auswahl,
    wahl: this.wahl,
    filter: this.filter,
    suchtext: this.suchtext,
    liste: this.liste,
    treffer: this.treffer,
    leer: computed(() => this.leer()),
    bearbeitbar: computed(() => !!this.konto()?.bearbeitbar),
  });
  /** Nur ohne Suche: Deren Treffer laden nicht mit dem Monat. */
  protected readonly listeGedimmt = computed(() => !this.filter() && this.wahl.gedimmt());
  /** Währung der Liste, für die Zeilen und den Dialog. */
  readonly waehrung = computed(() => this.wahl.daten()?.waehrung ?? this.konto()?.waehrung ?? '');
  /** Ohne Eintrag im Konto und ohne Suche: Leerzustand statt Kennzahlen, Suche und Liste (KO-7). */
  protected readonly leer = computed(
    () => !this.filter() && this.wahl.daten()?.monate.length === 0,
  );

  protected readonly kopfText = computed(() => {
    const konto = this.konto();
    if (!konto) {
      return '';
    }
    const teile = {
      bank: konto.bank.name,
      kontotyp: this.sprache.text(KONTOTYP_TEXT[konto.kontotyp]),
    };
    return konto.zinssatz === null
      ? this.sprache.text('finanzen.kontoseite.kopf', teile)
      : this.sprache.text('finanzen.kontoseite.kopfMitZins', {
          ...teile,
          zinssatz: prozentText(konto.zinssatz, this.format(), 2),
        });
  });
  protected readonly negativ = computed(() => {
    const kontostand = this.konto()?.kontostand;
    return !!kontostand && istNegativ(kontostand.wert);
  });
  private readonly umgebung = computed(() => ({
    text: this.sprache.text.bind(this.sprache),
    format: this.format(),
    sprache: this.sprache.aktuell(),
    waehrung: this.konto()?.waehrung ?? '',
  }));
  /** Sätze am Kontostand (KS-9); ohne Abweichung vom Auszug keine, dann kein Knopf. */
  protected readonly kontostandInfo = computed(() => {
    const konto = this.konto();
    return konto ? kontostandInfo(konto, this.umgebung()) : [];
  });
  /** Einnahmen und Ausgaben des gewählten Monats, auch während einer Suche (KO-8, KO-9). */
  protected readonly bilanz = computed(() => {
    const konto = this.konto();
    const daten = this.wahl.daten();
    return konto && daten
      ? bilanzKennzahlen(this.wahl.monat(), daten.laufenderMonat, konto, this.umgebung())
      : null;
  });
  protected readonly suchePlatzhalter = computed(() =>
    this.sprache.text('finanzen.kontoseite.sucheBeispiel', {
      betrag: zahlEingabeText('86.40', this.format(), 'betrag', 2),
    }),
  );
  protected readonly bearbeitenPfad = computed(() => kontoBearbeitenPfad(this.id()));
  private readonly importieren = computed(() => {
    const konto = this.konto();
    return konto?.bearbeitbar
      ? importAktion(this.router, this.sprache.text.bind(this.sprache), konto)
      : null;
  });
  protected readonly importZiel = computed(() => this.importieren()?.zweit.ziel);
  protected readonly offenerImport = computed(() => {
    const konto = this.konto();
    return konto ? offenerImportHinweis(this.router, konto) : null;
  });

  constructor() {
    seitenaktionenMelden(() => {
      const konto = this.konto();
      const finanzen = this.sprache.text('seite.finanzen');
      return {
        titel: konto?.name ?? this.sprache.text('seite.konto'),
        pfad: { ziel: UEBERSICHT, label: null, text: finanzen },
        zurueck: {
          ziel: UEBERSICHT,
          label: this.sprache.text('aktion.zurueckZu', { seite: finanzen }),
        },
        neu: konto?.bearbeitbar
          ? {
              // Mit dem Monat: Schließen kehrt zu ihm zurück.
              ziel: this.router.createUrlTree(buchungErfassenPfad(konto.id), {
                queryParams: { monat: this.monat() },
              }),
              text: this.sprache.text('finanzen.buchung.erfassen'),
              ueberDerSeite: this.navigation.state,
            }
          : undefined,
        zweit: this.importieren()?.zweit,
        mehr: konto?.bearbeitbar
          ? [
              this.importieren()!.mehr,
              {
                text: this.sprache.text('finanzen.konto.bearbeiten'),
                ziel: this.router.createUrlTree(kontoBearbeitenPfad(konto.id)),
              },
            ]
          : [],
      };
    });
    toObservable(this.eingabe)
      .pipe(
        debounce((text) => (text.trim() ? timer(SUCHE_VERZOEGERUNG) : of(0))),
        distinctUntilChanged(),
        takeUntilDestroyed(),
      )
      .subscribe((text) => this.suchtext.set(text));
    // Nach einer Änderung: warten, bis der Dialog zu und alles neu geladen ist, dann Adresse und Fokus.
    effect(() => {
      const ziel = this.ziel();
      if (
        !ziel ||
        this.navigation.schliesst() ||
        this.kontoLadung.isLoading() ||
        this.wahl.ladung.isLoading() ||
        this.sucheLadung.isLoading()
      ) {
        return;
      }
      untracked(() => {
        this.ziel.set(null);
        this.wahl.adresseAbgleichen();
        this.fokusNachAenderung(ziel);
      });
    });
  }

  protected laden(): void {
    this.wahl.vormerken(null);
    this.stand.update((stand) => stand + 1);
  }

  /** Eine Buchung des gezeigten Monats oder der Treffer; der Dialog öffnet sie zum Bearbeiten. */
  buchung(id: string): MonatsbuchungAntwort | null {
    for (const liste of [this.treffer(), this.wahl.daten()]) {
      for (const monat of liste?.monate ?? []) {
        const buchung = monat.buchungen.find((b) => b.id === id);
        if (buchung) {
          return buchung;
        }
      }
    }
    return null;
  }

  /** Nach einer Änderung, bis alles neu geladen ist; der Dialog belegt erst danach mit dem neuen Stand vor. */
  readonly laedtNeu = computed(() => this.ziel() !== null);

  /** Ob der Monat geladen ist; vorher weiß der Dialog nicht, ob es die Buchung gibt. */
  readonly listeGeladen = computed(() => this.wahl.daten() !== null);

  /**
   * Nach einer Änderung im Dialog: Konto (Kontostand, Stand) und Liste neu laden, im Monat aus {@link nachladeziel}.
   * Nach dem Erfassen ohne Suche, damit die neue Buchung zu sehen ist; nach dem Ändern bleibt eine Suche stehen, der
   * Monat der Buchung gilt, sobald man sie leert.
   */
  nachAenderung(aenderung: Aenderung): void {
    if (aenderung.art === 'erfasst') {
      this.eingabe.set('');
      this.suchtext.set('');
    }
    const ziel = nachladeziel(aenderung);
    this.ziel.set(ziel);
    this.wahl.vormerken(ziel.monat);
    this.stand.update((stand) => stand + 1);
  }

  /** Wahl in der Monatswahl: sofort zeigen und laden, der Fokus bleibt in der Monatswahl. */
  protected monatWaehlen(monat: string): void {
    this.wahl.waehlen(monat);
  }

  /**
   * Stabil über Einfügen und Löschen, damit der Zustand einer Zeile (z. B. die offene Info-Blase) bei ihrer Buchung
   * bleibt. Nur der berechnete Anfangsbestand hat keine ID; es gibt ihn höchstens einmal je Konto.
   */
  protected schluessel(buchung: MonatsbuchungAntwort): string {
    return buchung.id ?? buchung.herkunft;
  }

  /** Bearbeitbare Buchungen haben einen Stift; nur dann rückt die Monatssumme an die Kante der Beträge. */
  protected readonly mitStift = computed(() => !!this.konto()?.bearbeitbar);

  protected bearbeiten(buchung: MonatsbuchungAntwort): void {
    if (buchung.id) {
      this.navigation.bearbeiten(this.id(), buchung.id, this.monat());
    }
  }

  protected escape(event: Event): void {
    if (this.auswahl.aktiv() && !event.defaultPrevented) {
      event.preventDefault();
      this.auswahl.beenden();
    }
  }

  protected suchen(event: Event): void {
    this.eingabe.set((event.target as HTMLInputElement).value);
  }

  protected zurueck(): void {
    void this.router.navigate([UEBERSICHT]);
  }

  /**
   * Auf den Stift der Buchung (ab 901 px ist er ausgeblendet, dann auf „…“ derselben Zeile), nach dem Löschen auf die
   * Überschrift ihres Monats; die Zeile steht mittig.
   */
  private fokusNachAenderung({ fokus }: Nachladeziel): void {
    afterNextRender(
      () => {
        const monate = (this.liste()?.monate ?? []).map((m) => m.monat);
        const monat = fokus && 'monat' in fokus ? monatFuerFokus(fokus.monat, monate) : null;
        const id =
          fokus && 'buchung' in fokus ? `stift-${fokus.buchung}` : monat ? `monat-${monat}` : null;
        const ziel = id ? document.getElementById(id) : null;
        const element =
          ziel && getComputedStyle(ziel).display === 'none'
            ? (ziel
                .closest('app-buchung-zeile')
                ?.querySelector<HTMLElement>('app-zeilenmenue .mehr') ?? ziel)
            : ziel;
        element?.scrollIntoView({ block: 'center' });
        element?.focus({ preventScroll: true });
      },
      { injector: this.injector },
    );
  }
}
