import { BuchungAntwort, MonatsbuchungAntwort } from '../../../core/api/api';

/** Was der Dialog an der Kontoseite geändert hat; danach lädt sie Konto und Liste neu. */
export type Aenderung =
  | { art: 'erfasst'; buchung: BuchungAntwort }
  | { art: 'geaendert'; buchung: BuchungAntwort }
  | { art: 'geloescht'; buchung: Pick<MonatsbuchungAntwort, 'datum'> }
  /** Konflikt oder fort: neu laden, der Fokus bleibt im Dialog bzw. dort, wo er ist. */
  | { art: 'veraltet' };

/**
 * Ziel des Neuladens: welcher Monat danach gewählt ist ({@code null}: der gewählte bleibt) und wohin der Fokus geht,
 * auf den Stift der Buchung oder die Überschrift ihres Monats.
 */
export interface Nachladeziel {
  monat: string | null;
  fokus: { buchung: string } | { monat: string } | null;
}

/** {@code JJJJ-MM} eines ISO-Datums. */
export const monatVon = (datum: string) => datum.slice(0, 7);

/**
 * Das Ziel nach einer Änderung. Erfasst oder geändert: der Monat der Buchung, damit man sie sieht, auch rückdatiert
 * oder auf ein anderes Datum verschoben; der Fokus auf ihren Stift. Gelöscht: im Monat bleiben, der Fokus auf seine
 * Überschrift.
 */
export function nachladeziel(aenderung: Aenderung): Nachladeziel {
  switch (aenderung.art) {
    case 'erfasst':
    case 'geaendert':
      return {
        monat: monatVon(aenderung.buchung.datum),
        fokus: { buchung: aenderung.buchung.id },
      };
    case 'geloescht':
      return { monat: null, fokus: { monat: monatVon(aenderung.buchung.datum) } };
    case 'veraltet':
      return { monat: null, fokus: null };
  }
}

/**
 * Wohin der Fokus nach dem Löschen geht: die Überschrift des Monats der Buchung, ist er bei einer Suche ohne Treffer
 * geblieben, die des nächstälteren, sonst die des letzten Monats; {@code null} ohne Monate. {@code monate} neueste
 * zuerst. Ohne Suche steht der Monat immer da, auch leer.
 */
export function monatFuerFokus(monat: string, monate: readonly string[]): string | null {
  return monate.find((m) => m <= monat) ?? monate.at(-1) ?? null;
}
