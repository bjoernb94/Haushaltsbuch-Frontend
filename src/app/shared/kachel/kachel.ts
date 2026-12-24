import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Komponente } from '../../core/api/api';
import { Chip } from '../chip/chip';
import { istVerfuegbar, KOMPONENTE_ICON } from '../../core/komponenten/komponente';
import { TextPipe } from '../../core/sprache/text.pipe';

/**
 * Kachel einer Komponente auf der Startseite. Komponenten ohne Backend erscheinen ausgegraut; ihr
 * Inhalt zeigt Beispielwerte und ist für Screenreader verborgen.
 */
@Component({
  selector: 'app-kachel',
  imports: [TextPipe, Chip],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './kachel.html',
  styleUrl: './kachel.scss',
})
export class Kachel {
  readonly komponente = input.required<Komponente>();
  readonly titel = input.required<string>();
  /**
   * Platzhalter mit Beispielwerten, auch wenn es die Komponente schon gibt (die Finanzübersicht, bis ihre Kachel echte
   * Werte zeigt); ohne Angabe jede noch nicht verfügbare.
   */
  readonly beispiel = input<boolean>();

  protected readonly icon = computed(() => KOMPONENTE_ICON[this.komponente()]);
  protected readonly demnaechst = computed(
    () => this.beispiel() ?? !istVerfuegbar(this.komponente()),
  );
}
