import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { FehlerId } from '../fehler-id/fehler-id';

/** Die vier Zustände des Design Systems. */
export type HinweisArt = 'fehler' | 'warnung' | 'info' | 'erfolg';

/**
 * Meldung im Inhalt in den vier Zuständen des Design Systems: Fehler (rot) und Warnung (gelb, zeitkritisch) mit
 * {@code role="alert"}, Info (blau, z. B. „inzwischen an anderer Stelle geändert“) und Erfolg (grün, z. B.
 * „gespeichert“) mit {@code role="status"}. Statt {@code text} darf der Inhalt stehen, z. B. mit einem Link zum
 * Support. Mit {@code aktionText} steht ein Knopf daneben (z. B. „Erneut versuchen“), der {@code aktion} meldet. Mit
 * {@code fehlerId} steht bei einem unerwarteten Ladefehler die Fehler-ID unter dem Satz.
 */
@Component({
  selector: 'app-hinweis-box',
  imports: [FehlerId],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './hinweis-box.html',
  styleUrl: './hinweis-box.scss',
})
export class HinweisBox {
  readonly text = input<string>();
  readonly art = input<HinweisArt>('fehler');
  readonly aktionText = input<string>();
  /** Fehler-ID eines unerwarteten Ladefehlers ({@code ladefehler()}), sonst nichts. */
  readonly fehlerId = input<string | null>();
  readonly aktion = output<void>();

  protected rolle(): 'alert' | 'status' {
    const art = this.art();
    return art === 'fehler' || art === 'warnung' ? 'alert' : 'status';
  }
}
