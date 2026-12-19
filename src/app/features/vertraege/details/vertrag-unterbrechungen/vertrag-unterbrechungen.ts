import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { VertragUnterbrechungAntwort } from '../../../../core/api/api';
import { InfoKnopf } from '../../../../shared/info-knopf/info-knopf';
import {
  aktuelleDarstellung,
  INFO_UNTERBRECHUNG,
  UNTERBRECHUNG_ART_TEXT,
  zeitraumText,
} from '../../vertrag-texte';
import { TextPipe } from '../../../../core/sprache/text.pipe';

/**
 * Tab Laufzeit der Details: die Unterbrechungen mit Zeitraum und Art, nur zur Ansicht (entfernen
 * lassen sie sich beim Bearbeiten).
 */
@Component({
  selector: 'app-vertrag-unterbrechungen',
  imports: [InfoKnopf, TextPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './vertrag-unterbrechungen.html',
  styleUrl: './vertrag-unterbrechungen.scss',
})
export class VertragUnterbrechungen {
  private readonly darstellung = aktuelleDarstellung();
  readonly unterbrechungen = input.required<VertragUnterbrechungAntwort[]>();

  protected readonly info = computed(() =>
    INFO_UNTERBRECHUNG.map((satz) => this.darstellung().text(satz)),
  );
  protected readonly zeilen = computed(() =>
    this.unterbrechungen().map((u) => ({
      id: u.id,
      zeitraum: zeitraumText(u, this.darstellung().format),
      art: this.darstellung().text(UNTERBRECHUNG_ART_TEXT[u.art]),
    })),
  );
}
