import { expect, Page, test } from '@playwright/test';
import { problem } from './antwort';
import { backendSimulieren, BEISPIEL_BANKKONTEN, toasts } from './backend-mock';

const MB = 1024 * 1024;

/** Eine Datei für das Upload-Feld; Inhalt egal, die Simulation liest nur Name und Größe. */
const datei = (name: string, groesse = 2048) => ({
  name,
  mimeType: name.endsWith('.csv') ? 'text/csv' : 'application/pdf',
  buffer: Buffer.alloc(groesse, 1),
});

/** Das versteckte Feld hinter „Dateien auswählen“; Ziehen geht in Playwright nicht mit echten Dateien. */
const waehlen = (page: Page, ...dateien: ReturnType<typeof datei>[]) =>
  page.locator('#import-dateien').setInputFiles(dateien);

/** „Weiter zur Vorschau“ ab 901 px, bis 900 px „Weiter“ in der Leiste. */
const weiter = (page: Page) =>
  page
    .getByRole('button', { name: /^(Weiter zur Vorschau|Weiter)$/ })
    .filter({ visible: true })
    .first()
    .click();

const zusammenfassung = (page: Page) => page.locator('app-upload-feld [role="status"]');

test.describe('Kontoauszüge importieren', () => {
  test('führt aus der Finanzübersicht zu Schritt 1 und lädt die Dateien hoch (IM-1, IM-5)', async ({
    page,
  }) => {
    await backendSimulieren(page, { angemeldet: true, bankkonten: BEISPIEL_BANKKONTEN });
    await page.goto('/finanzen');
    await page.getByRole('link', { name: 'Kontoauszüge importieren' }).click();

    await expect(page).toHaveURL(/\/finanzen\/importieren$/);
    await expect(page).toHaveTitle(/^Kontoauszüge importieren – Haushaltsbuch$/);
    await expect(page.getByRole('banner').getByText('Schritt 1 von 2')).toBeVisible();
    await page
      .getByLabel('Konto', { exact: true })
      .selectOption({ label: 'Mein Girokonto · Deutsche Bank' });
    await expect(page.locator('#import-formate')).toHaveText(
      'CSV oder PDF, beliebig viele Dateien, je höchstens 10 MB',
    );

    await waehlen(
      page,
      datei('Kontoauszug_2026-11.pdf', 184 * 1024),
      datei('umsaetze.csv', 15 * 1024),
      datei('Zinsbescheinigung.docx'),
    );
    await expect(zusammenfassung(page)).toHaveText('2 Dateien bereit 1 PDF, 1 CSV · 199 KB');
    await expect(page.locator('app-upload-feld .dateien > .grund')).toHaveText(
      '1 Datei wird übersprungen: Zinsbescheinigung.docx. Möglich sind CSV und PDF bis 10 MB.',
    );

    const hochgeladen: string[] = [];
    page.on('request', (r) => {
      if (r.method() === 'POST' && r.url().endsWith('/dateien')) {
        hochgeladen.push(r.url());
      }
    });
    await weiter(page);
    await expect(page).toHaveURL(/\/finanzen\/importe\/import-1$/);
    await expect(page.getByRole('progressbar', { name: 'Gelesene Dateien' })).toBeVisible();
    expect(hochgeladen).toHaveLength(2);
  });

  test('lädt 50 Dateien einzeln hoch', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true, bankkonten: BEISPIEL_BANKKONTEN });
    await page.goto('/finanzen/importieren?konto=giro');
    await waehlen(
      page,
      ...Array.from({ length: 50 }, (_, i) =>
        datei(`Auszug_${String(i + 1).padStart(2, '0')}.pdf`),
      ),
    );
    await expect(zusammenfassung(page)).toContainText('50 Dateien bereit');
    await page.getByRole('button', { name: 'Dateien anzeigen' }).click();
    await expect(page.locator('#import-liste li')).toHaveCount(50);

    const anfragen = page.waitForRequest((r) => r.url().endsWith('/lesen'));
    await weiter(page);
    await anfragen;
    await expect(page).toHaveURL(/\/finanzen\/importe\/import-1$/);
  });

  test('belegt aus dem Menü am Konto das Konto vor; „Abbrechen“ führt zurück', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true, bankkonten: BEISPIEL_BANKKONTEN });
    await page.goto('/finanzen/konten/giro');
    await page.getByRole('banner').getByRole('link', { name: 'Kontoauszüge importieren' }).click();
    await expect(page).toHaveURL(/\/finanzen\/importieren\?konto=giro$/);
    await expect(page.getByLabel('Konto', { exact: true })).toHaveValue('giro');
    await page.getByRole('button', { name: 'Abbrechen' }).filter({ visible: true }).click();
    await expect(page).toHaveURL(/\/finanzen\/konten\/giro$/);
  });

  test('zeigt bei einer Bank ohne Import den Hinweis auf den Support (IM-11)', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true, bankkonten: BEISPIEL_BANKKONTEN });
    await page.goto('/finanzen/importieren?konto=haushalt');
    await expect(
      page.getByText(/Kontoauszüge dieser Bank können wir noch nicht lesen/),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: 'Support' })).toHaveAttribute(
      'href',
      '/impressum#kontakt',
    );
    await expect(page.locator('#import-dateien')).toHaveCount(0);
  });

  test('fragt vor dem Verlassen mit Dateien und sendet ohne angelegten Import nichts', async ({
    page,
  }) => {
    await backendSimulieren(page, { angemeldet: true, bankkonten: BEISPIEL_BANKKONTEN });
    await page.goto('/finanzen/importieren?konto=giro');
    await waehlen(page, datei('a.pdf'));
    const geloescht: string[] = [];
    page.on('request', (r) => r.method() === 'DELETE' && geloescht.push(r.url()));

    await page.getByRole('button', { name: 'Abbrechen' }).filter({ visible: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Import verwerfen?' });
    await expect(dialog).toContainText(
      'Deine ausgewählten Dateien gehen verloren. Importiert wurde noch nichts.',
    );
    await dialog.getByRole('button', { name: 'Verwerfen' }).click();
    await expect(page).toHaveURL(/\/finanzen\/konten\/giro$/);
    expect(geloescht).toEqual([]);
  });

  test('behält die Auswahl, wenn der Server fehlt, und lädt danach nur den Rest (IM-12)', async ({
    page,
  }) => {
    await backendSimulieren(page, { angemeldet: true, bankkonten: BEISPIEL_BANKKONTEN });
    await page.goto('/finanzen/importieren?konto=giro');
    await waehlen(page, datei('a.pdf'), datei('b.pdf'));
    // Die zweite Anfrage (b.pdf) fällt aus; WebKit zeigt den Body mit Datei nicht, darum zählen statt Namen lesen.
    let anfragen = 0;
    await page.route(/\/api\/finanzen\/importe\/[^/]+\/dateien$/, (route) =>
      ++anfragen === 2 ? route.fulfill({ status: 503, body: '' }) : route.fallback(),
    );

    await weiter(page);
    await expect(toasts(page)).toContainText([
      'Fehler: Deine Dateien konnten nicht hochgeladen werden. Der Server ist gerade nicht erreichbar. Deine Auswahl bleibt erhalten, versuche es später erneut.',
    ]);
    await expect(zusammenfassung(page)).toContainText('2 Dateien bereit');

    await weiter(page);
    await expect(page).toHaveURL(/\/finanzen\/importe\/import-1$/);
    // a.pdf einmal, b.pdf zweimal: Der neue Versuch lädt nur, was fehlt.
    expect(anfragen).toBe(3);
  });

  test('meldet über 100 MB zusammen, ohne in die Vorschau zu gehen', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true, bankkonten: BEISPIEL_BANKKONTEN });
    await page.goto('/finanzen/importieren?konto=giro');
    await waehlen(page, datei('a.pdf'));
    await page.route(/\/api\/finanzen\/importe\/[^/]+\/dateien$/, (route) =>
      problem(route, 413, 'IMPORT_ZU_GROSS', 'Import is too large.'),
    );
    await weiter(page);
    await expect(toasts(page)).toContainText([
      'Fehler: Deine Dateien konnten nicht hochgeladen werden. Zusammen sind sie größer als 100 MB. Entferne einige und importiere sie danach in einem zweiten Durchgang.',
    ]);
    await expect(page).toHaveURL(/\/finanzen\/importieren/);
  });

  test('überspringt Dateien über 10 MB, ohne sie hochzuladen', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true, bankkonten: BEISPIEL_BANKKONTEN });
    await page.goto('/finanzen/importieren?konto=giro');
    await waehlen(page, datei('gross.pdf', 10 * MB + 1), datei('klein.pdf'));
    await expect(zusammenfassung(page)).toContainText('1 Datei bereit');
    await page.getByRole('button', { name: 'Dateien anzeigen' }).click();
    await expect(page.locator('#import-liste li').first()).toContainText(
      'Größer als 10 MB, wird übersprungen.',
    );
  });

  test('zeigt Dateien eines anderen Kontos und hält, bis sie entfernt sind (LE-4)', async ({
    page,
  }) => {
    await backendSimulieren(page, {
      angemeldet: true,
      bankkonten: BEISPIEL_BANKKONTEN.map((k) =>
        k.id === 'giro'
          ? {
              ...k,
              offenerImport: { id: 'offen', zustand: 'HOCHLADEN' as const },
              importDateien: [
                {
                  id: 'f',
                  name: 'fremd.pdf',
                  groesse: 4096,
                  format: 'PDF' as const,
                  ergebnis: 'ANDERES_KONTO' as const,
                },
                { id: 'g', name: 'gut.pdf', groesse: 4096, format: 'PDF' as const, ergebnis: null },
              ],
            }
          : k,
      ),
    });
    await page.goto('/finanzen/konten/giro');
    await page.getByRole('banner').getByRole('link', { name: 'Kontoauszüge importieren' }).click();
    const box = page.getByText('„fremd.pdf“ gehört nicht zu „Mein Girokonto“.', { exact: false });
    await expect(box).toBeVisible();
    // Aufgeklappt wie im Artboard ImportFalschesKonto: Die Datei lässt sich nur in der Liste entfernen.
    await expect(page.getByRole('button', { name: 'Dateien ausblenden' })).toBeVisible();
    await page.getByRole('button', { name: 'fremd.pdf entfernen' }).click();
    await expect(box).toBeHidden();
    await weiter(page);
    await expect(page).toHaveURL(/\/finanzen\/importe\/offen$/);
  });

  test('zeigt am Konto den Hinweis auf einen offenen Import und führt zu ihm (LE-5)', async ({
    page,
  }) => {
    await backendSimulieren(page, {
      angemeldet: true,
      bankkonten: BEISPIEL_BANKKONTEN.map((k) =>
        k.id === 'giro' ? { ...k, offenerImport: { id: 'offen', zustand: 'PRUEFEN' as const } } : k,
      ),
    });
    await page.goto('/finanzen/konten/giro');
    await expect(
      page.getByText('Dein letzter Import wartet noch auf deine Bestätigung.'),
    ).toBeVisible();
    await page.getByRole('link', { name: 'Weiter prüfen' }).click();
    await expect(page).toHaveURL(/\/finanzen\/importe\/offen$/);
  });

  test('führt aus dem Toast nach „Konto anlegen“ zum Import', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true, bankkonten: BEISPIEL_BANKKONTEN });
    await page.goto('/finanzen/konten/neu');
    await page.getByLabel('Bank *').selectOption({ label: 'Deutsche Bank' });
    await page.getByLabel('Kontoname *').fill('Rücklagen');
    await page.getByLabel('Kontotyp *').selectOption({ label: 'Tagesgeld' });
    await page.getByLabel('IBAN *').fill('DE67100700000009876543');
    await page.getByRole('button', { name: 'Konto speichern' }).click();
    await toasts(page).getByRole('link', { name: 'Kontoauszüge importieren' }).click();
    await expect(page).toHaveURL(/\/finanzen\/importieren\?konto=konto-5$/);
    await expect(page.getByLabel('Konto', { exact: true })).toHaveValue('konto-5');
  });

  test('trägt bis 900 px Abbrechen und Weiter in der eigenen Leiste @mobil', async ({ page }) => {
    await page.setViewportSize({ width: 393, height: 852 });
    await backendSimulieren(page, { angemeldet: true, bankkonten: BEISPIEL_BANKKONTEN });
    await page.goto('/finanzen/importieren?konto=giro');
    const leiste = page.locator('.leiste');
    await expect(leiste.getByRole('heading', { level: 1, name: 'Importieren' })).toBeVisible();
    await expect(page.getByText('Dateien hierher ziehen oder')).toBeHidden();
    await waehlen(page, datei('a.pdf'));
    await leiste.getByRole('button', { name: 'Weiter' }).click();
    await expect(page).toHaveURL(/\/finanzen\/importe\/import-1$/);
  });
});
