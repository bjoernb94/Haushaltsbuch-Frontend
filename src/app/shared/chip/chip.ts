import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Töne eines Chips wie im Design System. */
export type ChipTon = 'warnung' | 'info' | 'erfolg' | 'neutral';

/** Symbol vor dem Text eines Chips (Baustein Chips, Symbol „warnung“). */
export type ChipSymbol = 'warnung';

/**
 * Kurzer Zustand, Text mit höchstens einem Symbol davor, keine Handlung (Baustein Chips im Design System): Warnung
 * für Zeitkritisches (dringende Kündigungsfrist, Preisänderung), Info für gut zu wissen, Erfolg (z. B. „aktuell“)
 * und Neutral (z. B. „Beendet“, „Demnächst verfügbar“) für einen Status. Der Text steht als Inhalt; was dringend
 * ist, sagt er selbst, das Symbol nur zusätzlich (nie die Farbe allein, WCAG 1.4.1).
 */
@Component({
  selector: 'app-chip',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.data-ton]': 'ton()' },
  template: `@if (symbol() === 'warnung') {
      <svg
        width="12"
        height="12"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2.5"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path
          d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"
        ></path>
        <path d="M12 9v4"></path>
        <path d="M12 17h.01"></path>
      </svg>
    }
    <ng-content />`,
  styles: `
    @use 'masse' as *;

    :host {
      display: inline-flex;
      align-items: center;
      gap: $abstand-1;
      box-sizing: border-box;
      padding: $abstand-halb $abstand-2;
      border-radius: $radius-pille;
      font-size: $schrift-klein;
      line-height: 16px; // Zeilenhöhe des Stils „klein“
      font-weight: 700;
      white-space: nowrap;
    }

    svg {
      flex: none;
    }

    :host([data-ton='warnung']) {
      background: var(--app-warnung-grund);
      color: var(--app-warnung-text);
    }

    :host([data-ton='info']) {
      background: var(--app-info-grund);
      color: var(--app-info-text);
    }

    :host([data-ton='erfolg']) {
      background: var(--app-gruen-hell);
      color: var(--app-gruen-dunkel);
    }

    :host([data-ton='neutral']) {
      background: var(--app-grund);
      color: var(--app-text-gedaempft);
    }
  `,
})
export class Chip {
  readonly ton = input.required<ChipTon>();
  readonly symbol = input<ChipSymbol | null>(null);
}
