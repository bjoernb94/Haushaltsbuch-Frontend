/**
 * Rechnen mit Monaten im Format `JJJJ-MM` für die Monatswahl. Das ist Darstellung, kein Fachwert (ADR 0010): Welcher
 * Monat der laufende ist und welche Monate Buchungen haben, sagt das Backend. Zwei Monate in diesem Format vergleichen
 * als Text richtig (`'2023-12' < '2024-01'`), solange das Jahr vierstellig ist.
 */

/** Ein Monat als `JJJJ-MM`, z. B. `2024-03`. */
export type Monat = string;

/** Der Monat `anzahl` Kalendermonate später (negativ: früher), über Jahreswechsel hinweg. */
export function monatPlus(monat: Monat, anzahl: number): Monat {
  const [jahr, nummer] = monat.split('-').map(Number);
  const index = jahr * 12 + (nummer - 1) + anzahl;
  return monatAusTeilen(Math.floor(index / 12), (((index % 12) + 12) % 12) + 1);
}

/** `JJJJ-MM` aus Jahr und Monat 1 bis 12. */
export function monatAusTeilen(jahr: number, nummer: number): Monat {
  return `${String(jahr).padStart(4, '0')}-${String(nummer).padStart(2, '0')}`;
}

/** Das Jahr eines Monats als Zahl. */
export function jahrVon(monat: Monat): number {
  return Number(monat.slice(0, 4));
}

/** Die zwölf Monate eines Jahres, Januar zuerst. */
export function monateDesJahres(jahr: number): Monat[] {
  return Array.from({ length: 12 }, (_, i) => monatAusTeilen(jahr, i + 1));
}

/** Liegt der Monat in den Grenzen (beide eingeschlossen)? */
export function imZeitraum(monat: Monat, erster: Monat, letzter: Monat): boolean {
  return monat >= erster && monat <= letzter;
}
