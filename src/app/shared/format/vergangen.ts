import { Platzhalter, Schluessel } from '../../core/sprache/schluessel';

const MINUTE = 60_000;
const STUNDE = 60 * MINUTE;

/**
 * Wie lange ein Zeitpunkt her ist, z. B. „Vor 5 Min.“, „Gestern“, später das Datum im Format. Die Wörter kommen aus
 * der Übersetzung ({@code text}, meist {@code SpracheZustand.text}). Reine Anzeige ohne fachliche Bedeutung, darf
 * deshalb die Uhr des Browsers nutzen.
 */
export function vergangenText(
  zeit: number,
  jetzt: number,
  format: string,
  text: (schluessel: Schluessel, platzhalter?: Platzhalter) => string,
): string {
  const her = jetzt - zeit;
  if (her < MINUTE) {
    return text('gemeinsam.vergangen.geradeEben');
  }
  if (her < STUNDE) {
    return text('gemeinsam.vergangen.minuten', { minuten: Math.floor(her / MINUTE) });
  }
  if (her < 24 * STUNDE) {
    return text('gemeinsam.vergangen.stunden', { stunden: Math.floor(her / STUNDE) });
  }
  if (her < 48 * STUNDE) {
    return text('gemeinsam.vergangen.gestern');
  }
  return new Intl.DateTimeFormat(format, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(zeit);
}
