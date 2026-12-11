import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * Hülle einer Auswahl (`<select>`) wie der Baustein „Feld“ im Design System: Der Pfeil des Browsers sitzt je Browser
 * dicht am Rand, darum zeichnet sie das Symbol „aufklappen“ rechts im Feld, 16 px vom Rand wie die Einheit. Das
 * `<select>` kommt als Inhalt; Innenabstand und `appearance: none` setzt das Mixin `auswahl` in `_formular.scss`.
 */
@Component({
  selector: 'app-auswahl',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<ng-content />
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d="M6 9l6 6 6-6" />
    </svg>`,
  styleUrl: './auswahl.scss',
})
export class Auswahl {}
