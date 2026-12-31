/**
 * Monat und Jahr ausgeschrieben, z. B. „Dezember 2026“. Ein Name, folgt also der Sprache, nicht dem Format: Deutsch
 * mit Format USA zeigt „Dezember 2026“.
 */
export function monatText(zeit: Date, sprache: string): string {
  return new Intl.DateTimeFormat(sprache, { month: 'long', year: 'numeric' }).format(zeit);
}

/** Nur der Monat, kurz, z. B. „Mär“ (Monatswahl). Ein Name wie bei {@link monatText}, folgt also der Sprache. */
export function monatKurzText(zeit: Date, sprache: string): string {
  return new Intl.DateTimeFormat(sprache, { month: 'short' }).format(zeit);
}

/** Ein ISO-Monat oder -Tag als Datum am ersten des Monats, für {@link monatText} (lokale Zeit wie dort). */
export function monatAus(iso: string): Date {
  const [jahr, monat] = iso.split('-').map(Number);
  return new Date(jahr, monat - 1, 1);
}

/**
 * Monat und Jahr eines ISO-Tags in Ziffern, z. B. „12/2026“ für den Zeitraum eines Imports: die Reihenfolge nach dem
 * Format, das Trennzeichen immer „/“ wie im Canvas. Intl selbst trennt je nach Browser verschieden (WebKit: „12.2026“).
 * Gelesen und formatiert in UTC wie {@code datumText}.
 */
export function monatZiffernText(iso: string, format: string): string {
  return new Intl.DateTimeFormat(format, { month: '2-digit', year: 'numeric', timeZone: 'UTC' })
    .formatToParts(new Date(`${iso.slice(0, 7)}-01T00:00:00Z`))
    .filter((teil) => teil.type === 'month' || teil.type === 'year')
    .map((teil) => teil.value)
    .join('/');
}
