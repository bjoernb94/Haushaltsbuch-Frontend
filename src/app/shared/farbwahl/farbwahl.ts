import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Kategoriefarbe } from '../../core/api/api';
import { KATEGORIEFARBEN, kategoriefarbeToken } from '../../core/kategorien/kategorie-texte';
import { Schluessel } from '../../core/sprache/schluessel';
import { TextPipe } from '../../core/sprache/text.pipe';

/**
 * Baustein Farbwahl: die Farbe einer Kategorie aus den zwölf Tokens {@code --app-kategorie-*}, immer in der Reihenfolge
 * der Palette. Echte Radio-Knöpfe in einem {@code fieldset}: Pfeiltasten wechseln, der Name jeder Farbe ist ihr
 * {@code aria-label} (ab 901 px auch {@code title}), der Name der gewählten steht in der Legende. Gewählt: Ring und
 * Häkchen. {@code grund} „details“ auf {@code --app-details-grund}, dann hat der Ring dessen Abstand.
 */
@Component({
  selector: 'app-farbwahl',
  imports: [TextPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<fieldset [class.details]="grund() === 'details'" [disabled]="gesperrt()">
    <legend>
      {{ 'einstellungen.kategorien.formular.farbe' | text }}
      <span class="name">· {{ farbname(wert()) | text }}</span>
    </legend>
    <div class="reihe">
      @for (farbe of farben; track farbe) {
        <label class="farbe" [title]="farbname(farbe) | text">
          <input
            type="radio"
            [name]="gruppe()"
            [value]="farbe"
            [checked]="farbe === wert()"
            [attr.aria-label]="farbname(farbe) | text"
            (change)="gewaehlt.emit(farbe)"
          />
          <span class="kreis" [style.background]="token(farbe)">
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="3"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M5 12.5l4.5 4.5L19 7.5"></path>
            </svg>
          </span>
        </label>
      }
    </div>
  </fieldset>`,
  styleUrl: './farbwahl.scss',
})
export class Farbwahl {
  readonly wert = input.required<Kategoriefarbe>();
  /** {@code name} der Radio-Knöpfe, eindeutig auf der Seite. */
  readonly gruppe = input.required<string>();
  readonly grund = input<'flaeche' | 'details'>('flaeche');
  readonly gesperrt = input(false);

  readonly gewaehlt = output<Kategoriefarbe>();

  protected readonly farben = KATEGORIEFARBEN;
  protected readonly token = kategoriefarbeToken;
  protected readonly farbname = (farbe: Kategoriefarbe): Schluessel =>
    `gemeinsam.kategoriefarbe.${farbe}`;
}
