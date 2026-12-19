import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Instanzangaben } from '../../../core/instanz/instanz.service';

/** Englische Übersetzung von `DatenschutzTextDe`, Abschnitt für Abschnitt gleich. */
@Component({
  selector: 'app-datenschutz-text-en',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './datenschutz-text-en.html',
  styleUrl: '../datenschutz-seite.scss',
})
export class DatenschutzTextEn {
  readonly angaben = input.required<Instanzangaben>();

  protected readonly tage = computed(() => {
    const anzahl = this.angaben().logAufbewahrungTage;
    return anzahl === 1 ? 'one day' : `${anzahl} days`;
  });
}
