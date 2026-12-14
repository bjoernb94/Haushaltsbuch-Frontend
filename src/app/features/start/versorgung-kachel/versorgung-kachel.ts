import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Waehrung } from '../../../core/api/api';
import { BetragPipe } from '../../../shared/format/betrag.pipe';
import { Kachel } from '../../../shared/kachel/kachel';

/**
 * Kachel „Versorgungsverträge“ (noch Platzhalter mit Beispielwerten). Zieht in ihren Fachbereich, sobald es ihn
 * gibt.
 */
@Component({
  selector: 'app-versorgung-kachel',
  imports: [Kachel, BetragPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './versorgung-kachel.html',
  styleUrl: './versorgung-kachel.scss',
})
export class VersorgungKachel {
  /** Währung des Haushalts, bis sie geladen ist (oder ohne Antwort) Euro; es sind nur Beispielwerte. */
  readonly waehrung = input<Waehrung>('EUR');
}
