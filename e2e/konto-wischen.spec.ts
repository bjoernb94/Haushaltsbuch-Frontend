import { expect, Locator, Page, test } from '@playwright/test';
import { backendSimulieren, BEISPIEL_BANKKONTEN } from './backend-mock';

const HAUSHALTSKONTO = '/finanzen/konten/haushalt';

const monate = (page: Page) => page.locator('section.karte h2');
const liste = (page: Page) => page.locator('section.buchungen');

/**
 * Ein Wischen mit dem Finger als Zeigerereignisse, wie der Browser sie bei {@code touch-action: pan-y} schickt. Echte
 * Gesten kann Playwright nur in Chromium (CDP); so läuft derselbe Test auch in Mobile Safari.
 */
async function wischen(flaeche: Locator, dx: number, dy = 0) {
  const box = (await flaeche.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + Math.min(box.height / 2, 120);
  const zeiger = { pointerId: 7, pointerType: 'touch', isPrimary: true, bubbles: true };
  await flaeche.dispatchEvent('pointerdown', { ...zeiger, clientX: x, clientY: y });
  await flaeche.dispatchEvent('pointerup', { ...zeiger, clientX: x + dx, clientY: y + dy });
}

test.describe('Konto: Monat per Wischen (KO-2)', { tag: '@mobil' }, () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await backendSimulieren(page, { angemeldet: true, bankkonten: BEISPIEL_BANKKONTEN });
  });

  test('nach rechts der vorige, nach links der nächste Monat; an der Grenze nichts', async ({
    page,
  }) => {
    await page.goto(HAUSHALTSKONTO);
    await expect(monate(page)).toHaveText(['Dezember 2026']);

    // Dezember ist der letzte wählbare Monat: nach links nichts, danach nach rechts genau einen zurück.
    await wischen(liste(page), -120);
    await wischen(liste(page), 120);
    await expect(page).toHaveURL(/\/haushalt\?monat=2026-11$/);
    await expect(monate(page)).toHaveText(['November 2026']);
    await expect(page.locator('.buchungen > [role="status"]')).toHaveText('November 2026');
    await wischen(liste(page), -120);
    await expect(page).toHaveURL(/\/haushalt\?monat=2026-12$/);
    await expect(monate(page)).toHaveText(['Dezember 2026']);
  });

  test('blättert nicht bei kurzem oder schrägem Wischen und nicht am ersten Monat', async ({
    page,
  }) => {
    await page.goto(`${HAUSHALTSKONTO}?monat=2026-11`);
    await expect(monate(page)).toHaveText(['November 2026']);
    await wischen(liste(page), -50);
    await wischen(liste(page), -90, 70);
    await wischen(liste(page), 90, -70);
    // Hätte eines davon geblättert, landete das gültige Wischen nicht im Oktober.
    await wischen(liste(page), 120);
    await expect(page).toHaveURL(/\?monat=2026-10$/);
    await expect(monate(page)).toHaveText(['Oktober 2026']);

    // Der erste wählbare Monat des Kontos (siehe konto.spec.ts: eine Grenze übernimmt die Adresse).
    await page.goto(`${HAUSHALTSKONTO}?monat=2019-01`);
    await expect(page).toHaveURL(/\?monat=2022-11$/);
    await wischen(liste(page), 120);
    await wischen(liste(page), -120);
    await expect(page).toHaveURL(/\?monat=2022-12$/);
  });

  test('senkrecht scrollt die Seite weiter', async ({ page }) => {
    await page.goto(HAUSHALTSKONTO);
    await expect(monate(page)).toHaveText(['Dezember 2026']);
    await expect(liste(page)).toHaveCSS('touch-action', 'pan-y pinch-zoom');
    await wischen(liste(page), 10, -200);
    await wischen(liste(page), 120);
    await expect(page).toHaveURL(/\?monat=2026-11$/);
    // Mobile WebKit kennt kein mouse.wheel.
    await page.evaluate(() => window.scrollBy(0, 200));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  });
});

test('ab 901 px blättert Wischen nicht', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await backendSimulieren(page, { angemeldet: true, bankkonten: BEISPIEL_BANKKONTEN });
  await page.goto(HAUSHALTSKONTO);
  await expect(monate(page)).toHaveText(['Dezember 2026']);
  await wischen(liste(page), 120);
  // Die Pfeile blättern; das Wischen davor hätte schon in den November geführt.
  await page.getByRole('button', { name: /^Voriger Monat: / }).click();
  await expect(page).toHaveURL(/\?monat=2026-11$/);
});

test(
  'echte Gesten: waagerecht blättert, senkrecht scrollt (nur Chromium mit Touch)',
  { tag: '@mobil' },
  async ({ page, browserName, hasTouch }) => {
    test.skip(browserName !== 'chromium' || !hasTouch, 'Touch-Gesten gibt es nur über CDP');
    await backendSimulieren(page, { angemeldet: true, bankkonten: BEISPIEL_BANKKONTEN });
    await page.goto(HAUSHALTSKONTO);
    await expect(monate(page)).toHaveText(['Dezember 2026']);
    const cdp = await page.context().newCDPSession(page);
    const box = (await liste(page).boundingBox())!;
    const x = box.x + box.width / 2;
    const y = box.y + 40;
    const geste = async (dx: number, dy: number) => {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      for (let schritt = 1; schritt <= 8; schritt++) {
        await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [{ x: x + (dx * schritt) / 8, y: y + (dy * schritt) / 8 }],
        });
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };
    await geste(150, 0);
    await expect(page).toHaveURL(/\?monat=2026-11$/);
    await expect(monate(page)).toHaveText(['November 2026']);

    await geste(0, -150);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    await geste(-150, 0);
    await expect(page).toHaveURL(/\?monat=2026-12$/);
  },
);
