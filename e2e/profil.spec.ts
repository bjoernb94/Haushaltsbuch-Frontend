import { expect, Page, test } from '@playwright/test';
import {
  backendSimulieren,
  exportVersendet,
  MAX,
  nutzerKnopf,
  PASSWORT_KONTO_BLEIBT,
  PASSWORT_KONTO_GESPERRT,
  toasts,
} from './backend-mock';

const kontomenue = (page: Page) => page.getByRole('dialog', { name: 'Dein Konto' });

/** Ab 901 px „Einstellungen ›“ vor dem Titel in der Kopfzeile. */
const pfad = (page: Page) =>
  page.getByRole('banner').getByRole('link', { name: 'Einstellungen', exact: true });

/** „Zurück“ der Einstellungen steht nur bis 900 px in der Kopfzeile; sein Ziel ist die Herkunft. */
const zurueck = (page: Page) => page.locator('app-kopfzeile a.zurueck');

/** Von den Verträgen über das Kontomenü und den Abschnitt Konto zum Profil. */
async function zumProfil(page: Page) {
  await page.goto('/vertraege');
  await nutzerKnopf(page).click();
  await kontomenue(page).getByRole('link', { name: 'Einstellungen' }).click();
  await page.getByRole('region', { name: 'Konto' }).getByRole('link', { name: 'Profil' }).click();
  await expect(page).toHaveURL(/\/einstellungen\/profil$/);
}

test('zeigt Name und E-Mail, der Pfad führt zu den Einstellungen, die ihre Herkunft behalten', async ({
  page,
}) => {
  await backendSimulieren(page, { angemeldet: true });
  await zumProfil(page);

  await expect(page).toHaveTitle('Profil – Haushaltsbuch');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Profil');
  const angaben = page.getByRole('region', { name: 'Persönliche Angaben' });
  await expect(angaben.getByRole('term')).toHaveText(['Vorname', 'Nachname', 'E-Mail-Adresse']);
  await expect(angaben.getByRole('definition')).toHaveText([MAX.vorname, MAX.name, MAX.email]);
  await expect(page.getByRole('link', { name: 'Zurück zu Einstellungen' })).toBeHidden();

  await pfad(page).click();
  await expect(page).toHaveURL(/\/einstellungen$/);
  await expect(zurueck(page)).toHaveAttribute('aria-label', 'Zurück zu Verträge');
});

test('nach dem Neuladen und mit der Zurück-Taste des Browsers bleibt die Herkunft', async ({
  page,
}) => {
  await backendSimulieren(page, { angemeldet: true });
  await zumProfil(page);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Profil');

  await page.goBack();
  await expect(page).toHaveURL(/\/einstellungen$/);
  await expect(zurueck(page)).toHaveAttribute('aria-label', 'Zurück zu Verträge');
});

test('direkt aufgerufen führt der Pfad zu den Einstellungen ohne Herkunft', async ({ page }) => {
  await backendSimulieren(page, { angemeldet: true });
  await page.goto('/einstellungen/profil');
  await pfad(page).click();
  await expect(page).toHaveURL(/\/einstellungen$/);
  await expect(zurueck(page)).toHaveAttribute('aria-label', 'Zurück zu Startseite');
});

test('das Kontomenü markiert die Einstellungen, die das Profil als Herkunft bekommen', async ({
  page,
}) => {
  await backendSimulieren(page, { angemeldet: true });
  await page.goto('/einstellungen/profil');
  await nutzerKnopf(page).click();
  const einstellungen = kontomenue(page).getByRole('link', { name: 'Einstellungen' });
  await expect(einstellungen).toHaveAttribute('aria-current', 'page');
  await einstellungen.click();
  await expect(page).toHaveURL(/\/einstellungen$/);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('link', { name: 'Zurück zu Profil' }).click();
  await expect(page).toHaveURL(/\/einstellungen\/profil$/);
});

test(
  'auf dem Handy: „Einstellungen“ im Kopf, Angaben untereinander, nichts zu breit',
  { tag: '@mobil' },
  async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await backendSimulieren(page, { angemeldet: true });
    await zumProfil(page);

    const zurueck = page.getByRole('banner').getByRole('link', { name: 'Zurück zu Einstellungen' });
    await expect(zurueck).toHaveText('Einstellungen');
    const feld = page.getByRole('region', { name: 'Persönliche Angaben' }).getByRole('term').last();
    const wert = page
      .getByRole('region', { name: 'Persönliche Angaben' })
      .getByRole('definition')
      .last();
    expect((await wert.boundingBox())!.y).toBeGreaterThan((await feld.boundingBox())!.y);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);

    await zurueck.click();
    await expect(page).toHaveURL(/\/einstellungen$/);
    await page.getByRole('banner').getByRole('link', { name: 'Zurück zu Verträge' }).click();
    await expect(page).toHaveURL(/\/vertraege$/);
  },
);

const loeschenKnopf = (page: Page) => page.getByRole('button', { name: 'Konto löschen' });

const rueckfrage = (page: Page) => page.getByRole('dialog', { name: 'Konto endgültig löschen?' });

/** Öffnet die Rückfrage, gibt das Passwort ein und schickt sie ab. */
async function loeschen(page: Page, passwort: string) {
  await loeschenKnopf(page).click();
  await rueckfrage(page).getByLabel('Passwort', { exact: true }).fill(passwort);
  await rueckfrage(page).getByRole('button', { name: 'Konto löschen' }).click();
}

test('Konto löschen: Rückfrage mit Passwort, Fehler am Feld, danach zum Login mit Meldung', async ({
  page,
}) => {
  await backendSimulieren(page, { angemeldet: true });
  await page.goto('/einstellungen/profil');

  await loeschenKnopf(page).click();
  const passwort = rueckfrage(page).getByLabel('Passwort', { exact: true });
  await expect(passwort).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(rueckfrage(page)).toBeHidden();
  await expect(loeschenKnopf(page)).toBeFocused();

  await loeschenKnopf(page).click();
  await rueckfrage(page).getByRole('button', { name: 'Konto löschen' }).click();
  await expect(rueckfrage(page).getByText('Gib dein Passwort ein.')).toBeVisible();
  await expect(passwort).toBeFocused();
  await expect(rueckfrage(page).getByText('Bitte prüfe die markierten Felder.')).toHaveCount(0);

  await passwort.fill('falsch');
  await passwort.press('Enter');
  await expect(
    rueckfrage(page).getByText('Das Passwort stimmt nicht. Versuch es noch einmal.'),
  ).toBeVisible();
  await expect(passwort).toHaveAttribute('aria-invalid', 'true');

  await passwort.fill('geheim123');
  await expect(rueckfrage(page).getByText('Das Passwort stimmt nicht.')).toHaveCount(0);
  await rueckfrage(page).getByRole('button', { name: 'Konto löschen' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(toasts(page)).toContainText('Dein Konto wurde gelöscht.');
});

test('Konto löschen: bleibt das Konto in Keycloak, bittet eine Warnung, sich an den Support zu wenden', async ({
  page,
}) => {
  await backendSimulieren(page, { angemeldet: true });
  await page.goto('/einstellungen/profil');
  await loeschen(page, PASSWORT_KONTO_BLEIBT);

  await expect(page).toHaveURL(/\/login$/);
  await expect(toasts(page)).toContainText('Deine Daten wurden gelöscht.');
  await expect(toasts(page)).toContainText(
    'Bitte wende dich an den Support, er kann ihn entfernen.',
  );
  await toasts(page).getByRole('link', { name: 'Zum Kontakt' }).click();
  await expect(page).toHaveURL(/\/impressum#kontakt$/);
});

test('Konto löschen: gesperrtes Konto meldet einen Fehler, die Rückfrage bleibt offen', async ({
  page,
}) => {
  await backendSimulieren(page, { angemeldet: true });
  await page.goto('/einstellungen/profil');
  await loeschen(page, PASSWORT_KONTO_GESPERRT);

  await expect(toasts(page)).toContainText('Dein Konto konnte nicht gelöscht werden.');
  await expect(toasts(page)).toContainText('Das Konto ist gesperrt.');
  await expect(rueckfrage(page)).toBeVisible();
  await expect(page).toHaveURL(/\/einstellungen\/profil$/);
});

test('Konto löschen ist gesperrt, solange ein Dienst nicht erreichbar ist', async ({ page }) => {
  await backendSimulieren(page, { angemeldet: true, keycloak: false });
  await page.goto('/einstellungen/profil');
  await expect(loeschenKnopf(page)).toBeDisabled();
  await expect(page.getByText('Löschen ist gerade nicht möglich.')).toBeVisible();
});

test(
  'auf dem Handy: die Rückfrage kommt als Blatt von unten, „Konto löschen“ über „Abbrechen“',
  { tag: '@mobil' },
  async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await backendSimulieren(page, { angemeldet: true });
    await page.goto('/einstellungen/profil');
    await loeschenKnopf(page).click();
    // Erst messen, wenn das Blatt hochgefahren ist.
    await rueckfrage(page).evaluate((e) => Promise.all(e.getAnimations().map((a) => a.finished)));

    const blatt = (await rueckfrage(page).boundingBox())!;
    expect(blatt.x).toBe(8);
    expect(blatt.width).toBe(390 - 16);
    expect(Math.round(blatt.y + blatt.height)).toBeGreaterThanOrEqual(844 - 8 - 1);
    const loeschen = (await rueckfrage(page)
      .getByRole('button', { name: 'Konto löschen' })
      .boundingBox())!;
    const abbrechen = (await rueckfrage(page)
      .getByRole('button', { name: 'Abbrechen' })
      .boundingBox())!;
    expect(loeschen.y).toBeLessThan(abbrechen.y);
    expect(loeschen.width).toBe(abbrechen.width);

    await rueckfrage(page).getByRole('button', { name: 'Abbrechen' }).click();
    await expect(rueckfrage(page)).toBeHidden();
  },
);

const exportKnopf = (page: Page) => page.getByRole('button', { name: 'Export anfordern' });

const konto = (page: Page) => page.getByRole('region', { name: 'Konto' });

test('Datenexport anfordern: Toast mit der Adresse, der Knopf bleibt auch nach dem Neuladen gesperrt', async ({
  page,
}) => {
  // Fehlt ein Dienst, wartet der Auftrag im Backend; nur „Konto löschen“ ist gesperrt.
  await backendSimulieren(page, { angemeldet: true, keycloak: false });
  await page.goto('/einstellungen/profil');
  await expect(loeschenKnopf(page)).toBeDisabled();
  await exportKnopf(page).click();

  await expect(toasts(page)).toContainText('Datenexport angefordert.');
  await expect(toasts(page)).toContainText(`Wir schicken deine Daten an ${MAX.email}.`);
  await expect(konto(page)).toContainText('Export angefordert. Die E-Mail ist unterwegs.');
  await expect(exportKnopf(page)).toBeDisabled();

  await page.reload();
  await expect(konto(page)).toContainText('Export angefordert. Die E-Mail ist unterwegs.');
  await expect(exportKnopf(page)).toBeDisabled();
});

test('Datenexport in einem zweiten Tab verschickt: Info-Toast, danach gesperrt mit Zeitpunkt', async ({
  page,
}) => {
  const { exportStand } = await backendSimulieren(page, { angemeldet: true });
  await page.goto('/einstellungen/profil');
  await expect(exportKnopf(page)).toBeEnabled();
  exportStand.aktuell = exportVersendet(5);
  await exportKnopf(page).click();

  await expect(toasts(page)).toContainText('Ein neuer Export ist noch nicht möglich.');
  await expect(konto(page)).toContainText(/Ein neuer Export ist ab [\d.]+, \d{2}:\d{2} möglich\./);
  await expect(exportKnopf(page)).toBeDisabled();
});

test('Datenexport: Lässt sich der Stand nicht laden, bleibt der Knopf nutzbar', async ({
  page,
}) => {
  const { exportStand } = await backendSimulieren(page, { angemeldet: true, datenexport: null });
  await page.goto('/einstellungen/profil');
  await expect(konto(page)).toContainText('Der Stand deines Exports konnte nicht geladen werden.');
  await expect(exportKnopf(page)).toBeEnabled();

  exportStand.aktuell = exportVersendet(-1);
  await konto(page).getByRole('button', { name: 'Erneut versuchen' }).click();
  await expect(konto(page)).toContainText(/Zuletzt verschickt am [\d.]+\d{4}\./);
  await expect(exportKnopf(page)).toBeEnabled();
});

test(
  'auf dem Handy: „Export anfordern“ unter dem Text, nichts zu breit',
  { tag: '@mobil' },
  async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await backendSimulieren(page, { angemeldet: true, datenexport: exportVersendet(5) });
    await page.goto('/einstellungen/profil');
    const hinweis = konto(page).getByText('Zuletzt verschickt am');
    await expect(hinweis).toBeVisible();
    const text = (await hinweis.boundingBox())!;
    const knopf = (await exportKnopf(page).boundingBox())!;
    expect(knopf.y).toBeGreaterThanOrEqual(text.y + text.height);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  },
);
