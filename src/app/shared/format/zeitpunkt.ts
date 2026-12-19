/**
 * Zeitpunkt (ISO mit Uhrzeit) als Datum in Ziffern und Uhrzeit im Format, in der Zeitzone des Browsers, z. B.
 * „08.11.2026, 15:26“ oder „11/08/2026, 3:26 PM“.
 */
export function zeitpunktText(iso: string, format: string): string {
  const zeit = new Date(iso);
  return Number.isNaN(zeit.getTime())
    ? iso
    : new Intl.DateTimeFormat(format, {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      }).format(zeit);
}

/** Nur die Uhrzeit eines Zeitpunkts (ISO) im Format, in der Zeitzone des Browsers: „15:26“, „3:26 PM“. */
export function uhrzeitText(iso: string, format: string): string {
  return new Intl.DateTimeFormat(format, { timeStyle: 'short' }).format(new Date(iso));
}
