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
