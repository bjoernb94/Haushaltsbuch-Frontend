import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { TextPipe } from '../../../core/sprache/text.pipe';
import type { KategorieAnzeige, KategorieGruppe } from './kategorie-felder';

/**
 * „Verwenden für“ mit den Schaltern Buchungen und Verträge, nur mit beiden Komponenten. Eine Verwendung, die noch
 * gebraucht wird, ist gesperrt (KT-5): nur {@code aria-disabled}, damit der Grund darunter erreichbar bleibt.
 */
@Component({
  selector: 'app-kategorie-verwendung',
  imports: [ReactiveFormsModule, TextPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './kategorie-verwendung.html',
  styleUrl: './kategorie-verwendung.scss',
})
export class KategorieVerwendung {
  readonly formular = input.required<KategorieGruppe>();
  readonly anzeige = input.required<KategorieAnzeige>();
  readonly fehler = input<string | null>(null);

  /** Gesperrte Schalter schalten nicht. */
  protected schalterKlick(event: Event, gesperrt: boolean): void {
    if (gesperrt) {
      event.preventDefault();
    }
  }
}
