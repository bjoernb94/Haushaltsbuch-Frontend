import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Waehrung } from '../../../core/api/api';
import { BetragPipe } from '../../../shared/format/betrag.pipe';
import { Kachel } from '../../../shared/kachel/kachel';
import { TextPipe } from '../../../core/sprache/text.pipe';

/** Kachel „Portfolio“ (noch Platzhalter mit Beispielwerten). Zieht in ihr Fachmodul, sobald es das gibt. */
@Component({
  selector: 'app-portfolio-kachel',
  imports: [Kachel, BetragPipe, TextPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './portfolio-kachel.html',
  styleUrl: './portfolio-kachel.scss',
})
export class PortfolioKachel {
  /** Währung des Haushalts, bis sie geladen ist (oder ohne Antwort) Euro; es sind nur Beispielwerte. */
  readonly waehrung = input<Waehrung>('EUR');
}
