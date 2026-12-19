import de from './texte/de.json';

/** Pfade zu den Blättern eines Objekts mit Punkt: `{ aktion: { abmelden: '' } }` → `'aktion.abmelden'`. */
type Pfade<T> = {
  [K in keyof T & string]: T[K] extends string ? K : `${K}.${Pfade<T[K]>}`;
}[keyof T & string];

/**
 * Jeder Schlüssel aus `de.json`. Pipe und `SpracheZustand.text()` nehmen nur diesen Typ, so bricht ein Tippfehler den
 * Build, auch im Template (`strictTemplates`). Ob die anderen Sprachen dieselben Schlüssel haben, prüft `npm run lint`.
 */
export type Schluessel = Pfade<typeof de>;

/** Benannte Platzhalter einer Nachricht (ICU), z. B. `{ anzahl: 3 }` für `{anzahl, plural, …}`. */
export type Platzhalter = Readonly<Record<string, string | number>>;

/**
 * Holt einen Text der Übersetzung, meist `SpracheZustand.text`: für Funktionen und Klassen ohne DI, die Texte bauen.
 * Wer sie in einem `computed()` oder Template aufruft, rechnet nach einem Sprachwechsel neu.
 */
export type TextFunktion = (schluessel: Schluessel, platzhalter?: Platzhalter) => string;

/** Ob ein Text zur Laufzeit ein Schlüssel ist, etwa der `title` einer Route. */
export function istSchluessel(text: string): text is Schluessel {
  let wert: unknown = de;
  for (const teil of text.split('.')) {
    if (typeof wert !== 'object' || wert === null || !Object.hasOwn(wert, teil)) {
      return false;
    }
    wert = (wert as Record<string, unknown>)[teil];
  }
  return typeof wert === 'string';
}
