import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { FormatZustand } from '../../core/sprache/format-zustand';
import { TextPipe } from '../../core/sprache/text.pipe';
import { anzahlText } from '../format/anzahl';

/**
 * Baustein Auswahlleiste (Mehrfachauswahl, Issue 415): eine Zeile auf Grün, solange eine Mehrfachauswahl läuft. Links
 * „Auswahl beenden“ (auch Esc), die Anzahl als Status und, ab zwei wählbaren Zeilen, „Alle auswählen“ bzw. „Keine
 * auswählen“; rechts genau eine Handlung der Seite als Inhalt. {@code gesamt} zählt die wählbaren Zeilen der Ansicht.
 * Ab 901 px steht sie an der Stelle der Werkzeuge der Liste und klebt beim Scrollen unter der Kopfzeile; die Toasts
 * stehen solange unten ({@code data-toasts-unten}). Bis 900 px liegt sie unten über der Tab-Leiste, dort rechnen die
 * Toasts mit ihr ({@code data-fuss}).
 */
@Component({
  selector: 'app-auswahlleiste',
  imports: [TextPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './auswahlleiste.html',
  styleUrl: './auswahlleiste.scss',
  host: {
    role: 'region',
    '[attr.aria-label]': 'beschriftung()',
    'data-toasts-unten': '',
    'data-fuss': '',
    '(keydown.escape)': 'esc($event)',
  },
})
export class Auswahlleiste {
  private readonly format = inject(FormatZustand).aktuell;

  readonly beschriftung = input.required<string>();
  readonly anzahl = input.required<number>();
  readonly gesamt = input.required<number>();
  /** ID von „Auswahl beenden“, für den Fokus. */
  readonly beendenId = input('auswahl-beenden');

  readonly beenden = output();
  /** „Alle auswählen“, bzw. „Keine auswählen“, wenn schon alle gewählt sind. */
  readonly alle = output<boolean>();

  private readonly beendenKnopf = viewChild.required<ElementRef<HTMLButtonElement>>('beendenKnopf');

  protected readonly anzahlText = computed(() => anzahlText(this.anzahl(), this.format()));
  protected readonly alleGewaehlt = computed(
    () => this.gesamt() > 0 && this.anzahl() >= this.gesamt(),
  );

  /** Auf „Auswahl beenden“, z. B. nach „Alle zuordnen“. */
  fokus(): void {
    this.beendenKnopf().nativeElement.focus();
  }

  protected esc(event: Event): void {
    if (!event.defaultPrevented) {
      event.preventDefault();
      this.beenden.emit();
    }
  }
}
