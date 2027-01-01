import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  input,
  OnInit,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { catchError, distinctUntilChanged, map, of, startWith, switchMap, timer } from 'rxjs';
import {
  Feldfehler,
  KategorieAntwort,
  VertragAntwort,
  VertragVorschauAntwort,
  Waehrung,
} from '../../../core/api/api';
import { Benachrichtigungen } from '../../../core/benachrichtigungen/benachrichtigungen';
import { Nachricht } from '../../../core/benachrichtigungen/nachricht';
import { fehlerMelden } from '../../../core/fehler/allgemeiner-fehler';
import { problemCode, problemFelder } from '../../../core/fehler/problem';
import { FormatZustand } from '../../../core/sprache/format-zustand';
import { SpracheZustand } from '../../../core/sprache/sprache-zustand';
import { UngespeicherteEingaben } from '../../../core/ungespeichert/ungespeicherte-eingaben';
import { waehrungZeichen } from '../../../shared/format/betrag.pipe';
import { betragStellen } from '../../../shared/format/zahl-eingabe';
import {
  fehlerFokussieren,
  Formularfehler,
  nachDemKlick,
} from '../../../shared/formular/formularfehler';
import { HinweisBox } from '../../../shared/hinweis-box/hinweis-box';
import { Tabliste } from '../../../shared/tabliste/tabliste';
import { aktuelleDarstellung, vertragName } from '../vertrag-texte';
import { VertragService } from '../vertrag.service';
import { VertragTabAllgemein } from './tab-allgemein/tab-allgemein';
import { VertragTabKosten } from './tab-kosten/tab-kosten';
import { VertragTabLaufzeit } from './tab-laufzeit/tab-laufzeit';
import { VertragTabPreise } from './tab-preise/tab-preise';
import { einmalkostenZeile, preisZeile, vertragGruppe, zeileEntfernt } from './vertrag-gruppe';
import { anfrageAus, werteAus } from './vertrag-anfrage';
import { formularFeld, vertragFehlerText } from './vertrag-fehlertexte';
import { vertragPruefen } from './vertrag-pruefung';
import {
  EinmalkostenWerte,
  einmalkostenFeld,
  EinzelFeld,
  PreisEingabeFeld,
  preisFeld,
  VertragFeld,
  VertragSpeichern,
} from './vertrag-werte';
import { vorschauAuswahl, vorschauFelder } from './vertrag-vorschau';
import { PreissteigerungZustand } from './preissteigerung-zustand';
import { verbleibendeUnterbrechungen } from './unterbrechungen';
import { feldAnId, TabKey, TABS, tabVon } from './vertrag-tabs';
import {
  uebersichtAus,
  VertragZusammenfassung,
} from './vertrag-zusammenfassung/vertrag-zusammenfassung';
import { TextPipe } from '../../../core/sprache/text.pipe';

const FEHLER_SPEICHERN: Nachricht = { schluessel: 'gemeinsam.meldung.vertrag.speichernFehler' };

/** Ausgeblendete Felder dürfen keinen Fehler behalten, den niemand mehr sieht. */
const BLENDET_AUS: Partial<Record<EinzelFeld, VertragFeld[]>> = {
  nichtKuendbar: ['verlaengerung', 'kuendigungsfristMonate'],
  gekuendigt: ['gekuendigtZum'],
  steigt: ['steigerungsart', 'steigerungswert', 'rhythmus', 'naechsteErhoehungAm'],
};

const VORSCHAU_VERZOEGERUNG_MS = 400;

let letztesFormular = 0;

/**
 * Felder eines Vertrags in den Tabs Allgemein, Kosten, Preisverlauf und Laufzeit (je eine Komponente);
 * das Formular hält Werte, Fehler und Vorschau. Jeder Tab zählt seine Fehler, und Fehler beim Speichern
 * führen zum ersten Tab mit Fehler. Fehler wie in allen Formularen ({@link Formularfehler}): Feldregeln aus der
 * OpenAPI, geprüft beim Verlassen eines Felds und beim Absenden; ohne Fehler meldet es
 * {@link speichern}; das Speichern und die Antwort darauf liegen bei der Seite, die Fehler zurückgibt
 * über {@link speicherfehlerZeigen}. Mit {@link vertrag} bearbeitet es diesen Vertrag, sonst legt es einen
 * neuen an.
 */
@Component({
  selector: 'app-vertrag-formular',
  imports: [
    ReactiveFormsModule,
    HinweisBox,
    Tabliste,
    VertragTabAllgemein,
    VertragTabKosten,
    VertragTabLaufzeit,
    VertragTabPreise,
    VertragZusammenfassung,
    TextPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './vertrag-formular.html',
  styleUrl: './vertrag-formular.scss',
})
export class VertragFormular implements OnInit {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly vertraege = inject(VertragService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly format = inject(FormatZustand).aktuell;
  private readonly sprache = inject(SpracheZustand);
  private readonly darstellung = aktuelleDarstellung();
  private readonly ungespeichert = inject(UngespeicherteEingaben);
  private readonly benachrichtigungen = inject(Benachrichtigungen);

  /** Der ganze Katalog ({@code GET /api/kategorien}); die Auswahl zeigt davon nur, was zu Verträgen passt. */
  readonly kategorien = input.required<readonly KategorieAntwort[]>();
  /** Der gespeicherte Stand; die Felder belegt er nur beim Öffnen vor. */
  readonly vertrag = input<VertragAntwort | null>(null);
  /** Neuer Vertrag: die Währung des Haushalts als Vorbelegung (ADR 0030 im Backend). */
  readonly vorgabeWaehrung = input<Waehrung | null>(null);
  readonly sendet = input(false);
  /** Für einen Absende-Knopf außerhalb des Formulars ({@code form}-Attribut). */
  readonly formularId = input<string | null>(null);
  /** Rechts daneben eine Zusammenfassung der Eingaben (ab 901 px), für „Neuer Vertrag“. */
  readonly zusammenfassung = input(false);
  /** Beim Öffnen im Tab Preisverlauf mit einer leeren Zeile („Preis hinzufügen“ in den Details). */
  readonly neuerPreis = input(false);

  readonly speichern = output<VertragSpeichern>();
  readonly abbrechen = output<void>();

  /** Eindeutige Feld-IDs, auch bei zwei Formularen auf einer Seite. */
  protected readonly idPrefix = `vertrag-${++letztesFormular}`;

  private readonly formularElement =
    viewChild.required<ElementRef<HTMLFormElement>>('formularElement');

  /** Zeichen der gewählten Währung rechts in den Betragsfeldern; folgt der Auswahl. */
  protected readonly einheit = computed(() => {
    const waehrung = this.werte().waehrung;
    return waehrung ? waehrungZeichen(waehrung, this.format()) : '';
  });
  protected readonly name = computed(() => {
    const vertrag = this.vertrag();
    return vertrag && vertragName(vertrag);
  });

  protected readonly formular = vertragGruppe(this.fb);

  /** Hier angelegte Kategorien: Sie bleiben, auch wenn der Vertrag nicht gespeichert wird. */
  private readonly neueKategorien = signal<readonly KategorieAntwort[]>([]);
  protected readonly katalog = computed(() => [...this.kategorien(), ...this.neueKategorien()]);

  private ausgangswerte = JSON.stringify(this.formular.getRawValue());

  /** Für die Zusammenfassung; folgt den Eingaben und der Vorbelegung. */
  protected readonly werte = signal(this.formular.getRawValue());

  protected readonly tab = signal<TabKey>('allgemein');

  protected readonly nichtKuendbar = toSignal(this.formular.controls.nichtKuendbar.valueChanges, {
    initialValue: false,
  });
  protected readonly gekuendigt = toSignal(this.formular.controls.gekuendigt.valueChanges, {
    initialValue: false,
  });

  protected readonly vorschau = signal<VertragVorschauAntwort | null>(null);

  /** Kennzeichen, Hinweise und Vorbelegung des Termins der Preissteigerung. */
  protected readonly steigerung = new PreissteigerungZustand(
    this.formular.controls,
    this.werte,
    computed(() => {
      const vertrag = this.vertrag();
      return vertrag ? werteAus(vertrag) : null;
    }),
    this.vorschau,
  );

  private readonly fehler = new Formularfehler<VertragFeld>({
    pruefen: () => vertragPruefen(this.formular.getRawValue(), this.vertrag()),
    feld: formularFeld,
    text: (feld, fehler) =>
      vertragFehlerText(feld, fehler, {
        unterbrechungen: verbleibendeUnterbrechungen(
          this.vertrag(),
          this.werte().entfernteUnterbrechungen,
        ),
        stellen: betragStellen(this.werte().waehrung),
        ...this.darstellung(),
      }),
    format: this.format,
    uebersetzen: (schluessel, platzhalter) => this.sprache.text(schluessel, platzhalter),
  });

  protected readonly feldFehler = this.fehler.texte;
  protected readonly hinweis = this.fehler.hinweis;

  protected readonly tabs = computed(() => {
    const anzahl = new Map<TabKey, number>();
    for (const feld of this.feldFehler().keys()) {
      anzahl.set(tabVon(feld), (anzahl.get(tabVon(feld)) ?? 0) + 1);
    }
    return TABS.map((tab) => ({
      key: tab.key,
      label: this.sprache.text(tab.label),
      fehler: anzahl.get(tab.key) ?? 0,
    }));
  });

  protected readonly uebersicht = computed(() =>
    uebersichtAus(this.werte(), this.vorschau(), this.katalog(), this.darstellung()),
  );

  constructor() {
    // Die Zeilen der Preisliste und der Einmalkosten melden sich selbst ({@link preisGeaendert},
    // {@link einmalkostenGeaendert}); {@code einmalkosten} steht für die Liste.
    const felder = Object.keys(this.formular.controls).filter((feld) => feld !== 'preise');
    for (const feld of felder as EinzelFeld[]) {
      const control: AbstractControl = this.formular.controls[feld];
      control.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
        this.fehler.geaendert(feld);
        this.fehler.entfernen(BLENDET_AUS[feld] ?? []);
      });
    }
    // Jede Änderung meldet neu, ohne distinctUntilChanged: Wer zu den Ausgangswerten zurückkehrt und wieder tippt,
    // meldet wieder Eingaben, auch wenn dazwischen jemand anders „keine Eingaben“ gemeldet hat.
    this.formular.valueChanges
      .pipe(
        map(() => JSON.stringify(this.formular.getRawValue()) !== this.ausgangswerte),
        takeUntilDestroyed(),
      )
      .subscribe((geaendert) => this.ungespeichert.melden(geaendert));
    this.formular.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.werte.set(this.formular.getRawValue()));
    this.destroyRef.onDestroy(() => this.ungespeichert.melden(false));
  }

  /** Zeigt den Fehler des Speicherns: an den Feldern, sonst als Toast. Die Seite ruft es nach jedem Fehlversuch. */
  speicherfehlerZeigen(antwort: unknown): void {
    if (this.fehler.antwort(antwort)) {
      this.fehlerZeigen();
    } else {
      fehlerMelden(this.benachrichtigungen, FEHLER_SPEICHERN, antwort);
    }
  }

  protected kategorieAngelegt(kategorie: KategorieAntwort): void {
    this.neueKategorien.update((liste) => [...liste, kategorie]);
  }

  ngOnInit(): void {
    this.vorbelegen();
    this.vorschauBeobachten();
  }

  private vorbelegen(): void {
    const vertrag = this.vertrag();
    if (!vertrag) {
      // Die Vorgabe zählt nicht als Änderung.
      this.formular.controls.waehrung.setValue(this.vorgabeWaehrung() ?? '', { emitEvent: false });
      this.ausgangswerte = JSON.stringify(this.formular.getRawValue());
      this.werte.set(this.formular.getRawValue());
      return;
    }
    const werte = werteAus(vertrag);
    this.steigerung.geladenAus(werte);
    if (this.neuerPreis()) {
      werte.preise.push({ gueltigAb: '', betrag: null, automatisch: false });
      this.tab.set('preise');
    }
    const preise = this.formular.controls.preise;
    werte.preise.forEach(() => preise.push(preisZeile(this.fb), { emitEvent: false }));
    const einmalkosten = this.formular.controls.einmalkosten;
    werte.einmalkosten.forEach(() =>
      einmalkosten.push(einmalkostenZeile(this.fb), { emitEvent: false }),
    );
    this.formular.setValue(werte, { emitEvent: false });
    // Die leere Zeile zählt nicht als Änderung: Wer gleich wieder schließt, wird nicht gefragt.
    this.ausgangswerte = JSON.stringify(this.formular.getRawValue());
    this.werte.set(this.formular.getRawValue());
    // Die Signale folgen valueChanges, das setValue oben bewusst nicht auslöst.
    this.formular.controls.nichtKuendbar.updateValueAndValidity({ onlySelf: true });
    this.formular.controls.gekuendigt.updateValueAndValidity({ onlySelf: true });
    const ziel = this.neuerPreis()
      ? `#${this.id(preisFeld(werte.preise.length - 1, 'gueltigAb'))}`
      : 'input';
    afterNextRender(
      // Ohne Scrollen: Das Formular beginnt oben im Sheet.
      () =>
        this.formularElement()
          .nativeElement.querySelector<HTMLElement>(ziel)
          ?.focus({ preventScroll: true }),
      { injector: this.injector },
    );
  }

  protected preisHinzufuegen(): void {
    const preise = this.formular.controls.preise;
    preise.push(preisZeile(this.fb));
    const id = this.id(preisFeld(preise.length - 1, 'gueltigAb'));
    afterNextRender(() => document.getElementById(id)?.focus(), { injector: this.injector });
  }

  protected preisEntfernen(index: number): void {
    this.formular.controls.preise.removeAt(index);
    this.fehler.umbenennen(zeileEntfernt('preise', index));
    // Der Fokus ginge mit dem Knopf verloren: zur nächsten Zeile, sonst zu „Preis hinzufügen“.
    const preise = this.formular.controls.preise;
    const ziel =
      index < preise.length ? this.id(preisFeld(index, 'gueltigAb')) : this.id('preis-hinzufuegen');
    afterNextRender(() => document.getElementById(ziel)?.focus(), { injector: this.injector });
  }

  protected preisGeaendert(index: number, feld: PreisEingabeFeld): void {
    this.fehler.geaendert(preisFeld(index, feld));
  }

  protected einmalkostenHinzufuegen(): void {
    const einmalkosten = this.formular.controls.einmalkosten;
    einmalkosten.push(einmalkostenZeile(this.fb));
    const id = this.id(einmalkostenFeld(einmalkosten.length - 1, 'bezeichnung'));
    afterNextRender(() => document.getElementById(id)?.focus(), { injector: this.injector });
  }

  protected einmalkostenEntfernen(index: number): void {
    this.formular.controls.einmalkosten.removeAt(index);
    this.fehler.umbenennen(zeileEntfernt('einmalkosten', index));
    // Der Fokus ginge mit dem Knopf verloren: zur nächsten Zeile, sonst zu „Einmalkosten hinzufügen“.
    const einmalkosten = this.formular.controls.einmalkosten;
    const ziel =
      index < einmalkosten.length
        ? this.id(einmalkostenFeld(index, 'bezeichnung'))
        : this.id('einmalkosten-hinzufuegen');
    afterNextRender(() => document.getElementById(ziel)?.focus(), { injector: this.injector });
  }

  protected einmalkostenGeaendert(index: number, feld: keyof EinmalkostenWerte): void {
    this.fehler.geaendert(einmalkostenFeld(index, feld));
  }

  /**
   * Beim Öffnen sofort, danach verzögert. Die Verzögerung liegt im {@code switchMap}, damit eine neue
   * Eingabe auch eine laufende Anfrage abbricht. Mit Fehlern zeigt die Zusammenfassung keine Werte, Speichern
   * bleibt möglich. Feldfehler ({@code VALIDIERUNG}) stehen an den Feldern ({@link Formularfehler.vorschau});
   * andere Fehler lassen die bisherigen stehen, sie sagen nichts über die Eingaben.
   */
  private vorschauBeobachten(): void {
    this.formular.valueChanges
      .pipe(
        startWith(null),
        // Mit den Positionen: Entfernt man eine Zeile, die nicht mitgeht, verschieben sich die Pfade.
        map(() => vorschauAuswahl(this.formular.getRawValue(), this.vertrag())),
        distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
        switchMap((auswahl, index) =>
          timer(index ? VORSCHAU_VERZOEGERUNG_MS : 0).pipe(
            switchMap(() => this.vertraege.vorschau(auswahl.anfrage)),
            map((antwort) => ({ antwort, felder: [] as Feldfehler[] | null })),
            catchError((error: unknown) =>
              of({
                antwort: null,
                felder:
                  problemCode(error) === 'VALIDIERUNG'
                    ? vorschauFelder(problemFelder(error), auswahl)
                    : null,
              }),
            ),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(({ antwort, felder }) => {
        this.vorschau.set(antwort);
        this.steigerung.anwenden(antwort);
        if (felder) {
          // Wie beim Verlassen: Ein Fehlertext verschiebt das Layout nicht unter einem Klick.
          nachDemKlick(() => this.fehler.vorschau(felder, this.fokussiertesFeld()));
        }
      });
  }

  /** Das Feld mit dem Fokus, in dem man womöglich gerade tippt. */
  private fokussiertesFeld(): VertragFeld | undefined {
    const aktiv = this.formularElement().nativeElement.ownerDocument.activeElement;
    return aktiv instanceof HTMLElement ? feldAnId(aktiv.id, this.idPrefix) : undefined;
  }

  protected tabWaehlen(tab: string): void {
    this.tab.set(tab as TabKey);
  }

  protected id(
    feld: VertragFeld | 'tab' | 'tabpanel' | 'preis-hinzufuegen' | 'einmalkosten-hinzufuegen',
  ): string {
    return `${this.idPrefix}-${feld.replaceAll('.', '-')}`;
  }

  protected absenden(): void {
    if (this.sendet()) {
      return;
    }
    if (!this.fehler.absenden()) {
      this.fehlerZeigen();
      return;
    }
    this.speichern.emit(anfrageAus(this.formular.getRawValue(), this.vertrag()));
  }

  /** Ein Feld verliert den Fokus (auch die Zeilen der Listen, über ihre ID). */
  protected feldVerlassen(event: FocusEvent): void {
    const feld =
      event.target instanceof HTMLElement ? feldAnId(event.target.id, this.idPrefix) : undefined;
    if (feld) {
      nachDemKlick(() => this.fehler.verlassen(feld));
    }
  }

  /**
   * Zum ersten Tab mit Fehler, dort zum ersten markierten Feld. Ohne Feldfehler (z. B. Serverfehler)
   * bleibt der Tab, die Box oben kommt in den Blick.
   */
  private fehlerZeigen(): void {
    const tab = TABS.find(({ key }) =>
      [...this.feldFehler().keys()].some((f) => tabVon(f) === key),
    );
    if (tab) {
      this.tab.set(tab.key);
    }
    afterNextRender(() => fehlerFokussieren(this.formularElement().nativeElement), {
      injector: this.injector,
    });
  }
}
