import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { Waehrung } from '../../../core/api/api';
import { istNegativ, ohneVorzeichen } from '../../../core/dezimal/dezimal';
import { FormatZustand } from '../../../core/sprache/format-zustand';
import { BetragPipe, geldText } from '../../../shared/format/betrag.pipe';
import { Kachel } from '../../../shared/kachel/kachel';

/** Feste Höhe einer Buchungszeile, wie im Design. */
export const ZEILENHOEHE = 45;
/** Neben einer anderen Karte mindestens so viele Buchungen. */
export const MINDESTENS = 3;
/** Allein in der Zeile (Handy, schmales Fenster) fest so viele. */
export const ALLEIN = 5;

/** Beispielwerte, bis das Backend die letzten Buchungen liefert; angezeigt in der Währung des Haushalts. */
const BUCHUNGEN = [
  { text: 'Gehalt', datum: '28.10.', wert: '3450' },
  { text: 'Supermarkt', datum: '27.10.', wert: '-86.4' },
  { text: 'Tanken', datum: '24.10.', wert: '-62.1' },
  { text: 'Drogerie', datum: '22.10.', wert: '-23.85' },
  { text: 'Strom', datum: '20.10.', wert: '-92' },
  { text: 'Restaurant', datum: '18.10.', wert: '-54.3' },
  { text: 'Nebenjob', datum: '15.10.', wert: '400' },
  { text: 'Supermarkt', datum: '11.10.', wert: '-71.25' },
  { text: 'Fitnessstudio', datum: '01.10.', wert: '-34.9' },
  { text: 'Miete', datum: '01.10.', wert: '-980' },
];

/**
 * Kachel „Finanzübersicht“ (noch Platzhalter). Die Buchungen füllen den Platz, den die Nachbarkarte
 * in der Zeile vorgibt, zählen selbst aber nicht zur Höhe: so viele, wie vollständig passen, mindestens
 * {@link MINDESTENS}; allein in der Zeile fest {@link ALLEIN}. Wie viele passen, ist reine Darstellung
 * (ADR 0010).
 */
@Component({
  selector: 'app-finanz-kachel',
  imports: [Kachel, BetragPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './finanz-kachel.html',
  styleUrl: './finanz-kachel.scss',
})
export class FinanzKachel {
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly format = inject(FormatZustand).aktuell;
  private readonly platz = viewChild.required<ElementRef<HTMLElement>>('platz');

  /** Währung des Haushalts, bis sie geladen ist (oder ohne Antwort) Euro; es sind nur Beispielwerte. */
  readonly waehrung = input<Waehrung>('EUR');

  protected readonly allein = signal(true);
  private readonly anzahl = signal(ALLEIN);

  protected readonly buchungen = computed(() =>
    BUCHUNGEN.slice(0, this.anzahl()).map(({ text, datum, wert }) => ({
      text,
      datum,
      plus: !istNegativ(wert),
      betrag:
        (istNegativ(wert) ? '−' : '+') +
        geldText(ohneVorzeichen(wert), this.waehrung(), this.format()),
    })),
  );
  protected readonly mindesthoehe = computed(
    () => (this.allein() ? ALLEIN : MINDESTENS) * ZEILENHOEHE,
  );

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      if (typeof ResizeObserver === 'undefined') {
        return;
      }
      const beobachter = new ResizeObserver(() => this.messen());
      beobachter.observe(this.platz().nativeElement);
      const raster = this.element.nativeElement.parentElement;
      if (raster) {
        beobachter.observe(raster);
      }
      destroyRef.onDestroy(() => beobachter.disconnect());
    });
  }

  private messen(): void {
    const karte = this.element.nativeElement;
    const raster = karte.parentElement;
    // Mehr als drei Viertel des Rasters: keine Karte daneben.
    const allein = !raster || karte.offsetWidth > raster.clientWidth * 0.75;
    // Ungerundet: clientHeight rundet auf und ließe die letzte Zeile um Bruchteile eines Pixels anschneiden.
    const hoehe = this.platz().nativeElement.getBoundingClientRect().height;
    const passen = Math.floor(hoehe / ZEILENHOEHE);
    this.allein.set(allein);
    this.anzahl.set(allein ? ALLEIN : Math.min(BUCHUNGEN.length, Math.max(MINDESTENS, passen)));
  }
}
