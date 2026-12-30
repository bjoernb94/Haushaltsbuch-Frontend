import { DOCUMENT, Location } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { Benachrichtigungen } from '../../../../core/benachrichtigungen/benachrichtigungen';
import { fehlerMelden } from '../../../../core/fehler/allgemeiner-fehler';
import { problemCode } from '../../../../core/fehler/problem';
import { FormatZustand } from '../../../../core/sprache/format-zustand';
import { SpracheZustand } from '../../../../core/sprache/sprache-zustand';
import { TextPipe } from '../../../../core/sprache/text.pipe';
import { BestaetigenDialog } from '../../../../shared/bestaetigen-dialog/bestaetigen-dialog';
import { anzahlText } from '../../../../shared/format/anzahl';
import { HinweisBox } from '../../../../shared/hinweis-box/hinweis-box';
import { seitenaktionenMelden } from '../../../../shared/seitenaktionen/seitenaktionen';
import { geladen, ladefehler } from '../../../../shared/zustaende/ladezustand';
import { BankkontoService } from '../../bankkonto.service';
import { IMPORTIEREN, ImportHerkunft, kontoPfad } from '../../finanzen-pfade';
import { abfragen, sichtbarkeit } from './import-abfrage';
import { ImportVorschau } from '../pruefen/import-vorschau';
import { KontoimportService } from '../kontoimport.service';

const UEBERSICHT = '/finanzen';

/**
 * Seite eines Imports (LE-1 bis LE-3): Solange gelesen wird, Konto, Balken und „12 von 50 Dateien“, abgefragt mit
 * {@link abfragen}. Danach die Vorschau ({@link ImportVorschau}, „Import prüfen“). {@code FEHLGESCHLAGEN} und die
 * abgelaufene Frist zeigen „Erneut versuchen“; wartet der Import wieder aufs Hochladen (eine Datei eines anderen
 * Kontos, LE-4), geht es zu Schritt 1. „Import abbrechen“ fragt nach, verwirft und führt zur Herkunft
 * ({@link ImportHerkunft}).
 */
@Component({
  selector: 'app-import-vorgang',
  imports: [BestaetigenDialog, HinweisBox, ImportVorschau, TextPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './import-vorgang.html',
  styleUrl: './import-vorgang.scss',
})
export class ImportVorgang {
  private readonly kontoimporte = inject(KontoimportService);
  private readonly bankkonten = inject(BankkontoService);
  private readonly router = inject(Router);
  private readonly sprache = inject(SpracheZustand);
  private readonly formatZustand = inject(FormatZustand);
  private readonly benachrichtigungen = inject(Benachrichtigungen);
  private readonly dokument = inject(DOCUMENT);

  /** ID des Imports (Pfad). */
  readonly id = input.required<string>();

  protected readonly ausUebersicht =
    (inject(Location).getState() as ImportHerkunft | null)?.importAusUebersicht === true;

  /** Nach „Import abbrechen“: keine Abfrage mehr, auch keine, die den gelöschten Import nicht mehr fände. */
  private readonly verworfen = signal(false);

  /** Der Import, abgefragt, solange gelesen wird; „Erneut versuchen“ beginnt von vorn, mit neuer Frist. */
  private readonly ladung = rxResource({
    params: () => (this.verworfen() ? undefined : { id: this.id() }),
    stream: ({ params }) =>
      abfragen(() => this.kontoimporte.abrufen(params.id), sichtbarkeit(this.dokument)),
  });
  private readonly stand = geladen(this.ladung);
  private readonly bankkontoId = computed(() => this.stand()?.import?.bankkontoId);
  /** Das Konto des Imports, für Pfad und Überschrift. */
  private readonly kontoLadung = rxResource({
    params: () => this.bankkontoId(),
    stream: ({ params }) => this.bankkonten.abrufen(params),
  });
  protected readonly konto = geladen(this.kontoLadung);
  private readonly importFehler = ladefehler(this.ladung);
  private readonly kontoFehler = ladefehler(this.kontoLadung);
  protected readonly ladefehler = computed(() => this.importFehler() ?? this.kontoFehler());

  protected readonly ansicht = computed<
    'laedt' | 'liest' | 'dauert' | 'fehlgeschlagen' | 'pruefen'
  >(() => {
    const stand = this.stand();
    if (!stand?.import || !this.konto()) {
      return stand?.dauert ? 'dauert' : 'laedt';
    }
    if (stand.dauert) {
      return 'dauert';
    }
    // HOCHLADEN und UEBERNOMMEN führen gleich weiter (unten); bis dahin lädt die Seite.
    switch (stand.import.zustand) {
      case 'LESEN':
        return 'liest';
      case 'FEHLGESCHLAGEN':
        return 'fehlgeschlagen';
      case 'PRUEFEN':
        return 'pruefen';
      default:
        return 'laedt';
    }
  });

  protected readonly kontoText = computed(() => {
    const konto = this.konto();
    return konto
      ? this.sprache.text('finanzen.import.kontoOption', {
          name: konto.name,
          bank: konto.bank.name,
        })
      : '';
  });

  /** Fortschritt „12 von 50 Dateien“ und der Anteil für den Balken; {@code null} vor dem ersten Abruf. */
  protected readonly fortschritt = computed(() => {
    const i = this.stand()?.import;
    if (!i) {
      return null;
    }
    const { dateienGelesen: gelesen, dateienGesamt: gesamt } = i;
    const format = this.formatZustand.aktuell();
    return {
      gelesen,
      gesamt,
      prozent: gesamt ? Math.round((gelesen / gesamt) * 100) : 0,
      text: this.sprache.text('finanzen.import.lesen.fortschritt', {
        anzahl: gesamt,
        gelesen: anzahlText(gelesen, format),
        gesamt: anzahlText(gesamt, format),
      }),
    };
  });

  /** Pfad und „Import abbrechen“: zur Finanzübersicht, wenn der Import dort begann, sonst zum Konto. */
  private readonly herkunft = computed(() => {
    const konto = this.konto();
    return this.ausUebersicht || !konto
      ? { ziel: [UEBERSICHT], text: this.sprache.text('seite.finanzen') }
      : { ziel: kontoPfad(konto.id), text: konto.name };
  });

  /** Die Vorschau steht da: Schritt 2 von 2, bis 900 px mit ihrer eigenen Leiste. */
  protected readonly vorschauBereit = signal(false);

  protected readonly frage = signal(false);
  protected readonly verwirft = signal(false);
  private sendet = false;

  constructor() {
    seitenaktionenMelden(() => {
      const ansicht = this.ansicht();
      const herkunft = this.herkunft();
      const ziel = this.router.createUrlTree(herkunft.ziel);
      const bereit = ansicht === 'pruefen' && this.vorschauBereit();
      return {
        titel: this.sprache.text(
          ansicht === 'liest' || ansicht === 'dauert'
            ? 'finanzen.import.lesen.titel'
            : ansicht === 'fehlgeschlagen'
              ? 'seite.kontoauszuegeImportieren'
              : ansicht === 'pruefen'
                ? 'finanzen.import.pruefen.titel'
                : 'seite.import',
        ),
        ...(bereit ? { titelZusatz: this.sprache.text('finanzen.import.pruefen.schritt') } : {}),
        pfad: { ziel, label: null, text: herkunft.text },
        zurueck: { ziel, label: null, text: herkunft.text },
        eigeneLeiste: bereit,
      };
    });
    // Wieder in HOCHLADEN (eine Datei eines anderen Kontos, LE-4) zu Schritt 1, übernommen ins Konto.
    effect(() => {
      const i = this.stand()?.import;
      if (i?.zustand === 'HOCHLADEN') {
        untracked(
          () =>
            void this.router.navigate([IMPORTIEREN], {
              queryParams: { konto: i.bankkontoId },
              replaceUrl: true,
            }),
        );
      } else if (i?.zustand === 'UEBERNOMMEN') {
        untracked(() => void this.router.navigate(kontoPfad(i.bankkontoId), { replaceUrl: true }));
      }
    });
    // Den Import gibt es nicht mehr (verworfen, in einem anderen Tab, oder nach 7 Tagen verfallen).
    effect(() => {
      if (problemCode(this.ladung.error()) === 'NICHT_GEFUNDEN') {
        untracked(() => {
          this.benachrichtigungen.melden({
            art: 'info',
            titel: { schluessel: 'finanzen.import.meldung.nichtGefunden' },
          });
          void this.router.navigate(this.herkunft().ziel, { replaceUrl: true });
        });
      }
    });
  }

  /** „Erneut versuchen“ im Ladefehler und nach Ablauf der Frist: fragt wieder ab, mit neuer Frist. */
  protected laden(): void {
    // Erst lesen: Nach reload() ist der Fehler schon weg.
    const kontoFehlt = !!this.kontoFehler();
    if (kontoFehlt) {
      this.kontoLadung.reload();
    }
    if (!kontoFehlt || this.importFehler()) {
      this.ladung.reload();
    }
  }

  /** Die Vorschau meldet, dass der Import nicht mehr zu prüfen ist: neu laden, die Seite folgt seinem Zustand. */
  protected importNeuLaden(): void {
    this.vorschauBereit.set(false);
    this.ladung.reload();
  }

  /** „Erneut versuchen“ nach {@code FEHLGESCHLAGEN}: Gelesene Dateien behalten ihr Ergebnis. */
  protected erneutLesen(): void {
    if (this.sendet) {
      return;
    }
    this.sendet = true;
    this.kontoimporte.lesen(this.id()).subscribe({
      next: () => {
        this.sendet = false;
        this.ladung.reload();
      },
      error: (error: unknown) => {
        this.sendet = false;
        const code = problemCode(error);
        if (code === 'IMPORT_NICHT_AENDERBAR' || code === 'NICHT_GEFUNDEN') {
          this.ladung.reload();
          return;
        }
        fehlerMelden(
          this.benachrichtigungen,
          { schluessel: 'finanzen.import.lesen.fehler' },
          error,
        );
      },
    });
  }

  protected abbrechen(): void {
    this.frage.set(true);
  }

  protected antwort(ja: boolean): void {
    if (!ja) {
      this.frage.set(false);
      return;
    }
    // Selbst sperren: Das `sendet` des Dialogs gilt erst nach dem nächsten Rendern, ein Doppelklick wäre schneller.
    if (this.verwirft()) {
      return;
    }
    this.verwirft.set(true);
    this.kontoimporte.verwerfen(this.id()).subscribe({
      next: () => this.weg(),
      error: (error: unknown) => {
        if (problemCode(error) === 'NICHT_GEFUNDEN') {
          this.weg();
          return;
        }
        this.verwirft.set(false);
        this.frage.set(false);
        fehlerMelden(
          this.benachrichtigungen,
          { schluessel: 'finanzen.import.meldung.verwerfenFehler' },
          error,
        );
      },
    });
  }

  private weg(): void {
    this.verworfen.set(true);
    this.frage.set(false);
    void this.router.navigate(this.herkunft().ziel);
  }
}
