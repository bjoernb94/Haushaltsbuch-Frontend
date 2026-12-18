import { Waehrung } from '../api/api';
import { Schluessel } from '../sprache/schluessel';
import { SpracheZustand } from '../sprache/sprache-zustand';

/**
 * Schlüssel der Währungsnamen in der Reihenfolge des Designs (die des Schemas {@code Waehrung}); für Auswahl und
 * Anzeige in Verträgen, Registrierung und Einstellungen. Die Namen folgen der Sprache, nicht dem Format. Eine neue
 * Währung im Backend ist ein Typfehler, bis sie hier und in den Texten steht.
 */
const WAEHRUNG_NAME: Readonly<Record<Waehrung, Schluessel>> = {
  EUR: 'gemeinsam.waehrung.EUR',
  USD: 'gemeinsam.waehrung.USD',
  GBP: 'gemeinsam.waehrung.GBP',
  CHF: 'gemeinsam.waehrung.CHF',
  DKK: 'gemeinsam.waehrung.DKK',
  SEK: 'gemeinsam.waehrung.SEK',
  NOK: 'gemeinsam.waehrung.NOK',
  PLN: 'gemeinsam.waehrung.PLN',
  CZK: 'gemeinsam.waehrung.CZK',
  HUF: 'gemeinsam.waehrung.HUF',
  RON: 'gemeinsam.waehrung.RON',
  ISK: 'gemeinsam.waehrung.ISK',
  TRY: 'gemeinsam.waehrung.TRY',
};

/**
 * „US-Dollar“, z. B. im Satz nach dem Ändern der Währung des Haushalts. Liest die Sprache, also rechnet ein
 * `computed()` nach einem Wechsel neu; das gilt für alle Funktionen hier.
 */
export function waehrungName(waehrung: Waehrung, sprache: SpracheZustand): string {
  return sprache.text(WAEHRUNG_NAME[waehrung]);
}

/** „USD – US-Dollar“, für Auswahl und die Zeile „Währung“ der Details. */
export function waehrungText(waehrung: Waehrung, sprache: SpracheZustand): string {
  return `${waehrung} – ${waehrungName(waehrung, sprache)}`;
}

/** Alle Währungen als Optionen einer Auswahl, in der Reihenfolge des Designs. */
export function waehrungOptionen(sprache: SpracheZustand): { wert: Waehrung; text: string }[] {
  return (Object.keys(WAEHRUNG_NAME) as Waehrung[]).map((wert) => ({
    wert,
    text: waehrungText(wert, sprache),
  }));
}

/**
 * Nachkommastellen der Währung nach ISO 4217, wie {@code Intl} sie kennt (ISK 0, sonst 2); dieselben prüft das
 * Backend mit der Regel {@code Nachkommastellen}. Formatierung, keine Fachlogik: Die Zahl hängt nur am Code, nicht an
 * Sprache oder Format.
 */
export function waehrungStellen(waehrung: string): number {
  return (
    new Intl.NumberFormat('en', { style: 'currency', currency: waehrung }).resolvedOptions()
      .maximumFractionDigits ?? 2
  );
}
