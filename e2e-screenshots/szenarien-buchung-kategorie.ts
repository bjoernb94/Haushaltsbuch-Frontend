import { Page } from '@playwright/test';
import { problem } from '../e2e/antwort';
import type { Szenario } from './szenarien';

// Kategorie an Buchungen (#416), wie die Artboards Konto, KontoKategorieNeu und BuchungImportiert: Zeile, Dialog mit
// Kategorieauswahl und „Neue Kategorie anlegen …“, Ladefehler des Katalogs.

const HAUSHALT = '/finanzen/konten/haushalt';

/** Öffnet den Dialog einer Buchung, bis 900 px über den Stift, breit über „…“ an der Zeile. */
async function buchungOeffnen(page: Page, buchung: string) {
  if ((page.viewportSize()?.width ?? 0) > 900) {
    await page.getByRole('button', { name: `Aktionen für ${buchung}` }).click();
    await page.getByRole('menuitem', { name: 'Bearbeiten', exact: true }).click();
  } else {
    await page.getByRole('button', { name: `Bearbeiten: ${buchung}` }).click();
  }
}

export const BUCHUNG_KATEGORIE_SZENARIEN: Record<string, Szenario> = {
  'buchung-kategorie-neu': {
    beschreibung:
      '„Neue Kategorie anlegen …“ im Dialog der Buchung „Drogerie am Markt“: Name und Farbe, Art aus der Buchung (KontoKategorieNeu)',
    pfad: HAUSHALT,
    schritte: async (page) => {
      await buchungOeffnen(page, 'Drogerie am Markt vom 16.12.2026');
      await page
        .getByLabel('Kategorie (optional)')
        .selectOption({ label: 'Neue Kategorie anlegen …' });
      await page.getByText('Als Ausgabe für Buchungen.').waitFor();
    },
  },
  'buchung-kategorie-ladefehler': {
    beschreibung:
      'Dialog einer Buchung, die Kategorien lassen sich nicht laden: „Erneut versuchen“',
    pfad: HAUSHALT,
    schritte: async (page) => {
      await page.route(/\/api\/kategorien(\?.*)?$/, (route) =>
        problem(route, 500, 'INTERNER_FEHLER'),
      );
      await buchungOeffnen(page, 'Drogerie am Markt vom 16.12.2026');
      await page
        .getByText('Die Kategorien konnten nicht geladen werden.', { exact: false })
        .waitFor();
    },
  },
};
