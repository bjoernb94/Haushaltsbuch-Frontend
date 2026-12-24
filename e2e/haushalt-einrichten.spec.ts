import { expect, Page, test } from '@playwright/test';
import type { HaushaltAntwort } from '../src/app/core/api/api';
import { antwort, problem } from './antwort';
import { backendSimulieren, MAX, nutzerKnopf, toasts } from './backend-mock';

const einrichten = (page: Page) => page.getByRole('button', { name: 'Haushalt einrichten' });

async function anmelden(page: Page) {
  await page.getByLabel('E-Mail-Adresse').fill(MAX.email);
  await page.getByLabel('Passwort', { exact: true }).fill('geheim123');
  await page.getByRole('button', { name: 'Anmelden', exact: true }).click();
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

test('Komponenten heißen wie im Menü, verfügbare vorausgewählt, Platzhalter mit Chip', async ({
  page,
}) => {
  await backendSimulieren(page, { angemeldet: true, haushalt: false });
  await page.goto('/haushalt-einrichten');

  await expect(
    page.getByText('Wähle die Währung und die Komponenten, die du nutzen möchtest.'),
  ).toBeVisible();
  const karten = page.getByRole('checkbox');
  await expect(karten).toHaveCount(4);
  for (const name of ['Finanzübersicht', 'Verträge']) {
    const karte = page.getByRole('checkbox', { name: new RegExp(`^${name}`) });
    await expect(karte).toBeChecked();
    await expect(karte).not.toHaveAccessibleName(/Demnächst verfügbar/);
  }
  for (const name of ['Versorgungsverträge', 'Portfolio']) {
    const karte = page.getByRole('checkbox', { name: new RegExp(`^${name}`) });
    await expect(karte).not.toBeChecked();
    await expect(karte).toHaveAccessibleName(/Demnächst verfügbar/);
  }
});

test('ohne Komponente: Fehler an der Auswahl, Fokus darauf', async ({ page }) => {
  await backendSimulieren(page, { angemeldet: true, haushalt: false });
  await page.goto('/haushalt-einrichten');

  await page.getByRole('checkbox', { name: /^Finanzübersicht/ }).uncheck();
  await page.getByRole('checkbox', { name: /^Verträge/ }).uncheck();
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
  // Der Haushalt entsteht „in einem anderen Tab“: Danach lädt er wieder, samt Komponenten.
  await page.route('/api/haushalt', (route) =>
    route.request().method() === 'POST'
      ? problem(route, 409, 'KONFLIKT')
      : antwort<HaushaltAntwort>(route, {
          waehrung: 'EUR',
          komponenten: ['VERTRAGSUEBERSICHT'],
          version: 0,
        }),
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
    await page.route(pfad, (route) => problem(route, 401, 'NICHT_ANGEMELDET'));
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
    await expect(page.getByRole('checkbox', { name: /^Verträge/ })).toBeChecked();
    await einrichten(page).click();

    await expect(page).toHaveURL(/\/start$/);
  },
);
