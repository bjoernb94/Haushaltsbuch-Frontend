import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { KontoimportVorschauAntwort, NichtGefundenAuswahl } from '../../../../core/api/api';
import { TextPipe } from '../../../../core/sprache/text.pipe';
import { nichtGefundenSatz, nichtGefundenTitel, nichtGefundenZeilen } from './dubletten-texte';
import { Auswahl } from './vorschau-auswahl';
import { Umgebung } from './vorschau-texte';

/**
 * „Nicht im Auszug gefunden“ (PR-10): Buchungen von Hand, die in keinem Auszug stehen, je mit „Behalten“
 * (voreingestellt) und „Beim Import löschen“.
 */
@Component({
  selector: 'app-vorschau-nicht-gefunden',
  imports: [TextPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './vorschau-nicht-gefunden.html',
  styleUrl: './vorschau-nicht-gefunden.scss',
})
export class VorschauNichtGefunden {
  readonly vorschau = input.required<KontoimportVorschauAntwort>();
  readonly auswahl = input.required<Auswahl>();
  readonly umgebung = input.required<Umgebung>();

  readonly gewaehlt = output<{ id: string; auswahl: NichtGefundenAuswahl }>();

  protected readonly titel = computed(() => nichtGefundenTitel(this.vorschau(), this.umgebung()));
  protected readonly satz = computed(() => nichtGefundenSatz(this.vorschau(), this.umgebung()));
  protected readonly zeilen = computed(() =>
    nichtGefundenZeilen(this.vorschau(), this.umgebung()).map((z) => ({
      ...z,
      gewaehlt: this.auswahl().nichtGefunden.get(z.id) ?? 'BEHALTEN',
    })),
  );
}
