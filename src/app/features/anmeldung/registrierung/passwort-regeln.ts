import { Feldfehler, Passwortregel } from '../../../core/api/api';
import { Platzhalter, Schluessel, TextFunktion } from '../../../core/sprache/schluessel';

/**
 * Passwortregeln aus der Richtlinie von Keycloak ({@code GET /api/nutzer/passwortrichtlinie}, ADR 0026 im Backend),
 * im Format der Feldregeln: {@code code} und {@code parameter}. Hier stehen nur Schlüssel der Texte und,
 * wo es vorab geht, die Prüfung; entscheidend bleibt Keycloak beim Absenden. Die Prüfungen folgen Keycloak: Länge in UTF-16-Zeichen,
 * Buchstaben und Ziffern nach Unicode, Sonderzeichen ist alles andere. Nutzername und E-Mail sind gleich (das
 * Backend legt die E-Mail als Nutzernamen an).
 */

/** Zustand einer Regel in der Abhakliste; vor der ersten Eingabe und bei Regeln ohne Prüfung {@code offen}. */
export type RegelZustand = 'offen' | 'erfuellt' | 'verletzt';

export interface RegelAnzeige {
  text: string;
  zustand: RegelZustand;
}

type Parameter = Passwortregel['parameter'];

interface Regelart {
  /** Text in der Abhakliste. */
  liste: Schluessel;
  /** Text am Passwortfeld, wenn die Regel verletzt ist. */
  fehler: Schluessel;
  /** Parameter der Regel, der in beiden Texten als {@code anzahl} steht. */
  anzahl?: string;
  /**
   * Prüft vorab; {@code null}, wenn die SPA es nicht kann (z. B. Historie, oder ein Ausdruck, den JavaScript
   * nicht versteht). Ohne Prüfung meldet nur Keycloak beim Absenden.
   */
  erfuellt?: (passwort: string, email: string, p: Parameter) => boolean | null;
}

function anzahl(p: Parameter, name: string): number {
  const wert = Number(p[name]);
  return Number.isFinite(wert) ? wert : 1;
}

/** Wie viele Zeichen des Passworts auf {@code muster} (mit Flag {@code gu}) passen. */
function zaehlen(passwort: string, muster: RegExp): number {
  return passwort.match(muster)?.length ?? 0;
}

/** Name der Regel in den Schlüsseln {@code anmeldung.passwort.regel.*}. */
type Regelname = Schluessel extends infer S
  ? S extends `anmeldung.passwort.regel.${infer Name}`
    ? Name
    : never
  : never;

type Texte = Pick<Regelart, 'liste' | 'fehler'>;

/** Die beiden Texte einer Regel; ihre Schlüssel heißen in Abhakliste und Fehler gleich. */
function texte(name: Regelname): Texte {
  return {
    liste: `anmeldung.passwort.regel.${name}`,
    fehler: `anmeldung.passwort.fehler.${name}`,
  };
}

/** Mindestens so viele Zeichen einer Art, z. B. „Ein Großbuchstabe“ / „Mindestens 2 Großbuchstaben“. */
function mindestens(beschriftung: Texte, muster: RegExp): Regelart {
  return {
    ...beschriftung,
    anzahl: 'min',
    erfuellt: (passwort, _email, p) => zaehlen(passwort, muster) >= anzahl(p, 'min'),
  };
}

function gleicheEmail(passwort: string, email: string): boolean {
  return passwort.toLowerCase() === email.trim().toLowerCase();
}

/** Ganzes Passwort passt auf den Ausdruck wie {@code matches()} in Java; {@code null}, wenn JavaScript ihn nicht kennt. */
function passtAuf(passwort: string, ausdruck: unknown): boolean | null {
  try {
    return new RegExp(`^(?:${String(ausdruck)})$`, 'u').test(passwort);
  } catch {
    return null;
  }
}

/**
 * Regeln in der Reihenfolge der Abhakliste (wie im Design), danach die, die nur Keycloak prüft. Die Länge ist ein
 * {@code Size} mit {@code min} oder {@code max}, darum zwei Einträge.
 */
const ARTEN: readonly (readonly [string, Regelart])[] = [
  [
    'Size.min',
    {
      ...texte('mindestlaenge'),
      anzahl: 'min',
      erfuellt: (passwort, _email, p) => passwort.length >= anzahl(p, 'min'),
    },
  ],
  [
    'Size.max',
    {
      ...texte('hoechstlaenge'),
      anzahl: 'max',
      erfuellt: (passwort, _email, p) => passwort.length <= anzahl(p, 'max'),
    },
  ],
  ['Grossbuchstaben', mindestens(texte('grossbuchstaben'), /\p{Lu}/gu)],
  ['Kleinbuchstaben', mindestens(texte('kleinbuchstaben'), /\p{Ll}/gu)],
  ['Ziffern', mindestens(texte('ziffern'), /\p{Nd}/gu)],
  ['Sonderzeichen', mindestens(texte('sonderzeichen'), /[^\p{L}\p{Nd}]/gu)],
  [
    'Pattern',
    {
      ...texte('muster'),
      erfuellt: (passwort, _email, p) => passtAuf(passwort, p['regexp']),
    },
  ],
  [
    'NichtEmail',
    {
      ...texte('nichtEmail'),
      erfuellt: (passwort, email) => !gleicheEmail(passwort, email),
    },
  ],
  [
    'EnthaeltNichtEmail',
    {
      ...texte('enthaeltNichtEmail'),
      erfuellt: (passwort, email) =>
        !email.trim() || !passwort.toLowerCase().includes(email.trim().toLowerCase()),
    },
  ],
  ['PasswortHistorie', { ...texte('historie'), anzahl: 'anzahl' }],
  ['PasswortHistorieTage', { ...texte('historieTage'), anzahl: 'tage' }],
  ['NichtGesperrt', texte('nichtGesperrt')],
];

/** Eine Regel, die das Backend mit ihrer Keycloak-ID durchreicht, weil es sie nicht kennt. */
const UNBEKANNT: Regelart = texte('unbekannt');

function platzhalter({ anzahl: name }: Regelart, p: Parameter): Platzhalter | undefined {
  return name ? { anzahl: anzahl(p, name) } : undefined;
}

function schluessel({ code, parameter }: Pick<Passwortregel, 'code' | 'parameter'>): string {
  if (code !== 'Size') {
    return code;
  }
  return parameter['min'] != null ? 'Size.min' : 'Size.max';
}

function rang(regel: Passwortregel): number {
  const index = ARTEN.findIndex(([name]) => name === schluessel(regel));
  return index < 0 ? ARTEN.length : index;
}

function art(regel: Pick<Passwortregel, 'code' | 'parameter'>): Regelart {
  return ARTEN.find(([name]) => name === schluessel(regel))?.[1] ?? UNBEKANNT;
}

/** Die Regeln in der Reihenfolge der Abhakliste; unbekannte am Ende, in der Reihenfolge des Backends. */
export function passwortregelnSortiert(regeln: readonly Passwortregel[]): Passwortregel[] {
  return [...regeln].sort((a, b) => rang(a) - rang(b));
}

function erfuellt(regel: Passwortregel, passwort: string, email: string): boolean | null {
  return art(regel).erfuellt?.(passwort, email, regel.parameter) ?? null;
}

/** Die Abhakliste unter dem Passwortfeld; vor der ersten Eingabe neutral. */
export function passwortListe(
  regeln: readonly Passwortregel[],
  passwort: string,
  email: string,
  text: TextFunktion,
): RegelAnzeige[] {
  return passwortregelnSortiert(regeln).map((regel) => {
    const ergebnis = passwort ? erfuellt(regel, passwort, email) : null;
    return {
      text: text(art(regel).liste, platzhalter(art(regel), regel.parameter)),
      zustand: ergebnis === null ? 'offen' : ergebnis ? 'erfuellt' : 'verletzt',
    };
  });
}

/**
 * Verletzte Regeln am Feld {@code passwort}, in der Reihenfolge der Abhakliste, im Format der Feldfehler des
 * Backends. Ein leeres Passwort meldet die Feldregel {@code NotEmpty}, nicht die Richtlinie.
 */
export function passwortPruefen(
  regeln: readonly Passwortregel[],
  passwort: string,
  email: string,
): Feldfehler[] {
  if (!passwort) {
    return [];
  }
  return passwortregelnSortiert(regeln)
    .filter((regel) => erfuellt(regel, passwort, email) === false)
    .map(({ code, parameter }) => ({ feld: 'passwort', code, parameter }));
}

/**
 * Ob die Abhakliste die Regel eines Feldfehlers gerade als verletzt zeigt. Nein bei Regeln, die nur Keycloak prüft
 * (z. B. Historie), und bei der Höchstlänge des Felds, wenn die Richtlinie keine hat: dann steht der Text am Feld.
 */
export function passwortInListeVerletzt(
  regeln: readonly Passwortregel[],
  fehler: Pick<Feldfehler, 'code' | 'parameter'>,
  passwort: string,
  email: string,
): boolean {
  const gesucht = schluessel({ code: fehler.code, parameter: fehler.parameter ?? {} });
  return (
    !!passwort &&
    regeln.some(
      (regel) => schluessel(regel) === gesucht && erfuellt(regel, passwort, email) === false,
    )
  );
}

/** Genauer Text am Passwortfeld zu einer verletzten Regel, aus der eigenen Prüfung oder von Keycloak. */
export function passwortFehlerText(
  fehler: Pick<Feldfehler, 'code' | 'parameter'>,
  text: TextFunktion,
): string {
  const parameter = fehler.parameter ?? {};
  const regelart = art({ code: fehler.code, parameter });
  return text(regelart.fehler, platzhalter(regelart, parameter));
}
