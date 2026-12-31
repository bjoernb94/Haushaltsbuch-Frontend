import { Directive, input, output } from '@angular/core';

/** In welche Richtung geblättert wird: {@code vor} zum nächsten, {@code zurueck} zum vorigen Monat. */
export type Blaetterrichtung = 'vor' | 'zurueck';

/** So weit muss ein Wischen waagerecht gehen, damit es blättert. */
export const WISCHEN_MINDESTENS = 60;
/** So viel weiter waagerecht als senkrecht; schräger bleibt es Scrollen. */
export const WISCHEN_VERHAELTNIS = 1.5;
/** Nur bis zu dieser Breite; darüber blättert man mit den Pfeilen. */
const SCHMAL = '(max-width: 900px)';

/**
 * Wischen über die Buchungen blättert den Monat (KO-2), nur bis 900 px und nur mit dem Finger: nach links der nächste,
 * nach rechts der vorige Monat. Es zählt, wenn es waagerecht mindestens {@link WISCHEN_MINDESTENS} weit geht und
 * {@link WISCHEN_VERHAELTNIS}-mal so weit wie senkrecht. {@code touch-action: pan-y pinch-zoom} lässt Scrollen und
 * Zoomen beim Browser; übernimmt er die Geste, kommt {@code pointercancel} und sie zählt nicht. Eine
 * Ergänzung: Die Pfeile der Monatswahl erreichen dasselbe. Ob es in der Richtung weitergeht, entscheidet die Seite.
 */
@Directive({
  selector: '[appKontoWischen]',
  host: {
    // Senkrecht scrollt und zoomt weiter der Browser, waagerecht gehört die Geste der Seite.
    '[style.touch-action]': "appKontoWischen() ? 'pan-y pinch-zoom' : null",
    '(pointerdown)': 'beruehrt($event)',
    '(pointerup)': 'losgelassen($event)',
    '(pointercancel)': 'abgebrochen()',
  },
})
export class KontoWischen {
  /** Während einer Suche gibt es keine Monate zum Blättern. */
  readonly appKontoWischen = input(true);
  readonly gewischt = output<Blaetterrichtung>();

  private start: { id: number; x: number; y: number } | null = null;

  protected beruehrt(event: PointerEvent): void {
    // Ein zweiter Finger (Zoomen) beendet die Geste.
    this.start =
      event.pointerType === 'touch' && event.isPrimary
        ? { id: event.pointerId, x: event.clientX, y: event.clientY }
        : null;
  }

  protected losgelassen(event: PointerEvent): void {
    const start = this.start;
    this.start = null;
    if (!start || start.id !== event.pointerId || !this.appKontoWischen() || !schmal()) {
      return;
    }
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) >= WISCHEN_MINDESTENS && Math.abs(dx) >= Math.abs(dy) * WISCHEN_VERHAELTNIS) {
      this.gewischt.emit(dx < 0 ? 'vor' : 'zurueck');
    }
  }

  protected abgebrochen(): void {
    this.start = null;
  }
}

function schmal(): boolean {
  return typeof matchMedia === 'function' && matchMedia(SCHMAL).matches;
}
