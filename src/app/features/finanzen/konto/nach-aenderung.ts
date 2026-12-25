import { BuchungAntwort, MonatsbuchungAntwort } from '../../../core/api/api';

/** Was der Dialog an der Kontoseite geändert hat; danach lädt sie Konto und Liste neu. */
export type Aenderung =
  | { art: 'erfasst'; buchung: BuchungAntwort }
  | { art: 'geaendert'; buchung: BuchungAntwort }
  | { art: 'geloescht'; buchung: Pick<MonatsbuchungAntwort, 'datum'> }
  /** Konflikt oder fort: neu laden, der Fokus bleibt im Dialog bzw. dort, wo er ist. */
  | { art: 'veraltet' };

/**
 * Ziel des Neuladens: Seiten nachladen, bis {@code bisMonat} geladen ist (oder es keine weitere gibt), dann den Fokus
 * auf den Stift der Buchung bzw. die Überschrift ihres Monats setzen.
 */
export interface Nachladeziel {
  bisMonat: string | null;
  fokus: { buchung: string } | { monat: string } | null;
}

/** {@code JJJJ-MM} eines ISO-Datums. */
export const monatVon = (datum: string) => datum.slice(0, 7);

/** Der ältere von zwei Monaten {@code JJJJ-MM}; ohne einen der andere. */
function aelter(a: string | null, b: string | null): string | null {
  if (!a || !b) {
    return a ?? b;
  }
  return a < b ? a : b;
}

/**
 * Das Ziel nach einer Änderung. Neu erfasst: bis zu ihrem Monat, damit man sie sieht, auch rückdatiert. Geändert oder
 * gelöscht: alles, was schon geladen war, damit man seine Stelle behält, beim Ändern auch bis zu einem neuen, älteren
 * Datum. {@code aeltester} ist der älteste bisher geladene Monat.
 */
export function nachladeziel(aenderung: Aenderung, aeltester: string | null): Nachladeziel {
  switch (aenderung.art) {
    case 'erfasst':
      return {
        bisMonat: monatVon(aenderung.buchung.datum),
        fokus: { buchung: aenderung.buchung.id },
      };
    case 'geaendert':
      return {
        bisMonat: aelter(aeltester, monatVon(aenderung.buchung.datum)),
        fokus: { buchung: aenderung.buchung.id },
      };
    case 'geloescht':
      return {
        bisMonat: aelter(aeltester, monatVon(aenderung.buchung.datum)),
        fokus: { monat: monatVon(aenderung.buchung.datum) },
      };
    case 'veraltet':
      return { bisMonat: aeltester, fokus: null };
  }
}

/** Ob noch eine Seite fehlt: Der älteste geladene Monat ist jünger als das Ziel, und es gibt eine weitere. */
export function mehrNoetig(
  ziel: Nachladeziel,
  aeltester: string | null,
  naechsterMonat: string | null,
): boolean {
  return !!ziel.bisMonat && !!naechsterMonat && (!aeltester || aeltester > ziel.bisMonat);
}

/**
 * Wohin der Fokus nach dem Löschen geht: die Überschrift des Monats der Buchung, ist er leer geworden, die des
 * nächstälteren, sonst die des letzten Monats; {@code null} ohne Monate. {@code monate} neueste zuerst.
 */
export function monatFuerFokus(monat: string, monate: readonly string[]): string | null {
  return monate.find((m) => m <= monat) ?? monate.at(-1) ?? null;
}
