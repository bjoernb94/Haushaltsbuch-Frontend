import { expect, Page, test } from '@playwright/test';
import { problem } from './antwort';
import { backendSimulieren, BEISPIEL_BANKKONTEN, toasts } from './backend-mock';

const HAUSHALTSKONTO = '/finanzen/konten/haushalt/bearbeiten';

/** „Haushaltskonto“ wie im Artboard „Konto bearbeiten“: Buchungen und Importe sperren Währung und IBAN. */
const MIT_BUCHUNGEN = BEISPIEL_BANKKONTEN.map((konto) =>
  konto.id === 'haushalt'
    ? { ...konto, waehrungAenderbar: false, ibanAenderbar: false, anzahlBuchungen: 1213 }
    : konto,
);

const speichern = (page: Page) => page.getByRole('button', { name: 'Konto speichern' });
const loeschDialog = (page: Page) =>
  page.getByRole('dialog', { name: '„Haushaltskonto“ löschen?' });

test.describe('Konto bearbeiten', () => {
  test('„…“ am Konto in der Finanzübersicht öffnet das ausgefüllte Formular (KB-2)', async ({
    page,
  }) => {
    await backendSimulieren(page, { angemeldet: true, bankkonten: BEISPIEL_BANKKONTEN });
    await page.goto('/finanzen');
    await page.getByRole('button', { name: 'Aktionen für Haushaltskonto' }).click();
    await page.getByRole('menuitem', { name: 'Konto bearbeiten' }).click();

    await expect(page).toHaveURL(/\/finanzen\/konten\/haushalt\/bearbeiten$/);
    await expect(page).toHaveTitle(/Konto bearbeiten/);
    await expect(page.getByLabel('Bank *')).toHaveValue('schluessel:ING');
    await expect(page.getByLabel('Kontoname *')).toHaveValue('Haushaltskonto');
    await expect(page.getByLabel('IBAN *')).toHaveValue('DE41 5001 0517 0123 4567 89');
  });

  test('speichert: Toast, zurück zum Konto mit dem neuen Namen (KB-3)', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true, bankkonten: BEISPIEL_BANKKONTEN });
    await page.goto(HAUSHALTSKONTO);
    await page.getByLabel('Kontoname *').fill('Gemeinsames Konto');

    const anfrage = page.waitForRequest((r) => r.method() === 'PUT');
    await speichern(page).click();
    expect((await anfrage).postDataJSON()).toMatchObject({ version: 0, name: 'Gemeinsames Konto' });

    await expect(page).toHaveURL(/\/finanzen\/konten\/haushalt$/);
    await expect(toasts(page).getByText('„Gemeinsames Konto“ wurde gespeichert.')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: 'Gemeinsames Konto' })).toBeVisible();
  });

  test('zeigt gesperrte Währung und IBAN nur zum Lesen (KB-4, KB-8)', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true, bankkonten: MIT_BUCHUNGEN });
    await page.goto(HAUSHALTSKONTO);
    await expect(page.getByLabel('Währung *')).toHaveJSProperty('readOnly', true);
    await expect(page.getByLabel('Währung *')).toHaveValue('EUR – Euro');
    await expect(
      page.getByText('Lässt sich nicht mehr ändern, weil das Konto schon Buchungen hat.'),
    ).toBeVisible();
    await expect(page.getByLabel('IBAN *')).toHaveJSProperty('readOnly', true);
    await expect(
      page.getByText('Lässt sich nicht mehr ändern, weil es schon Importe gibt.'),
    ).toBeVisible();

    await speichern(page).click();
    await expect(page).toHaveURL(/\/finanzen\/konten\/haushalt$/);
  });

  test('verwirft bei 409 die Eingaben und lädt den aktuellen Stand', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true, bankkonten: BEISPIEL_BANKKONTEN });
    await page.goto(HAUSHALTSKONTO);
    await page.getByLabel('Kontoname *').fill('Meine Eingabe');
    await page.route(/\/api\/finanzen\/bankkonten\/haushalt$/, (route) =>
      route.request().method() === 'PUT'
        ? problem(route, 409, 'KONFLIKT', 'Version is outdated.')
        : route.fallback(),
    );
    await speichern(page).click();

    await expect(
      toasts(page).getByText(
        'Das Konto wurde inzwischen geändert. Bitte prüfen und erneut bearbeiten.',
      ),
    ).toBeVisible();
    await expect(page.getByLabel('Kontoname *')).toHaveValue('Haushaltskonto');
    await expect(page).toHaveURL(/\/bearbeiten$/);
  });

  test('löscht nach der Rückfrage mit Name und Anzahl der Buchungen (KB-6)', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true, bankkonten: MIT_BUCHUNGEN });
    await page.goto(HAUSHALTSKONTO);
    await page.getByRole('button', { name: 'Konto löschen' }).click();

    const dialog = loeschDialog(page);
    await expect(dialog).toContainText('Das Konto und 1.213 Buchungen werden endgültig gelöscht.');
    await expect(dialog.getByRole('button', { name: 'Abbrechen' })).toBeFocused();
    await dialog.getByRole('button', { name: 'Konto löschen' }).click();

    await expect(page).toHaveURL(/\/finanzen$/);
    await expect(toasts(page).getByText('„Haushaltskonto“ wurde gelöscht.')).toBeVisible();
    await expect(page.getByRole('region', { name: 'ING' }).locator('.name')).toHaveText([
      'Urlaubskasse',
    ]);
  });

  test('lässt die Rückfrage nach einem Fehler beim Löschen offen', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true, bankkonten: MIT_BUCHUNGEN });
    await page.goto(HAUSHALTSKONTO);
    await page.route(/\/api\/finanzen\/bankkonten\/haushalt\?/, (route) =>
      route.request().method() === 'DELETE'
        ? problem(route, 500, 'INTERNER_FEHLER', 'Internal error.')
        : route.fallback(),
    );
    await page.getByRole('button', { name: 'Konto löschen' }).click();
    await loeschDialog(page).getByRole('button', { name: 'Konto löschen' }).click();

    await expect(
      toasts(page).getByText('„Haushaltskonto“ konnte nicht gelöscht werden.'),
    ).toBeVisible();
    await expect(loeschDialog(page)).toBeVisible();
    await expect(page).toHaveURL(/\/bearbeiten$/);
  });

  test('bis 900 px: eigene Leiste mit „Sichern“', { tag: '@mobil' }, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await backendSimulieren(page, { angemeldet: true, bankkonten: BEISPIEL_BANKKONTEN });
    await page.goto(HAUSHALTSKONTO);
    await expect(speichern(page)).toBeHidden();
    await page.getByLabel('Kontoname *').fill('Gemeinsames Konto');
    await page.getByRole('button', { name: 'Sichern' }).click();
    await expect(page).toHaveURL(/\/finanzen\/konten\/haushalt$/);
    await expect(toasts(page).getByText('„Gemeinsames Konto“ wurde gespeichert.')).toBeInViewport();
  });
});
