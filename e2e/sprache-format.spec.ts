import { expect, Page, test } from '@playwright/test';
import { problem } from './antwort';
import { backendSimulieren, toasts } from './backend-mock';

const sprache = (page: Page, name = 'Sprache') => page.getByRole('combobox', { name, exact: true });
const format = (page: Page) => page.getByRole('combobox', { name: 'Format', exact: true });

test('über Einstellungen › Konto erreichbar, zeigt das Konto', async ({ page }) => {
  await backendSimulieren(page, { angemeldet: true, konto: { format: 'en-GB' } });
  await page.goto('/einstellungen');
  await page
    .getByRole('region', { name: 'Konto' })
    .getByRole('link', { name: 'Sprache und Format' })
    .click();
  await expect(page).toHaveURL(/\/einstellungen\/sprache$/);
  await expect(page).toHaveTitle('Sprache und Format – Haushaltsbuch');
  await expect(sprache(page)).toHaveValue('de');
  await expect(format(page)).toHaveValue('en-GB');
  await expect(format(page).locator('option:checked')).toHaveText('UK (17/12/2026 · 1,234.50)');
});

test('Sprache: wechselt sofort, Toast in der neuen Sprache, Fokus bleibt, Format bleibt', async ({
  page,
}) => {
  await backendSimulieren(page, { angemeldet: true });
  const puts: unknown[] = [];
  page.on('request', (r) => {
    if (new URL(r.url()).pathname === '/api/nutzer/ich/sprache') puts.push(r.postDataJSON());
  });
  await page.goto('/einstellungen/sprache');

  await sprache(page).focus();
  await sprache(page).selectOption('en');

  await expect(toasts(page).getByRole('status')).toContainText('The language is now English.');
  expect(puts).toEqual([{ sprache: 'en', version: 0 }]);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page).toHaveTitle('Language and format – Haushaltsbuch');
  await expect(sprache(page, 'Language')).toBeFocused();
  await expect(format(page)).toHaveValue('de-DE');
  await expect(format(page).locator('option:checked')).toHaveText(
    'Germany (17.12.2026 · 1.234,50)',
  );

  // Gemerkt: Nach dem Neuladen gilt das Konto (Version 1) weiter.
  await page.reload();
  await expect(sprache(page, 'Language')).toHaveValue('en');
  await sprache(page, 'Language').selectOption('de');
  await expect(toasts(page).getByRole('status').last()).toContainText(
    'Die Sprache ist jetzt Deutsch.',
  );
});

test('Format: speichert sofort, Toast mit dem Land', async ({ page }) => {
  await backendSimulieren(page, { angemeldet: true });
  await page.goto('/einstellungen/sprache');

  await format(page).focus();
  await format(page).selectOption('en-US');
  await expect(toasts(page).getByRole('status')).toHaveText(/Format auf USA geändert\./);
  await expect(format(page)).toHaveValue('en-US');
  await expect(format(page)).toBeFocused();
  await expect(sprache(page)).toHaveValue('de');
});

test('ein Fehler: Wert bleibt beim alten, Fehler-Toast', async ({ page }) => {
  await backendSimulieren(page, { angemeldet: true });
  await page.route('/api/nutzer/ich/sprache', (route) => problem(route, 500, 'INTERNER_FEHLER'));
  await page.goto('/einstellungen/sprache');

  await sprache(page).selectOption('en');
  await expect(toasts(page).getByRole('alert')).toContainText(
    'Die Sprache konnte nicht geändert werden.',
  );
  await expect(sprache(page)).toHaveValue('de');
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
});

test('409: verwirft die Wahl, übernimmt das Konto und meldet es', async ({ page }) => {
  await backendSimulieren(page, { angemeldet: true });
  await page.goto('/einstellungen/sprache');
  await expect(format(page)).toHaveValue('de-DE');
  // Wie von einem anderen Gerät: Das Format ändert die Version des Kontos.
  await page.evaluate(() =>
    fetch('/api/nutzer/ich/format', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ format: 'en-GB', version: 0 }),
    }),
  );

  await format(page).selectOption('en-US');
  await expect(toasts(page).getByRole('status')).toContainText(
    'Dein Konto wurde inzwischen geändert. Bitte prüfen und erneut wählen.',
  );
  await expect(format(page)).toHaveValue('en-GB');

  // Mit dem neu geladenen Stand klappt es.
  await format(page).selectOption('en-US');
  await expect(
    toasts(page).getByRole('status').filter({ hasText: 'Format auf USA geändert.' }),
  ).toBeVisible();
});

test('fehlt ein Dienst, sind beide gesperrt', async ({ page }) => {
  await backendSimulieren(page, { angemeldet: true, keycloak: false });
  await page.goto('/einstellungen/sprache');
  await expect(page.getByText('Ändern ist gerade nicht möglich.')).toBeVisible();
  await expect(sprache(page)).toBeDisabled();
  await expect(format(page)).toBeDisabled();
});

test(
  'bis 640 px steht die Auswahl unter der Beschriftung, breiter daneben',
  { tag: '@mobil' },
  async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true });
    const lage = async () => {
      const beschriftung = (await page.getByText('Format', { exact: true }).boundingBox())!;
      const auswahl = (await format(page).boundingBox())!;
      return auswahl.y >= beschriftung.y + beschriftung.height ? 'darunter' : 'daneben';
    };
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/einstellungen/sprache');
    await expect(format(page)).toBeVisible();
    expect(await lage()).toBe('darunter');

    await page.setViewportSize({ width: 800, height: 844 });
    await expect.poll(lage).toBe('daneben');
  },
);
