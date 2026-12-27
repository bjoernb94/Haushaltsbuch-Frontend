import { Dezimal } from '../dezimal/dezimal';
import { istSchluessel, Schluessel } from '../sprache/schluessel';

/**
 * Wert eines Platzhalters, immer roh: Text und Anzahl ohne Typ (z. B. der Name eines Vertrags), alles andere nennt
 * seinen Typ, damit der Client ihn allein nach den Daten formatiert. Dasselbe Modell ist für die dauerhaften
 * Benachrichtigungen des Backends vorgesehen (Haushaltsbuch-Backend#183).
 */
export type NachrichtParameter =
  | string
  | number
  /** ISO-Datum ({@code 2026-12-17}). */
  | { typ: 'datum'; wert: string }
  /** Uhrzeit eines Zeitpunkts (ISO mit Zeitzone), angezeigt in der Zeitzone des Browsers. */
  | { typ: 'uhrzeit'; wert: string }
  | { typ: 'betrag'; wert: Dezimal; waehrung: string }
  /** Anzahl mit Tausendertrennern nach dem Format („1.210“); für ICU-{@code plural} die rohe Zahl daneben. */
  | { typ: 'anzahl'; wert: number }
  /** Selbst ein Text der Übersetzung, z. B. der Name einer Komponente oder Währung. */
  | { typ: 'text'; schluessel: Schluessel };

/**
 * Text einer Meldung als Schlüssel und Parameter, nie fertig: Sprache und Format gelten erst beim Anzeigen
 * ({@code NachrichtPipe}), ein Wechsel ändert so auch, was schon gemeldet ist.
 */
export interface Nachricht {
  schluessel: Schluessel;
  parameter?: Readonly<Record<string, NachrichtParameter>>;
}

function istObjekt(wert: unknown): wert is Record<string, unknown> {
  return typeof wert === 'object' && wert !== null;
}

function istZeit(wert: unknown, muster: RegExp): boolean {
  return typeof wert === 'string' && muster.test(wert) && !Number.isNaN(Date.parse(wert));
}

function istParameter(wert: unknown): wert is NachrichtParameter {
  if (!istObjekt(wert)) {
    return typeof wert === 'string' || typeof wert === 'number';
  }
  switch (wert['typ']) {
    case 'datum':
      return istZeit(wert['wert'], /^\d{4}-\d{2}-\d{2}$/);
    case 'uhrzeit':
      return istZeit(wert['wert'], /^\d{4}-\d{2}-\d{2}T/);
    case 'betrag':
      return (
        typeof wert['wert'] === 'string' &&
        /^-?\d+(\.\d+)?$/.test(wert['wert']) &&
        typeof wert['waehrung'] === 'string' &&
        /^[A-Z]{3}$/.test(wert['waehrung'])
      );
    case 'anzahl':
      return Number.isInteger(wert['wert']);
    case 'text':
      return typeof wert['schluessel'] === 'string' && istSchluessel(wert['schluessel']);
    default:
      return false;
  }
}

/** Ob ein gespeicherter Wert eine Nachricht ist, die diese Version der App anzeigen kann (Form und Schlüssel). */
export function istNachricht(wert: unknown): wert is Nachricht {
  return (
    istObjekt(wert) &&
    typeof wert['schluessel'] === 'string' &&
    istSchluessel(wert['schluessel']) &&
    (wert['parameter'] === undefined ||
      (istObjekt(wert['parameter']) && Object.values(wert['parameter']).every(istParameter)))
  );
}
