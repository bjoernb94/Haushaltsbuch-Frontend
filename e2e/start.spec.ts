import { expect, Page, test } from '@playwright/test';
import type { HaushaltAntwort } from '../src/app/core/api/api';
import { antwort, problem } from './antwort';
import { backendSimulieren, BEISPIEL_BANKKONTEN, BEISPIEL_VERTRAEGE } from './backend-mock';
import { hoehen } from './kuerzung';

/** Titel der Kacheln; die Begrüßung darüber ist auch eine h2. */
const kacheltitel = (page: Page) => page.locator('.raster').getByRole('heading', { level: 2 });

test('zeigt verfügbare Kacheln mit Link und die übrigen ausgegraut', async ({ page }) => {
  const aufrufe: string[] = [];
  page.on('request', (anfrage) => {
    if (anfrage.url().includes('/api/portfolio') || anfrage.url().includes('/api/versorgung')) {
      aufrufe.push(anfrage.url());
    }
  });
  await backendSimulieren(page, { angemeldet: true });
  await page.goto('/start');

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Übersicht');
  await expect(page.getByRole('heading', { name: 'Willkommen, Max!' })).toBeVisible();
  await expect(kacheltitel(page)).toHaveText([
    'Finanzübersicht',
    'Verträge',
    'Versorgungsverträge',
    'Portfolio',
  ]);
  await expect(page.getByRole('main').getByText('Demnächst verfügbar')).toHaveCount(2);
  // Ohne Konten statt „Alle Konten“ der Leerzustand der Finanzübersicht.
  await expect(page.getByRole('main').getByRole('link')).toHaveText([
    'Erstes Konto anlegen',
    'Alle Verträge',
  ]);
  expect(aufrufe).toEqual([]);

  await page.getByRole('link', { name: 'Alle Verträge' }).click();
  await expect(page).toHaveURL(/\/vertraege$/);
});

test('zeigt verfügbare Kacheln nur gebucht, noch nicht verfügbare immer', async ({ page }) => {
  await backendSimulieren(page, { angemeldet: true, komponenten: ['PORTFOLIO'] });
  await page.goto('/start');

  await expect(kacheltitel(page)).toHaveText(['Versorgungsverträge', 'Portfolio']);
  await expect(page.getByRole('link', { name: 'Alle Verträge' })).toHaveCount(0);
});

test('ohne geladene Komponenten bleibt nur der Hinweis', async ({ page }) => {
  await backendSimulieren(page, { angemeldet: true });
  await page.route('/api/haushalt', (route) => route.fulfill({ status: 500 }));
  await page.goto('/start');

  await expect(page.getByRole('alert')).toBeVisible();
  await expect(kacheltitel(page)).toHaveCount(0);
});

test.describe('Finanzübersicht', () => {
  const finanzen = (page: Page) => page.getByRole('region', { name: 'Finanzübersicht' });

  test('zeigt Gesamtsaldo, Veränderung und die Konten in der Reihenfolge des Backends', async ({
    page,
  }) => {
    await backendSimulieren(page, { angemeldet: true, bankkonten: BEISPIEL_BANKKONTEN });
    await page.goto('/start');

    await expect(finanzen(page).locator('.kennzahl').first()).toHaveText(
      /Gesamtsaldo\s*12\.355,70\s€/,
    );
    await expect(finanzen(page).locator('.kennzahl').nth(1)).toContainText('Veränderung 12/2026');
    // Erst der alte Auszug, dann im Minus, dann die höchsten Kontostände (ST-2).
    const konten = finanzen(page).locator('.konto');
    await expect(konten).toHaveText([
      /^Notgroschen\s*9\.250,00\s€Seit 104 Tagen kein neuer Auszug$/,
      /^Mein Girokonto\s*-124,80\s€$/,
      /^Haushaltskonto\s*2\.480,50\s€$/,
      /^Urlaubskasse\s*750,00\s€$/,
    ]);

    // Nicht klickbar wie die Fristen der Verträge (ST-3): der einzige Link ist „Alle Konten“.
    await expect(finanzen(page).getByRole('link')).toHaveText(['Alle Konten']);
    await finanzen(page).getByRole('link', { name: 'Alle Konten' }).click();
    await expect(page).toHaveURL(/\/finanzen$/);
  });

  test('zeigt ohne Konten den Leerzustand mit „Erstes Konto anlegen“', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true });
    await page.goto('/start');

    await expect(finanzen(page)).toContainText('Noch keine Konten');
    await expect(finanzen(page).getByRole('link', { name: 'Alle Konten' })).toHaveCount(0);
    await finanzen(page).getByRole('link', { name: 'Erstes Konto anlegen' }).click();
    await expect(page).toHaveURL(/\/finanzen\/konten\/neu$/);
  });

  test('bietet nach einem Fehler einen neuen Versuch an', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true, bankkonten: BEISPIEL_BANKKONTEN });
    let scheitert = true;
    await page.route('/api/finanzen/uebersicht', (route) =>
      scheitert ? route.fulfill({ status: 500 }) : route.fallback(),
    );
    await page.goto('/start');

    await expect(finanzen(page).getByRole('alert')).toHaveText(
      'Deine Konten konnten nicht geladen werden. Es ist ein unerwarteter Fehler aufgetreten.',
    );
    scheitert = false;
    await finanzen(page).getByRole('button', { name: 'Erneut versuchen' }).click();

    await expect(finanzen(page).getByRole('alert')).toHaveCount(0);
    await expect(finanzen(page).locator('.konto')).toHaveCount(4);
  });

  test('kürzt lange Kontonamen auf zwei Zeilen, Beträge an einer Kante', async ({ page }) => {
    const lang = 'Sehr langer Kontoname '.repeat(20).trim();
    await backendSimulieren(page, {
      angemeldet: true,
      bankkonten: BEISPIEL_BANKKONTEN.map((k, i) => (i === 0 ? { ...k, name: lang } : k)),
    });
    await page.goto('/start');

    const name = finanzen(page).locator('.konto .name').filter({ hasText: lang });
    await expect(name).toHaveText(lang);
    const { sichtbar, ungekuerzt, zeilenhoehe } = await hoehen(name);
    expect(ungekuerzt).toBeGreaterThan(sichtbar);
    expect(sichtbar).toBeLessThanOrEqual(Math.ceil(zeilenhoehe * 2));
    const rechts = await finanzen(page)
      .locator('.konto .betrag')
      .evaluateAll((e) => e.map((b) => Math.round(b.getBoundingClientRect().right)));
    expect(rechts.length).toBe(4);
    expect(new Set(rechts).size).toBe(1);
  });
});

test('passt auf dem Handy in die Breite', { tag: '@mobil' }, async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await backendSimulieren(page, { angemeldet: true, bankkonten: BEISPIEL_BANKKONTEN });
  await page.goto('/start');

  await expect(kacheltitel(page)).toHaveCount(4);
  await expect(page.getByRole('region', { name: 'Finanzübersicht' }).locator('.konto')).toHaveCount(
    4,
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await expect(page.getByRole('navigation', { name: 'Hauptmenü' })).toBeVisible();
});

test('Haushalt in ISK: Summen umgerechnet, Fristen in der Währung des Vertrags, Beispielwerte in ISK', async ({
  page,
}) => {
  await backendSimulieren(page, {
    angemeldet: true,
    vertraege: BEISPIEL_VERTRAEGE,
    waehrung: 'ISK',
  });
  await page.goto('/start');

  const vertraege = page.getByRole('region', { name: 'Verträge', exact: true });
  // 124,56 € zu 150 ISK je Euro, ohne Nachkommastellen.
  await expect(vertraege).toContainText(/Kosten pro Monat\s*18\.684\sISK/);
  await expect(vertraege).toContainText(/Kfz-Versicherung\s*586,80\s€\/Jahr/);
  const knopf = vertraege.getByRole('button', { name: 'Info zu Kosten pro Monat' });
  await knopf.click();
  await expect(vertraege.getByRole('status').getByRole('listitem').first()).toHaveText(
    'Beträge in anderen Währungen sind zum Kurs vom 27.11.2026 in ISK umgerechnet.',
  );
  await knopf.click();

  await expect(page.getByRole('region', { name: 'Versorgungsverträge' })).toContainText(
    /Stadtwerke · 92\sISK\/Monat/,
  );
  await expect(page.getByRole('region', { name: 'Portfolio' })).toContainText(/24\.580\sISK/);
  await expect(page.locator('.raster')).not.toContainText(/\d\s€(?!\/Jahr|\/Monat)/);
});

test.describe('Vertragskachel', () => {
  const UEBERSICHT = '/api/vertraege/uebersicht';
  const kachel = (page: Page) => page.getByRole('region', { name: 'Verträge', exact: true });

  test('zeigt Kennzahlen und Fristen aus dem Backend', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true, vertraege: BEISPIEL_VERTRAEGE });
    await page.goto('/start');

    await expect(kachel(page)).toContainText('Laufende Verträge6');
    await expect(kachel(page)).toContainText('124,56');
    await expect(kachel(page)).not.toContainText('Verbindlich ist der Betrag je Abbuchung.');
    await expect(kachel(page)).toContainText(/Kfz-Versicherung\s*586,80\s€\/Jahr/);
    await expect(kachel(page)).toContainText('bis 30.11.2026');
  });

  test('erklärt „Kosten pro Monat“ im Info-Knopf, per Tastatur bedienbar', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true, vertraege: BEISPIEL_VERTRAEGE });
    await page.goto('/start');

    const knopf = kachel(page).getByRole('button', { name: 'Info zu Kosten pro Monat' });
    await knopf.focus();
    await page.keyboard.press('Enter');
    await expect(knopf).toHaveAttribute('aria-expanded', 'true');
    await expect(kachel(page).getByRole('status').getByRole('listitem')).toHaveText([
      'Bei geteilten Verträgen zählt nur dein Anteil.',
      'Verträge, die erst später beginnen, sind noch nicht enthalten.',
      'Gerundet, kann um wenige Cent abweichen. Verbindlich ist der Betrag je Abbuchung.',
    ]);

    await page.keyboard.press('Escape');
    await expect(knopf).toHaveAttribute('aria-expanded', 'false');
    await expect(knopf).toBeFocused();
    await expect(kachel(page).getByRole('listitem')).toHaveCount(0);

    await knopf.click();
    await page.getByRole('heading', { level: 1 }).click();
    await expect(kachel(page).getByRole('listitem')).toHaveCount(0);
  });

  test('Kurs fehlt: Hinweis im Info-Knopf', async ({ page }) => {
    const mitDollar = BEISPIEL_VERTRAEGE.map((v) =>
      v.id === 'usd' ? { ...v, berechnet: { ...v.berechnet, status: 'AKTIV' as const } } : v,
    );
    await backendSimulieren(page, { angemeldet: true, vertraege: mitDollar, kursFehlt: true });
    await page.goto('/start');

    await expect(kachel(page)).toContainText('124,56');
    await kachel(page).getByRole('button', { name: 'Info zu Kosten pro Monat' }).click();
    await expect(kachel(page).getByRole('status').getByRole('listitem').first()).toHaveText(
      'Nicht alle Werte konnten aufgrund technischer Probleme berücksichtigt werden.',
    );
  });

  test('beide Kennzahlen gleich hoch, Fristen wie die Vertragsliste', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await backendSimulieren(page, { angemeldet: true, vertraege: BEISPIEL_VERTRAEGE });
    await page.goto('/start');

    const kennzahlen = kachel(page).locator('.kennzahl');
    await expect(kennzahlen).toHaveCount(2);
    const [links, rechts] = await kennzahlen.evaluateAll((e) => e.map((k) => k.clientHeight));
    expect(links).toBe(rechts);

    const frist = kachel(page).locator('.frist').first();
    const { name, betrag } = await frist.evaluate((e) => ({
      name: e.querySelector('b')!.getBoundingClientRect().top,
      betrag: e.querySelector('.betrag')!.getBoundingClientRect().top,
    }));
    expect(Math.abs(name - betrag)).toBeLessThan(4);

    // Beträge rechtsbündig an einer Kante, der Frist-Chip immer unter dem Namen.
    const zeilen = await kachel(page)
      .locator('.frist')
      .evaluateAll((el) =>
        el.map((e) => ({
          rechts: Math.round(e.querySelector('.betrag')!.getBoundingClientRect().right),
          name: e.querySelector('.vertrag')!.getBoundingClientRect().bottom,
          chip: e.querySelector('.termin')!.getBoundingClientRect().top,
        })),
      );
    expect(zeilen.length).toBeGreaterThan(1);
    expect(new Set(zeilen.map((z) => z.rechts)).size).toBe(1);
    for (const z of zeilen) {
      expect(z.chip).toBeGreaterThanOrEqual(z.name);
    }
  });

  test('kürzt lange Namen auf zwei Zeilen', async ({ page }) => {
    const lang = 'Sehr langer Text '.repeat(30).trim();
    await backendSimulieren(page, {
      angemeldet: true,
      vertraege: [{ ...BEISPIEL_VERTRAEGE[0], bezeichnung: lang }],
    });
    await page.goto('/start');

    const name = kachel(page).locator('.vertrag');
    await expect(name).toHaveText(lang);
    const { sichtbar, ungekuerzt, zeilenhoehe } = await hoehen(name);
    expect(ungekuerzt).toBeGreaterThan(sichtbar);
    expect(sichtbar).toBeLessThanOrEqual(Math.ceil(zeilenhoehe * 2));
  });

  test('zeigt den Leerzustand', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true });
    await page.goto('/start');

    await expect(kachel(page)).toContainText('Laufende Verträge0');
    await expect(kachel(page)).toContainText(/0,00\s€/);
    await expect(kachel(page)).toContainText('Gerade steht keine Kündigungsfrist an.');
  });

  test('ohne Komponente keine Kachel und kein Aufruf', async ({ page }) => {
    let aufrufe = 0;
    page.on('request', (anfrage) => {
      if (anfrage.url().includes('/api/vertraege')) {
        aufrufe++;
      }
    });
    await backendSimulieren(page, { angemeldet: true, komponenten: ['PORTFOLIO'] });
    await page.goto('/start');

    await expect(kacheltitel(page)).toHaveText(['Versorgungsverträge', 'Portfolio']);
    expect(aufrufe).toBe(0);
  });

  test('bietet nach einem Fehler einen neuen Versuch an', async ({ page }) => {
    await backendSimulieren(page, { angemeldet: true, vertraege: BEISPIEL_VERTRAEGE });
    let scheitert = true;
    await page.route(UEBERSICHT, (route) =>
      scheitert ? route.fulfill({ status: 500 }) : route.fallback(),
    );
    await page.goto('/start');

    await expect(kachel(page).getByRole('alert')).toHaveText(
      'Die Verträge konnten nicht geladen werden. Es ist ein unerwarteter Fehler aufgetreten.',
    );

    scheitert = false;
    await kachel(page).getByRole('button', { name: 'Erneut versuchen' }).click();

    await expect(kachel(page).getByRole('alert')).toHaveCount(0);
    await expect(kachel(page)).toContainText('Laufende Verträge6');
  });

  test('abbestellte Komponente: Kachel verschwindet, Komponenten werden neu geladen', async ({
    page,
  }) => {
    await backendSimulieren(page, { angemeldet: true });
    let abbestellt = false;
    await page.route('/api/haushalt', (route) =>
      abbestellt
        ? antwort<HaushaltAntwort>(route, {
            waehrung: 'EUR',
            komponenten: ['PORTFOLIO'],
            version: 1,
          })
        : route.fallback(),
    );
    await page.route(UEBERSICHT, (route) => {
      abbestellt = true;
      return problem(route, 403, 'KEIN_ZUGRIFF', 'Access denied.');
    });
    await page.goto('/start');

    await expect(kacheltitel(page)).toHaveText(['Versorgungsverträge', 'Portfolio']);
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(page).toHaveURL(/\/start$/);
  });
});
