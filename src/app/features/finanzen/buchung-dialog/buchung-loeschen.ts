import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { BuchungLoeschvorschauAntwort, MonatsbuchungAntwort } from '../../../core/api/api';
import { Benachrichtigungen } from '../../../core/benachrichtigungen/benachrichtigungen';
import { fehlerMelden } from '../../../core/fehler/allgemeiner-fehler';
import { problemCode } from '../../../core/fehler/problem';
import { FormatZustand } from '../../../core/sprache/format-zustand';
import { TextFunktion } from '../../../core/sprache/schluessel';
import { SpracheZustand } from '../../../core/sprache/sprache-zustand';
import { TextPipe } from '../../../core/sprache/text.pipe';
import { BestaetigenDialog } from '../../../shared/bestaetigen-dialog/bestaetigen-dialog';
import { BuchungService } from '../buchung.service';
import { buchungLoeschText } from './buchung-texte';

/** Warum das Löschen nicht ging, obwohl das Backend antwortete: veraltet (409) oder die Buchung ist fort (404). */
export type LoeschenVeraltet = 'konflikt' | 'weg';

/**
 * „Buchung löschen“ (BU-3): erst die Beträge vom Backend ({@code loeschvorschau}), dann die Rückfrage mit dem
 * Kontostand vorher und nachher, dann das Löschen. Im Dialog „Buchung bearbeiten“ und breit im Menü an der Zeile der
 * Kontoseite; Löschen steht am Objekt selbst, das Menü ist die Abkürzung (docs/oberflaeche.md). Die Toasts kommen
 * von hier; neu laden lässt, wer ihn nutzt, nach {@link geloescht} bzw. {@link veraltet}. Ein Fehler beim Löschen
 * lässt die Rückfrage stehen.
 */
@Component({
  selector: 'app-buchung-loeschen',
  imports: [BestaetigenDialog, TextPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-bestaetigen-dialog
      [offen]="!!vorschau()"
      [titel]="titel()"
      [text]="text()"
      [neinText]="'aktion.abbrechen' | text"
      [jaText]="'finanzen.buchung.loeschen' | text"
      [sendetText]="'aktion.wirdGeloescht' | text"
      [sendet]="loescht()"
      (antwort)="antwort($event)"
    />
  `,
})
export class BuchungLoeschen {
  private readonly buchungen = inject(BuchungService);
  private readonly benachrichtigungen = inject(Benachrichtigungen);
  private readonly format = inject(FormatZustand).aktuell;
  private readonly sprache = inject(SpracheZustand);
  private readonly destroyRef = inject(DestroyRef);
  readonly kontoId = input.required<string>();

  /** Gelöscht, der Toast ist schon da. */
  readonly geloescht = output<MonatsbuchungAntwort>();
  /** 409 oder 404, der Info-Toast ist schon da. */
  readonly veraltet = output<LoeschenVeraltet>();

  private readonly buchung = signal<MonatsbuchungAntwort | null>(null);
  readonly vorschauLaedt = signal(false);
  readonly loescht = signal(false);
  protected readonly vorschau = signal<BuchungLoeschvorschauAntwort | null>(null);

  private readonly textFunktion: TextFunktion = (schluessel, platzhalter) =>
    this.sprache.text(schluessel, platzhalter);
  protected readonly titel = computed(() =>
    this.sprache.text('finanzen.buchung.loeschenFrage', { name: this.buchung()?.name ?? '' }),
  );
  protected readonly text = computed(() => {
    const vorschau = this.vorschau();
    return vorschau ? buchungLoeschText(vorschau, this.format(), this.textFunktion) : '';
  });

  /** Holt die Vorschau und stellt dann die Rückfrage; solange etwas läuft, geschieht nichts. */
  fragen(buchung: MonatsbuchungAntwort): void {
    if (!buchung.id || this.vorschauLaedt() || this.loescht()) {
      return;
    }
    this.buchung.set(buchung);
    this.vorschauLaedt.set(true);
    this.buchungen
      .loeschvorschau(this.kontoId(), buchung.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (vorschau) => {
          this.vorschauLaedt.set(false);
          this.vorschau.set(vorschau);
        },
        error: (error: unknown) => {
          this.vorschauLaedt.set(false);
          this.fehler(buchung, error);
        },
      });
  }

  /** „Ja“ löscht; „nein“ kommt auch beim Schließen nach der Antwort und ändert dann nichts. */
  protected antwort(ja: boolean): void {
    const buchung = this.buchung();
    if (!ja || !buchung?.id) {
      if (!this.loescht()) {
        this.vorschau.set(null);
      }
      return;
    }
    // Selbst sperren: Das gerenderte `disabled` gilt erst nach dem nächsten Rendern, ein Doppelklick wäre schneller.
    if (this.loescht()) {
      return;
    }
    this.loescht.set(true);
    this.buchungen
      .loeschen(this.kontoId(), buchung.id, buchung.version ?? 0)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.loescht.set(false);
          this.vorschau.set(null);
          this.benachrichtigungen.melden({
            art: 'erfolg',
            titel: {
              schluessel: 'gemeinsam.meldung.buchung.geloescht',
              parameter: { name: buchung.name ?? '' },
            },
          });
          this.geloescht.emit(buchung);
        },
        error: (error: unknown) => {
          this.loescht.set(false);
          this.fehler(buchung, error);
        },
      });
  }

  /** 409 und 404: Info-Toast, die Rückfrage schließt. Sonst Fehler-Toast, die Rückfrage bleibt. */
  private fehler(buchung: MonatsbuchungAntwort, error: unknown): void {
    const code = problemCode(error);
    if (code === 'KONFLIKT' || code === 'AUS_KONTOAUSZUG' || code === 'NICHT_GEFUNDEN') {
      const weg = code === 'NICHT_GEFUNDEN';
      this.vorschau.set(null);
      this.benachrichtigungen.melden({
        art: 'info',
        titel: {
          schluessel: weg
            ? 'gemeinsam.meldung.buchung.nichtGefunden'
            : 'gemeinsam.meldung.buchung.konfliktLoeschen',
        },
      });
      this.veraltet.emit(weg ? 'weg' : 'konflikt');
      return;
    }
    fehlerMelden(
      this.benachrichtigungen,
      {
        schluessel: 'gemeinsam.meldung.buchung.loeschenFehler',
        parameter: { name: buchung.name ?? '' },
      },
      error,
    );
  }
}
