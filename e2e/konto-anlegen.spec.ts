import { expect, Page, test } from '@playwright/test';
import { problem } from './antwort';
import { backendSimulieren, BEISPIEL_BANKKONTEN, toasts } from './backend-mock';

const HINWEIS =
  'Kontoauszüge dieser Bank können wir noch nicht lesen. Buchungen erfasst du von Hand.';
const IBAN_DEUTSCHE_BANK = 'DE89370400440532013000';

/** Pflichtfelder wie im Artboard „Konto anlegen“: Tagesgeld „Rücklagen“ bei der Deutschen Bank. */
async function ausfuellen(page: Page, iban = 'DE67100700000009876543') {
  await page.getByLabel('Bank *').selectOption({ label: 'Deutsche Bank' });
  await page.getByLabel('Kontoname *').fill('Rücklagen');
  await page.getByLabel('Kontotyp *').selectOption({ label: 'Tagesgeld' });
  await page.getByLabel('Zinssatz pro Jahr').fill('2,25');
  await page.getByLabel('IBAN *').fill(iban);
}

const speichern = (page: Page) => page.getByRole('button', { name: 'Konto speichern' });
const fehlerAm = (page: Page, label: string) =>
  page
    .locator('.feld')
    .filter({ has: page.getByLabel(label) })
    .locator('.feldfehler');

test.describe('Konto anlegen', () => {
  test('„Konto anlegen“ in der Finanzübersicht öffnet das Formular, vorbelegt mit der Währung', async ({
    page,
  }) => {
    await backendSimulieren(page, {
      angemeldet: true,
      bankkonten: BEISPIEL_BANKKONTEN,
      waehrung: 'CHF',
    });
    await page.goto('/finanzen');
    await page.getByRole('link', { name: 'Konto anlegen' }).click();

    await expect(page).toHaveURL(/\/finanzen\/konten\/neu$/);
    await expect(page).toHaveTitle(/Konto anlegen/);
    await expect(page.getByLabel('Währung *')).toHaveValue('CHF');
    await expect(page.getByLabel('Bank *').locator('option')).toHaveText([
      'Bitte wählen',
      'ING',
      'Deutsche Bank',
      'FNZ Bank',
      'Andere Bank …',
    ]);
    // Inhaber und Sichtbarkeit entfallen, solange der Haushalt aus einer Person besteht.
    await expect(page.getByText('Inhaber')).toHaveCount(0);
  });

  test('legt ein Konto an: Toast, Finanzübersicht mit dem neuen Konto', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true, bankkonten: BEISPIEL_BANKKONTEN });
    await page.goto('/finanzen/konten/neu');
    await ausfuellen(page);
    await expect(page.getByLabel('IBAN *')).toHaveValue('DE67 1007 0000 0009 8765 43');

    const anfrage = page.waitForRequest(
      (r) => r.method() === 'POST' && r.url().endsWith('/api/finanzen/bankkonten'),
    );
    await speichern(page).click();
    expect((await anfrage).postDataJSON()).toEqual({
      bankSchluessel: 'DEUTSCHE_BANK',
      bankName: null,
      name: 'Rücklagen',
      kontotyp: 'TAGESGELD',
      waehrung: 'EUR',
      iban: 'DE67 1007 0000 0009 8765 43',
      zinssatz: '2.25',
    });

    await expect(page).toHaveURL(/\/finanzen$/);
    await expect(toasts(page).getByText('„Rücklagen“ wurde angelegt.')).toBeVisible();
    const karte = page.getByRole('region', { name: 'Deutsche Bank' });
    await expect(karte.locator('.name')).toHaveText(['Mein Girokonto', 'Rücklagen']);
    await expect(page.getByRole('dialog', { name: 'Änderungen verwerfen?' })).toHaveCount(0);
  });

  test('zeigt den Hinweis zu den Kontoauszügen; „Andere Bank …“ öffnet ein Textfeld', async ({
    page,
  }) => {
    await backendSimulieren(page, { angemeldet: true });
    await page.goto('/finanzen/konten/neu');
    await expect(page.getByText(HINWEIS)).toHaveCount(0);

    await page.getByLabel('Bank *').selectOption({ label: 'ING' });
    await expect(page.getByLabel('Bank *')).toHaveAccessibleDescription(HINWEIS);

    await page.getByLabel('Bank *').selectOption({ label: 'Andere Bank …' });
    const name = page.getByLabel('Name der Bank *');
    await expect(name).toBeVisible();
    await expect(name).toHaveAccessibleDescription(HINWEIS);
  });

  test('Girokonto ohne Zinssatz (KA-11)', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true });
    await page.goto('/finanzen/konten/neu');
    await expect(page.getByLabel('Zinssatz pro Jahr')).toHaveCount(0);
    await page.getByLabel('Kontotyp *').selectOption({ label: 'Sparkonto' });
    await expect(page.getByLabel('Zinssatz pro Jahr')).toBeVisible();
    await page.getByLabel('Kontotyp *').selectOption({ label: 'Girokonto' });
    await expect(page.getByLabel('Zinssatz pro Jahr')).toHaveCount(0);
  });

  test('fehlende Pflichtfelder: Box, Texte an den Feldern, Fokus und keine Anfrage', async ({
    page,
  }) => {
    let gesendet = false;
    page.on('request', (r) => {
      if (r.method() === 'POST' && r.url().endsWith('/api/finanzen/bankkonten')) gesendet = true;
    });
    await backendSimulieren(page, { angemeldet: true });
    await page.goto('/finanzen/konten/neu');
    await page.getByLabel('IBAN *').fill('DE98 3704 0044 0532 0130 00');
    await speichern(page).click();

    await expect(page.getByText('Bitte prüfe die markierten Felder.')).toBeVisible();
    await expect(fehlerAm(page, 'Bank *')).toHaveText('Bitte wähle eine Bank.');
    await expect(fehlerAm(page, 'Kontoname *')).toHaveText('Bitte gib einen Kontonamen ein.');
    await expect(fehlerAm(page, 'Kontotyp *')).toHaveText('Bitte wähle einen Kontotyp.');
    await expect(fehlerAm(page, 'IBAN *')).toHaveText(
      'Diese IBAN ist ungültig. Bitte prüfe deine Eingabe.',
    );
    await expect(page.getByLabel('Bank *')).toBeFocused();
    expect(gesendet).toBe(false);
  });

  test('Fehler des Backends am Feld: Bank und IBAN passen nicht, IBAN vergeben, bekannte Bank als Name', async ({
    page,
  }) => {
    await backendSimulieren(page, { angemeldet: true, bankkonten: BEISPIEL_BANKKONTEN });
    await page.goto('/finanzen/konten/neu');

    // IBAN der ING (Bankleitzahl 500 105 17) bei der Deutschen Bank (KA-12).
    await ausfuellen(page, 'DE02500105170137075030');
    await speichern(page).click();
    await expect(fehlerAm(page, 'IBAN *')).toHaveText(
      'Diese IBAN gehört zu einer anderen Bank: ING. Bitte wähle sie oben aus.',
    );
    await expect(page.getByLabel('IBAN *')).toBeFocused();
    await expect(page).toHaveURL(/\/finanzen\/konten\/neu$/);

    // Schon im Haushalt (KA-10).
    await page.getByLabel('IBAN *').fill(IBAN_DEUTSCHE_BANK);
    await expect(fehlerAm(page, 'IBAN *')).toHaveCount(0);
    await speichern(page).click();
    await expect(fehlerAm(page, 'IBAN *')).toHaveText('Diese IBAN hast du schon angelegt.');

    await page.getByLabel('Bank *').selectOption({ label: 'Andere Bank …' });
    await page.getByLabel('Name der Bank *').fill('ing');
    await speichern(page).click();
    await expect(fehlerAm(page, 'Name der Bank *')).toHaveText(
      'Diese Bank kennen wir schon. Bitte wähle oben die ING.',
    );
  });

  test('Serverfehler: Fehler-Toast, Eingaben bleiben, erneutes Speichern klappt', async ({
    page,
  }) => {
    await backendSimulieren(page, { angemeldet: true });
    await page.goto('/finanzen/konten/neu');
    await ausfuellen(page);
    await page.route(
      '/api/finanzen/bankkonten',
      (route) =>
        route.request().method() === 'POST'
          ? problem(route, 500, 'INTERNER_FEHLER', 'Boom in English')
          : route.fallback(),
      { times: 1 },
    );
    await speichern(page).click();

    const fehler = toasts(page).getByRole('alert');
    await expect(fehler).toContainText('Dein Konto konnte nicht gespeichert werden.');
    await expect(page.getByText('Boom in English')).toHaveCount(0);
    await expect(page.getByLabel('Kontoname *')).toHaveValue('Rücklagen');

    await speichern(page).click();
    await expect(page).toHaveURL(/\/finanzen$/);
  });

  test('fragt beim Verlassen mit Eingaben nach', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true });
    await page.goto('/finanzen/konten/neu');
    await page.getByLabel('Kontoname *').fill('Halb getippt');
    await page.getByRole('button', { name: 'Abbrechen' }).click();

    const dialog = page.getByRole('dialog', { name: 'Änderungen verwerfen?' });
    await expect(dialog).toContainText('Deine Eingaben wurden noch nicht gespeichert.');
    await dialog.getByRole('button', { name: 'Weiter bearbeiten' }).click();
    await expect(page.getByLabel('Kontoname *')).toHaveValue('Halb getippt');

    await page.getByRole('button', { name: 'Abbrechen' }).click();
    await dialog.getByRole('button', { name: 'Verwerfen' }).click();
    await expect(page).toHaveURL(/\/finanzen$/);
  });

  test('lässt sich nicht laden: Hinweis und erneuter Versuch', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true });
    await page.route('/api/finanzen/banken', (route) => problem(route, 500, 'INTERNER_FEHLER'), {
      times: 1,
    });
    await page.goto('/finanzen/konten/neu');
    await expect(page.getByText('Das Formular konnte nicht geladen werden.')).toBeVisible();
    await page.getByRole('button', { name: 'Erneut versuchen' }).click();
    await expect(page.getByLabel('Bank *')).toBeVisible();
  });

  test('Feldfehler auf Englisch', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true, konto: { sprache: 'en', format: 'en-GB' } });
    await page.goto('/finanzen/konten/neu');
    await page.getByLabel('Account type *').selectOption({ label: 'Fixed-term deposit' });
    await page.getByLabel('Interest rate per year').fill('2,5');
    await page.getByRole('button', { name: 'Save account' }).click();

    await expect(fehlerAm(page, 'Bank *')).toHaveText('Please select a bank.');
    await expect(fehlerAm(page, 'Account name *')).toHaveText('Please enter an account name.');
    await expect(fehlerAm(page, 'Interest rate per year')).toHaveText(
      'Please enter a valid interest rate, e.g. 2.25.',
    );
    await expect(fehlerAm(page, 'IBAN *')).toHaveText('Please enter the IBAN.');
  });

  test('bis 900 px: eigene Leiste mit „Sichern“', { tag: '@mobil' }, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await backendSimulieren(page, { angemeldet: true });
    await page.goto('/finanzen/konten/neu');
    await expect(speichern(page)).toBeHidden();
    await ausfuellen(page);
    await page.getByRole('button', { name: 'Sichern' }).click();
    await expect(page).toHaveURL(/\/finanzen$/);
    await expect(toasts(page).getByText('„Rücklagen“ wurde angelegt.')).toBeInViewport();
  });
});
