import { inject, Pipe, PipeTransform } from '@angular/core';
import { Betrag } from '../../core/api/api';
import { FormatZustand } from '../../core/sprache/format-zustand';

export function betragText({ wert, waehrung }: Betrag, format: string): string {
  return geldText(wert, waehrung, format);
}

/**
 * Eine Zahl in einer Währung, z. B. die Beträge eines Vertrags in dessen {@code waehrung} („12.500 ISK“); die
 * Nachkommastellen je Währung nach {@code Intl}, Trennzeichen und Stellung des Zeichens nach dem Format.
 */
export function geldText(wert: number, waehrung: string, format: string): string {
  return new Intl.NumberFormat(format, { style: 'currency', currency: waehrung }).format(wert);
}

/** Zeichen der Währung im Format, z. B. „€“ als Einheit rechts in einem Betragsfeld. */
export function waehrungZeichen(waehrung: string, format: string): string {
  return (
    new Intl.NumberFormat(format, { style: 'currency', currency: waehrung })
      .formatToParts(0)
      .find(({ type }) => type === 'currency')?.value ?? waehrung
  );
}

/**
 * Betrag mit seiner Währung im aktuellen Format, z. B. „586,80 €“; eine Zahl (Betrag eines Vertrags) mit der Währung
 * als Argument: {@code vertrag.betrag | betrag: vertrag.waehrung}. Nicht rein: Die Pipe liest das Signal des Formats,
 * so zeichnet ein Wechsel auch `OnPush`-Komponenten neu.
 */
@Pipe({ name: 'betrag', pure: false })
export class BetragPipe implements PipeTransform {
  private readonly format = inject(FormatZustand).aktuell;

  transform(betrag: Betrag): string;
  transform(wert: number, waehrung: string): string;
  transform(betrag: Betrag | number, waehrung?: string): string {
    return typeof betrag === 'number'
      ? geldText(betrag, waehrung!, this.format())
      : betragText(betrag, this.format());
  }
}
