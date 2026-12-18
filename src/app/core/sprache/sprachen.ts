/**
 * Sprachen der Oberfläche als BCP-47-Tag wie in der API (ADR 0036). Zu jeder gehört `texte/<tag>.json`; das prüft
 * `npm run lint` (`scripts/texte-pruefen.mjs`). Eine neue Sprache braucht nur ihren Eintrag hier und die Datei.
 */
export const SPRACHEN = ['de', 'en'] as const;

export type Sprache = (typeof SPRACHEN)[number];

/** Sprache des Quelltexts: Ihre Texte stecken im Start-Bundle, alle anderen laden bei Bedarf. */
export const QUELLSPRACHE: Sprache = 'de';

export function istSprache(wert: unknown): wert is Sprache {
  return (SPRACHEN as readonly unknown[]).includes(wert);
}

/**
 * Name jeder Sprache in ihr selbst („Deutsch“, „English“), für die Sprachwahl: Wer die aktuelle Sprache nicht lesen
 * kann, findet so die eigene. Kein Text der Oberfläche, deshalb nicht in `texte/`.
 */
export const SPRACHNAMEN: Readonly<Record<Sprache, string>> = {
  de: 'Deutsch',
  en: 'English',
};

/**
 * Startsprache aus den Sprachen des Browsers, solange keine gemerkt ist: Steht Deutsch an erster Stelle (`de`,
 * `de-AT` …), gilt Deutsch, sonst Englisch. Ohne Angabe des Browsers die Quellsprache.
 */
export function browserSprache(sprachen: readonly string[]): Sprache {
  const erste = sprachen[0];
  if (erste === undefined) {
    return QUELLSPRACHE;
  }
  return /^de(-|$)/i.test(erste) ? 'de' : 'en';
}
