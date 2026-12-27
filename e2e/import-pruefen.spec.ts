import { expect, Page, test } from '@playwright/test';
import type { KontoimportVorschauAntwort } from '../src/app/core/api/api';
import {
  VERGLEICH,
  VORSCHAU,
  VORSCHAU_KLEIN,
  VORSCHAU_UNLESBAR,
} from '../src/app/features/finanzen/import/pruefen/vorschau-testdaten';
import { backendSimulieren, BEISPIEL_BANKKONTEN, toasts } from './backend-mock';
import type { SimuliertesKonto } from './finanzen-mock';

// „Import prüfen“, Schritt 2 von 2 (PR-1 bis PR-13, KS-3, KS-13): Überblick, Kontostand und Importieren.

/** Das Girokonto mit dem gelesenen Import {@code offen} und dieser Vorschau. */
const mitVorschau = (vorschau: KontoimportVorschauAntwort, mehr: Partial<SimuliertesKonto> = {}) =>
  BEISPIEL_BANKKONTEN.map((k) =>
    k.id === 'giro'
      ? {
          ...k,
          offenerImport: { id: 'offen', zustand: 'PRUEFEN' as const },
          importDateien: [],
          importVorschau: structuredClone({ ...vorschau, id: 'offen' }),
          ...mehr,
        }
      : k,
  );

const kennzahl = (page: Page, name: string) =>
  page.locator('.kennzahl').filter({ hasText: name }).locator('b');

/** Ab 901 px der Knopf im Fuß, bis 900 px „Importieren“ in der Leiste. */
const importieren = (page: Page) =>
  page
    .getByRole('button', { name: /^(.* importieren|Importieren)$/ })
    .filter({ visible: true })
    .first();

test.describe('Import prüfen', () => {
  test('zeigt den Überblick und importiert, danach das Konto mit Toast (PR-1, PR-7)', async ({
    page,
  }) => {
    await backendSimulieren(page, { angemeldet: true, bankkonten: mitVorschau(VORSCHAU) });
    await page.goto('/finanzen/importe/offen');

    await expect(page.getByRole('heading', { name: 'Import prüfen', level: 1 })).toBeVisible();
    await expect(page.getByRole('banner').getByText('Schritt 2 von 2')).toBeVisible();
    await expect(
      page.getByText('Mein Girokonto · Deutsche Bank · 48 von 50 Dateien'),
    ).toBeVisible();
    await expect(kennzahl(page, 'Neue Buchungen')).toHaveText('1.210');
    await expect(kennzahl(page, 'Kontostand danach')).toHaveText('2.480,50 €');
    await expect(page.getByRole('heading', { name: '2 Dateien werden ausgelassen' })).toBeVisible();
    await expect(
      page.getByText('Kontoauszug_2024-08.pdf ist mit einem Passwort geschützt'),
    ).toBeVisible();
    await expect(page.getByText('Ausgleich August 2024')).toBeVisible();

    await page.getByRole('button', { name: /^2024/ }).click();
    await expect(page.getByText('mit Passwort')).toBeVisible();

    await page.getByRole('button', { name: '1.210 Buchungen importieren' }).click();
    await expect(page).toHaveURL(/\/finanzen\/konten\/giro$/);
    await expect(toasts(page).getByText('1.210 Buchungen wurden importiert.')).toBeVisible();
    await expect(toasts(page).getByText('2 Dateien wurden ausgelassen.')).toBeVisible();
    await expect(
      page.getByText('Dein letzter Import wartet noch auf deine Bestätigung.'),
    ).toBeHidden();
  });

  test('fragt nach dem Kontostand, bevor importiert wird (KS-3)', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true, bankkonten: mitVorschau(VORSCHAU_KLEIN) });
    await page.goto('/finanzen/importe/offen');
    await expect(kennzahl(page, 'Kontostand danach')).toHaveText('Noch offen');

    await importieren(page).click();
    const feld = page.getByLabel('Kontostand am 18.12.2026 *');
    await expect(page.getByText('Bitte gib den Kontostand ein, z. B. 1.250,00.')).toBeVisible();
    await expect(feld).toBeFocused();

    await feld.fill('1.528,62');
    await feld.blur();
    await expect(kennzahl(page, 'Kontostand danach')).toHaveText('1.528,62 €');
    await importieren(page).click();
    await expect(page).toHaveURL(/\/finanzen\/konten\/giro$/);
    await expect(toasts(page).getByText('6 Buchungen wurden importiert.')).toBeVisible();
  });

  test('vergleicht den Kontostand; „Nein“ fragt nach dem Betrag (KS-13)', async ({ page }) => {
    await backendSimulieren(page, {
      angemeldet: true,
      bankkonten: mitVorschau({ ...VORSCHAU_KLEIN, kontostand: VERGLEICH }),
    });
    await page.goto('/finanzen/importe/offen');
    await expect(
      page.getByRole('heading', { name: 'Waren am 18.12.2026 1.528,62 € auf dem Konto?' }),
    ).toBeVisible();
    await importieren(page).click();
    await expect(page.getByText('Bitte wähle eine Antwort.')).toBeVisible();

    await page.getByLabel('Nein, in der Banking-App steht etwas anderes').check();
    const feld = page.getByLabel('Kontostand am 18.12.2026 *');
    await expect(feld).toBeFocused();
    await feld.fill('1.500');
    await feld.blur();
    await expect(kennzahl(page, 'Kontostand danach')).toHaveText('1.500,00 €');

    await page.getByLabel('Ja, der Betrag stimmt').check();
    await expect(feld).toBeHidden();
    await expect(kennzahl(page, 'Kontostand danach')).toHaveText('1.528,62 €');
    await importieren(page).click();
    await expect(page).toHaveURL(/\/finanzen\/konten\/giro$/);
  });

  test('berechnet bei geändertem Konto neu und importiert erst danach (PR-12)', async ({
    page,
  }) => {
    await backendSimulieren(page, {
      angemeldet: true,
      bankkonten: mitVorschau(VORSCHAU, { importVeraltet: true }),
    });
    await page.goto('/finanzen/importe/offen');
    await page.getByRole('button', { name: '1.210 Buchungen importieren' }).click();
    await expect(
      page.getByText('Dein Konto hat sich inzwischen geändert.', { exact: false }),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/finanzen\/importe\/offen$/);

    await page.getByRole('button', { name: '1.211 Buchungen importieren' }).click();
    await expect(page).toHaveURL(/\/finanzen\/konten\/giro$/);
  });

  test('führt mit „Zurück“ zu Schritt 1 mit den Dateien des Imports (PR-8)', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true, bankkonten: mitVorschau(VORSCHAU) });
    await page.goto('/finanzen/konten/giro');
    await page.getByRole('link', { name: 'Weiter prüfen' }).click();
    await page.getByRole('link', { name: 'Zurück' }).filter({ visible: true }).first().click();
    await expect(page).toHaveURL(/\/finanzen\/importieren\?import=offen&konto=giro$/);
  });

  test('verwirft nach Rückfrage mit „Abbrechen“ (PR-9)', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true, bankkonten: mitVorschau(VORSCHAU) });
    await page.goto('/finanzen/importe/offen');
    await page.locator('.fuss').getByRole('button', { name: 'Abbrechen' }).click();
    await page
      .getByRole('dialog', { name: 'Import verwerfen?' })
      .getByRole('button', { name: 'Verwerfen' })
      .click();
    await expect(page).toHaveURL(/\/finanzen\/konten\/giro$/);
  });

  test('zeigt ohne lesbare Datei nur die Gründe und „Zurück“ (PR-13)', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true, bankkonten: mitVorschau(VORSCHAU_UNLESBAR) });
    await page.goto('/finanzen/importe/offen');
    await expect(page.getByText('Keine deiner Dateien lässt sich importieren.')).toBeVisible();
    await expect(page.getByText('Scan_Oktober.pdf lässt sich nicht lesen')).toBeVisible();
    await expect(page.locator('.kennzahlen')).toHaveCount(0);
    await expect(importieren(page)).toHaveCount(0);
  });

  test('trägt bis 900 px eine eigene Leiste mit „Zurück“ und „Importieren“ @mobil', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 393, height: 852 });
    await backendSimulieren(page, { angemeldet: true, bankkonten: mitVorschau(VORSCHAU) });
    await page.goto('/finanzen/importe/offen');
    const leiste = page.locator('.leiste');
    await expect(leiste.getByRole('heading', { name: 'Import prüfen' })).toBeVisible();
    await expect(leiste.getByRole('link', { name: 'Zurück' })).toBeVisible();
    await expect(page.locator('.fuss')).toBeHidden();
    await leiste.getByRole('button', { name: 'Importieren' }).click();
    await expect(page).toHaveURL(/\/finanzen\/konten\/giro$/);
  });
});
