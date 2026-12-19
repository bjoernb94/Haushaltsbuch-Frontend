import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  viewChild,
} from '@angular/core';
import { Sitzung } from '../../core/sitzung/sitzung';
import { SpracheZustand } from '../../core/sprache/sprache-zustand';
import { TextPipe } from '../../core/sprache/text.pipe';

/**
 * „Du wirst gleich abgemeldet“: zwei Minuten vor dem Ablauf wegen Inaktivität, mit Countdown (WCAG 2.2.1). Natives
 * {@code dialog} als {@code alertdialog}; vorgelesen wird nur beim Öffnen, nicht jede Sekunde. Der Fokus liegt auf
 * „Angemeldet bleiben“, Esc wirkt genauso. Schließt, sobald die Sitzung (auch in einem anderen Tab) verlängert ist.
 */
@Component({
  selector: 'app-sitzung-warnung',
  imports: [TextPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './sitzung-warnung.html',
  styleUrl: './sitzung-warnung.scss',
})
export class SitzungWarnung {
  protected readonly sitzung = inject(Sitzung);
  private readonly sprache = inject(SpracheZustand);
  private readonly injector = inject(Injector);

  protected readonly offen = computed(() => this.sitzung.zustand() === 'warnung');

  protected readonly restText = computed(() => {
    const sekunden = this.sitzung.restSekunden();
    const zeit = `${Math.floor(sekunden / 60)}:${String(sekunden % 60).padStart(2, '0')}`;
    return this.sprache.text('sitzung.warnung.rest', { zeit });
  });

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly bleibenKnopf = viewChild<ElementRef<HTMLButtonElement>>('bleiben');

  constructor() {
    effect(() => {
      const dialog = this.dialog().nativeElement;
      if (this.offen()) {
        if (!dialog.open) {
          dialog.showModal();
          // Der Inhalt steht erst nach dem nächsten Rendern im Dialog.
          afterNextRender(() => this.bleibenKnopf()?.nativeElement.focus(), {
            injector: this.injector,
          });
        }
      } else if (dialog.open) {
        dialog.close();
      }
    });
  }

  /** Esc: angemeldet bleiben, nicht nur schließen. */
  protected esc(event: Event): void {
    event.preventDefault();
    this.sitzung.bleiben();
  }

  protected abmelden(): void {
    void this.sitzung.abmelden();
  }
}
