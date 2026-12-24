import { expect, Page, test } from '@playwright/test';
import { backendSimulieren, BEISPIEL_VERTRAEGE, nutzerKnopf } from './backend-mock';

const kopf = (page: Page) => page.getByRole('banner');
const hauptmenue = (page: Page) => page.getByRole('navigation', { name: 'Hauptmenü' });

test.describe('bis 900 px', { tag: '@mobil' }, () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
  });

  test('überall derselbe Seitenrand von 16 px, auch in Details und Sheet', async ({ page }) => {
    // Details und Sheet fahren sonst herein, die Position stimmt erst danach.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await backendSimulieren(page, { angemeldet: true, vertraege: BEISPIEL_VERTRAEGE });
    const links = async (ziel: ReturnType<Page['locator']>) =>
      Math.round((await ziel.first().boundingBox())!.x);
    for (const [url, ziel] of [
      ['/start', 'main h2'],
      ['/vertraege', 'main h1'],
      ['/vertraege/neu', 'main input'],
      ['/einstellungen', 'main h1'],
      ['/impressum', 'main h1'],
      ['/vertraege/kfz', '.panel .kachel'],
      ['/vertraege/kfz/bearbeiten', 'dialog input'],
    ]) {
      await page.goto(url);
      await expect(page.locator(ziel).first()).toBeVisible();
      expect(await links(page.locator(ziel)), url).toBe(16);
    }
  });

  test('Kopf durchscheinend ohne Logo, bleibt beim Scrollen oben', async ({ page }) => {
    const viele = Array.from({ length: 30 }, (_, i) => ({
      ...BEISPIEL_VERTRAEGE[0],
      id: `v-${i}`,
      anbieter: `Anbieter ${i}`,
    }));
    await backendSimulieren(page, { angemeldet: true, vertraege: viele });
    await page.goto('/vertraege');
    await expect(kopf(page)).toBeVisible();
    await expect(kopf(page).getByText('Haushaltsbuch')).toBeHidden();
    await expect(kopf(page).getByRole('heading')).toBeHidden();
    await expect(kopf(page).getByRole('button', { name: 'Benachrichtigungen' })).toBeVisible();

    const stil = await kopf(page).evaluate((el) => {
      const ebene = getComputedStyle(el, '::before');
      return {
        grund: getComputedStyle(el).backgroundColor,
        // Firefox kennt nur die Eigenschaft ohne Präfix.
        unschaerfe: ebene.backdropFilter || ebene.getPropertyValue('-webkit-backdrop-filter'),
      };
    });
    expect(stil.grund).toBe('rgba(0, 0, 0, 0)');
    expect(stil.unschaerfe).toContain('blur(20px)');

    // Mobile WebKit kennt kein Mausrad.
    await page.evaluate(() => window.scrollBy(0, 1500));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(500);
    await expect.poll(async () => (await kopf(page).boundingBox())!.y).toBe(0);
  });

  test('ohne Fußzeile, mit Tab-Leiste auch auf der Startseite', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true });
    for (const pfad of ['/start', '/vertraege', '/einstellungen']) {
      await page.goto(pfad);
      await expect(hauptmenue(page), pfad).toBeVisible();
      await expect(page.getByRole('contentinfo'), pfad).toBeHidden();
    }
  });

  test('Tab-Leiste: Übersicht und vier Komponenten passen, kein „Mehr“', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true, komponenten: ['VERTRAGSUEBERSICHT'] });
    await page.goto('/vertraege');
    const leiste = hauptmenue(page);
    await expect(leiste.getByRole('link', { name: 'Verträge' })).toBeVisible();
    // Alle fünf sichtbar, gedimmte eingeschlossen.
    await expect(leiste.locator('.naveintrag:visible')).toHaveCount(5);
    await expect(leiste).toContainText(/Übersicht.*Finanzen.*Verträge.*Versorgung.*Portfolio/s);
    await expect(leiste.getByRole('button', { name: 'Mehr' })).toHaveCount(0);
  });

  test('Verträge: „+“ im Kopf statt „Neuer Vertrag“ im Inhalt, kein „Zur Übersicht“', async ({
    page,
  }) => {
    await backendSimulieren(page, { angemeldet: true });
    await page.goto('/vertraege');
    await expect(page.getByRole('link', { name: 'Zur Übersicht' })).toBeHidden();
    await expect(page.getByRole('main').getByRole('link', { name: 'Neuer Vertrag' })).toBeHidden();

    const plus = kopf(page).getByRole('link', { name: 'Neuer Vertrag' });
    const box = (await plus.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
    // Links neben dem Nutzer-Button.
    expect(box.x).toBeLessThan((await nutzerKnopf(page).boundingBox())!.x);

    await plus.click();
    await expect(page).toHaveURL(/\/vertraege\/neu$/);
  });

  test('Neuer Vertrag: eigene Leiste statt Kopf und Tab-Leiste', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true });
    await page.goto('/vertraege');
    await kopf(page).getByRole('link', { name: 'Neuer Vertrag' }).click();
    await expect(page.getByLabel('Anbieter *')).toBeVisible();

    await expect(kopf(page)).toBeHidden();
    await expect(hauptmenue(page)).toBeHidden();
    await expect(page.getByRole('link', { name: 'Zurück zu Verträgen' })).toBeHidden();
    await expect(page.getByRole('button', { name: 'Vertrag speichern' })).toBeHidden();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Neuer Vertrag');
    const leiste = page.locator('.leiste');
    expect((await leiste.boundingBox())!).toMatchObject({ x: 0, y: 0, width: 390 });

    // Bleibt oben, auch am Ende des Formulars.
    await page.getByLabel('Notiz').scrollIntoViewIfNeeded();
    await expect.poll(async () => (await leiste.boundingBox())!.y).toBe(0);

    await leiste.getByRole('button', { name: 'Abbrechen' }).click();
    await expect(page).toHaveURL(/\/vertraege$/);
    await expect(kopf(page)).toBeVisible();
  });

  test('Neuer Vertrag: „Sichern“ prüft die Felder wie „Vertrag speichern“', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true });
    await page.goto('/vertraege/neu');
    await page.getByRole('button', { name: 'Sichern' }).click();
    await expect(page).toHaveURL(/\/vertraege\/neu$/);
    await expect(page.getByLabel('Anbieter *')).toHaveAttribute('aria-invalid', 'true');
  });

  test('Einstellungen: „Zurück“ im Kopf führt zur Herkunft', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true });
    await page.goto('/vertraege');
    await nutzerKnopf(page).click();
    await page.getByRole('dialog', { name: 'Dein Konto' }).getByRole('link').click();
    await expect(page).toHaveURL(/\/einstellungen$/);

    await expect(page.getByRole('main').getByRole('link', { name: /Zurück/ })).toBeHidden();
    const zurueck = kopf(page).getByRole('link', { name: 'Zurück zu Verträge' });
    await expect(zurueck).toHaveText('Zurück');
    await zurueck.click();
    await expect(page).toHaveURL(/\/vertraege$/);
  });

  test('Impressum: „Zurück“ im Kopf, die Fußzeile bleibt', async ({ page }) => {
    await backendSimulieren(page);
    await page.goto('/impressum');
    await expect(nutzerKnopf(page)).toHaveCount(0);
    await expect(page.getByRole('contentinfo')).toBeVisible();
    await expect(page.getByRole('main').getByRole('link', { name: /Zurück/ })).toBeHidden();

    await kopf(page).getByRole('link', { name: 'Zurück zu Anmeldung' }).click();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('offenes Kontomenü liegt über der Tab-Leiste', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true });
    await page.goto('/vertraege');
    await nutzerKnopf(page).click();

    const panel = page.getByRole('dialog', { name: 'Dein Konto' });
    await expect(panel).toBeVisible();
    const oben = await page.evaluate(() => {
      const el = document.elementFromPoint(195, 830);
      return el?.closest('[role="dialog"]') ? 'panel' : el?.closest('nav') ? 'tab-leiste' : '?';
    });
    expect(oben).toBe('panel');
  });
});

test(
  'zwischen 641 und 900 px: Klick auf die Tab-Leiste schließt nur das Kontomenü',
  { tag: '@mobil' },
  async ({ page }) => {
    await page.setViewportSize({ width: 800, height: 900 });
    await backendSimulieren(page, { angemeldet: true });
    await page.goto('/vertraege');
    await nutzerKnopf(page).click();
    await expect(page.getByRole('dialog', { name: 'Dein Konto' })).toBeVisible();

    const eintrag = (await hauptmenue(page)
      .getByRole('link', { name: 'Übersicht', exact: true })
      .boundingBox())!;
    await page.mouse.click(eintrag.x + eintrag.width / 2, eintrag.y + eintrag.height / 2);

    await expect(page.getByRole('dialog', { name: 'Dein Konto' })).toHaveCount(0);
    await expect(page).toHaveURL(/\/vertraege$/);
  },
);

test('ab 901 px trägt die Kopfzeile Titel und Hauptaktion, ohne „Zurück“ und „+“', async ({
  page,
}) => {
  await backendSimulieren(page, { angemeldet: true });
  await page.goto('/einstellungen');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Einstellungen');
  await expect(kopf(page).getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('link', { name: /Zurück/ })).toBeHidden();

  await page.goto('/vertraege');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Verträge');
  await expect(kopf(page).getByRole('link', { name: 'Neuer Vertrag' })).toHaveText('Neuer Vertrag');
  await expect(kopf(page).getByRole('link', { name: 'Neuer Vertrag' })).toHaveCount(1);

  // Bis 900 px umgekehrt: Titel im Inhalt, „+“ im Kopf.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toHaveText('Verträge');
  await expect(kopf(page).getByRole('heading')).toBeHidden();
  await expect(kopf(page).getByRole('link', { name: 'Neuer Vertrag' })).toHaveText('');
});
