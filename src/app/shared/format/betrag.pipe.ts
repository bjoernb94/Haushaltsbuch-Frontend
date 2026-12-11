import { inject, LOCALE_ID, Pipe, PipeTransform } from '@angular/core';
import { Betrag } from '../../core/api/api';

export function betragText({ wert, waehrung }: Betrag, locale: string): string {
  return geldText(wert, waehrung, locale);
}

/**
 * Eine Zahl in einer Währung, z. B. die Beträge eines Vertrags in dessen {@code waehrung} („12.500 ISK“); die
 * Nachkommastellen je Währung nach {@code Intl}.
 */
export function geldText(wert: number, waehrung: string, locale: string): string {
  return new Intl.NumberFormat(locale, { style: 'currency', currency: waehrung }).format(wert);
}

/** Zeichen der Währung, z. B. „€“ als Einheit rechts in einem Betragsfeld. */
export function waehrungZeichen(waehrung: string, locale: string): string {
  return (
    new Intl.NumberFormat(locale, { style: 'currency', currency: waehrung })
      .formatToParts(0)
      .find(({ type }) => type === 'currency')?.value ?? waehrung
  );
}

/**
 * Betrag mit seiner Währung, z. B. „586,80 €“; eine Zahl (Betrag eines Vertrags) mit der Währung als Argument:
 * {@code vertrag.betrag | betrag: vertrag.waehrung}.
 */
@Pipe({ name: 'betrag' })
export class BetragPipe implements PipeTransform {
  private readonly locale = inject(LOCALE_ID);

  transform(betrag: Betrag): string;
  transform(wert: number, waehrung: string): string;
  transform(betrag: Betrag | number, waehrung?: string): string {
    return typeof betrag === 'number'
      ? geldText(betrag, waehrung!, this.locale)
      : betragText(betrag, this.locale);
  }
}
