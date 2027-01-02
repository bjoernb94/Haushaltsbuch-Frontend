import { readFileSync } from 'node:fs';
import { expect, Locator, Page, Route } from '@playwright/test';
import type {
  AnmeldungAnfrage,
  DatenexportAntwort,
  HaushaltAnfrage,
  HaushaltAntwort,
  HaushaltKomponentenAenderung,
  HaushaltWaehrungAenderung,
  KategorieAntwort,
  Komponente,
  KontoLoeschungAnfrage,
  KontoLoeschungAntwort,
  NutzerFormatAenderung,
  NutzerSpracheAenderung,
  Passwortregel,
  PasswortrichtlinieAntwort,
  ProfilAntwort,
  RegistrierungAnfrage,
  VertragAntwort,
} from '../src/app/core/api/api';
import type { Instanzangaben, Quellcode } from '../src/app/core/instanz/instanz.service';
import type { SystemstatusAntwort } from '../src/app/core/systemstatus/systemstatus.service';
import type { WechselkurseAntwort } from '../src/app/core/systemstatus/wechselkurse.service';
import type { InfoAntwort } from '../src/app/core/version/version.service';
import { antwort, problem } from './antwort';
import { finanzenSimulieren, SimuliertesKonto } from './finanzen-mock';
import { BEISPIEL_KATEGORIEN, kategorienSimulieren } from './kategorien-mock';
import { HAUSHALT_WAEHRUNG, vertraegeSimulieren } from './vertraege-mock';

export {
  BEISPIEL_BANKKONTEN,
  ERSTES_BANKKONTO,
  REISEKONTO_VON_ERIKA,
  RUECKLAGEN_MIT_BUCHUNGEN,
} from './finanzen-mock';
export { BEISPIEL_VERTRAEGE, KATEGORIEN } from './vertraege-mock';
export { BEISPIEL_KATEGORIEN } from './kategorien-mock';

const KEIN_EXPORT: DatenexportAntwort = {
  status: 'KEINER',
  angefordertAm: null,
  erneutMoeglichAb: null,
};

/** Verschickter Datenexport; `stunden` bis zum nächsten möglichen, negativ: schon vorbei. */
export function exportVersendet(stunden: number): DatenexportAntwort {
  const ab = Date.now() + stunden * 3_600_000;
  return {
    status: 'VERSENDET',
    angefordertAm: new Date(ab - 24 * 3_600_000).toISOString(),
    erneutMoeglichAb: new Date(ab).toISOString(),
  };
}

export const MAX: ProfilAntwort = {
  vorname: 'Max',
  name: 'Muster',
  email: 'max@beispiel.de',
  sprache: 'de',
  format: 'de-DE',
  version: 0,
};

/** Ein zweiter Nutzer mit demselben Passwort wie {@link MAX}, etwa für eine Anmeldung in einem anderen Tab. */
export const ERIKA: ProfilAntwort = {
  vorname: 'Erika',
  name: 'Beispiel',
  email: 'erika@beispiel.de',
  sprache: 'de',
  format: 'de-DE',
  version: 0,
};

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
export function nutzerKnopf(page: Page, sprache: 'de' | 'en' = 'de') {
  const kontoVon = sprache === 'en' ? 'Account of' : 'Konto von';
  return page.getByRole('button', { name: `${kontoVon} ${MAX.vorname} ${MAX.name}` });
}

/** Öffnet das Nutzermenü und klickt „Abmelden“. */
export async function abmelden(page: Page) {
  await nutzerKnopf(page).click();
  await page
    .getByRole('dialog', { name: 'Dein Konto' })
    .getByRole('button', { name: 'Abmelden' })
    .click();
}

/** Die Toasts oben rechts (Live-Region, auch ohne Meldung im DOM), auf Deutsch und Englisch. */
export function toasts(page: Page) {
  return page.getByRole('region', { name: /^(Meldungen|Messages)$/ });
}

/** Die Glocke in der Kopfzeile, auf Deutsch und Englisch; ihr Name nennt die Zahl der ungelesenen Meldungen. */
export function glocke(page: Page) {
  return page
    .getByRole('banner')
    .getByRole('button', { name: /^(Benachrichtigungen|Notifications)/ });
}

/** Beispielangaben des Betreibers, dieselben wie bei `npm start` und in `docs/betrieb.md`. */
export const INSTANZ = JSON.parse(readFileSync('beispiel/instanz.json', 'utf-8')) as Instanzangaben;

/** Inhalt von `instanz.json`; der Betreiber kann Angaben weglassen (dann zeigt die SPA einen Hinweis). */
type InstanzDatei = Partial<Instanzangaben> & { quellcode?: Quellcode };

/** E-Mail-Adresse, für die die Registrierung mit 409 abgelehnt wird. */
export const VERGEBEN = 'vergeben@beispiel.de';

/** E-Mail-Adresse, für die Keycloak die Registrierung ablehnt. */
export const ABGELEHNT = 'abgelehnt@beispiel.de';

/** Registrierung mit dieser E-Mail-Adresse: Keycloak lehnt das Passwort ab (Sperrliste). */
export const PASSWORT_GESPERRT = 'leicht@beispiel.de';

/** Passwortrichtlinie wie im Realm, in seiner Reihenfolge ({@code GET /api/nutzer/passwortrichtlinie}). */
export const PASSWORTRICHTLINIE: Passwortregel[] = [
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

/** Restzeit der Sitzung in Sekunden, wie in den Headern `Sitzung-Rest` und `Sitzung-Max-Rest`. */
/** Komponente `ezb` von `/actuator/health/wechselkurse` (Backend docs/api.md „Wechselkurse“). */
export type WechselkurseStand = NonNullable<NonNullable<WechselkurseAntwort['components']>['ezb']>;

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
        return (optionen: Parameters<Route['fulfill']>[0] = {}) =>
          ziel.fulfill({ ...optionen, headers: { ...kopf(), ...optionen.headers } });
      }
      const wert = Reflect.get(ziel, name);
      return typeof wert === 'function' ? wert.bind(ziel) : wert;
    },
  });
}

const ALLE_KOMPONENTEN: Komponente[] = [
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
 * `datenexport` ist der Stand des Datenexports, `null` simuliert einen Fehler (500). Anfordern gibt OFFEN, vor
 * `erneutMoeglichAb` 429; ändern lässt er sich über den zurückgegebenen `exportStand`.
 *
 * Ein neu registriertes Konto hat noch keinen Haushalt (Schritt 2, `POST /api/haushalt`); `haushalt: false` simuliert
 * das auch für max@beispiel.de. Ohne Haushalt antworten Komponenten und Haushalt mit 404 `KEIN_HAUSHALT`.
 *
 * `kategorien` ist der Kategorienkatalog des Haushalts (Einstellungen › Kategorien), erreichbar mit Verträgen oder
 * Finanzübersicht.
 *
 * `bankkonten` sind die Konten der Finanzübersicht, je Bank gruppiert wie im Backend; gesperrte Angaben und Anzahl der
 * Buchungen für „Konto bearbeiten“ stehen am Konto (`SimuliertesKonto`).
 *
 * Die Übersichten der Verträge und Finanzen rechnen in die Währung des Haushalts um (`waehrung`, änderbar unter
 * Einstellungen); `kursFehlt` simuliert eine nicht erreichbare EZB (Beträge in anderen Währungen fehlen, `unvollstaendig`).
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
    bankkonten = [] as SimuliertesKonto[],
    kategorien = BEISPIEL_KATEGORIEN as KategorieAntwort[],
    stage = 'PROD',
    instanz = INSTANZ as InstanzDatei | null,
    sitzung: sitzungStart = { rest: 1800, maxRest: 36000 } as SitzungStand,
    kursFehlt = false,
    wechselkurse = WECHSELKURSE_AKTUELL as WechselkurseStand | null,
    waehrung = HAUSHALT_WAEHRUNG,
    konto = {} as Partial<Pick<ProfilAntwort, 'email' | 'sprache' | 'format'>>,
    datenexport = KEIN_EXPORT as DatenexportAntwort | null,
  } = {},
) {
  let session = angemeldet;
  // Das Konto hinter /api/nutzer/ich; eine Registrierung ersetzt es durch das neue.
  let profil: ProfilAntwort = { ...MAX, ...konto };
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
  // Der ganze Haushalt, Komponenten sortiert (ADR 0034 im Backend).
  const haushaltAntwort = (): HaushaltAntwort => ({
    waehrung: haushaltWaehrung,
    komponenten: [...komponenten].sort(),
    version: haushaltVersion,
  });
  const komponente = (up: boolean) => ({ status: up ? 'UP' : 'DOWN' });
  await page.route('/actuator/health/systemstatus', (route) =>
    antwort<SystemstatusAntwort>(
      route,
      {
        status: datenbank && keycloak ? 'UP' : 'DOWN',
        components: { db: komponente(datenbank), keycloak: komponente(keycloak) },
      },
      { status: datenbank && keycloak ? 200 : 503 },
    ),
  );
  await page.route('/actuator/health/wechselkurse', (route) =>
    wechselkurse
      ? antwort<WechselkurseAntwort>(
          route,
          { status: wechselkurse.status, components: { ezb: wechselkurse } },
          { status: wechselkurse.status === 'DOWN' ? 503 : 200 },
        )
      : route.fulfill({ status: 500, body: '' }),
  );
  await page.route('/actuator/info', (route) =>
    antwort<InfoAntwort>(route, {
      build: { version: '0.1.0', time: '2026-11-05T17:00:00Z' },
      git: { commit: { id: '48eaea5' } },
      app: { stage },
    }),
  );
  await page.route('/instanz.json', (route) =>
    instanz ? antwort<InstanzDatei>(route, instanz) : route.fulfill({ status: 404, body: '' }),
  );
  await api.route('/api/nutzer/ich', (route) =>
    session
      ? antwort<ProfilAntwort>(route, profil)
      : problem(route, 401, 'NICHT_ANGEMELDET', 'Authentication required.'),
  );
  // Sprache und Format am Konto: wie im Backend steigt die Version, eine veraltete gibt 409.
  for (const feld of ['sprache', 'format'] as const) {
    await api.route(`/api/nutzer/ich/${feld}`, (route) => {
      if (!session) {
        return problem(route, 401, 'NICHT_ANGEMELDET', 'Authentication required.');
      }
      const anfrage: NutzerSpracheAenderung & NutzerFormatAenderung = route
        .request()
        .postDataJSON();
      if (anfrage.version !== profil.version) {
        return problem(route, 409, 'KONFLIKT', 'Version is outdated.');
      }
      profil = { ...profil, [feld]: anfrage[feld], version: profil.version + 1 };
      return antwort<ProfilAntwort>(route, profil);
    });
  }
  await api.route('/api/anmeldung', async (route) => {
    const { email, passwort }: AnmeldungAnfrage = route.request().postDataJSON();
    if ((email === MAX.email || email === ERIKA.email) && passwort === 'geheim123') {
      session = true;
      if (email !== profil.email) {
        profil = { ...(email === ERIKA.email ? ERIKA : MAX), ...konto };
      }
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
      ? antwort<PasswortrichtlinieAntwort>(route, { regeln: PASSWORTRICHTLINIE })
      : problem(route, 503, 'KEYCLOAK_NICHT_ERREICHBAR', 'Keycloak timed out.'),
  );
  await api.route('/api/registrierung', (route) => {
    const registrierung: RegistrierungAnfrage = route.request().postDataJSON();
    const { email } = registrierung;
    if (email === PASSWORT_GESPERRT) {
      return problem(route, 400, 'VALIDIERUNG', 'Password is blacklisted.', [
        { feld: 'passwort', code: 'NichtGesperrt', parameter: {} },
      ]);
    }
    if (email === VERGEBEN) {
      return problem(route, 409, 'EMAIL_BEREITS_VERGEBEN', `Account exists for ${email}.`);
    }
    if (email === ABGELEHNT) {
      return problem(route, 400, 'REGISTRIERUNG_ABGELEHNT', 'Invalid password: minimum length 12.');
    }
    const { vorname, name, sprache, format } = registrierung;
    profil = { vorname, name, email, sprache, format, version: 0 };
    session = true;
    haushalt = false;
    return route.fulfill({ status: 201 });
  });
  const exportStand = { aktuell: datenexport };
  await api.route('/api/nutzer/ich/export', (route) => {
    if (!session) {
      return problem(route, 401, 'NICHT_ANGEMELDET', 'Authentication required.');
    }
    const stand = exportStand.aktuell;
    if (route.request().method() === 'GET') {
      return stand
        ? antwort<DatenexportAntwort>(route, stand)
        : problem(route, 500, 'INTERNER_FEHLER', 'Unexpected error.');
    }
    if (stand?.erneutMoeglichAb && Date.parse(stand.erneutMoeglichAb) > Date.now()) {
      return problem(route, 429, 'EXPORT_ZU_FRUEH', 'Last export was sent recently.');
    }
    const neu: DatenexportAntwort =
      stand?.status === 'OFFEN'
        ? stand
        : { status: 'OFFEN', angefordertAm: new Date().toISOString(), erneutMoeglichAb: null };
    exportStand.aktuell = neu;
    return antwort<DatenexportAntwort>(route, neu, { status: 202 });
  });
  await api.route('/api/nutzer/ich/loeschung', (route) => {
    if (!session) {
      return problem(route, 401, 'NICHT_ANGEMELDET', 'Authentication required.');
    }
    if (!keycloak) {
      return problem(route, 503, 'KEYCLOAK_NICHT_ERREICHBAR', 'Keycloak timed out.');
    }
    const { passwort }: KontoLoeschungAnfrage = route.request().postDataJSON();
    if (passwort === PASSWORT_KONTO_GESPERRT) {
      return problem(route, 403, 'ANMELDUNG_GESPERRT', 'Account is locked.');
    }
    if (passwort !== 'geheim123' && passwort !== PASSWORT_KONTO_BLEIBT) {
      return problem(route, 400, 'VALIDIERUNG', 'Wrong password.', [
        { feld: 'passwort', code: 'PasswortFalsch', parameter: {} },
      ]);
    }
    session = false;
    return antwort<KontoLoeschungAntwort>(route, { kontoGeloescht: passwort === 'geheim123' });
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
      const anfrage: HaushaltAnfrage = route.request().postDataJSON();
      haushalt = true;
      haushaltWaehrung = anfrage.waehrung;
      komponenten = [...anfrage.komponenten];
      haushaltVersion = 0;
      return antwort<HaushaltAntwort>(route, haushaltAntwort(), {
        status: 201,
        headers: { Location: '/api/haushalt' },
      });
    }
    return haushalt ? antwort<HaushaltAntwort>(route, haushaltAntwort()) : keinHaushalt(route);
  });
  // Die Währung ändern (Einstellungen › Währung); die Summen der Verträge folgen ihr.
  await api.route('/api/haushalt/waehrung', (route) => {
    if (!session) {
      return problem(route, 401, 'NICHT_ANGEMELDET', 'Authentication required.');
    }
    if (!haushalt) {
      return keinHaushalt(route);
    }
    const aenderung: HaushaltWaehrungAenderung = route.request().postDataJSON();
    if (aenderung.version !== haushaltVersion) {
      return problem(route, 409, 'KONFLIKT', 'Version veraltet.');
    }
    if (aenderung.waehrung !== haushaltWaehrung) {
      haushaltWaehrung = aenderung.waehrung;
      haushaltVersion++;
    }
    return antwort<HaushaltAntwort>(route, haushaltAntwort());
  });
  // Die Komponenten ändern (Einstellungen › Komponenten).
  await api.route('/api/haushalt/komponenten', (route) => {
    if (!session) {
      return problem(route, 401, 'NICHT_ANGEMELDET', 'Authentication required.');
    }
    if (!haushalt) {
      return keinHaushalt(route);
    }
    const aenderung: HaushaltKomponentenAenderung = route.request().postDataJSON();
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
    return antwort<HaushaltAntwort>(route, haushaltAntwort());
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
  // Verträge und Buchungen nennen die Kategorien aus dem Katalog, auch im Test angelegte; der steht erst weiter unten.
  let katalog: () => readonly KategorieAntwort[] = () => kategorien;
  await vertraegeSimulieren(
    api,
    vertraege,
    () => {
      if (!session) {
        return 'abgemeldet';
      }
      return komponenten.includes('VERTRAGSUEBERSICHT') ? 'ok' : 'nicht-gebucht';
    },
    () => ({ waehrung: haushaltWaehrung, kursFehlt }),
    () => katalog(),
  );
  await finanzenSimulieren(
    api,
    bankkonten,
    () => {
      if (!session) {
        return 'abgemeldet';
      }
      return komponenten.includes('FINANZUEBERSICHT') ? 'ok' : 'nicht-gebucht';
    },
    () => ({ waehrung: haushaltWaehrung, kursFehlt }),
    () => katalog(),
  );
  katalog = await kategorienSimulieren(api, kategorien, () => {
    if (!session) {
      return 'abgemeldet';
    }
    return komponenten.includes('VERTRAGSUEBERSICHT') || komponenten.includes('FINANZUEBERSICHT')
      ? 'ok'
      : 'nicht-gebucht';
  });
  return { sitzung, exportStand };
}
