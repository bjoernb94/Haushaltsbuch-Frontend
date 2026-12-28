/**
 * Zeitpunkt (ISO mit Uhrzeit) als Datum in Ziffern und Uhrzeit im Format, in der Zeitzone des Browsers, z. B.
 * „08.11.2026, 04:26“ oder „11/08/2026, 4:26 AM“. Die Uhrzeit aus {@link uhrzeitText}: Mit {@code hour: 'numeric'}
 * neben dem Datum fehlte in Deutsch und UK die führende Null.
 */
export function zeitpunktText(iso: string, format: string): string {
  const zeit = new Date(iso);
  if (Number.isNaN(zeit.getTime())) {
    return iso;
  }
  return `${tagText(iso, format)}, ${uhrzeitText(iso, format)}`;
}

/** Nur der Tag eines Zeitpunkts (ISO) in Ziffern im Format, in der Zeitzone des Browsers: „08.11.2026“. */
export function tagText(iso: string, format: string): string {
  return new Intl.DateTimeFormat(format, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(iso));
}

/** Nur die Uhrzeit eines Zeitpunkts (ISO) im Format, in der Zeitzone des Browsers: „15:26“, „3:26 PM“. */
export function uhrzeitText(iso: string, format: string): string {
  return new Intl.DateTimeFormat(format, { timeStyle: 'short' }).format(new Date(iso));
}

/**
 * Der Tag eines Zeitpunkts (ISO) in der Zeitzone des Browsers als ISO-Tag, z. B. „2026-12-20“: für Meldungen, deren
 * Parameter {@code datum} einen Tag erwartet, und dieselbe Anzeige wie {@link tagText}.
 */
export function tagIso(iso: string): string {
  const zeit = new Date(iso);
  const zweistellig = (zahl: number) => String(zahl).padStart(2, '0');
  return `${zeit.getFullYear()}-${zweistellig(zeit.getMonth() + 1)}-${zweistellig(zeit.getDate())}`;
}
