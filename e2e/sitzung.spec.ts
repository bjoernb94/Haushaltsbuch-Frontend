import { expect, Page, test } from '@playwright/test';
import { abmelden, backendSimulieren, ERIKA, MAX, nutzerKnopf, toasts } from './backend-mock';

const warnung = (page: Page) =>
  page.getByRole('alertdialog', { name: 'Du wirst gleich abgemeldet' });
const neuAnmelden = (page: Page) =>
  page.getByRole('alertdialog', { name: 'Deine Sitzung ist abgelaufen' });

/**
 * Angemeldet auf `pfad`, die Uhr steuert der Test (sie gilt für den ganzen Browser-Kontext, also alle Tabs);
 * `rest`/`maxRest` in Sekunden wie in den Headern.
 */
async function angemeldet(page: Page, pfad: string, rest: number, maxRest = 36_000, uhr = true) {
  if (uhr) {
    await page.clock.install();
  }
  const backend = await backendSimulieren(page, { angemeldet: true, sitzung: { rest, maxRest } });
  await page.goto(pfad);
  await expect(nutzerKnopf(page)).toBeVisible();
  if (pfad === '/start') {
    // Die Vertragskachel lädt ihren Code nach und fragt erst dann die Übersicht ab; deren Antwort setzt die Uhr der
    // Sitzung neu. Erst danach darf der Test die Zeit vorspulen.
    await expect(page.getByText('Laufende Verträge')).toBeVisible();
  }
  return backend;
}

test.describe('Ablauf der Sitzung', () => {
  test('warnt zwei Minuten vorher mit Countdown; „Angemeldet bleiben“ verlängert', async ({
    page,
  }) => {
    await angemeldet(page, '/start', 300);
    await page.clock.fastForward('03:05');

    await expect(warnung(page)).toBeVisible();
    await expect(warnung(page)).toContainText(/endet deine Sitzung in 1:5\d Minuten\./);
    const bleiben = warnung(page).getByRole('button', { name: 'Angemeldet bleiben' });
    await expect(bleiben).toBeFocused();

    const verlaengert = page.waitForRequest(
      (r) => r.url().endsWith('/api/sitzung/verlaengern') && r.method() === 'POST',
    );
    await bleiben.click();
    await verlaengert;
    await expect(warnung(page)).toBeHidden();
    await expect(page).toHaveURL(/\/start$/);
  });

  test('Esc in der Warnung bleibt angemeldet', async ({ page }) => {
    await angemeldet(page, '/start', 130);
    await page.clock.fastForward('00:15');
    await expect(warnung(page)).toBeVisible();

    const verlaengert = page.waitForRequest((r) => r.url().endsWith('/api/sitzung/verlaengern'));
    await page.keyboard.press('Escape');
    await verlaengert;
    await expect(warnung(page)).toBeHidden();
  });

  test('ohne ungespeicherte Eingaben: bei 0 abgemeldet, Hinweis auf dem Login, danach zurück', async ({
    page,
  }) => {
    await angemeldet(page, '/einstellungen', 130);
    const abmeldung = page.waitForRequest((r) => r.url().endsWith('/api/abmeldung'));
    await page.clock.fastForward('02:15');
    await abmeldung;

    await expect(page).toHaveURL(/\/login\?returnUrl=%2Feinstellungen&grund=sitzung$/);
    await expect(
      page
        .getByRole('main')
        .getByRole('status')
        .filter({ hasText: 'Deine Sitzung ist abgelaufen.' }),
    ).toHaveText('Deine Sitzung ist abgelaufen. Melde dich erneut an, um weiterzumachen.');
    // Kein Toast mehr: Der Hinweis steht auf der Seite.
    await expect(toasts(page).getByRole('status')).toHaveCount(0);

    await page.getByLabel('E-Mail-Adresse').fill(MAX.email);
    await page.getByLabel('Passwort', { exact: true }).fill('geheim123');
    await page.getByRole('button', { name: 'Anmelden', exact: true }).click();
    await expect(page).toHaveURL(/\/einstellungen$/);
  });

  test('mit ungespeicherten Eingaben: neu anmelden im Dialog, die Eingaben bleiben', async ({
    page,
  }) => {
    await angemeldet(page, '/vertraege/neu', 600);
    await page.getByLabel('Anbieter *').fill('Halb getippt');
    const abmeldung = page.waitForRequest((r) => r.url().endsWith('/api/abmeldung'));
    await page.clock.fastForward('11:00');
    await abmeldung;

    const dialog = neuAnmelden(page);
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('Deine Eingaben auf dieser Seite bleiben erhalten.');
    await expect(page).toHaveURL(/\/vertraege\/neu$/);
    // Die Seite dahinter ist weichgezeichnet und nicht lesbar.
    expect(await dialog.evaluate((d) => getComputedStyle(d, '::backdrop').backdropFilter)).toBe(
      'blur(20px)',
    );
    const email = dialog.getByLabel('E-Mail-Adresse');
    await expect(email).toHaveValue(MAX.email);
    await expect(email).toHaveAttribute('readonly');
    await expect(email).toHaveAttribute('autocomplete', 'username');
    const passwort = dialog.getByLabel('Passwort', { exact: true });
    await expect(passwort).toBeFocused();

    // Kein Zeitlimit: Der Dialog bleibt, auch lange danach.
    await page.clock.fastForward('30:00');
    await expect(dialog).toBeVisible();

    await passwort.fill('falsch');
    await dialog.getByRole('button', { name: 'Anmelden' }).click();
    await expect(
      dialog.getByText('Das Passwort ist falsch. Bitte versuche es erneut.'),
    ).toBeVisible();
    await expect(passwort).toHaveAttribute('aria-invalid', 'true');

    await passwort.fill('geheim123');
    await dialog.getByRole('button', { name: 'Anmelden' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByLabel('Anbieter *')).toHaveValue('Halb getippt');
    await expect(page).toHaveURL(/\/vertraege\/neu$/);
  });

  test('„Abmelden“ nach dem Ablauf verwirft die Eingaben und geht zum Login', async ({ page }) => {
    await angemeldet(page, '/vertraege/neu', 600);
    await page.getByLabel('Anbieter *').fill('Halb getippt');
    await page.clock.fastForward('11:00');
    await neuAnmelden(page).getByRole('button', { name: 'Abmelden' }).click();

    await expect(page).toHaveURL(/\/login$/);
    await expect(toasts(page)).toContainText('Du wurdest abgemeldet.');
  });

  test('kündigt das feste Ende per Toast an, ohne Warnung', async ({ page }) => {
    // Inaktivität und festes Ende fallen zusammen: Verlängern hilft nicht.
    await angemeldet(page, '/start', 601, 601);
    await page.clock.fastForward('00:05');
    const toast = toasts(page).getByRole('status');
    await expect(toast).toContainText(/Deine Sitzung endet um \d\d:\d\d\./);
    await expect(toast).toContainText(
      'Speichere deine Eingaben. Danach meldest du dich einmal neu an.',
    );

    await page.clock.fastForward('08:05');
    await expect(toasts(page).getByRole('status').last()).toContainText('Deine Sitzung endet um');
    await expect(warnung(page)).toBeHidden();
  });

  test('Tippen verlängert die Sitzung, höchstens alle fünf Minuten', async ({ page }) => {
    await angemeldet(page, '/start', 1800);
    let aufrufe = 0;
    page.on('request', (r) => {
      if (r.url().endsWith('/api/sitzung/verlaengern')) aufrufe++;
    });
    await page.keyboard.press('Shift');
    await page.clock.fastForward('05:05');
    const verlaengert = page.waitForRequest((r) => r.url().endsWith('/api/sitzung/verlaengern'));
    await page.keyboard.press('Shift');
    await verlaengert;
    await page.keyboard.press('Shift');
    await page.mouse.click(5, 400);
    expect(aufrufe).toBe(1);
  });

  test('„Angemeldet bleiben“ in einem Tab schließt die Warnung in allen', async ({
    page,
    context,
  }) => {
    await angemeldet(page, '/start', 300);
    // Die Simulation gilt je Seite; die Tabs teilen sich nur den BroadcastChannel, wie im Browser.
    const zweiter = await context.newPage();
    await angemeldet(zweiter, '/einstellungen', 300, 36_000, false);

    await page.clock.fastForward('03:05');
    await expect(warnung(page)).toBeVisible();
    await expect(warnung(zweiter)).toBeVisible();

    await warnung(zweiter).getByRole('button', { name: 'Angemeldet bleiben' }).click();
    await expect(warnung(zweiter)).toBeHidden();
    await expect(warnung(page)).toBeHidden();
  });

  test('bis 900 px: Warnung als Blatt von unten', { tag: '@mobil' }, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    // Ohne das Hereinschieben von unten, sonst misst der Test mitten in der Bewegung.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await angemeldet(page, '/start', 130);
    await page.clock.fastForward('00:15');
    await expect(warnung(page)).toBeVisible();

    const box = (await warnung(page).boundingBox())!;
    expect(box.width).toBeGreaterThan(360);
    expect(844 - (box.y + box.height)).toBeLessThan(20);
    // Primärknopf oben, „Abmelden“ darunter.
    const bleiben = (await warnung(page)
      .getByRole('button', { name: 'Angemeldet bleiben' })
      .boundingBox())!;
    const abmelden = (await warnung(page).getByRole('button', { name: 'Abmelden' }).boundingBox())!;
    expect(bleiben.y).toBeLessThan(abmelden.y);
  });
});

test.describe('Mehrere Tabs', () => {
  const SPEICHER = 'haushaltsbuch.benachrichtigungen';
  const speicher = (page: Page) =>
    page.evaluate((schluessel) => sessionStorage.getItem(schluessel), SPEICHER);
  const sitzungAbgelaufen = (page: Page) => page.getByText('Deine Sitzung ist abgelaufen');

  test('meldet sich in Tab A ein anderer Nutzer an, geht Tab B ohne seine Daten zum Login', async ({
    page,
    context,
  }) => {
    await angemeldet(page, '/start', 600);
    // Die Simulation gilt je Seite; die Tabs teilen sich nur den BroadcastChannel, wie im Browser.
    const zweiter = await context.newPage();
    await angemeldet(zweiter, '/vertraege/neu', 600, 36_000, false);
    await zweiter.getByLabel('Anbieter *').fill('Halb getippt');

    await page.clock.fastForward('11:00');
    await expect(page).toHaveURL(/\/login\?/);
    await expect(neuAnmelden(zweiter)).toBeVisible();

    await page.getByLabel('E-Mail-Adresse').fill(ERIKA.email);
    await page.getByLabel('Passwort', { exact: true }).fill('geheim123');
    await page.getByRole('button', { name: 'Anmelden', exact: true }).click();
    await expect(page).toHaveURL(/\/start$/);

    // Ohne returnUrl: Die Seite von vorher gehört zu Max.
    await expect(zweiter).toHaveURL(/\/login\?grund=anderesKonto$/);
    await expect(
      zweiter.getByRole('main').getByRole('status').filter({ hasText: 'anderes Konto' }),
    ).toHaveText(
      'In einem anderen Tab ist ein anderes Konto angemeldet. Nicht gespeicherte Eingaben wurden verworfen.',
    );
    await expect(neuAnmelden(zweiter)).toBeHidden();
    await expect(nutzerKnopf(zweiter)).toBeHidden();
    await expect(zweiter.getByText('Halb getippt')).toHaveCount(0);
    await expect(zweiter.getByText(MAX.email)).toHaveCount(0);
    expect(await speicher(zweiter)).toBeNull();
  });

  test('Konto löschen in Tab A schickt Tab B zum Login', async ({ page, context }) => {
    await angemeldet(page, '/einstellungen/profil', 1800, 36_000, false);
    const zweiter = await context.newPage();
    await angemeldet(zweiter, '/vertraege', 1800, 36_000, false);

    await page.getByRole('button', { name: 'Konto löschen' }).click();
    const rueckfrage = page.getByRole('dialog', { name: 'Konto endgültig löschen?' });
    await rueckfrage.getByLabel('Passwort', { exact: true }).fill('geheim123');
    await rueckfrage.getByRole('button', { name: 'Konto löschen' }).click();
    await expect(page).toHaveURL(/\/login$/);

    await expect(zweiter).toHaveURL(/\/login$/);
    await expect(toasts(zweiter)).toContainText('Du wurdest abgemeldet.');
    await expect(sitzungAbgelaufen(zweiter)).toHaveCount(0);
    expect(await speicher(zweiter)).toBeNull();
  });

  test('Abmelden in Tab A: Tab B ohne „Sitzung abgelaufen“, sein Center ist geleert', async ({
    page,
    context,
  }) => {
    await angemeldet(page, '/start', 1800, 36_000, false);
    const zweiter = await context.newPage();
    await angemeldet(zweiter, '/einstellungen', 1800, 36_000, false);
    await zweiter.evaluate(
      ([schluessel, nutzer]) =>
        sessionStorage.setItem(schluessel, JSON.stringify({ nutzer, eintraege: [] })),
      [SPEICHER, MAX.email],
    );
    await zweiter.reload();
    await expect(nutzerKnopf(zweiter)).toBeVisible();
    expect(await speicher(zweiter)).not.toBeNull();

    await abmelden(page);
    await expect(page).toHaveURL(/\/login$/);

    await expect(zweiter).toHaveURL(/\/login$/);
    await expect(toasts(zweiter)).toContainText('Du wurdest abgemeldet.');
    await expect(sitzungAbgelaufen(zweiter)).toHaveCount(0);
    expect(await speicher(zweiter)).toBeNull();
  });

  test('Abmelden in Tab A mit ungespeicherten Eingaben in Tab B: Dialog, die Eingaben bleiben', async ({
    page,
    context,
  }) => {
    await angemeldet(page, '/start', 1800, 36_000, false);
    const zweiter = await context.newPage();
    await angemeldet(zweiter, '/vertraege/neu', 1800, 36_000, false);
    await zweiter.getByLabel('Anbieter *').fill('Halb getippt');

    await abmelden(page);
    await expect(page).toHaveURL(/\/login$/);

    const dialog = zweiter.getByRole('alertdialog', {
      name: 'Du wurdest in einem anderen Tab abgemeldet',
    });
    await expect(dialog).toBeVisible();
    expect(await speicher(zweiter)).toBeNull();
    await dialog.getByLabel('Passwort', { exact: true }).fill('geheim123');
    await dialog.getByRole('button', { name: 'Anmelden' }).click();
    await expect(dialog).toBeHidden();
    await expect(zweiter.getByLabel('Anbieter *')).toHaveValue('Halb getippt');
  });
});
