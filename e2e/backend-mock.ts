import { readFileSync } from 'node:fs';
import { expect, Locator, Page, Route } from '@playwright/test';
import { VertragAntwort } from '../src/app/core/api/api';
import { HAUSHALT_WAEHRUNG, vertraegeSimulieren } from './vertraege-mock';

export { BEISPIEL_VERTRAEGE, KATEGORIEN } from './vertraege-mock';

export const MAX = { vorname: 'Max', name: 'Muster', email: 'max@beispiel.de' };

/** Alle Tabs in einer Zeile, ohne dass die Leiste waagerecht scrollt oder ein Text übersteht. */
export async function tabsEinzeilig(liste: Locator) {
  const { breite, sichtbar, oben, ueberstehend } = await liste.evaluate((e) => {
    const tabs = [...e.querySelectorAll<HTMLElement>('[role="tab"]')];
    return {
      breite: e.scrollWidth,
      sichtbar: e.clientWidth,
      oben: tabs.map((t) => Math.round(t.getBoundingClientRect().top)),
      ueberstehend: tabs.filter((t) => t.scrollWidth > t.clientWidth).map((t) => t.textContent),
    };
  });
  expect(breite).toBeLessThanOrEqual(sichtbar);
  expect(new Set(oben).size).toBe(1);
  expect(ueberstehend).toEqual([]);
}

/** Knopf des Nutzermenüs; zeigt zugleich, dass der Nutzer angemeldet ist. */
export function nutzerKnopf(page: Page) {
  return page.getByRole('button', { name: `Konto von ${MAX.vorname} ${MAX.name}` });
}

/** Öffnet das Nutzermenü und klickt „Abmelden“. */
export async function abmelden(page: Page) {
  await nutzerKnopf(page).click();
  await page
    .getByRole('dialog', { name: 'Dein Konto' })
    .getByRole('button', { name: 'Abmelden' })
    .click();
}

/** Die Toasts oben rechts (Live-Region, auch ohne Meldung im DOM). */
export function toasts(page: Page) {
  return page.getByRole('region', { name: 'Meldungen' });
}

/** Die Glocke in der Kopfzeile; ihr Name nennt die Zahl der ungelesenen Meldungen. */
export function glocke(page: Page) {
  return page.getByRole('banner').getByRole('button', { name: /^Benachrichtigungen/ });
}

/** Beispielangaben des Betreibers, dieselben wie bei `npm start` und in `docs/betrieb.md`. */
export const INSTANZ = JSON.parse(readFileSync('beispiel/instanz.json', 'utf-8')) as {
  betreiber: { name: string; anschrift: string[]; email: string };
};

/** E-Mail-Adresse, für die die Registrierung mit 409 abgelehnt wird. */
export const VERGEBEN = 'vergeben@beispiel.de';

/** E-Mail-Adresse, für die Keycloak die Registrierung ablehnt. */
export const ABGELEHNT = 'abgelehnt@beispiel.de';

/** Registrierung mit dieser E-Mail-Adresse: Keycloak lehnt das Passwort ab (Sperrliste). */
export const PASSWORT_GESPERRT = 'leicht@beispiel.de';

/** Passwortrichtlinie wie im Realm, in seiner Reihenfolge ({@code GET /api/nutzer/passwortrichtlinie}). */
export const PASSWORTRICHTLINIE = [
  { code: 'Size', parameter: { min: 8 } },
  { code: 'NichtEmail', parameter: {} },
  { code: 'Ziffern', parameter: { min: 1 } },
  { code: 'Grossbuchstaben', parameter: { min: 1 } },
  { code: 'Kleinbuchstaben', parameter: { min: 1 } },
  { code: 'Sonderzeichen', parameter: { min: 1 } },
  { code: 'PasswortHistorie', parameter: { anzahl: 3 } },
];

/** E-Mail-Adresse eines gesperrten Kontos. */
export const GESPERRT = 'gesperrt@beispiel.de';

/** Passwort beim Löschen des Kontos: Daten gelöscht, das Konto in Keycloak nicht (`kontoGeloescht: false`). */
export const PASSWORT_KONTO_BLEIBT = 'keycloak-fehlt';

/** Passwort beim Löschen des Kontos: Keycloak hat das Konto nach zu vielen Fehlversuchen gesperrt. */
export const PASSWORT_KONTO_GESPERRT = 'zu-oft';

/** Konto nur in Keycloak, ohne Haushalt im Backend (z. B. nach abgebrochener Registrierung). */
export const UNVOLLSTAENDIG = 'unvollstaendig@beispiel.de';

/** Fehlerantwort im Format des Backends (`docs/api.md`): `detail` ist englisch und nur für Entwickler. */
function problem(route: Route, status: number, code: string, detail: string) {
  return route.fulfill({
    status,
    contentType: 'application/problem+json',
    json: { type: 'about:blank', status, detail, code },
  });
}

/** Restzeit der Sitzung in Sekunden, wie in den Headern `Sitzung-Rest` und `Sitzung-Max-Rest`. */
/** Komponente `ezb` von `/actuator/health/wechselkurse` (Backend docs/api.md „Wechselkurse“). */
export interface WechselkurseStand {
  status: 'UP' | 'DOWN' | 'UNKNOWN';
  details?: { letzterErfolg?: string; letzterFehler?: string; neuesterKurs?: string };
}

export const WECHSELKURSE_AKTUELL: WechselkurseStand = {
  status: 'UP',
  details: { letzterErfolg: '2026-12-11T15:05:12Z', neuesterKurs: '2026-12-11' },
};

export interface SitzungStand {
  rest: number;
  maxRest: number;
}

/** Antwortet mit den Headern der Sitzung, wie das Backend bei bestehender Session auf alles unter /api/**. */
function mitSitzungKopf(route: Route, kopf: () => Record<string, string>): Route {
  return new Proxy(route, {
    get(ziel, name) {
      if (name === 'fulfill') {
        return (antwort: Parameters<Route['fulfill']>[0] = {}) =>
          ziel.fulfill({ ...antwort, headers: { ...kopf(), ...antwort.headers } });
      }
      const wert = Reflect.get(ziel, name);
      return typeof wert === 'function' ? wert.bind(ziel) : wert;
    },
  });
}

const ALLE_KOMPONENTEN = [
  'FINANZUEBERSICHT',
  'VERTRAGSUEBERSICHT',
  'VERSORGUNGSVERTRAEGE',
  'PORTFOLIO',
];

/**
 * Simuliert die Anmelde-Endpunkte, den Systemstatus, Version und Umgebung des Backends sowie die
 * `instanz.json` im Browser, damit die Tests ohne Backend und
 * Keycloak laufen. Gültig ist nur max@beispiel.de / geheim123; die Registrierung klappt für
 * jede E-Mail-Adresse außer {@link VERGEBEN} und {@link ABGELEHNT}. Konto löschen: mit geheim123,
 * {@link PASSWORT_KONTO_BLEIBT} oder {@link PASSWORT_KONTO_GESPERRT}; jedes andere Passwort ist falsch.
 *
 * Ein neu registriertes Konto hat noch keinen Haushalt (Schritt 2, `POST /api/haushalt`); `haushalt: false` simuliert
 * das auch für max@beispiel.de. Ohne Haushalt antworten Komponenten und Haushalt mit 404 `KEIN_HAUSHALT`.
 *
 * Die Übersicht der Verträge rechnet in die Währung des Haushalts um (`waehrung`, änderbar unter Einstellungen); `kursFehlt` simuliert eine nicht erreichbare EZB
 * (Beträge in anderen Währungen fehlen, `unvollstaendig`).
 *
 * `wechselkurse` ist die Komponente `ezb` von `/actuator/health/wechselkurse` (Stand unter Einstellungen); `DOWN`
 * antwortet wie das Backend mit 503, `null` simuliert einen Fehler (500).
 *
 * Mit Session trägt jede Antwort unter /api die Restzeit der Sitzung (`sitzung`, Sekunden ab der Antwort; jeder
 * Aufruf verlängert wie im Backend). Der zurückgegebene Stand lässt sich im Test ändern.
 */
export async function backendSimulieren(
  page: Page,
  {
    angemeldet = false,
    haushalt: mitHaushalt = true,
    datenbank = true,
    keycloak = true,
    komponenten: gebucht = ALLE_KOMPONENTEN,
    vertraege = [] as VertragAntwort[],
    stage = 'PROD',
    instanz = INSTANZ as object | null,
    sitzung: sitzungStart = { rest: 1800, maxRest: 36000 } as SitzungStand,
    kursFehlt = false,
    wechselkurse = WECHSELKURSE_AKTUELL as WechselkurseStand | null,
    waehrung = HAUSHALT_WAEHRUNG,
  } = {},
) {
  let session = angemeldet;
  let haushalt = mitHaushalt;
  let haushaltWaehrung = waehrung;
  const keinHaushalt = (route: Route) =>
    problem(route, 404, 'KEIN_HAUSHALT', 'User has no household.');
  const sitzung = { ...sitzungStart };
  const kopf = (): Record<string, string> =>
    session
      ? { 'Sitzung-Rest': String(sitzung.rest), 'Sitzung-Max-Rest': String(sitzung.maxRest) }
      : {};
  // Wie page, aber jede Antwort unter /api trägt die Header der Sitzung.
  const api = new Proxy(page, {
    get(ziel, name) {
      if (name === 'route') {
        return (muster: string | RegExp, handler: (route: Route) => unknown) =>
          ziel.route(muster, (route) => handler(mitSitzungKopf(route, kopf)));
      }
      const wert = Reflect.get(ziel, name);
      return typeof wert === 'function' ? wert.bind(ziel) : wert;
    },
  });
  // Wie im Backend: ändert sich die Auswahl oder die Währung, steigt die Version; eine veraltete gibt 409. Sie gilt
  // für den ganzen Haushalt, Komponenten und Währung teilen sie.
  let komponenten = [...gebucht];
  let haushaltVersion = 0;
  // Wie `HaushaltAntwort`: der ganze Haushalt, Komponenten sortiert (ADR 0034 im Backend).
  const haushaltAntwort = () => ({
    waehrung: haushaltWaehrung,
    komponenten: [...komponenten].sort(),
    version: haushaltVersion,
  });
  const komponente = (up: boolean) => ({ status: up ? 'UP' : 'DOWN' });
  await page.route('/actuator/health/systemstatus', (route) =>
    route.fulfill({
      status: datenbank && keycloak ? 200 : 503,
      json: {
        status: datenbank && keycloak ? 'UP' : 'DOWN',
        components: { db: komponente(datenbank), keycloak: komponente(keycloak) },
      },
    }),
  );
  await page.route('/actuator/health/wechselkurse', (route) =>
    wechselkurse
      ? route.fulfill({
          status: wechselkurse.status === 'DOWN' ? 503 : 200,
          json: { status: wechselkurse.status, components: { ezb: wechselkurse } },
        })
      : route.fulfill({ status: 500, json: {} }),
  );
  await page.route('/actuator/info', (route) =>
    route.fulfill({
      json: {
        build: { version: '0.1.0', time: '2026-11-05T17:00:00Z' },
        git: { commit: { id: '48eaea5' } },
        app: { stage },
      },
    }),
  );
  await page.route('/instanz.json', (route) =>
    instanz ? route.fulfill({ json: instanz }) : route.fulfill({ status: 404, body: '' }),
  );
  await api.route('/api/nutzer/ich', (route) =>
    session
      ? route.fulfill({ json: MAX })
      : problem(route, 401, 'NICHT_ANGEMELDET', 'Authentication required.'),
  );
  await api.route('/api/anmeldung', async (route) => {
    const { email, passwort } = route.request().postDataJSON();
    if (email === MAX.email && passwort === 'geheim123') {
      session = true;
      return route.fulfill({ status: 204 });
    }
    if (email === GESPERRT) {
      return problem(route, 403, 'ANMELDUNG_GESPERRT', 'Account is locked.');
    }
    if (email === UNVOLLSTAENDIG) {
      return problem(route, 403, 'KONTO_UNVOLLSTAENDIG', 'Account has no household.');
    }
    return problem(route, 401, 'ANMELDUNG_UNGUELTIG', 'Invalid email or password.');
  });
  await api.route('/api/nutzer/passwortrichtlinie', (route) =>
    keycloak
      ? route.fulfill({ json: { regeln: PASSWORTRICHTLINIE } })
      : problem(route, 503, 'KEYCLOAK_NICHT_ERREICHBAR', 'Keycloak timed out.'),
  );
  await api.route('/api/registrierung', (route) => {
    const { email } = route.request().postDataJSON();
    if (email === PASSWORT_GESPERRT) {
      return route.fulfill({
        status: 400,
        contentType: 'application/problem+json',
        json: {
          code: 'VALIDIERUNG',
          detail: 'Password is blacklisted.',
          felder: [{ feld: 'passwort', code: 'NichtGesperrt', parameter: {} }],
        },
      });
    }
    if (email === VERGEBEN) {
      return problem(route, 409, 'EMAIL_BEREITS_VERGEBEN', `Account exists for ${email}.`);
    }
    if (email === ABGELEHNT) {
      return problem(route, 400, 'REGISTRIERUNG_ABGELEHNT', 'Invalid password: minimum length 12.');
    }
    session = true;
    haushalt = false;
    return route.fulfill({ status: 201 });
  });
  await api.route('/api/nutzer/ich/loeschung', (route) => {
    if (!session) {
      return problem(route, 401, 'NICHT_ANGEMELDET', 'Authentication required.');
    }
    if (!keycloak) {
      return problem(route, 503, 'KEYCLOAK_NICHT_ERREICHBAR', 'Keycloak timed out.');
    }
    const { passwort } = route.request().postDataJSON();
    if (passwort === PASSWORT_KONTO_GESPERRT) {
      return problem(route, 403, 'ANMELDUNG_GESPERRT', 'Account is locked.');
    }
    if (passwort !== 'geheim123' && passwort !== PASSWORT_KONTO_BLEIBT) {
      return route.fulfill({
        status: 400,
        contentType: 'application/problem+json',
        json: {
          code: 'VALIDIERUNG',
          detail: 'Wrong password.',
          felder: [{ feld: 'passwort', code: 'PasswortFalsch', parameter: {} }],
        },
      });
    }
    session = false;
    return route.fulfill({ json: { kontoGeloescht: passwort === 'geheim123' } });
  });
  await api.route('/api/abmeldung', (route) => {
    session = false;
    return route.fulfill({ status: 204 });
  });
  // Lesen und einrichten (Schritt 2 der Registrierung).
  await api.route('/api/haushalt', (route) => {
    if (!session) {
      return problem(route, 401, 'NICHT_ANGEMELDET', 'Authentication required.');
    }
    if (route.request().method() === 'POST') {
      if (haushalt) {
        return problem(route, 409, 'KONFLIKT', 'User already has a household.');
      }
      const anfrage = route.request().postDataJSON();
      haushalt = true;
      haushaltWaehrung = anfrage.waehrung;
      komponenten = [...anfrage.komponenten];
      haushaltVersion = 0;
      return route.fulfill({
        status: 201,
        headers: { Location: '/api/haushalt' },
        json: haushaltAntwort(),
      });
    }
    return haushalt ? route.fulfill({ json: haushaltAntwort() }) : keinHaushalt(route);
  });
  // Die Währung ändern (Einstellungen › Währung); die Summen der Verträge folgen ihr.
  await api.route('/api/haushalt/waehrung', (route) => {
    if (!session) {
      return problem(route, 401, 'NICHT_ANGEMELDET', 'Authentication required.');
    }
    if (!haushalt) {
      return keinHaushalt(route);
    }
    const aenderung = route.request().postDataJSON();
    if (aenderung.version !== haushaltVersion) {
      return problem(route, 409, 'KONFLIKT', 'Version veraltet.');
    }
    if (aenderung.waehrung !== haushaltWaehrung) {
      haushaltWaehrung = aenderung.waehrung;
      haushaltVersion++;
    }
    return route.fulfill({ json: haushaltAntwort() });
  });
  // Die Komponenten ändern (Einstellungen › Komponenten).
  await api.route('/api/haushalt/komponenten', (route) => {
    if (!session) {
      return problem(route, 401, 'NICHT_ANGEMELDET', 'Authentication required.');
    }
    if (!haushalt) {
      return keinHaushalt(route);
    }
    const aenderung = route.request().postDataJSON();
    if (aenderung.version !== haushaltVersion) {
      return problem(route, 409, 'KONFLIKT', 'Version veraltet.');
    }
    if (aenderung.komponenten.length === 0) {
      return problem(route, 400, 'VALIDIERUNG', 'Mindestens eine Komponente.');
    }
    const neu = [...aenderung.komponenten].sort();
    if (neu.join() !== [...komponenten].sort().join()) {
      komponenten = neu;
      haushaltVersion++;
    }
    return route.fulfill({ json: haushaltAntwort() });
  });
  await api.route('/api/sitzung/verlaengern', (route) => {
    if (!session) {
      return problem(route, 401, 'NICHT_ANGEMELDET', 'Authentication required.');
    }
    if (!keycloak) {
      return problem(route, 503, 'KEYCLOAK_NICHT_ERREICHBAR', 'Keycloak timed out.');
    }
    return route.fulfill({ status: 204 });
  });
  await vertraegeSimulieren(
    api,
    vertraege,
    problem,
    () => {
      if (!session) {
        return 'abgemeldet';
      }
      return komponenten.includes('VERTRAGSUEBERSICHT') ? 'ok' : 'nicht-gebucht';
    },
    () => ({ waehrung: haushaltWaehrung, kursFehlt }),
  );
  return { sitzung };
}
