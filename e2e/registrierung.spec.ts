import { expect, Page, test } from '@playwright/test';
import { problem } from './antwort';
import { ABGELEHNT, backendSimulieren, PASSWORT_GESPERRT, VERGEBEN } from './backend-mock';

async function ausfuellen(page: Page, email: string) {
  await page.getByLabel('E-Mail-Adresse').fill(email);
  await page.getByLabel('Passwort', { exact: true }).fill('Geheim12!');
  await page.getByLabel('Nachname', { exact: true }).fill('Muster');
  await page.getByLabel('Vorname').fill('Max');
}

test('Registrierung ohne Platzhalter, „Zur Anmeldung“ führt zum Anmelden (#295)', async ({
  page,
}) => {
  await backendSimulieren(page);
  await page.goto('/registrierung');
  await expect(page.locator('input[placeholder]')).toHaveCount(0);

  await page.getByRole('link', { name: 'Zur Anmeldung' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('heading', { name: 'Anmelden' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Anmelden', exact: true })).toBeVisible();
  await expect(page.locator('input[placeholder]')).toHaveCount(0);
});

test('vom Login über beide Schritte der Registrierung zur Startseite', async ({ page }) => {
  await backendSimulieren(page);
  await page.goto('/login');
  await page.getByRole('link', { name: 'Registrieren' }).click();
  await expect(page).toHaveURL(/\/registrierung$/);
  await expect(page).toHaveTitle('Registrieren – Haushaltsbuch');

  await expect(page.getByText('Schritt 1 von 2')).toBeVisible();
  await expect(page.getByRole('checkbox')).toHaveCount(0);

  await ausfuellen(page, 'neu@beispiel.de');
  await page.getByRole('button', { name: 'Konto erstellen' }).click();

  await expect(page).toHaveURL(/\/haushalt-einrichten$/);
  await expect(page).toHaveTitle('Haushalt einrichten – Haushaltsbuch');
  await expect(page.getByText('Schritt 2 von 2')).toBeVisible();
  await page.getByLabel('Währung des Haushalts').selectOption('CHF');
  await page.getByRole('button', { name: 'Haushalt einrichten' }).click();

  await expect(page).toHaveURL(/\/start$/);
  const menue = page.getByRole('navigation', { name: 'Hauptmenü' });
  await expect(menue.getByRole('link', { name: 'Verträge' })).toBeVisible();
  await expect(menue.getByRole('link', { name: 'Portfolio' })).toHaveCount(0);
});

test('unvollständige Angaben: Fehler an den Feldern, Fokus aufs erste', async ({ page }) => {
  await backendSimulieren(page);
  await page.goto('/registrierung');
  const passwort = page.getByLabel('Passwort', { exact: true });
  await passwort.fill('geheim');

  const regeln = page.getByRole('list', { name: 'Anforderungen an das Passwort' });
  await expect(regeln.getByRole('listitem').filter({ hasText: 'Ein Großbuchstabe' })).toHaveClass(
    'verletzt',
  );
  await expect(regeln.getByRole('listitem').last()).toHaveText(
    'Keines deiner letzten 3 Passwörter',
  );

  await page.getByRole('button', { name: 'Konto erstellen' }).click();
  await expect(page.getByRole('alert')).toHaveText('Bitte prüfe die markierten Felder.');
  const email = page.getByLabel('E-Mail-Adresse');
  await expect(email).toHaveAttribute('aria-invalid', 'true');
  await expect(email).toHaveAccessibleDescription('Bitte gib deine E-Mail-Adresse ein.');
  await expect(email).toBeFocused();
  await expect(passwort).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#reg-passwort-fehler')).toHaveText(
    'Das Passwort erfüllt noch nicht alle Regeln.',
  );

  await email.fill('max@beispiel.de');
  await expect(email).toHaveAttribute('aria-invalid', 'false');
});

test('ein geändertes Feld wird beim Verlassen geprüft', async ({ page }) => {
  await backendSimulieren(page);
  await page.goto('/registrierung');
  const email = page.getByLabel('E-Mail-Adresse');
  await email.fill('max@');
  await page.getByLabel('Passwort', { exact: true }).focus();

  await expect(email).toHaveAccessibleDescription('Bitte gib eine gültige E-Mail-Adresse ein.');
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('vergebene E-Mail-Adresse wird gemeldet', async ({ page }) => {
  await backendSimulieren(page);
  await page.goto('/registrierung');
  await ausfuellen(page, VERGEBEN);
  await page.getByRole('button', { name: 'Konto erstellen' }).click();

  const email = page.getByLabel('E-Mail-Adresse');
  await expect(email).toHaveAccessibleDescription(
    'Für diese E-Mail-Adresse gibt es bereits ein Konto.',
  );
  await expect(email).toBeFocused();
});

test('Verstoß gegen die Passwortrichtlinie von Keycloak steht am Passwort', async ({ page }) => {
  await backendSimulieren(page);
  await page.goto('/registrierung');
  await ausfuellen(page, PASSWORT_GESPERRT);
  await page.getByRole('button', { name: 'Konto erstellen' }).click();

  await expect(page.locator('#reg-passwort-fehler')).toHaveText(
    'Das Passwort ist zu leicht zu erraten. Bitte wähle ein anderes.',
  );
  await expect(page.getByLabel('Passwort', { exact: true })).toBeFocused();
});

test('ohne Passwortrichtlinie kein Absenden, „Erneut versuchen“ lädt sie', async ({ page }) => {
  await backendSimulieren(page);
  let fehlschlagen = true;
  await page.route('/api/nutzer/passwortrichtlinie', (route) =>
    fehlschlagen ? problem(route, 500, 'INTERNER_FEHLER') : route.fallback(),
  );
  await page.goto('/registrierung');

  await expect(page.getByRole('alert')).toContainText(
    'Die Anforderungen an das Passwort konnten nicht geladen werden.',
  );
  await expect(page.getByRole('button', { name: 'Konto erstellen' })).toBeDisabled();

  fehlschlagen = false;
  await page.getByRole('button', { name: 'Erneut versuchen' }).click();
  await expect(page.getByRole('list', { name: 'Anforderungen an das Passwort' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Konto erstellen' })).toBeEnabled();
});

test('Ablehnung durch Keycloak zeigt einen deutschen Text', async ({ page }) => {
  await backendSimulieren(page);
  await page.goto('/registrierung');
  await ausfuellen(page, ABGELEHNT);
  await page.getByRole('button', { name: 'Konto erstellen' }).click();

  await expect(page.getByRole('alert')).toHaveText(
    'Das Konto konnte mit diesen Daten nicht angelegt werden. Bitte prüfe deine Eingaben, vor allem das Passwort.',
  );
});

test('ohne Anmeldeserver ist die Registrierung gesperrt', async ({ page }) => {
  await backendSimulieren(page, { keycloak: false });
  await page.goto('/registrierung');

  await expect(page.getByRole('alert')).toHaveText('Registrierung gerade nicht möglich.');
  await expect(page.getByRole('button', { name: 'Konto erstellen' })).toBeDisabled();
  // Die Richtlinie kommt von Keycloak; sie wird geladen, sobald es wieder erreichbar ist.
  await expect(page.getByText('Anforderungen werden geladen …')).toBeVisible();
});
