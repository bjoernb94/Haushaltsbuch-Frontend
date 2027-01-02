import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { TextPipe } from '../../../core/sprache/text.pipe';
import {
  Auswahlkategorie,
  Kategorieauswahl,
} from '../../../shared/kategorieauswahl/kategorieauswahl';

/**
 * Kategoriefilter der Kontoseite mit „Auswählen“ daneben (AN-15, AN-16), zwischen Suche und Monatswahl. Eigene
 * Komponente, damit ihre Stile nicht ins Budget der Seite fallen. „Auswählen“ nur, wenn man das Konto bearbeiten darf.
 */
@Component({
  selector: 'app-konto-filter',
  imports: [Kategorieauswahl, TextPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './konto-filter.html',
  styleUrl: './konto-filter.scss',
})
export class KontoFilter {
  readonly kategorien = input.required<readonly Auswahlkategorie[]>();
  /** {@code ?kategorie=}: {@code OHNE}, eine ID oder leer für alle. */
  readonly wert = input.required<string>();
  readonly bearbeitbar = input.required<boolean>();
  /** „Auswählen“ gesperrt: nichts zu wählen oder die Auswahl läuft schon. */
  readonly auswaehlenGesperrt = input(false);

  readonly gewaehlt = output<string>();
  readonly auswaehlen = output();
}
