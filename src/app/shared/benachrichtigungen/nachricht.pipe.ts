import { inject, Pipe, PipeTransform } from '@angular/core';
import { Nachricht, NachrichtParameter } from '../../core/benachrichtigungen/nachricht';
import { FormatZustand } from '../../core/sprache/format-zustand';
import { SpracheZustand } from '../../core/sprache/sprache-zustand';
import { anzahlText } from '../format/anzahl';
import { geldText } from '../format/betrag.pipe';
import { datumText } from '../format/datum.pipe';
import { uhrzeitText } from '../format/zeitpunkt';

/**
 * Text einer Meldung in der aktuellen Sprache, Daten, Uhrzeiten und Beträge darin im aktuellen Format:
 * {@code {{ toast.titel | nachricht }}}. Nicht rein: Die Pipe liest die Signale beider, so ändert ein Wechsel auch
 * offene Toasts und das Meldungscenter.
 */
@Pipe({ name: 'nachricht', pure: false })
export class NachrichtPipe implements PipeTransform {
  private readonly sprache = inject(SpracheZustand);
  private readonly format = inject(FormatZustand).aktuell;

  transform({ schluessel, parameter }: Nachricht): string {
    return this.sprache.text(
      schluessel,
      parameter &&
        Object.fromEntries(
          Object.entries(parameter).map(([name, wert]) => [name, this.wertText(wert)]),
        ),
    );
  }

  private wertText(wert: NachrichtParameter): string | number {
    if (typeof wert !== 'object') {
      return wert;
    }
    switch (wert.typ) {
      case 'datum':
        return datumText(wert.wert, this.format());
      case 'uhrzeit':
        return uhrzeitText(wert.wert, this.format());
      case 'betrag':
        return geldText(wert.wert, wert.waehrung, this.format());
      case 'anzahl':
        return anzahlText(wert.wert, this.format());
      case 'text':
        return this.sprache.text(wert.schluessel);
    }
  }
}
