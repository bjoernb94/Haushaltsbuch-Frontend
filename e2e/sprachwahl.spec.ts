import { expect, Page, test } from '@playwright/test';
import type { RegistrierungAnfrage } from '../src/app/core/api/api';
import { abmelden, backendSimulieren, nutzerKnopf } from './backend-mock';

const SPRACHE = 'haushaltsbuch.sprache';
const FORMAT = 'haushaltsbuch.format';

/** Der Knopf der Sprachwahl; sein Name nennt die Sprache, die gerade gilt. */
function sprachwahl(page: Page) {
  return page.getByRole('button', { name: /^(Sprache Deutsch|Language English)$/ });
}

function speicher(page: Page, schluessel: string) {
  return page.evaluate((s) => localStorage.getItem(s), schluessel);
}

async function anmelden(page: Page) {
  await page.getByLabel('E-Mail-Adresse').fill('max@beispiel.de');
  await page.getByLabel('Passwort', { exact: true }).fill('geheim123');
  await page.getByRole('button', { name: 'Anmelden', exact: true }).click();
}

test.describe('Browser auf Englisch', () => {
  test.use({ locale: 'en-US' });

  test('startet ohne gemerkte Wahl in der Sprache des Browsers, ohne sie zu merken', async ({
    page,
  }) => {
    await backendSimulieren(page);
    await page.goto('/login');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(sprachwahl(page)).toHaveAccessibleName('Language English');
    expect(await speicher(page, SPRACHE)).toBeNull();
  });

  test('eine gemerkte Wahl geht der Sprache des Browsers vor', async ({ page }) => {
    await backendSimulieren(page);
    await page.addInitScript((s) => localStorage.setItem(s, 'de'), SPRACHE);
    await page.goto('/login');
    await expect(page.locator('html')).toHaveAttribute('lang', 'de');
    await expect(sprachwahl(page)).toHaveAccessibleName('Sprache Deutsch');
  });
});

test('wechselt auf dem Login die Sprache, merkt sie und schließt die Liste', async ({ page }) => {
  await backendSimulieren(page);
  await page.goto('/login');
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  const knopf = sprachwahl(page);
  await expect(knopf).toHaveAttribute('aria-expanded', 'false');

  await knopf.click();
  await expect(knopf).toHaveAttribute('aria-expanded', 'true');
  const liste = page.getByRole('list', { name: 'Sprache' });
  await expect(liste.getByRole('button')).toHaveText(['Deutsch', 'English']);
  await expect(liste.getByRole('button', { name: 'Deutsch' })).toHaveAttribute(
    'aria-current',
    'true',
  );
  await expect(liste.getByRole('button', { name: 'English' })).toHaveAttribute('lang', 'en');

  await liste.getByRole('button', { name: 'English' }).click();
  await expect(liste).toHaveCount(0);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(sprachwahl(page)).toHaveAccessibleName('Language English');
  await expect(sprachwahl(page)).toBeFocused();
  expect(await speicher(page, SPRACHE)).toBe('en');

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

test('Tastatur: Esc schließt, Fokus zurück auf den Knopf; Tab hinaus schließt auch', async ({
  page,
}) => {
  await backendSimulieren(page);
  await page.goto('/login');
  const knopf = sprachwahl(page);
  await knopf.focus();
  await page.keyboard.press('Enter');
  const liste = page.getByRole('list', { name: 'Sprache' });
  await expect(liste.getByRole('button', { name: 'Deutsch' })).toBeFocused();

  await page.keyboard.press('Escape');
  await expect(liste).toHaveCount(0);
  await expect(knopf).toBeFocused();
  await expect(knopf).toHaveAttribute('aria-expanded', 'false');

  await page.keyboard.press('Enter');
  await expect(liste.getByRole('button', { name: 'Deutsch' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(liste.getByRole('button', { name: 'English' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(liste).toHaveCount(0);
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
});

test('Klick daneben schließt die Liste ohne Wechsel', async ({ page }) => {
  await backendSimulieren(page);
  await page.goto('/login');
  await sprachwahl(page).click();
  await expect(page.getByRole('list', { name: 'Sprache' })).toBeVisible();
  await page.mouse.click(5, 400);
  await expect(page.getByRole('list', { name: 'Sprache' })).toHaveCount(0);
  await expect(sprachwahl(page)).toBeFocused();
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
});

test('„Konto erstellen“ schickt Sprache und das Format zu ihr mit', async ({ page }) => {
  await backendSimulieren(page);
  // Ein gemerktes Format eines früheren Kontos geht nicht mit.
  await page.addInitScript((s) => localStorage.setItem(s, 'en-US'), FORMAT);
  await page.goto('/registrierung');
  await sprachwahl(page).click();
  await page
    .getByRole('list', { name: 'Sprache' })
    .getByRole('button', { name: 'English' })
    .click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');

  await page.getByLabel('Email address').fill('erika@beispiel.de');
  await page.getByLabel('Password', { exact: true }).fill('Geheim12!');
  await page.getByLabel('Last name').fill('Beispiel');
  await page.getByLabel('First name').fill('Erika');
  const anfrage = page.waitForRequest('/api/registrierung');
  await page.getByRole('button', { name: 'Create account' }).click();

  const body = (await anfrage).postDataJSON() as RegistrierungAnfrage;
  expect(body).toMatchObject({ sprache: 'en', format: 'en-GB' });
  await expect(page).toHaveURL(/\/haushalt-einrichten$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

test('nach dem Login gilt die Sprache des Kontos, auch nach dem Abmelden', async ({ page }) => {
  await backendSimulieren(page, { konto: { sprache: 'en', format: 'en-US' } });
  await page.goto('/login');
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');

  await anmelden(page);
  await expect(nutzerKnopf(page, 'en')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  expect(await speicher(page, SPRACHE)).toBe('en');
  expect(await speicher(page, FORMAT)).toBe('en-US');
  // Mit Session keine Sprachwahl, auch nicht auf dem Impressum.
  await page.goto('/impressum');
  await expect(nutzerKnopf(page, 'en')).toBeVisible();
  await expect(sprachwahl(page)).toHaveCount(0);

  await nutzerKnopf(page, 'en').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/login/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(sprachwahl(page)).toHaveAccessibleName('Language English');
});

test('kein Flackern: bis das Konto antwortet, gilt die gemerkte Sprache', async ({ page }) => {
  // Gemerkt Englisch, Browser und Konto Deutsch.
  await backendSimulieren(page, { angemeldet: true });
  await page.addInitScript((s) => localStorage.setItem(s, 'en'), SPRACHE);
  let antworten: () => void = () => undefined;
  const freigabe = new Promise<void>((fertig) => (antworten = fertig));
  await page.route('/api/nutzer/ich', async (route) => {
    await freigabe;
    await route.fallback();
  });
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(nutzerKnopf(page)).toHaveCount(0);

  antworten();
  await expect(nutzerKnopf(page)).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
});

test('Impressum und Datenschutz zeigen ohne Session die Sprachwahl in der Kopfzeile', async ({
  page,
}) => {
  await backendSimulieren(page);
  for (const pfad of ['/impressum', '/datenschutz']) {
    await page.goto(pfad);
    const knopf = page.locator('app-kopfzeile').getByRole('button', { name: 'Sprache Deutsch' });
    await expect(knopf).toBeVisible();
    await knopf.click();
    await page
      .getByRole('list', { name: 'Sprache' })
      .getByRole('button', { name: 'English' })
      .click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await sprachwahl(page).click();
    await page
      .getByRole('list', { name: 'Language' })
      .getByRole('button', { name: 'Deutsch' })
      .click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  }
});

test('nach dem Abmelden bleibt die Sprache des Kontos auf dem Login', async ({ page }) => {
  await backendSimulieren(page, { angemeldet: true });
  await page.goto('/');
  await expect(nutzerKnopf(page)).toBeVisible();
  await abmelden(page);
  await expect(page).toHaveURL(/\/login/);
  await expect(sprachwahl(page)).toHaveAccessibleName('Sprache Deutsch');
  expect(await speicher(page, SPRACHE)).toBe('de');
});

test.describe('Lage', () => {
  async function lage(page: Page) {
    const knopf = (await sprachwahl(page).boundingBox())!;
    const marke = (await page.locator('.marke').boundingBox())!;
    // Logo und Name; die Zeile .logo selbst ist so breit wie die Markenfläche.
    const logo = (await page.locator('.marke .logo span').boundingBox())!;
    const inhalt = (await page.locator('.inhalt').boundingBox())!;
    return { knopf, marke, logo, inhalt };
  }

  test('ab 901 px oben rechts über dem Inhalt', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await backendSimulieren(page);
    await page.goto('/login');
    const { knopf, marke, inhalt } = await lage(page);
    expect(knopf.x).toBeGreaterThan(marke.x + marke.width);
    expect(knopf.x + knopf.width).toBeCloseTo(inhalt.x + inhalt.width - 16, 0);
    expect(knopf.y).toBeCloseTo(inhalt.y + 16, 0);
    expect(knopf.height).toBeGreaterThanOrEqual(44);
  });

  test(
    'bis 900 px rechts in der grünen Leiste auf Höhe des Logos',
    { tag: '@mobil' },
    async ({ page }) => {
      if ((page.viewportSize()?.width ?? 0) > 900) {
        await page.setViewportSize({ width: 800, height: 900 });
      }
      await backendSimulieren(page);
      for (const pfad of ['/login', '/registrierung']) {
        await page.goto(pfad);
        const { knopf, marke, logo } = await lage(page);
        expect(knopf.y).toBeGreaterThanOrEqual(marke.y);
        expect(knopf.y + knopf.height).toBeLessThanOrEqual(marke.y + marke.height);
        expect(knopf.x + knopf.width).toBeLessThanOrEqual(marke.x + marke.width);
        expect(knopf.x).toBeGreaterThan(logo.x + logo.width);
        // Auf einer Mittellinie mit dem Logo, bis auf Rundung.
        expect(
          Math.abs(knopf.y + knopf.height / 2 - (logo.y + logo.height / 2)),
        ).toBeLessThanOrEqual(2);
        await expect(sprachwahl(page)).toHaveCSS('color', 'rgb(243, 245, 242)');

        // Die Liste passt auf den Bildschirm.
        await sprachwahl(page).click();
        const liste = (await page.getByRole('list', { name: 'Sprache' }).boundingBox())!;
        expect(liste.x).toBeGreaterThanOrEqual(0);
        expect(liste.x + liste.width).toBeLessThanOrEqual(page.viewportSize()!.width);
        await page.keyboard.press('Escape');
      }
    },
  );
});
