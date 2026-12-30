import { APIResponse, expect, Page, test } from '@playwright/test';
import { backendSimulieren, BEISPIEL_VERTRAEGE, INSTANZ } from '../e2e/backend-mock';

const SICHERHEITS_HEADER = {
  'content-security-policy':
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'same-origin',
  'permissions-policy': 'camera=(), geolocation=(), microphone=(), payment=(), usb=()',
  'cross-origin-opener-policy': 'same-origin',
  'cross-origin-resource-policy': 'same-origin',
};

function sicherheitsHeaderPruefen(antwort: APIResponse) {
  expect(antwort.headers()).toMatchObject(SICHERHEITS_HEADER);
}

/** Sammelt, was die CSP blockiert und was im Browser sonst schiefgeht. */
async function verstoesseSammeln(page: Page) {
  const fehler: string[] = [];
  page.on('pageerror', (error) => fehler.push(error.message));
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => {
      console.error(`CSP-Verstoß: ${e.violatedDirective} ${e.blockedURI}`);
    });
  });
  page.on('console', (nachricht) => {
    if (nachricht.type() === 'error' && nachricht.text().includes('CSP-Verstoß')) {
      fehler.push(nachricht.text());
    }
  });
  return fehler;
}

test.describe('CSP', () => {
  test('die App läuft ohne Verstoß: Anmeldung', async ({ page }) => {
    const fehler = await verstoesseSammeln(page);
    await backendSimulieren(page);
    await page.goto('/login');
    await page.getByLabel('E-Mail').fill('max@beispiel.de');
    await page.getByLabel('Passwort', { exact: true }).fill('geheim123');
    await page.getByRole('button', { name: 'Anmelden', exact: true }).click();
    await expect(page).toHaveURL(/\/start$/);
    await expect(page.getByRole('heading', { name: 'Willkommen, Max!' })).toBeVisible();
    expect(fehler).toEqual([]);
  });

  test('die App läuft ohne Verstoß: Nutzermenü', async ({ page }) => {
    const fehler = await verstoesseSammeln(page);
    await backendSimulieren(page, { angemeldet: true });
    await page.goto('/start');
    const panel = page.getByRole('dialog', { name: 'Dein Konto' });
    await page.getByRole('button', { name: /^Konto von / }).click();
    await expect(panel).toBeFocused();
    // Bis 640 px als Bottom-Sheet.
    await page.setViewportSize({ width: 390, height: 800 });
    await panel.getByRole('button', { name: 'Abmelden' }).click();
    await expect(page).toHaveURL(/\/login$/);
    expect(fehler).toEqual([]);
  });

  test('die App lädt eine andere Sprache ohne Verstoß', async ({ page }) => {
    const fehler = await verstoesseSammeln(page);
    // Gemerkte Sprache und Sprache des Kontos Englisch: Der Start lädt die Texte per import() aus einer eigenen Datei.
    await page.addInitScript(() => localStorage.setItem('haushaltsbuch.sprache', 'en'));
    await backendSimulieren(page, { angemeldet: true, konto: { sprache: 'en' } });
    await page.goto('/start');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await page.getByRole('button', { name: /^Account of / }).click();
    await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
    expect(fehler).toEqual([]);
  });

  test('die App läuft ohne Verstoß: Impressum und Datenschutz', async ({ page }) => {
    const fehler = await verstoesseSammeln(page);
    await backendSimulieren(page);
    // Die eingehängte Datei des Images statt der simulierten.
    await page.unroute('/instanz.json');
    await page.goto('/login');
    await page.getByRole('link', { name: 'Impressum' }).click();
    await expect(page.getByRole('heading', { name: 'Betreiber dieser Instanz' })).toBeVisible();
    // Den Commit setzt der Image-Build per --define; der Link zeigt auf genau diesen Stand.
    await expect(
      page.getByRole('link', { name: 'github.com/bjoernb94/Haushaltsbuch-Frontend' }),
    ).toHaveAttribute(
      'href',
      /^https:\/\/github\.com\/bjoernb94\/Haushaltsbuch-Frontend\/tree\/[0-9a-f]{7,40}$/,
    );
    await page.getByRole('link', { name: 'Datenschutz' }).click();
    await expect(page.getByRole('heading', { name: '1. Verantwortlicher' })).toBeVisible();
    expect(fehler).toEqual([]);
  });

  test('die App läuft ohne Verstoß: Verträge mit Details, Menü und Formular', async ({ page }) => {
    const fehler = await verstoesseSammeln(page);
    await backendSimulieren(page, { angemeldet: true, vertraege: BEISPIEL_VERTRAEGE });
    await page.goto('/vertraege');
    await page
      .getByRole('button', { name: /^Aktionen für/ })
      .first()
      .click();
    await expect(page.getByRole('menu')).toBeVisible();
    await page.keyboard.press('Escape');
    await page
      .getByRole('button', { name: /^Details zu .* anzeigen$/ })
      .first()
      .click();
    const details = page.getByRole('complementary');
    await expect(details).toBeVisible();
    await details.getByRole('button', { name: 'Bearbeiten' }).click();
    await expect(
      page.getByRole('dialog', { name: 'Vertrag bearbeiten' }).getByRole('form'),
    ).toBeVisible();
    await page.goto('/vertraege/neu');
    await expect(page.getByLabel('Anbieter *')).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => document.fonts.check('16px "Manrope Variable"')))
      .toBe(true);
    expect(fehler).toEqual([]);
  });

  test('blockiert ein fremdes Skript', async ({ page }) => {
    const fehler = await verstoesseSammeln(page);
    await backendSimulieren(page);
    await page.goto('/login');
    await page.addScriptTag({ content: 'window.eingeschleust = true' }).catch(() => undefined);
    expect(await page.evaluate(() => 'eingeschleust' in window)).toBe(false);
    await expect.poll(() => fehler.join()).toContain('CSP-Verstoß');
  });
});

test.describe('Auslieferung', () => {
  test('index.html: Header gesetzt, nicht lange gecacht', async ({ request }) => {
    const antwort = await request.get('/');
    expect(antwort.status()).toBe(200);
    sicherheitsHeaderPruefen(antwort);
    expect(antwort.headers()['cache-control']).toBe('no-cache');
  });

  test('ein tiefer Link liefert index.html mit Headern', async ({ request }) => {
    const antwort = await request.get('/vertraege/neu');
    expect(antwort.status()).toBe(200);
    expect(antwort.headers()['content-type']).toContain('text/html');
    expect(await antwort.text()).toContain('<app-root>');
    sicherheitsHeaderPruefen(antwort);
  });

  test('gehashte Bundles: Header gesetzt, lange gecacht', async ({ request }) => {
    const html = await (await request.get('/')).text();
    const bundle = /src="(main-[^"]+\.js)"/.exec(html)?.[1];
    expect(bundle).toBeTruthy();
    const antwort = await request.get(`/${bundle}`);
    expect(antwort.status()).toBe(200);
    sicherheitsHeaderPruefen(antwort);
    expect(antwort.headers()['cache-control']).toContain('immutable');
  });

  test('die eingehängte instanz.json kommt als JSON, nicht lange gecacht', async ({ request }) => {
    const antwort = await request.get('/instanz.json');
    expect(antwort.status()).toBe(200);
    sicherheitsHeaderPruefen(antwort);
    expect(antwort.headers()['cache-control']).toBe('no-cache');
    expect((await antwort.json()).betreiber.name).toBe(INSTANZ.betreiber.name);
  });

  test('ein fehlendes Bundle ist 404 und nicht index.html', async ({ request }) => {
    const antwort = await request.get('/chunk-AAAAAAAA.js');
    expect(antwort.status()).toBe(404);
  });
});

test.describe('Weiterleitung ans Backend', () => {
  test('/api geht mit Cookie, CSRF-Header und Herkunft ans Backend', async ({ request }) => {
    const antwort = await request.post('/api/anmeldung?a=1', {
      headers: { Cookie: 'SESSION=abc', 'X-XSRF-TOKEN': 'token' },
    });
    expect(antwort.headers()['x-backend-attrappe']).toBe('ja');
    const { methode, pfad, kopfzeilen } = await antwort.json();
    expect({ methode, pfad }).toEqual({ methode: 'POST', pfad: '/api/anmeldung?a=1' });
    expect(kopfzeilen).toMatchObject({
      cookie: 'SESSION=abc',
      'x-xsrf-token': 'token',
      host: '127.0.0.1:18080',
      'x-forwarded-host': '127.0.0.1:18080',
      'x-forwarded-proto': 'http',
      'x-forwarded-port': '18080',
    });
  });

  // Hinter Caddy (TLS endet dort): dessen Werte gelten, nicht die des nginx im Container (http, 8080).
  const proxyFaelle: { name: string; von: Record<string, string>; port: string }[] = [
    {
      name: 'mit Port',
      von: { 'X-Forwarded-Host': 'haushalt.local:8443', 'X-Forwarded-Port': '8443' },
      port: '8443',
    },
    { name: 'Port nur im Host', von: { 'X-Forwarded-Host': 'haushalt.local:8443' }, port: '8443' },
    { name: 'ohne Port', von: { 'X-Forwarded-Host': 'haushalt.local' }, port: '443' },
  ];
  for (const { name, von, port } of proxyFaelle) {
    test(`Protokoll, Host und Port des Reverse Proxys gehen ans Backend (${name})`, async ({
      request,
    }) => {
      const antwort = await request.get('/api/anmeldung', {
        headers: { 'X-Forwarded-Proto': 'https', 'X-Forwarded-For': '192.0.2.7', ...von },
      });
      const { kopfzeilen } = await antwort.json();
      expect(kopfzeilen).toMatchObject({
        'x-forwarded-proto': 'https',
        'x-forwarded-host': von['X-Forwarded-Host'],
        'x-forwarded-port': port,
      });
      expect(kopfzeilen['x-forwarded-for']).toMatch(/^192\.0\.2\.7, /);
    });
  }

  // Kontoauszüge: je Datei bis 10 MB (IM-10), eine Anfrage je Datei; mehr lehnt nginx selbst ab.
  test('ein Kontoauszug mit 10 MB geht ans Backend, einer mit 12 MB nicht', async ({ request }) => {
    const MB = 1024 * 1024;
    const pfad = '/api/finanzen/importe/1/dateien';
    const datei = (groesse: number) => ({
      multipart: {
        datei: { name: 'auszug.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(groesse) },
      },
    });

    const antwort = await request.post(pfad, datei(10 * MB));
    expect(antwort.headers()['x-backend-attrappe']).toBe('ja');
    expect((await antwort.json()).bytes).toBeGreaterThan(10 * MB);

    const zuGross = await request.post(pfad, datei(12 * MB));
    expect(zuGross.status()).toBe(413);
    expect(zuGross.headers()['x-backend-attrappe']).toBeUndefined();
  });

  test('der Systemstatus geht ans Backend', async ({ request }) => {
    const antwort = await request.get('/actuator/health/systemstatus');
    expect(antwort.headers()['x-backend-attrappe']).toBe('ja');
    expect((await antwort.json()).pfad).toBe('/actuator/health/systemstatus');
  });

  test('der Stand der Wechselkurse geht ans Backend', async ({ request }) => {
    const antwort = await request.get('/actuator/health/wechselkurse');
    expect(antwort.headers()['x-backend-attrappe']).toBe('ja');
    expect((await antwort.json()).pfad).toBe('/actuator/health/wechselkurse');
  });

  test('Version und Umgebung gehen ans Backend', async ({ request }) => {
    const antwort = await request.get('/actuator/info');
    expect(antwort.headers()['x-backend-attrappe']).toBe('ja');
    expect((await antwort.json()).pfad).toBe('/actuator/info');
  });

  for (const pfad of [
    '/actuator/health',
    '/actuator/health/wechselkurse/ezb',
    '/actuator/env',
    '/apifoo',
    '/v3/api-docs',
  ]) {
    test(`${pfad} bleibt beim Frontend`, async ({ request }) => {
      const antwort = await request.get(pfad);
      expect(antwort.headers()['x-backend-attrappe']).toBeUndefined();
      expect(antwort.headers()['content-type']).toContain('text/html');
    });
  }
});
