import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * Logo der App: Buch und Münze als flache Glyphe in der Textfarbe, wie im Design System („Logos“).
 * Die Größe setzt die umgebende Seite. Die Münze trägt nur einen Rand und kein Währungszeichen, weil
 * Haushalte in jeder Währung geführt werden (ADR 0030). Ein einziger Pfad statt Masken, damit nichts von
 * IDs abhängt.
 */
@Component({
  selector: 'app-logo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<svg viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="currentColor"
      fill-rule="evenodd"
      d="M5.6 2.5V20.5A2.6 2.6 0 0 1 3 17.9V5.1A2.6 2.6 0 0 1 5.6 2.5ZM7 2.5H13.4A2.6 2.6 0 0 1 16 5.1V10.48A6.6 6.6 0 0 0 11.4 20.5H7ZM9.85 6.5H13.15A.85 .85 0 0 1 13.15 8.2H9.85A.85 .85 0 0 1 9.85 6.5ZM9.85 10H11.55A.85 .85 0 0 1 11.55 11.7H9.85A.85 .85 0 0 1 9.85 10ZM17 11.8A5.2 5.2 0 1 1 17 22.2A5.2 5.2 0 1 1 17 11.8ZM17 13A4 4 0 1 1 17 21A4 4 0 1 1 17 13ZM17 14.2A2.8 2.8 0 1 1 17 19.8A2.8 2.8 0 1 1 17 14.2Z"
    ></path>
  </svg>`,
  styles: `
    :host {
      flex: none;
      display: block;
    }

    svg {
      display: block;
      width: 100%;
      height: 100%;
    }
  `,
})
export class Logo {}
