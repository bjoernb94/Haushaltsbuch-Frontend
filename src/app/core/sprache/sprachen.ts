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
