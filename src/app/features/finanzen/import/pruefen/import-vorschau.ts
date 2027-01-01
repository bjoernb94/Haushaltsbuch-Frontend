import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import {
  BankkontoDetailsAntwort,
  Dateiauswahl,
  Dublettenauswahl,
  DublettendateiAntwort,
  KontoimportEntscheidungen,
  KontoimportUebernahmeAntwort,
  KontoimportVorschauAntwort,
  NichtGefundenAuswahl,
} from '../../../../core/api/api';
import { Benachrichtigungen } from '../../../../core/benachrichtigungen/benachrichtigungen';
import { Nachricht } from '../../../../core/benachrichtigungen/nachricht';
import { fehlerMelden } from '../../../../core/fehler/allgemeiner-fehler';
import { fehlerSchluessel } from '../../../../core/fehler/fehler-text';
import { problemCode } from '../../../../core/fehler/problem';
import { FormatZustand } from '../../../../core/sprache/format-zustand';
import { SpracheZustand } from '../../../../core/sprache/sprache-zustand';
import { TextPipe } from '../../../../core/sprache/text.pipe';
import { InfoTitel } from '../../../../shared/info-knopf/info-titel';
import { anzahlText } from '../../../../shared/format/anzahl';
import { geldText } from '../../../../shared/format/betrag.pipe';
import { HinweisBox } from '../../../../shared/hinweis-box/hinweis-box';
import { geladen, ladefehler } from '../../../../shared/zustaende/ladezustand';
import { IMPORTIEREN, kontoPfad } from '../../finanzen-pfade';
import { danachInfo } from './dubletten-texte';
import { KontostandFrage } from './kontostand-frage';
import {
  Auswahl,
  auswahlAus,
  einzeln,
  entscheidungenAus,
  fuerAlle,
  nichtGefunden,
} from './vorschau-auswahl';
import { VorschauDubletten } from './vorschau-dubletten';
import { VorschauJahre } from './vorschau-jahre';
import { VorschauListe } from './vorschau-liste';
import { VorschauNichtGefunden } from './vorschau-nicht-gefunden';
import { KontoimportService } from '../kontoimport.service';
import {
  auffaellig,
  dateienText,
  ergaenztSatz,
  ergaenztZeilen,
  jahre,
  Umgebung,
  zeitraumText,
} from './vorschau-texte';

/** So lange wartet eine Antwort zum Kontostand auf die nächste, bevor sie ans Backend geht. */
const SPEICHERN_VERZOEGERUNG_MS = 500;

const FEHLER_IMPORT: Nachricht = { schluessel: 'finanzen.import.pruefen.meldung.fehler' };

const anzahl = (n: number) => ({ anzahl: n, zahl: { typ: 'anzahl' as const, wert: n } });

/** „1.210 Buchungen wurden importiert.“, „…, 48 ergänzt.“ oder „48 Buchungen wurden ergänzt.“ */
function importiertTitel(antwort: KontoimportUebernahmeAntwort): Nachricht {
  const ergaenzt = antwort.vervollstaendigteBuchungen;
  if (!ergaenzt) {
    return {
      schluessel: 'finanzen.import.pruefen.meldung.importiert',
      parameter: anzahl(antwort.buchungen),
    };
  }
  if (!antwort.buchungen) {
    return { schluessel: 'finanzen.import.pruefen.meldung.ergaenzt', parameter: anzahl(ergaenzt) };
  }
  return {
    schluessel: 'finanzen.import.pruefen.meldung.importiertErgaenzt',
    parameter: { ...anzahl(antwort.buchungen), ergaenzt: { typ: 'anzahl', wert: ergaenzt } },
  };
}

/** Das Konto des Imports, so weit die Vorschau es braucht. */
export type VorschauKonto = Pick<BankkontoDetailsAntwort, 'id' | 'name' | 'bank' | 'waehrung'>;

/**
 * „Import prüfen“, Schritt 2 von 2 (PR-1 bis PR-13): Überblick, Kontostand-Frage, auffällige Dateien, „Automatisch
 * ergänzt“ und die gelesenen Dateien nach Jahren, alles aus der Vorschau des Backends. Jede Antwort zum Kontostand
 * geht verzögert als Entscheidung ans Backend, die Zahlen kommen aus dessen Antwort. Erst „1.210 Buchungen
 * importieren“ speichert (PR-7), danach das Konto mit Toast. Ohne neue Buchungen, aber mit Angaben für vorhandene
 * ({@code vervollstaendigteBuchungen}, #411), heißt der Knopf „48 Buchungen ergänzen“; ohne beides gibt es keinen.
 * Hat sich das Konto inzwischen geändert (409 {@code VORSCHAU_VERALTET}, PR-12), lädt sie neu und sagt es in einer Info-Box. „Zurück“ führt zu Schritt 1 mit den
 * Dateien (PR-8), „Abbrechen“ meldet {@link abbrechen}; die Rückfrage stellt die Seite des Imports.
 */
@Component({
  selector: 'app-import-vorschau',
  imports: [
    HinweisBox,
    InfoTitel,
    KontostandFrage,
    RouterLink,
    TextPipe,
    VorschauDubletten,
    VorschauJahre,
    VorschauListe,
    VorschauNichtGefunden,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './import-vorschau.html',
  styleUrl: './import-vorschau.scss',
})
export class ImportVorschau {
  private readonly kontoimporte = inject(KontoimportService);
  private readonly router = inject(Router);
  private readonly sprache = inject(SpracheZustand);
  private readonly format = inject(FormatZustand).aktuell;
  private readonly benachrichtigungen = inject(Benachrichtigungen);
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  readonly id = input.required<string>();
  readonly konto = input.required<VorschauKonto>();
  /** Begann der Import in der Finanzübersicht, kennt Schritt 1 nach „Zurück“ kein Herkunftskonto. */
  readonly ausUebersicht = input(false);

  /** „Abbrechen“: Die Seite fragt nach und verwirft. */
  readonly abbrechen = output<void>();
  /** Der Import ist nicht mehr in {@code PRUEFEN} oder fort; die Seite lädt ihn neu und folgt seinem Zustand. */
  readonly veraendert = output<void>();
  /** Die Vorschau steht da; bis 900 px trägt sie dann ihre eigene Leiste. */
  readonly bereit = output<boolean>();

  private readonly frage = viewChild(KontostandFrage);

  private readonly ladung = rxResource({
    params: () => this.id(),
    stream: ({ params }) => this.kontoimporte.vorschau(params),
  });
  protected readonly vorschau = geladen(this.ladung);
  protected readonly ladefehler = ladefehler(this.ladung);

  /** Nach 409 {@code VORSCHAU_VERALTET}, bis zur nächsten Änderung oder zum nächsten Versuch. */
  protected readonly veraltet = signal(false);
  protected readonly sendet = signal(false);
  /**
   * Eine Auswahl bei Dubletten oder nicht gefundenen Buchungen ist noch nicht beim Backend: Bis seine Antwort mit den
   * neuen Zahlen da ist, lässt sich nicht importieren, damit niemand eine alte Zahl bestätigt. Die Antwort zum
   * Kontostand ändert die Zahl im Knopf nicht und geht beim Importieren mit.
   */
  protected readonly ausstehend = signal(false);

  /** Die Auswahl bei Dubletten und nicht gefundenen Buchungen; gilt sofort, mit jeder Vorschau wieder deren. */
  protected readonly auswahl = linkedSignal<KontoimportVorschauAntwort | null, Auswahl>({
    source: this.vorschau,
    computation: (v) => (v ? auswahlAus(v) : { dateien: new Map(), nichtGefunden: new Map() }),
  });

  private readonly umgebung = computed<Umgebung>(() => ({
    text: (s, p) => this.sprache.text(s, p),
    format: this.format(),
    sprache: this.sprache.aktuell(),
    waehrung: this.konto().waehrung,
    bank: this.konto().bank.name,
  }));

  /** Was die Seite aus der geladenen Vorschau zeigt; {@code null}, solange sie lädt. */
  protected readonly ansicht = computed(() => {
    const v = this.vorschau();
    return v ? this.ansichtAus(v, this.umgebung()) : null;
  });

  private ansichtAus(v: KontoimportVorschauAntwort, u: Umgebung) {
    // Keine Datei ließ sich lesen (PR-13): kein Überblick, kein Import, nur „Zurück“.
    const lesbar = v.dateienGelesen > 0;
    const zahl = (n: number) => ({ anzahl: n, zahl: anzahlText(n, u.format) });
    const neu = v.neueBuchungen > 0;
    const ergaenzt = v.vervollstaendigteBuchungen;
    return {
      v,
      lesbar,
      mitImport: lesbar && (neu || ergaenzt > 0),
      // Nur Angaben an vorhandenen Buchungen: Statt „Keine neuen Buchungen“ erklärt eine Box, was geschieht.
      nurErgaenzen: lesbar && !neu && ergaenzt > 0,
      dateien: dateienText(v, u),
      kennzahlen: {
        neu: anzahlText(v.neueBuchungen, u.format),
        vorhanden: anzahlText(v.schonVorhanden, u.format),
        vorhandenInfo: v.schonVorhanden
          ? [
              u.text('finanzen.import.pruefen.kennzahl.vorhandenInfo'),
              ...(ergaenzt
                ? [u.text('finanzen.import.pruefen.kennzahl.vorhandenErgaenzt', zahl(ergaenzt))]
                : []),
            ]
          : [],
        zeitraum: zeitraumText(v, u),
        danach: v.kontostandDanach ? geldText(v.kontostandDanach, u.waehrung, u.format) : null,
        danachInfo: danachInfo(v, u),
      },
      auffaellig: auffaellig(v, u),
      ergaenzt: ergaenztZeilen(v, u),
      ergaenztSatz: u.text(ergaenztSatz(v)),
      jahre: jahre(v, u),
      importText: neu
        ? u.text('finanzen.import.pruefen.importieren', zahl(v.neueBuchungen))
        : u.text('finanzen.import.pruefen.ergaenzen', zahl(ergaenzt)),
      kurzText: u.text(
        neu ? 'finanzen.import.pruefen.importierenKurz' : 'finanzen.import.pruefen.ergaenzenKurz',
      ),
      sendetText: u.text(
        neu ? 'finanzen.import.pruefen.wirdImportiert' : 'finanzen.import.pruefen.wirdErgaenzt',
      ),
      umgebung: u,
    };
  }

  /** Schritt 1 mit den Dateien dieses Imports (PR-8); das Herkunftskonto nur, wenn er dort begann. */
  protected readonly zurueck = computed(() =>
    this.router.createUrlTree([IMPORTIEREN], {
      queryParams: {
        import: this.id(),
        ...(this.ausUebersicht() ? {} : { konto: this.konto().id }),
      },
    }),
  );

  private timer: ReturnType<typeof setTimeout> | undefined;
  private speichern: Subscription | undefined;
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    effect(() => {
      const bereit = !!this.vorschau() && !this.ladefehler();
      untracked(() => this.bereit.emit(bereit));
    });
    // In einem anderen Tab übernommen, verworfen oder geändert: Die Seite folgt dem Zustand des Imports.
    effect(() => {
      const code = problemCode(this.ladung.error());
      if (code === 'IMPORT_NICHT_AENDERBAR' || code === 'NICHT_GEFUNDEN') {
        untracked(() => this.veraendert.emit());
      }
    });
    // Wer die Seite verlässt, bevor die Verzögerung um ist, verliert die letzte Antwort nicht.
    this.destroyRef.onDestroy(() => {
      if (this.timer !== undefined) {
        clearTimeout(this.timer);
        const v = this.vorschau();
        const e = v && this.entscheidungen(v);
        if (e) {
          this.kontoimporte
            .entscheidungenSpeichern(this.id(), e)
            .subscribe({ error: () => undefined });
        }
      }
    });
  }

  protected laden(): void {
    this.ladung.reload();
  }

  /** Eine Antwort zum Kontostand hat sich geändert: verzögert senden, die neuen Zahlen kommen aus der Antwort. */
  protected geaendert(): void {
    this.veraltet.set(false);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = undefined;
      this.senden();
    }, SPEICHERN_VERZOEGERUNG_MS);
  }

  protected dublettenFuerAlle(e: { datei: DublettendateiAntwort; auswahl: Dateiauswahl }): void {
    this.waehlen(fuerAlle(this.auswahl(), e.datei.id, e.auswahl));
  }

  protected dubletteEinzeln(e: {
    datei: DublettendateiAntwort;
    position: number;
    auswahl: Dublettenauswahl;
  }): void {
    this.waehlen(einzeln(this.auswahl(), e.datei, e.position, e.auswahl));
  }

  protected nichtGefundenGewaehlt(e: { id: string; auswahl: NichtGefundenAuswahl }): void {
    this.waehlen(nichtGefunden(this.auswahl(), e.id, e.auswahl));
  }

  /** Eine Auswahl gilt sofort in der Seite und geht gleich mit allen übrigen Entscheidungen ans Backend. */
  private waehlen(auswahl: Auswahl): void {
    this.veraltet.set(false);
    this.ausstehend.set(true);
    this.auswahl.set(auswahl);
    clearTimeout(this.timer);
    this.timer = undefined;
    this.senden();
  }

  private senden(): void {
    const v = this.vorschau();
    const e = v && this.entscheidungen(v);
    if (!e) {
      this.ausstehend.set(false);
      return;
    }
    this.speichern?.unsubscribe();
    this.speichern = this.kontoimporte.entscheidungenSpeichern(this.id(), e).subscribe({
      next: (vorschau) => {
        this.ausstehend.set(false);
        this.ladung.set(vorschau);
      },
      error: (error: unknown) => {
        // Nach dem Verlassen läuft die Anfrage weiter, damit die Wahl nicht verloren geht; ein Fehler meldet sich
        // dann aber nicht mehr auf einer anderen Seite, und an eine zerstörte Komponente geht nichts mehr hinaus.
        if (this.destroyRef.destroyed) {
          return;
        }
        this.ausstehend.set(false);
        // Gilt wieder, was das Backend gespeichert hat.
        this.auswahl.set(auswahlAus(v));
        const code = problemCode(error);
        if (code === 'IMPORT_NICHT_AENDERBAR' || code === 'NICHT_GEFUNDEN') {
          this.veraendert.emit();
        } else if (code !== 'VALIDIERUNG' || !this.frage()?.antwort(error)) {
          fehlerMelden(
            this.benachrichtigungen,
            { schluessel: 'finanzen.import.pruefen.meldung.speichernFehler' },
            error,
          );
        }
      },
    });
  }

  /**
   * Alle Entscheidungen, wie das Backend sie erwartet: die zum Kontostand aus der Karte, die zu Dubletten und nicht
   * gefundenen Buchungen aus {@link auswahl}. {@code null}, solange sich der Betrag nicht lesen lässt.
   */
  private entscheidungen(v: KontoimportVorschauAntwort): KontoimportEntscheidungen | null {
    // Mit Frage zum Kontostand steht ihre Karte immer da.
    const kontostand = v.kontostand
      ? this.frage()?.entscheidung()
      : { kontostandAntwort: null, kontostandBetrag: null };
    if (!kontostand) {
      return null;
    }
    return { ...kontostand, ...entscheidungenAus(this.auswahl()) };
  }

  /**
   * „1.210 Buchungen importieren“ oder „48 Buchungen ergänzen“: Die Anfrage trägt alle Entscheidungen, eine wartende
   * Speicherung entfällt.
   */
  protected importieren(): void {
    const v = this.vorschau();
    if (
      !v ||
      this.sendet() ||
      this.ausstehend() ||
      (v.kontostand && this.frage()?.absenden() === false)
    ) {
      return;
    }
    const e = this.entscheidungen(v);
    if (!e) {
      return;
    }
    clearTimeout(this.timer);
    this.timer = undefined;
    this.speichern?.unsubscribe();
    this.veraltet.set(false);
    this.sendet.set(true);
    this.kontoimporte.uebernehmen(this.id(), { buchungsstand: v.buchungsstand, ...e }).subscribe({
      next: (antwort) => this.importiert(antwort),
      error: (error: unknown) => {
        this.sendet.set(false);
        this.importFehler(error);
      },
    });
  }

  /**
   * Der Toast nennt neue und ergänzte Buchungen. Hat der Import nur ergänzt, gibt es ihn danach nicht mehr
   * ({@code id} ist {@code null}); die SPA geht wie immer zum Konto.
   */
  private importiert(antwort: KontoimportUebernahmeAntwort): void {
    this.benachrichtigungen.melden({
      art: 'erfolg',
      titel: importiertTitel(antwort),
      ...(antwort.ausgelassen
        ? {
            text: {
              schluessel: 'finanzen.import.pruefen.meldung.ausgelassen',
              parameter: anzahl(antwort.ausgelassen),
            },
          }
        : {}),
      dauerhaft: true,
    });
    void this.router.navigate(kontoPfad(antwort.bankkontoId), { replaceUrl: true });
  }

  private importFehler(error: unknown): void {
    switch (problemCode(error)) {
      case 'VORSCHAU_VERALTET':
        // Erst die neue Vorschau, gespeichert ist nichts (PR-12); die Box sagt, warum die Zahlen anders sind.
        this.veraltet.set(true);
        this.ladung.reload();
        setTimeout(() => this.element.querySelector<HTMLElement>('[data-veraltet]')?.focus());
        return;
      case 'KEINE_NEUEN_BUCHUNGEN':
        this.benachrichtigungen.melden({
          art: 'info',
          titel: { schluessel: 'finanzen.import.pruefen.meldung.keineNeuen' },
        });
        this.ladung.reload();
        return;
      case 'IMPORT_NICHT_AENDERBAR':
      case 'NICHT_GEFUNDEN':
        this.veraendert.emit();
        return;
      case 'VALIDIERUNG':
        if (this.frage()?.antwort(error)) {
          return;
        }
        break;
    }
    if (fehlerSchluessel(error) === 'gemeinsam.fehler.erneut.nichtErreichbar') {
      this.benachrichtigungen.melden({
        art: 'fehler',
        titel: FEHLER_IMPORT,
        text: { schluessel: 'finanzen.import.pruefen.meldung.nichtErreichbar' },
        dauerhaft: true,
      });
    } else {
      fehlerMelden(this.benachrichtigungen, FEHLER_IMPORT, error);
    }
  }
}
