import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core';
import { TextPipe } from '../../../../core/sprache/text.pipe';
import { Jahr } from './vorschau-texte';

/**
 * „Gelesene Dateien“ der Vorschau (PR-6): je Jahr aufklappbar mit Dateien und Buchungen, ausgelassene Dateien mit
 * kurzem Grund. Nur ein einziges Jahr ist von selbst offen.
 */
@Component({
  selector: 'app-vorschau-jahre',
  imports: [TextPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './vorschau-jahre.html',
  styleUrl: './vorschau-jahre.scss',
})
export class VorschauJahre {
  readonly jahre = input.required<Jahr[]>();

  /** Vom Nutzer auf- oder zugeklappte Jahre. */
  private readonly umgeschaltet = signal<ReadonlyMap<string, boolean>>(new Map());

  protected offen(id: string): boolean {
    return this.umgeschaltet().get(id) ?? this.jahre().length === 1;
  }

  protected umschalten(id: string): void {
    const offen = !this.offen(id);
    this.umgeschaltet.update((alt) => new Map(alt).set(id, offen));
  }
}
