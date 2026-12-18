/**
 * Monat und Jahr ausgeschrieben, z. B. „Dezember 2026“. Ein Name, folgt also der Sprache, nicht dem Format: Deutsch
 * mit Format USA zeigt „Dezember 2026“.
 */
export function monatText(zeit: Date, sprache: string): string {
  return new Intl.DateTimeFormat(sprache, { month: 'long', year: 'numeric' }).format(zeit);
}
