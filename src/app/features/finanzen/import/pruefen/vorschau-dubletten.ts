import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import {
  Dateiauswahl,
  Dublettenauswahl,
  DublettendateiAntwort,
  KontoimportVorschauAntwort,
} from '../../../../core/api/api';
import { TextPipe } from '../../../../core/sprache/text.pipe';
import { DublettenDatei } from './dubletten-datei';
import { dublettenTitel } from './dubletten-texte';
import { Auswahl, DateiWahl } from './vorschau-auswahl';
import { Umgebung } from './vorschau-texte';

/** „Dubletten“ (PR-3, PR-4, PR-11): je Datei mit Dubletten eine Gruppe, in der Reihenfolge des Hochladens. */
@Component({
  selector: 'app-vorschau-dubletten',
  imports: [DublettenDatei, TextPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './vorschau-dubletten.html',
  styleUrl: './vorschau-dubletten.scss',
})
export class VorschauDubletten {
  readonly importId = input.required<string>();
  readonly vorschau = input.required<KontoimportVorschauAntwort>();
  readonly auswahl = input.required<Auswahl>();
  readonly umgebung = input.required<Umgebung>();

  readonly fuerAlle = output<{ datei: DublettendateiAntwort; auswahl: Dateiauswahl }>();
  readonly einzeln = output<{
    datei: DublettendateiAntwort;
    position: number;
    auswahl: Dublettenauswahl;
  }>();

  protected readonly titel = computed(() => dublettenTitel(this.vorschau(), this.umgebung()));

  protected wahl(d: DublettendateiAntwort): DateiWahl {
    return this.auswahl().dateien.get(d.id) ?? { auswahl: d.auswahl, einzeln: new Map() };
  }
}
