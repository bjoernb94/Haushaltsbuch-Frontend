import { Waehrung } from '../api/api';

/**
 * Namen der Währungen wie im Design, in dessen Reihenfolge (die des Schemas {@code Waehrung}); für Auswahl und
 * Anzeige in Verträgen, Registrierung und Einstellungen. Eine neue Währung im Backend ist ein Typfehler, bis sie
 * hier steht.
 */
const WAEHRUNG_NAME: Readonly<Record<Waehrung, string>> = {
  EUR: 'Euro',
  USD: 'US-Dollar',
  GBP: 'Pfund Sterling',
  CHF: 'Schweizer Franken',
  DKK: 'Dänische Krone',
  SEK: 'Schwedische Krone',
  NOK: 'Norwegische Krone',
  PLN: 'Polnischer Złoty',
  CZK: 'Tschechische Krone',
  HUF: 'Ungarischer Forint',
  RON: 'Rumänischer Leu',
  ISK: 'Isländische Krone',
  TRY: 'Türkische Lira',
};

/** „US-Dollar“, z. B. im Satz nach dem Ändern der Währung des Haushalts. */
export function waehrungName(waehrung: Waehrung): string {
  return WAEHRUNG_NAME[waehrung];
}

/** „USD – US-Dollar“, für Auswahl und die Zeile „Währung“ der Details. */
export function waehrungText(waehrung: Waehrung): string {
  return `${waehrung} – ${WAEHRUNG_NAME[waehrung]}`;
}

/** Alle Währungen als Optionen einer Auswahl, in der Reihenfolge des Designs. */
export const WAEHRUNGEN: readonly { wert: Waehrung; text: string }[] = (
  Object.keys(WAEHRUNG_NAME) as Waehrung[]
).map((wert) => ({ wert, text: waehrungText(wert) }));

/**
 * Nachkommastellen der Währung nach ISO 4217, wie {@code Intl} sie kennt (ISK 0, sonst 2); dieselben prüft das
 * Backend mit der Regel {@code Nachkommastellen}. Formatierung, keine Fachlogik: Die Zahl hängt nur am Code.
 */
export function waehrungStellen(waehrung: string): number {
  return (
    new Intl.NumberFormat('de', { style: 'currency', currency: waehrung }).resolvedOptions()
      .maximumFractionDigits ?? 2
  );
}
