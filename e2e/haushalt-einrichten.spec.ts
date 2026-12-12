import { expect, Page, test } from '@playwright/test';
import { backendSimulieren, MAX, nutzerKnopf, toasts } from './backend-mock';

const einrichten = (page: Page) => page.getByRole('button', { name: 'Haushalt einrichten' });

async function anmelden(page: Page) {
  await page.getByLabel('E-Mail-Adresse').fill(MAX.email);
  await page.getByLabel('Passwort', { exact: true }).fill('geheim123');
  await page.getByRole('button', { name: 'Login' }).click();
}

test('Login ohne Haushalt führt zu Schritt 2, auch mit returnUrl', async ({ page }) => {
  await backendSimulieren(page, { haushalt: false });
  await page.goto('/vertraege');
  await expect(page).toHaveURL(/\/login\?returnUrl=%2Fvertraege$/);

  await anmelden(page);

  await expect(page).toHaveURL(/\/haushalt-einrichten$/);
  await expect(page.getByRole('heading', { name: 'Haushalt einrichten' })).toBeVisible();
  await expect(page.getByLabel('Währung des Haushalts')).toHaveValue('EUR');
  await expect(page.getByText(`Angemeldet als ${MAX.email}.`)).toBeVisible();

  // Die Shell bleibt zu, bis der Haushalt eingerichtet ist.
  await page.goto('/start');
  await expect(page).toHaveURL(/\/haushalt-einrichten$/);
});

test('mit Haushalt führt Schritt 2 zur Startseite', async ({ page }) => {
  await backendSimulieren(page, { angemeldet: true });
  await page.goto('/haushalt-einrichten');
  await expect(page).toHaveURL(/\/start$/);
});

test('ohne Komponente: Fehler an der Auswahl, Fokus darauf', async ({ page }) => {
  await backendSimulieren(page, { angemeldet: true, haushalt: false });
  await page.goto('/haushalt-einrichten');

  await einrichten(page).click();

  await expect(page.getByRole('alert')).toHaveText('Bitte prüfe die markierten Felder.');
  const erste = page.getByRole('checkbox').first();
  await expect(erste).toBeFocused();
  await expect(erste).toHaveAccessibleDescription('Bitte wähle mindestens eine Komponente aus.');

  await page.getByLabel(/Portfolio/).check();
  await expect(page.locator('#haushalt-komponenten-fehler')).toHaveCount(0);
});

test('Serverfehler als Toast, die Auswahl bleibt', async ({ page }) => {
  await backendSimulieren(page, { angemeldet: true, haushalt: false });
  await page.route('/api/haushalt', (route) =>
    route.request().method() === 'POST'
      ? route.fulfill({ status: 502, body: '' })
      : route.fallback(),
  );
  await page.goto('/haushalt-einrichten');
  await page.getByLabel('Währung des Haushalts').selectOption('USD');
  await page.getByLabel(/Portfolio/).check();

  await einrichten(page).click();

  await expect(toasts(page).getByRole('alert')).toContainText(
    'Dein Haushalt konnte nicht eingerichtet werden.',
  );
  await expect(page).toHaveURL(/\/haushalt-einrichten$/);
  await expect(page.getByLabel('Währung des Haushalts')).toHaveValue('USD');
  await expect(page.getByLabel(/Portfolio/)).toBeChecked();
  await expect(einrichten(page)).toBeEnabled();
});

test('gibt es den Haushalt schon (409), geht es zur Startseite', async ({ page }) => {
  await backendSimulieren(page, { angemeldet: true, haushalt: false });
  await page.goto('/haushalt-einrichten');
  await expect(einrichten(page)).toBeEnabled();
  await page.route('/api/haushalt', (route) =>
    route.request().method() === 'POST'
      ? route.fulfill({
          status: 409,
          contentType: 'application/problem+json',
          json: { code: 'KONFLIKT' },
        })
      : route.fallback(),
  );
  // Der Haushalt entsteht „in einem anderen Tab“: Die Komponenten laden danach wieder.
  await page.route('/api/nutzer/ich/komponenten', (route) =>
    route.fulfill({ json: { komponenten: ['VERTRAGSUEBERSICHT'], version: 0 } }),
  );
  await page.getByLabel(/Portfolio/).check();
  await einrichten(page).click();

  await expect(page).toHaveURL(/\/start$/);
});

test('ohne Datenbank ist das Einrichten gesperrt', async ({ page }) => {
  await backendSimulieren(page, { angemeldet: true, haushalt: false, datenbank: false });
  await page.goto('/haushalt-einrichten');

  await expect(page.getByRole('alert')).toHaveText('Einrichten gerade nicht möglich.');
  await expect(einrichten(page)).toBeDisabled();
});

test('Abmelden in Schritt 2, beim nächsten Login geht es dort weiter', async ({ page }) => {
  await backendSimulieren(page, { angemeldet: true, haushalt: false });
  await page.goto('/haushalt-einrichten');

  await page.getByRole('button', { name: 'Abmelden' }).click();

  await expect(page).toHaveURL(/\/login$/);
  await expect(toasts(page).getByRole('status')).toHaveText('Erfolg: Du wurdest abgemeldet.');
  await anmelden(page);
  await expect(page).toHaveURL(/\/haushalt-einrichten$/);
});

test('Impressum aus Schritt 2: Nutzermenü ohne Einstellungen, zurück zu Schritt 2', async ({
  page,
}) => {
  await backendSimulieren(page, { angemeldet: true, haushalt: false });
  await page.goto('/haushalt-einrichten');
  await page
    .getByRole('navigation', { name: 'Rechtliches' })
    .getByRole('link', { name: 'Impressum' })
    .click();
  await expect(page).toHaveURL(/\/impressum$/);

  await nutzerKnopf(page).click();
  const menue = page.getByRole('dialog', { name: 'Dein Konto' });
  await expect(menue.getByRole('button', { name: 'Abmelden' })).toBeVisible();
  await expect(menue.getByRole('link', { name: 'Einstellungen' })).toHaveCount(0);
  await page.keyboard.press('Escape');

  await page.getByRole('link', { name: 'Zurück zu Haushalt einrichten' }).click();
  await expect(page).toHaveURL(/\/haushalt-einrichten$/);
});

test('Sitzung abgelaufen: zum Login mit Rücksprung zu Schritt 2', async ({ page }) => {
  await backendSimulieren(page, { angemeldet: true, haushalt: false });
  await page.goto('/haushalt-einrichten');
  // Erst wenn die Seite steht: Sonst trifft schon ihr eigenes Laden auf den 401.
  await expect(page.getByLabel(/Portfolio/)).toBeVisible();
  // Die Session ist im Backend abgelaufen.
  for (const pfad of ['/api/haushalt', '/api/nutzer/ich']) {
    await page.route(pfad, (route) =>
      route.fulfill({
        status: 401,
        contentType: 'application/problem+json',
        json: { code: 'NICHT_ANGEMELDET' },
      }),
    );
  }
  await page.getByLabel(/Portfolio/).check();
  await einrichten(page).click();

  await expect(page).toHaveURL(/\/login\?returnUrl=%2Fhaushalt-einrichten&grund=sitzung$/);
  await expect(toasts(page).getByRole('alert')).toHaveCount(0);
});

test(
  'auf dem Handy ohne Tab-Leiste, einrichten führt zur Startseite',
  { tag: '@mobil' },
  async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await backendSimulieren(page, { angemeldet: true, haushalt: false });
    await page.goto('/haushalt-einrichten');

    await expect(page.getByRole('heading', { name: 'Haushalt einrichten' })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Hauptmenü' })).toHaveCount(0);
    await page.getByLabel(/Vertragsübersicht/).check();
    await einrichten(page).click();

    await expect(page).toHaveURL(/\/start$/);
  },
);
