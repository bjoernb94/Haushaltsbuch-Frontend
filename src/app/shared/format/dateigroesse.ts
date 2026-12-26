import { anzahlText } from './anzahl';

const KB = 1024;
const MB = 1024 * 1024;

/**
 * Größe einer Datei als Zahl im Format und Einheit, für Texte wie „184 KB“ und „9,4 MB“: ab 1 MB mit höchstens einer
 * Nachkommastelle, darunter ganze KB, mindestens 1. Wie im Backend in Einheiten von 1024.
 */
export function dateigroesse(byte: number, format: string): { zahl: string; einheit: 'kb' | 'mb' } {
  if (byte >= MB) {
    const zahl = new Intl.NumberFormat(format, { maximumFractionDigits: 1 }).format(byte / MB);
    return { zahl, einheit: 'mb' };
  }
  return { zahl: anzahlText(Math.max(1, Math.round(byte / KB)), format), einheit: 'kb' };
}
