import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { TextPipe } from '../../../core/sprache/text.pipe';

/**
 * „Im ganzen Konto sind es 51.“ mit „Alle zuordnen“ unter dem Filter „Ohne Kategorie“ (AN-15). Eigene Komponente,
 * damit ihre Stile nicht ins Budget der Seite fallen.
 */
@Component({
  selector: 'app-konto-offene',
  imports: [TextPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './konto-offene.html',
  styleUrl: './konto-offene.scss',
})
export class KontoOffene {
  readonly text = input.required<string>();
  readonly alleZuordnen = output();
}
