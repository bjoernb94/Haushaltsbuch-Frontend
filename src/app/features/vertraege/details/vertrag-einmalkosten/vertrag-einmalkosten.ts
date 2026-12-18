import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { VertragAntwort } from '../../../../core/api/api';
import { FormatZustand } from '../../../../core/sprache/format-zustand';
import { geldText } from '../../../../shared/format/betrag.pipe';
import { datumText } from '../../../../shared/format/datum.pipe';

/**
 * Einmalkosten im Tab Kosten der Details, sortiert vom Backend; „Gesamt“ ist der volle Betrag, ohne
 * Anteil. Ohne Einträge ein Hinweis.
 */
@Component({
  selector: 'app-vertrag-einmalkosten',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './vertrag-einmalkosten.html',
  styleUrl: './vertrag-einmalkosten.scss',
})
export class VertragEinmalkosten {
  private readonly format = inject(FormatZustand).aktuell;

  readonly vertrag = input.required<VertragAntwort>();

  protected readonly zeilen = computed(() =>
    this.vertrag().einmalkosten.map(({ bezeichnung, betrag, faelligAm }) => ({
      text: `${bezeichnung} · fällig am ${datumText(faelligAm, this.format())}`,
      betrag: geldText(betrag, this.vertrag().waehrung, this.format()),
    })),
  );

  protected readonly gesamt = computed(
    () =>
      `Gesamt ${geldText(this.vertrag().berechnet.einmalkosten, this.vertrag().waehrung, this.format())}`,
  );
}
