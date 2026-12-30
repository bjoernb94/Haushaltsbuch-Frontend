import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  DOCUMENT,
  inject,
  input,
  signal,
} from '@angular/core';
import { TextPipe } from '../../core/sprache/text.pipe';

/** So lange steht „Kopiert“ nach dem Kopieren (wie im Canvas). */
const KOPIERT_MS = 2000;

/**
 * Fehler-ID eines unerwarteten Fehlers (Trace-ID des Backends, {@code fehlerId()}) unter dem Text einer Meldung, damit
 * der Nutzer sie dem Betreiber nennen kann: „Fehler-ID“ mit „Kopieren“, darunter die ID ganz und mit einem Klick
 * markierbar. Ohne Zwischenablage im Browser (nur über HTTPS und auf localhost) fehlt der Knopf. {@code ton}: im Toast
 * und Meldungscenter gedämpft mit grünem Knopf, in der Hinweis-Box in deren Textfarbe (Design System, Fehler-ID).
 */
@Component({
  selector: 'app-fehler-id',
  imports: [TextPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './fehler-id.html',
  styleUrl: './fehler-id.scss',
  host: { '[class.in-box]': "ton() === 'box'" },
})
export class FehlerId {
  readonly id = input.required<string>();
  readonly ton = input<'toast' | 'box'>('toast');

  protected readonly vorne = computed(() => this.id().slice(0, this.id().length / 2));
  protected readonly hinten = computed(() => this.id().slice(this.id().length / 2));

  protected readonly kopiert = signal(false);
  private readonly zwischenablage = inject(DOCUMENT).defaultView?.navigator.clipboard;
  protected readonly kannKopieren = !!this.zwischenablage;
  private uhr: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.uhr));
  }

  protected async kopieren(): Promise<void> {
    try {
      await this.zwischenablage?.writeText(this.id());
    } catch {
      // Verweigert (z. B. ohne Fokus im Fenster): Die ID bleibt zum Markieren stehen.
      return;
    }
    this.kopiert.set(true);
    clearTimeout(this.uhr);
    this.uhr = setTimeout(() => this.kopiert.set(false), KOPIERT_MS);
  }
}
