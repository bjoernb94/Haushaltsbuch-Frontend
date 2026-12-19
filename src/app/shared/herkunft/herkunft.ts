import { Schluessel, TextFunktion } from '../../core/sprache/schluessel';

/** Schlüssel im Navigations-State: Seite, zu der „Zurück“ führt (Impressum, Datenschutz, Einstellungen). */
export const HERKUNFT = 'herkunft';

/**
 * Herkunft aus dem Navigations-State. Nur eigene Pfade, nichts von außen, und keine Seite, für die
 * {@code ausser} gilt (die Seite selbst bzw. ihre Geschwister, sonst führte „Zurück“ im Kreis).
 */
export function herkunftAus(state: unknown, ausser: (url: string) => boolean): string | undefined {
  const herkunft = (state as Record<string, unknown> | null | undefined)?.[HERKUNFT];
  return typeof herkunft === 'string' &&
    herkunft.startsWith('/') &&
    !herkunft.startsWith('//') &&
    !ausser(herkunft)
    ? herkunft
    : undefined;
}

/** Namen der Seiten, zu denen „Zurück“ führen kann. */
const SEITEN: Readonly<Record<string, Schluessel>> = {
  '/login': 'seite.anmeldung',
  '/registrierung': 'seite.registrierung',
  '/haushalt-einrichten': 'seite.haushaltEinrichten',
  '/start': 'seite.startseite',
  '/vertraege': 'seite.vertraege',
  '/vertraege/neu': 'seite.neuerVertrag',
  '/einstellungen': 'seite.einstellungen',
  '/einstellungen/profil': 'seite.profil',
  '/einstellungen/sprache': 'einstellungen.spracheFormat.titel',
  '/einstellungen/komponenten': 'seite.komponenten',
  '/einstellungen/waehrung': 'seite.waehrung',
  '/impressum': 'seite.impressum',
  '/datenschutz': 'seite.datenschutz',
};

/**
 * Beschriftung für „Zurück“ zu {@code url} aus der Übersetzung ({@code text}); ohne bekannten Namen bleibt es beim
 * sichtbaren Text.
 */
export function zurueckLabel(url: string, text: TextFunktion): string | null {
  const seite = SEITEN[url.split(/[?#]/)[0]];
  return seite ? text('aktion.zurueckZu', { seite: text(seite) }) : null;
}
