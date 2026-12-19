import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { VertragAntwort } from '../../../../core/api/api';
import { geldText } from '../../../../shared/format/betrag.pipe';
import { datumText } from '../../../../shared/format/datum.pipe';
import { aktuelleDarstellung } from '../../vertrag-texte';
import { TextPipe } from '../../../../core/sprache/text.pipe';

/**
 * Einmalkosten im Tab Kosten der Details, sortiert vom Backend; „Gesamt“ ist der volle Betrag, ohne
 * Anteil. Ohne Einträge ein Hinweis.
 */
@Component({
  selector: 'app-vertrag-einmalkosten',
  imports: [TextPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './vertrag-einmalkosten.html',
  styleUrl: './vertrag-einmalkosten.scss',
})
export class VertragEinmalkosten {
  private readonly darstellung = aktuelleDarstellung();

  readonly vertrag = input.required<VertragAntwort>();

  protected readonly zeilen = computed(() =>
    this.vertrag().einmalkosten.map(({ bezeichnung, betrag, faelligAm }) => ({
      text: this.darstellung().text('vertrag.einmalkosten.faellig', {
        bezeichnung,
        datum: datumText(faelligAm, this.darstellung().format),
      }),
      betrag: geldText(betrag, this.vertrag().waehrung, this.darstellung().format),
    })),
  );

  protected readonly gesamt = computed(() => {
    const { text, format } = this.darstellung();
    const { berechnet, waehrung } = this.vertrag();
    return text('vertrag.einmalkosten.gesamt', {
      betrag: geldText(berechnet.einmalkosten, waehrung, format),
    });
  });
}
