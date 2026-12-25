import { inject, Pipe, PipeTransform } from '@angular/core';
import { Betrag } from '../../core/api/api';
import { Dezimal } from '../../core/dezimal/dezimal';
import { FormatZustand } from '../../core/sprache/format-zustand';

export function betragText({ wert, waehrung }: Betrag, format: string): string {
  return geldText(wert, waehrung, format);
}

/**
 * Ein Dezimalwert in einer Währung, z. B. die Beträge eines Vertrags in dessen {@code waehrung} („12.500 ISK“); die
 * Nachkommastellen je Währung nach {@code Intl}, Trennzeichen und Stellung des Zeichens nach dem Format. Der String geht
 * unverändert an {@code Intl.NumberFormat}, das ihn genau formatiert (ES2023), ohne Umweg über {@code number}.
 */
export function geldText(wert: Dezimal, waehrung: string, format: string): string {
  return new Intl.NumberFormat(format, { style: 'currency', currency: waehrung }).format(
    wert as Intl.StringNumericLiteral,
  );
}

/**
 * Wie {@link geldText}, aber mit Vorzeichen auch bei Einnahmen: „+3.450,00 €“, „-62,10 €“ (Buchungen und Monatssummen,
 * KO-2, KO-3). Null ohne Vorzeichen.
 */
export function geldMitVorzeichenText(wert: Dezimal, waehrung: string, format: string): string {
  return new Intl.NumberFormat(format, {
    style: 'currency',
    currency: waehrung,
    signDisplay: 'exceptZero',
  }).format(wert as Intl.StringNumericLiteral);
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
 * Betrag mit seiner Währung im aktuellen Format, z. B. „586,80 €“; ein Dezimalwert (Betrag eines Vertrags) mit der Währung
 * als Argument: {@code vertrag.betrag | betrag: vertrag.waehrung}. Nicht rein: Die Pipe liest das Signal des Formats,
 * so zeichnet ein Wechsel auch `OnPush`-Komponenten neu.
 */
@Pipe({ name: 'betrag', pure: false })
export class BetragPipe implements PipeTransform {
  private readonly format = inject(FormatZustand).aktuell;

  transform(betrag: Betrag): string;
  transform(wert: Dezimal, waehrung: string): string;
  transform(betrag: Betrag | Dezimal, waehrung?: string): string {
    return typeof betrag === 'string'
      ? geldText(betrag, waehrung!, this.format())
      : betragText(betrag, this.format());
  }
}
