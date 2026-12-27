import { booleanAttribute, ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Zeile } from './vorschau-texte';

/**
 * Eine Karte der Vorschau mit Zeilen (Baustein Karte „liste“): auffällige Dateien mit Warnzeichen ({@link warnung})
 * oder „Automatisch ergänzt“ mit Betrag rechts.
 */
@Component({
  selector: 'app-vorschau-liste',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './vorschau-liste.html',
  styleUrl: './vorschau-liste.scss',
})
export class VorschauListe {
  readonly titel = input.required<string>();
  /** Satz unter dem Titel. */
  readonly satz = input<string | null>(null);
  readonly zeilen = input.required<(Zeile & { betrag?: string })[]>();
  readonly warnung = input(false, { transform: booleanAttribute });
}
