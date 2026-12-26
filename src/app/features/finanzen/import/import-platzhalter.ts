import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { SpracheZustand } from '../../../core/sprache/sprache-zustand';
import { TextPipe } from '../../../core/sprache/text.pipe';
import { HinweisBox } from '../../../shared/hinweis-box/hinweis-box';
import { seitenaktionenMelden } from '../../../shared/seitenaktionen/seitenaktionen';

/**
 * Ziel nach „Weiter zur Vorschau“ und der Hinweise auf einen offenen Import, bis #353 Fortschritt und Vorschau bringt:
 * nur der Satz, dass gelesen wird, und der Weg zurück zur Finanzübersicht.
 */
@Component({
  selector: 'app-import-platzhalter',
  imports: [HinweisBox, TextPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<h1 class="nur-mobil">{{ 'seite.import' | text }}</h1>
    <app-hinweis-box art="info" [text]="'finanzen.import.platzhalter' | text" />`,
  styleUrl: './import-platzhalter.scss',
})
export class ImportPlatzhalter {
  constructor() {
    const sprache = inject(SpracheZustand);
    seitenaktionenMelden(() => ({
      titel: sprache.text('seite.import'),
      pfad: { ziel: '/finanzen', label: null, text: sprache.text('seite.finanzen') },
      zurueck: { ziel: '/finanzen', label: null, text: sprache.text('seite.finanzen') },
    }));
  }
}
