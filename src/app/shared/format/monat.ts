/**
 * Monat und Jahr ausgeschrieben, z. B. „Dezember 2026“. Ein Name, folgt also der Sprache, nicht dem Format: Deutsch
 * mit Format USA zeigt „Dezember 2026“.
 */
export function monatText(zeit: Date, sprache: string): string {
  return new Intl.DateTimeFormat(sprache, { month: 'long', year: 'numeric' }).format(zeit);
}

/** Ein ISO-Monat oder -Tag als Datum am ersten des Monats, für {@link monatText} (lokale Zeit wie dort). */
export function monatAus(iso: string): Date {
  const [jahr, monat] = iso.split('-').map(Number);
  return new Date(jahr, monat - 1, 1);
}
