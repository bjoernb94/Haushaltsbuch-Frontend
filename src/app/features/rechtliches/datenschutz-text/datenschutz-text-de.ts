import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Instanzangaben } from '../../../core/instanz/instanz.service';

/** Deutscher Text der Datenschutzerklärung, die maßgebliche Fassung. Jede Änderung auch in `DatenschutzTextEn`. */
@Component({
  selector: 'app-datenschutz-text-de',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './datenschutz-text-de.html',
  styleUrl: '../datenschutz-seite.scss',
})
export class DatenschutzTextDe {
  readonly angaben = input.required<Instanzangaben>();

  protected readonly tage = computed(() => {
    const anzahl = this.angaben().logAufbewahrungTage;
    return anzahl === 1 ? 'einem Tag' : `${anzahl} Tagen`;
  });
}
