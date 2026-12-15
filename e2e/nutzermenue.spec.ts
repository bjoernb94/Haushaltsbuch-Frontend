import { expect, Page, test } from '@playwright/test';
import type { ProfilAntwort } from '../src/app/core/api/api';
import { antwort } from './antwort';
import { backendSimulieren, MAX, nutzerKnopf } from './backend-mock';

function panel(page: Page) {
  return page.getByRole('dialog', { name: 'Dein Konto' });
}

test.beforeEach(async ({ page }) => {
  await backendSimulieren(page, { angemeldet: true });
  await page.goto('/start');
});

test('zeigt Initialen und Vorname, das Panel Name und E-Mail', async ({ page }) => {
  await expect(nutzerKnopf(page)).toContainText('MM');
  await expect(nutzerKnopf(page)).toContainText(MAX.vorname);
  await expect(nutzerKnopf(page)).toHaveAttribute('aria-expanded', 'false');
  await expect(panel(page)).toHaveCount(0);

  await nutzerKnopf(page).click();

  await expect(nutzerKnopf(page)).toHaveAttribute('aria-expanded', 'true');
  await expect(panel(page)).toContainText(`${MAX.vorname} ${MAX.name}`);
  await expect(panel(page)).toContainText(MAX.email);
});

test('per Tastatur bedienbar', async ({ page }) => {
  await nutzerKnopf(page).focus();
  await page.keyboard.press('Enter');
  await expect(panel(page)).toBeFocused();

  await page.keyboard.press('Escape');
  await expect(panel(page)).toHaveCount(0);
  await expect(nutzerKnopf(page)).toBeFocused();

  await page.keyboard.press('Enter');
  await expect(panel(page)).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(panel(page).getByRole('link', { name: 'Einstellungen' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(panel(page).getByRole('button', { name: 'Abmelden' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(panel(page)).toHaveCount(0);
});

test('Klick daneben schließt das Panel', async ({ page }) => {
  await nutzerKnopf(page).click();
  await expect(panel(page)).toBeFocused();
  await page.mouse.click(10, 400);
  await expect(panel(page)).toHaveCount(0);
  await expect(nutzerKnopf(page)).toBeFocused();
});

test('über 640 px hängt das Panel am Knopf, mit Vorname und Pfeil', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(nutzerKnopf(page).locator('.vorname')).toBeVisible();
  await expect(nutzerKnopf(page).locator('.pfeil')).toBeVisible();

  await nutzerKnopf(page).click();

  const knopf = (await nutzerKnopf(page).boundingBox())!;
  const box = (await panel(page).boundingBox())!;
  expect(box.width).toBe(280);
  expect(box.y).toBeGreaterThanOrEqual(knopf.y + knopf.height);
  expect(Math.round(box.x + box.width)).toBe(Math.round(knopf.x + knopf.width));
  await expect(panel(page).locator('.griff')).toBeHidden();
});

test('Glocke und Knopf stehen am rechten Rand der Kopfzeile, auch auf dem Impressum', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1600, height: 800 });
  await page.goto('/vertraege');
  const glocke = page.getByRole('banner').getByRole('button', { name: 'Benachrichtigungen' });
  const knopf = (await nutzerKnopf(page).boundingBox())!;
  const box = (await glocke.boundingBox())!;
  // Am rechten Fensterrand, unabhängig vom Inhalt.
  expect(Math.round(knopf.x + knopf.width)).toBe(1600 - 24);
  expect(box.x + box.width + 8).toBe(knopf.x);
  expect(box.y).toBe(knopf.y);
  await expect(page.locator('app-nutzermenue')).toHaveCount(1);

  await glocke.click();
  await expect(page.getByRole('dialog', { name: 'Benachrichtigungen' })).toBeVisible();
  await page.keyboard.press('Escape');

  await page.goto('/impressum');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const imImpressum = (await nutzerKnopf(page).boundingBox())!;
  expect(Math.round(imImpressum.x + imImpressum.width)).toBe(1600 - 24);
  expect(imImpressum.y).toBe(knopf.y);
});

test(
  'bis 640 px nur Initialen, das Panel als Bottom-Sheet',
  { tag: '@mobil' },
  async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    // Erst den Knopf abwarten: Vor dem Profil gibt es ihn nicht, und toBeHidden() wäre dann ohne Aussage.
    await expect(nutzerKnopf(page)).toBeVisible();
    // Der Vorname bleibt Teil des Namens (Locator oben), ist aber nur visuell versteckt (1 × 1 px mit clip);
    // für toBeHidden() gilt das als sichtbar.
    const vorname = (await nutzerKnopf(page).locator('.vorname').boundingBox())!;
    expect(vorname.width).toBeLessThanOrEqual(1);
    expect(vorname.height).toBeLessThanOrEqual(1);
    await expect(nutzerKnopf(page).locator('.pfeil')).toBeHidden();
    const knopf = (await nutzerKnopf(page).boundingBox())!;
    expect(knopf.width).toBeGreaterThanOrEqual(44);
    expect(knopf.height).toBeGreaterThanOrEqual(44);

    await nutzerKnopf(page).click();

    const box = (await panel(page).boundingBox())!;
    expect(box.x).toBe(0);
    expect(box.width).toBe(390);
    expect(Math.round(box.y + box.height)).toBe(800);
    await expect(panel(page).locator('.griff')).toBeVisible();
  },
);

test('lange E-Mail-Adressen brechen um', { tag: '@mobil' }, async ({ page }) => {
  await page.unrouteAll();
  await backendSimulieren(page, { angemeldet: true });
  const email = `${'sehr.lange.adresse.'.repeat(6)}@beispiel.de`;
  await page.route('/api/nutzer/ich', (route) => antwort<ProfilAntwort>(route, { ...MAX, email }));
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/start');

  await nutzerKnopf(page).click();

  await expect(panel(page)).toContainText(email);
  const breiten = await page.evaluate(() => [
    document.documentElement.scrollWidth,
    document.documentElement.clientWidth,
  ]);
  expect(breiten[0]).toBe(breiten[1]);
});
