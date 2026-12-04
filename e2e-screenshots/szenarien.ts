import { Page } from '@playwright/test';
import { backendSimulieren, BEISPIEL_VERTRAEGE, toasts } from '../e2e/backend-mock';

type Backend = NonNullable<Parameters<typeof backendSimulieren>[1]>;

/**
 * Ein Zustand der App für Screenshots: Seite, simuliertes Backend und optionale Schritte bis zum
 * gewünschten Bild (Menü öffnen, Toast auslösen …). Neue Zustände einfach hier ergänzen.
 */
export interface Szenario {
  beschreibung: string;
  pfad: string;
  backend?: Backend;
  schritte?: (page: Page) => Promise<void>;
  /** Die ganze Seite statt nur des sichtbaren Bereichs. */
  ganzeSeite?: boolean;
}

/** Angemeldet, alle Komponenten, Beispielverträge: Grundlage für Pfade ohne eigenes Szenario. */
export const STANDARD_BACKEND: Backend = { angemeldet: true, vertraege: BEISPIEL_VERTRAEGE };

export const SZENARIEN: Record<string, Szenario> = {
  login: { beschreibung: 'Login ohne Sitzung', pfad: '/login', backend: {} },
  'login-fehler': {
    beschreibung: 'Login abgesendet ohne Passwort: Text am Feld, Box oben',
    pfad: '/login',
    backend: {},
    schritte: async (page) => {
      await page.getByLabel('E-Mail-Adresse').fill('max@beispiel.de');
      await page.getByRole('button', { name: 'Login' }).click();
    },
  },
  registrierung: {
    beschreibung: 'Registrierung mit Passwortregeln',
    pfad: '/registrierung',
    backend: {},
    ganzeSeite: true,
  },
  'registrierung-fehler': {
    beschreibung: 'Registrierung abgesendet mit Fehlern an den Feldern',
    pfad: '/registrierung',
    backend: {},
    ganzeSeite: true,
    schritte: async (page) => {
      await page.getByLabel('E-Mail-Adresse').fill('max@beispiel');
      await page.getByLabel('Passwort', { exact: true }).fill('geheim');
      await page.getByRole('button', { name: 'Konto erstellen' }).click();
    },
  },
  'registrierung-ladefehler': {
    beschreibung: 'Registrierung, Passwortrichtlinie lässt sich nicht laden',
    pfad: '/registrierung',
    backend: {},
    schritte: async (page) => {
      await page.route('/api/nutzer/passwortrichtlinie', (route) =>
        route.fulfill({ status: 500, json: { code: 'INTERNER_FEHLER' } }),
      );
      await page.reload();
      await page.getByRole('button', { name: 'Erneut versuchen' }).waitFor();
    },
  },
  'wiederaufnahme-fehler': {
    beschreibung: 'Dialog „Wieder aufnehmen“ abgesendet ohne Verlängerung',
    pfad: '/vertraege/alt/wiederaufnehmen',
    schritte: async (page) => {
      // Bis 900 px sendet „Sichern“ in der Leiste.
      await page
        .getByRole('dialog')
        .getByRole('button', { name: /^(Wieder aufnehmen|Sichern)$/ })
        .filter({ visible: true })
        .last()
        .click();
      await page.getByText('Bitte wähle, wie sich der Vertrag verlängert.').waitFor();
    },
  },
  start: { beschreibung: 'Startseite mit Kacheln', pfad: '/start' },
  vertraege: { beschreibung: 'Vertragsliste', pfad: '/vertraege', ganzeSeite: true },
  'vertraege-menue': {
    beschreibung: 'Kontextmenü einer Zeile offen (nur Desktop; bis 900 px die Liste)',
    pfad: '/vertraege',
    schritte: async (page) => {
      if ((page.viewportSize()?.width ?? 0) > 900) {
        await page.getByRole('button', { name: 'Aktionen für Kfz-Versicherung' }).click();
        await page.keyboard.press('ArrowDown');
      }
    },
  },
  'vertrag-details': { beschreibung: 'Details eines Vertrags', pfad: '/vertraege/kfz' },
  'vertrag-neu': { beschreibung: 'Formular „Neuer Vertrag“', pfad: '/vertraege/neu' },
  'vertrag-geloescht': {
    beschreibung: 'Erfolgs-Toast nach dem Löschen',
    // Über die Details: Das Menü „…“ der Zeile gibt es bis 900 px nicht.
    pfad: '/vertraege/kfz',
    schritte: async (page) => {
      await page
        .getByRole('complementary', { name: 'Kfz-Versicherung' })
        .getByRole('button', { name: 'Vertrag löschen' })
        .click();
      await page.getByRole('button', { name: 'Ja, löschen' }).click();
      await toasts(page).getByRole('status').waitFor();
    },
  },
  einstellungen: { beschreibung: 'Einstellungen', pfad: '/einstellungen' },
  komponenten: {
    beschreibung: 'Komponenten, nur eine eingeschaltet',
    pfad: '/einstellungen/komponenten',
    backend: { angemeldet: true, komponenten: ['VERTRAGSUEBERSICHT'] },
  },
  'komponenten-toast': {
    beschreibung: 'Toast nach dem Einschalten einer Komponente',
    pfad: '/einstellungen/komponenten',
    backend: { angemeldet: true, komponenten: ['VERTRAGSUEBERSICHT'] },
    schritte: async (page) => {
      await page.getByRole('switch', { name: 'Portfolio', exact: true }).click();
      await toasts(page).getByRole('status').waitFor();
    },
  },
};
