import { Sprache } from './sprachen';

/**
 * Formate als BCP-47-Tag wie in der API (`Format` am Konto, Backend#300): Reihenfolge und Trennzeichen von Datum,
 * Zahlen und Beträgen. Namen (Monate, Währungen) folgen der Sprache, nicht dem Format
 * (`docs/architektur.md`, Abschnitt „Format“).
 */
export const FORMATE = ['de-DE', 'en-GB', 'en-US'] as const;

export type Format = (typeof FORMATE)[number];

/** Format, solange keins gewählt ist (vor der Anmeldung): passend zur Sprache. */
export const FORMAT_ZUR_SPRACHE: Readonly<Record<Sprache, Format>> = {
  de: 'de-DE',
  en: 'en-GB',
};

export function istFormat(wert: unknown): wert is Format {
  return (FORMATE as readonly unknown[]).includes(wert);
}
