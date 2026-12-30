import { expect, Page, test } from '@playwright/test';
import type { VertragAntwort } from '../src/app/core/api/api';
import { antwort, problem, TRACE_ID } from './antwort';
import { backendSimulieren, BEISPIEL_VERTRAEGE, toasts } from './backend-mock';

const KFZ = 'Kfz-Versicherung';
const ERSTE_NACH_KFZ = 'Fitnessstudio am Park';
const LETZTE = 'Stellplatz Wohnmobil';

const zeile = (page: Page, name: string) =>
  page.locator('app-vertrag-zeile').filter({ hasText: name });
const dialog = (page: Page, name: string) =>
  page.getByRole('dialog', { name: `„${name}“ löschen?` });
const mehr = (page: Page, name: string) =>
  page.getByRole('button', { name: `Aktionen für ${name}` });

/** Über das Menü der Zeile. */
async function loeschenFragen(page: Page, name: string) {
  await mehr(page, name).click();
  await page.getByRole('menuitem', { name: 'Löschen' }).click();
}

async function loeschenBestaetigen(page: Page, name = KFZ) {
  await loeschenFragen(page, name);
  await dialog(page, name).getByRole('button', { name: 'Ja, löschen' }).click();
}

test.describe('Vertrag löschen', () => {
  test.beforeEach(async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true, vertraege: BEISPIEL_VERTRAEGE });
    await page.goto('/vertraege');
  });

  test('der Dialog nennt den Vertrag, „Abbrechen“ hat den ersten Fokus', async ({ page }) => {
    let anfragen = 0;
    page.on('request', (r) => {
      if (r.method() === 'DELETE') anfragen++;
    });
    await loeschenFragen(page, KFZ);
    await expect(dialog(page, KFZ)).toBeVisible();
    await expect(dialog(page, KFZ)).toContainText('Das lässt sich nicht rückgängig machen.');
    const abbrechen = dialog(page, KFZ).getByRole('button', { name: 'Abbrechen' });
    await expect(abbrechen).toBeFocused();

    await abbrechen.click();
    await expect(dialog(page, KFZ)).toHaveCount(0);
    await expect(mehr(page, KFZ)).toBeFocused();

    await loeschenFragen(page, KFZ);
    await expect(dialog(page, KFZ)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog(page, KFZ)).toHaveCount(0);
    expect(anfragen).toBe(0);
    await expect(zeile(page, KFZ)).toBeVisible();
  });

  test('schickt die Version, entfernt die Zeile und lädt die Kennzahlen neu', async ({ page }) => {
    await expect(page.getByText('Laufende Verträge6')).toBeVisible();
    const anfrage = page.waitForRequest((r) => r.method() === 'DELETE');
    await loeschenBestaetigen(page);
    expect(new URL((await anfrage).url()).search).toBe('?version=0');

    await expect(page.locator('app-vertrag-zeile .name', { hasText: KFZ })).toHaveCount(0);
    await expect(page.locator('app-vertrag-zeile')).toHaveCount(BEISPIEL_VERTRAEGE.length - 1);
    await expect(page.getByText('Laufende Verträge5')).toBeVisible();
  });

  test('meldet es als Toast, die Seite springt nicht, der Fokus geht zum nächsten Vertrag', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1280, height: 500 });
    await mehr(page, 'Rundfunkbeitrag').scrollIntoViewIfNeeded();
    await loeschenFragen(page, 'Rundfunkbeitrag');
    const vorher = await page.evaluate(() => window.scrollY);
    await dialog(page, 'Rundfunkbeitrag').getByRole('button', { name: 'Ja, löschen' }).click();

    const toast = toasts(page).getByRole('status');
    await expect(toast).toHaveText('Erfolg: „Rundfunkbeitrag“ wurde gelöscht.');
    await expect(toast).toBeInViewport();
    await expect(page.locator('app-vertrag-zeile')).toHaveCount(BEISPIEL_VERTRAEGE.length - 1);
    await expect(mehr(page, 'Sprachschule')).toBeFocused();
    expect(await page.evaluate(() => window.scrollY)).toBe(vorher);
    await expect(page.locator('app-vertrag-zeile').getByRole('status')).toHaveCount(0);
  });

  test('beim letzten Vertrag geht der Fokus zum davor', async ({ page }) => {
    await loeschenBestaetigen(page, LETZTE);
    await expect(toasts(page)).toContainText(`„${LETZTE}“ wurde gelöscht.`);
    await expect(mehr(page, 'Cloud-Speicher 2 TB')).toBeFocused();
  });

  test('der letzte verbleibende Vertrag: Leerzustand, Fokus auf „Ersten Vertrag anlegen“', async ({
    page,
  }) => {
    for (const name of [
      KFZ,
      ERSTE_NACH_KFZ,
      'Rundfunkbeitrag',
      'Sprachschule',
      'Internet',
      'Streamingdienst',
      'Software GmbH',
      'Zeitschriften-Abo',
      'Mobilfunk GmbH',
      'Cloud-Speicher 2 TB',
    ]) {
      await loeschenBestaetigen(page, name);
      await expect(toasts(page).getByText(`„${name}“ wurde gelöscht.`)).toBeVisible();
    }
    // Höchstens drei Toasts, die übrigen stehen im Center.
    expect(await toasts(page).getByRole('status').count()).toBeLessThanOrEqual(3);
    await loeschenBestaetigen(page, LETZTE);
    await expect(page.getByText('Noch keine Verträge')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Ersten Vertrag anlegen' })).toBeFocused();
  });

  test('404 gilt als gelöscht, ohne Fehlermeldung', async ({ page }) => {
    // Erst wenn die Liste da ist, sonst träfe die Umleitung unten schon das erste Laden.
    await expect(mehr(page, KFZ)).toBeVisible();
    await page.route('/api/vertraege/kfz?version=0', (route) =>
      problem(route, 404, 'NICHT_GEFUNDEN', 'English detail'),
    );
    await page.route('/api/vertraege', (route) =>
      antwort<VertragAntwort[]>(
        route,
        BEISPIEL_VERTRAEGE.filter((v) => v.id !== 'kfz'),
      ),
    );
    await loeschenBestaetigen(page);
    await expect(page.getByText(`„${KFZ}“ wurde gelöscht.`)).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
  });

  test('409: Info-Toast, der Vertrag bleibt', async ({ page }) => {
    await page.route('/api/vertraege/kfz?version=0', (route) =>
      problem(route, 409, 'KONFLIKT', 'English detail'),
    );
    await loeschenBestaetigen(page);
    await expect(toasts(page).getByRole('status')).toHaveText(
      'Info: Der Vertrag wurde inzwischen geändert. Bitte prüfen und erneut löschen.',
    );
    await expect(page.locator('app-vertrag-zeile')).toHaveCount(BEISPIEL_VERTRAEGE.length);
  });

  test('Serverfehler: allgemeiner Text, `detail` wird nie gezeigt, erneut möglich', async ({
    page,
    context,
    browserName,
  }) => {
    // Headless erlaubt nur Chromium das Kopieren nicht von selbst; Firefox und WebKit kennen die Berechtigung nicht.
    const chromium = browserName === 'chromium';
    if (chromium) {
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    }
    await page.route(
      '/api/vertraege/kfz?version=0',
      (route) => problem(route, 500, 'INTERNER_FEHLER', 'English detail'),
      { times: 1 },
    );
    await loeschenBestaetigen(page);
    // Fehler bleiben stehen, bis man sie schließt.
    await expect(toasts(page).getByRole('alert')).toContainText(
      'Fehler: Der Vertrag konnte nicht gelöscht werden.',
    );
    await expect(toasts(page).getByRole('alert')).toContainText(
      'Es ist ein unerwarteter Fehler aufgetreten. Bitte versuche es erneut.',
    );
    await expect(page.getByText('English detail')).toHaveCount(0);
    // Die Trace-ID des Backends, ganz und zum Kopieren, damit man sie dem Betreiber nennen kann.
    await expect(toasts(page).getByRole('alert').locator('app-fehler-id')).toContainText(
      `Fehler-ID Kopieren ${TRACE_ID}`,
    );
    await toasts(page).getByRole('button', { name: 'Fehler-ID kopieren' }).click();
    await expect(toasts(page).getByRole('button', { name: 'Fehler-ID kopieren' })).toHaveText(
      'Kopiert',
    );
    if (chromium) {
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(TRACE_ID);
    }

    await loeschenBestaetigen(page);
    await expect(toasts(page).getByText(`„${KFZ}“ wurde gelöscht.`)).toBeVisible();
    await expect(toasts(page).getByRole('alert')).toHaveCount(1);
  });

  test('aus den Details: fragt, löscht und schließt sie', async ({ page }) => {
    await page.getByRole('button', { name: `Details zu ${KFZ} anzeigen` }).click();
    const details = page.getByRole('complementary', { name: KFZ });
    await details.getByRole('button', { name: 'Vertrag löschen' }).click();
    await dialog(page, KFZ).getByRole('button', { name: 'Ja, löschen' }).click();
    await expect(page).toHaveURL(/\/vertraege$/);
    await expect(page.getByRole('complementary')).toHaveCount(0);
    await expect(page.getByText(`„${KFZ}“ wurde gelöscht.`)).toBeVisible();
    await expect(page.getByText('Diesen Vertrag gibt es nicht mehr.')).toHaveCount(0);
  });

  test('„Abbrechen“ in den Details lässt sie offen', async ({ page }) => {
    await page.goto('/vertraege/kfz');
    const details = page.getByRole('complementary', { name: KFZ });
    await details.getByRole('button', { name: 'Vertrag löschen' }).click();
    await dialog(page, KFZ).getByRole('button', { name: 'Abbrechen' }).click();
    await expect(details).toBeVisible();
    await expect(details.getByRole('button', { name: 'Vertrag löschen' })).toBeFocused();
  });

  test('auf dem Handy passt alles in die Breite', { tag: '@mobil' }, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto('/vertraege/kfz');
    await page
      .getByRole('complementary', { name: KFZ })
      .getByRole('button', { name: 'Vertrag löschen' })
      .click();
    await expect(dialog(page, KFZ)).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
  });
});
