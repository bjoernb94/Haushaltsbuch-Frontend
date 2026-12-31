import { expect, Page, test } from '@playwright/test';
import { problem } from './antwort';
import {
  backendSimulieren,
  BEISPIEL_BANKKONTEN,
  REISEKONTO_VON_ERIKA,
  RUECKLAGEN_MIT_BUCHUNGEN,
} from './backend-mock';
import { buchung } from './buchungen-mock';

const HAUSHALTSKONTO = '/finanzen/konten/haushalt';

const monate = (page: Page) => page.locator('section.karte h2');
const suche = (page: Page) => page.getByRole('searchbox', { name: 'Buchungen suchen' });
const monatswahl = (page: Page) => page.getByRole('button', { name: /, Monat wählen$/ });
const voriger = (page: Page) => page.getByRole('button', { name: /^Voriger Monat: / });
const naechster = (page: Page) => page.getByRole('button', { name: /^Nächster Monat: / });

/** Öffnet die Monatswahl und wählt einen Monat; das Jahr blättert sie mit den Pfeilen. */
async function monatWaehlen(page: Page, jahr: number, monat: string) {
  await monatswahl(page).click();
  const ebene = page.getByRole('dialog', { name: 'Monat wählen' });
  const angezeigt = ebene.locator('.jahr b');
  for (let j = Number(await angezeigt.textContent()); j > jahr; j--) {
    await ebene.getByRole('button', { name: /^Voriges Jahr/ }).click();
    await expect(angezeigt).toHaveText(String(j - 1));
  }
  await ebene.getByRole('button', { name: new RegExp(`^${monat} ${jahr}`) }).click();
}

test.describe('Konto', () => {
  test('öffnet sich aus der Finanzübersicht mit Kennzahlen und Buchungen nach Monaten', async ({
    page,
  }) => {
    await backendSimulieren(page, { angemeldet: true, bankkonten: BEISPIEL_BANKKONTEN });
    await page.goto('/finanzen');
    await page.getByRole('link', { name: 'Haushaltskonto öffnen' }).click();

    await expect(page).toHaveURL(/\/finanzen\/konten\/haushalt$/);
    await expect(page).toHaveTitle(/^Konto – Haushaltsbuch$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Haushaltskonto' })).toBeVisible();
    await expect(page.getByText('ING · Girokonto')).toBeVisible();
    // Einnahmen und Ausgaben im laufenden Monat, beide ohne Vorzeichen (KO-8).
    await expect(page.locator('.kennzahl > span')).toHaveText([
      'Kontostand',
      'Stand',
      'Einnahmen 12/2026',
      'Ausgaben 12/2026',
    ]);
    await expect(page.locator('.kennzahl b')).toHaveText([
      '2.480,50 €',
      '20.12.2026',
      '0,00 €',
      '1.488,55 €',
    ]);
    await expect(monate(page)).toHaveText(['Dezember 2026']);
    await expect(monatswahl(page)).toHaveAccessibleName('Dezember 2026, Monat wählen');
    const dezember = page.getByRole('region', { name: 'Dezember 2026' });
    await expect(dezember.locator('.monat > span')).toHaveText('Summe -1.488,55 €');
    await expect(
      dezember.locator('app-buchung-zeile', { hasText: 'Weihnachtsbaum' }).locator('app-chip'),
    ).toHaveText('noch nicht im Auszug');
  });

  test('blättert mit den Pfeilen monatsweise und ersetzt dabei die Adresse (KO-12)', async ({
    page,
  }) => {
    await backendSimulieren(page, { angemeldet: true, bankkonten: BEISPIEL_BANKKONTEN });
    await page.goto('/finanzen');
    await page.getByRole('link', { name: 'Haushaltskonto öffnen' }).click();
    await expect(monate(page)).toHaveText(['Dezember 2026']);
    // Dezember ist der letzte wählbare Monat.
    await expect(naechster(page)).toBeDisabled();

    await voriger(page).click();
    await expect(page).toHaveURL(/\/haushalt\?monat=2026-11$/);
    await expect(monate(page)).toHaveText(['November 2026']);
    await expect(page.locator('.kennzahl > span').nth(2)).toHaveText('Einnahmen 11/2026');
    await expect(voriger(page)).toBeFocused();
    await expect(page.locator('.buchungen > [role="status"]')).toHaveText('November 2026');
    await voriger(page).click();
    await expect(monate(page)).toHaveText(['Oktober 2026']);

    // Jeder Wechsel ersetzt den Eintrag: Zurück verlässt die Seite.
    await page.goBack();
    await expect(page).toHaveURL(/\/finanzen$/);
  });

  test('wählt jeden Monat mit zwei Klicks, auch einen ohne Buchungen (KO-12)', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true, bankkonten: BEISPIEL_BANKKONTEN });
    await page.goto(HAUSHALTSKONTO);
    await monatWaehlen(page, 2024, 'August');
    await expect(page).toHaveURL(/\?monat=2024-08$/);
    await expect(monate(page)).toHaveText(['August 2024']);
    const leer = page.locator('.monat-leer');
    await expect(leer).toContainText('Keine Buchungen in diesem Monat');
    await expect(leer.getByRole('link', { name: 'Kontoauszüge importieren' })).toHaveAttribute(
      'href',
      '/finanzen/importieren?konto=haushalt',
    );
    await expect(page.locator('.kennzahl b').nth(2)).toHaveText('0,00 €');
    await expect(page.locator('.kennzahl b').nth(3)).toHaveText('0,00 €');
    await expect(page.locator('.buchungen > [role="status"]')).toHaveText(
      'August 2024, keine Buchungen',
    );

    await monatWaehlen(page, 2023, 'Mai');
    await expect(monate(page)).toHaveText(['Mai 2023']);
    await expect(page.locator('.kennzahl > span').nth(3)).toHaveText('Ausgaben 05/2023');
  });

  test('lässt die Pfeile beim Blättern stehen, auch wenn der Monatsname kürzer wird', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await backendSimulieren(page, { angemeldet: true, bankkonten: BEISPIEL_BANKKONTEN });
    await page.goto(`${HAUSHALTSKONTO}?monat=2024-03`);
    await expect(page.getByText('Zum aktuellen Monat')).toHaveCount(0);
    const lage = async () =>
      Promise.all([voriger(page), naechster(page)].map(async (k) => (await k.boundingBox())!.x));
    const vorher = await lage();
    await voriger(page).click();
    await expect(monatswahl(page)).toHaveAccessibleName('Februar 2024, Monat wählen');
    expect(await lage()).toEqual(vorher);
  });

  test('öffnet mit ?monat= diesen Monat und übernimmt eine Grenze in die Adresse', async ({
    page,
  }) => {
    await backendSimulieren(page, { angemeldet: true, bankkonten: BEISPIEL_BANKKONTEN });
    await page.goto(`${HAUSHALTSKONTO}?monat=2024-03`);
    await expect(monate(page)).toHaveText(['März 2024']);
    await expect(monatswahl(page)).toHaveAccessibleName('März 2024, Monat wählen');
    const ausgaben = page.locator('.kennzahl').nth(3);
    await ausgaben.getByRole('button', { name: 'Info zu Ausgaben 03/2024' }).click();
    await expect(ausgaben.locator('.blase li').first()).toHaveText(
      'Alle Buchungen im März 2024, aus Kontoauszügen und von Hand.',
    );

    await page.goto(`${HAUSHALTSKONTO}?monat=2019-01`);
    await expect(monate(page)).toHaveText(['November 2022']);
    await expect(page).toHaveURL(/\?monat=2022-11$/);
    await expect(voriger(page)).toBeDisabled();
  });

  test('lässt beim Wechsel den alten Monat gedimmt stehen, bis der neue da ist', async ({
    page,
  }) => {
    await backendSimulieren(page, { angemeldet: true, bankkonten: BEISPIEL_BANKKONTEN });
    await page.goto(HAUSHALTSKONTO);
    await expect(monate(page)).toHaveText(['Dezember 2026']);
    let weiter: () => void = () => undefined;
    const gehalten = new Promise<void>((fertig) => (weiter = fertig));
    await page.route(/\/buchungen\?monat=2026-11$/, async (route) => {
      await gehalten;
      await route.fallback();
    });
    await voriger(page).click();
    // Die Monatswahl zeigt sofort den neuen Monat, Liste und Kennzahlen bleiben beim alten.
    await expect(monatswahl(page)).toHaveAccessibleName('November 2026, Monat wählen');
    await expect(monate(page)).toHaveText(['Dezember 2026']);
    await expect(page.locator('.buchungen')).toHaveAttribute('aria-busy', 'true');
    await expect(page.locator('.kennzahlen')).toHaveClass(/gedimmt/);
    weiter();
    await expect(monate(page)).toHaveText(['November 2026']);
    await expect(page.locator('.buchungen')).not.toHaveAttribute('aria-busy');
  });

  test('meldet einen Fehler beim Wechsel und bleibt beim vorigen Monat', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true, bankkonten: BEISPIEL_BANKKONTEN });
    await page.goto(HAUSHALTSKONTO);
    await expect(monate(page)).toHaveText(['Dezember 2026']);
    await page.route(/\/buchungen\?monat=2026-11$/, (route) =>
      problem(route, 500, 'INTERNER_FEHLER'),
    );
    await voriger(page).click();
    await expect(page.getByText('Der Monat konnte nicht geladen werden.')).toBeVisible();
    await expect(monate(page)).toHaveText(['Dezember 2026']);
    await expect(monatswahl(page)).toHaveAccessibleName('Dezember 2026, Monat wählen');
    await expect(page).toHaveURL(/\?monat=2026-12$/);
  });

  test('wechselt nach dem Erfassen in einem anderen Monat dorthin und fokussiert die Buchung', async ({
    page,
  }) => {
    await backendSimulieren(page, { angemeldet: true, bankkonten: BEISPIEL_BANKKONTEN });
    await page.goto(HAUSHALTSKONTO);
    await page.getByRole('link', { name: 'Buchung erfassen' }).click();
    const box = page.getByRole('dialog', { name: 'Buchung erfassen' });
    await box.getByLabel('Name *').fill('Konzertkarten');
    await box.getByLabel('Betrag *').fill('42');
    await box.getByLabel('Datum *').fill('2023-05-12');
    await box.getByRole('button', { name: 'Buchung speichern' }).click();
    await expect(box).toBeHidden();
    await expect(monate(page)).toHaveText(['Mai 2023']);
    await expect(page).toHaveURL(/\/haushalt\?monat=2023-05$/);
    const zeile = page.locator('app-buchung-zeile', { hasText: 'Konzertkarten' });
    await expect(zeile.locator('app-zeilenmenue .mehr')).toBeFocused();
  });

  test(
    'bis 900 px: Monatswahl in voller Breite unter der Suche, Monat im Blatt',
    { tag: '@mobil' },
    async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await backendSimulieren(page, { angemeldet: true, bankkonten: BEISPIEL_BANKKONTEN });
      await page.goto(HAUSHALTSKONTO);
      const feld = (await suche(page).boundingBox())!;
      const wahl = (await page.locator('app-monatswahl').boundingBox())!;
      expect(wahl.y).toBeGreaterThan(feld.y + feld.height);
      expect(Math.round(wahl.width)).toBe(Math.round(feld.width));
      await monatWaehlen(page, 2025, 'Juni');
      await expect(monate(page)).toHaveText(['Juni 2025']);
    },
  );

  test('sucht nach Text und nach Beträgen im Format des Nutzers (KO-5)', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true, bankkonten: BEISPIEL_BANKKONTEN });
    await page.goto(HAUSHALTSKONTO);

    await suche(page).fill('miete');
    // Über alle Monate, je Monat eine Karte; die Monatswahl ist solange weg (KO-5).
    await expect(monate(page)).toHaveCount(49);
    await expect(monate(page).first()).toHaveText('Dezember 2026');
    await expect(monate(page).last()).toHaveText('November 2022');
    await expect(monatswahl(page)).toHaveCount(0);
    await expect(page.locator('.kennzahl > span').nth(2)).toHaveText('Einnahmen 12/2026');

    const anfrage = page.waitForRequest((r) => r.url().includes('betrag=1234.50'));
    await suche(page).fill('1.234,50');
    expect(new URL((await anfrage).url()).searchParams.get('suche')).toBe('1.234,50');
    await expect(page.locator('app-buchung-zeile b')).toHaveText(['Möbelhaus']);

    await suche(page).fill('Kino');
    await expect(page.getByText('Keine Buchung gefunden.')).toBeVisible();

    await suche(page).fill('');
    await expect(monate(page)).toHaveText(['Dezember 2026']);
    await expect(monatswahl(page)).toBeVisible();
  });

  test('findet im englischen Format mit „1,234.50“ dieselbe Buchung', async ({ page }) => {
    await backendSimulieren(page, {
      angemeldet: true,
      bankkonten: BEISPIEL_BANKKONTEN,
      konto: { sprache: 'en', format: 'en-GB' },
    });
    await page.goto(HAUSHALTSKONTO);
    const anfrage = page.waitForRequest((r) => r.url().includes('betrag=1234.50'));
    await page.getByRole('searchbox', { name: 'Search transactions' }).fill('1,234.50');
    await anfrage;
    await expect(page.locator('app-buchung-zeile b')).toHaveText(['Möbelhaus']);
  });

  test('zeigt Zinssatz, Label und Anfangsbestand mit Info (KO-4, KO-11)', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true, bankkonten: [RUECKLAGEN_MIT_BUCHUNGEN] });
    // Der Anfangsbestand steht am 30.11.2026.
    await page.goto('/finanzen/konten/ruecklagen?monat=2026-11');
    await expect(page.getByText('Deutsche Bank · Tagesgeld · 2,25 % pro Jahr')).toBeVisible();
    await expect(page.locator('.angaben app-chip')).toHaveText('Nur für dich sichtbar');
    const anfang = page.locator('app-buchung-zeile', { hasText: 'Anfangsbestand' });
    await expect(anfang.locator('.betrag')).toHaveText('1.000,00 €');
    await anfang.getByRole('button', { name: 'Info zu Anfangsbestand' }).click();
    await expect(
      anfang.getByText('Berechnet aus dem Kontostand, den du eingegeben hast.', { exact: false }),
    ).toBeVisible();
  });

  test('zeigt das Konto eines anderen Mitglieds nur zum Ansehen (HR-3)', async ({ page }) => {
    await backendSimulieren(page, {
      angemeldet: true,
      bankkonten: [...BEISPIEL_BANKKONTEN, REISEKONTO_VON_ERIKA],
    });
    await page.goto('/finanzen');
    await expect(page.getByRole('button', { name: 'Aktionen für Reisekonto' })).toHaveCount(0);
    await page.getByRole('link', { name: 'Reisekonto öffnen' }).click();

    await expect(page.locator('.angaben app-chip')).toHaveText('Konto von Erika');
    await expect(page.getByRole('link', { name: 'Konto bearbeiten' })).toHaveCount(0);
    await expect(page.locator('.kennzahl b').first()).toHaveText('1.250,00 CHF');
  });

  test('zeigt ohne Buchungen den Leerzustand', async ({ page }) => {
    await backendSimulieren(page, {
      angemeldet: true,
      bankkonten: [{ ...RUECKLAGEN_MIT_BUCHUNGEN, buchungen: [], kontostand: null }],
    });
    await page.goto('/finanzen/konten/ruecklagen');
    await expect(page.getByText('Noch keine Buchungen')).toBeVisible();
    await expect(suche(page)).toHaveCount(0);
  });

  test('zeigt einen Ladefehler und lädt mit „Erneut versuchen“ neu', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true, bankkonten: BEISPIEL_BANKKONTEN });
    let fehler = true;
    await page.route(/\/buchungen(\?.*)?$/, (route) =>
      fehler ? problem(route, 500, 'INTERNER_FEHLER') : route.fallback(),
    );
    await page.goto(HAUSHALTSKONTO);
    await expect(page.getByText('Dein Konto konnte nicht geladen werden.')).toBeVisible();
    fehler = false;
    await page.getByRole('button', { name: 'Erneut versuchen' }).click();
    await expect(monate(page)).toHaveText(['Dezember 2026']);
  });

  test('„Konto bearbeiten“ führt hin und mit „Abbrechen“ zurück zum Konto', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true, bankkonten: BEISPIEL_BANKKONTEN });
    await page.goto(HAUSHALTSKONTO);
    await page.getByRole('link', { name: 'Konto bearbeiten' }).click();
    await expect(page).toHaveURL(/\/haushalt\/bearbeiten$/);
    await page.getByRole('button', { name: 'Abbrechen' }).click();
    await expect(page).toHaveURL(/\/finanzen\/konten\/haushalt$/);
  });

  for (const breite of [1280, 390]) {
    test(
      `bricht lange Namen und Verwendungszwecke um (${breite} px)`,
      { tag: breite <= 900 ? '@mobil' : [] },
      async ({ page }) => {
        await page.setViewportSize({ width: breite, height: 800 });
        const lang = buchung('N'.repeat(200), '2026-12-12', '-1.23', {
          zweck: 'V'.repeat(300),
          art: 'hand',
        });
        await backendSimulieren(page, {
          angemeldet: true,
          bankkonten: [{ ...RUECKLAGEN_MIT_BUCHUNGEN, buchungen: [lang] }],
        });
        await page.goto('/finanzen/konten/ruecklagen');
        const zeile = page.locator('app-buchung-zeile');
        // Schmal stehen die vier Kennzahlen 2 × 2 darüber; geprüft wird die Breite, nicht die Höhe.
        await zeile.scrollIntoViewIfNeeded();
        await expect(zeile.locator('.betrag')).toBeInViewport();
        // Der Stift ragt wie im Canvas in den Rand der Karte (größere Zielfläche), nicht über die Karte hinaus;
        // ab 901 px steht statt dessen „…“.
        const ueberstand = await zeile.evaluate((el) =>
          [...el.querySelectorAll('*')]
            .filter((kind) => !kind.closest('.stift'))
            .some(
              (kind) => kind.getBoundingClientRect().right > el.getBoundingClientRect().right + 1,
            ),
        );
        expect(ueberstand).toBe(false);
        const stift = (await zeile
          .locator(breite <= 900 ? 'button.stift' : 'app-zeilenmenue .mehr')
          .boundingBox())!;
        const karte = (await page.locator('section.karte').first().boundingBox())!;
        expect(stift.x + stift.width).toBeLessThanOrEqual(karte.x + karte.width);
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        ).toBe(true);
      },
    );
  }

  test('bis 900 px: „Konto bearbeiten“ hinter „…“ im Kopf', { tag: '@mobil' }, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await backendSimulieren(page, { angemeldet: true, bankkonten: BEISPIEL_BANKKONTEN });
    await page.goto(HAUSHALTSKONTO);
    await expect(page.getByRole('link', { name: 'Konto bearbeiten' })).toBeHidden();
    await page.getByRole('button', { name: 'Weitere Aktionen' }).click();
    await page.getByRole('menuitem', { name: 'Konto bearbeiten' }).click();
    await expect(page).toHaveURL(/\/haushalt\/bearbeiten$/);
    await page.getByRole('button', { name: 'Abbrechen' }).click();
    await expect(page).toHaveURL(/\/finanzen\/konten\/haushalt$/);
    await expect(page.getByRole('link', { name: 'Zurück zu Finanzübersicht' })).toBeVisible();
  });
});
