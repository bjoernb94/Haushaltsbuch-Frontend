import { Page } from '@playwright/test';
import type { DatenexportAntwort } from '../src/app/core/api/api';
import { antwort, problem } from '../e2e/antwort';
import type { Ausnahme } from '../e2e/barrierefreiheit';
import {
  backendSimulieren,
  BEISPIEL_BANKKONTEN,
  BEISPIEL_VERTRAEGE,
  ERSTES_BANKKONTO,
  exportVersendet,
  glocke,
  nutzerKnopf,
  PASSWORT_KONTO_BLEIBT,
  REISEKONTO_VON_ERIKA,
  RUECKLAGEN_MIT_BUCHUNGEN,
  toasts,
} from '../e2e/backend-mock';

import { IMPORT_SZENARIEN } from './szenarien-import';
import { IMPORT_RUECKLAGEN, IMPORTE_SZENARIEN, ZWEI_IMPORTE } from './szenarien-importe';
import { BUCHUNG_KATEGORIE_SZENARIEN } from './szenarien-buchung-kategorie';
import { KATEGORIE_FILTER_SZENARIEN } from './szenarien-kategorie-filter';
import { KATEGORIEN_SZENARIEN } from './szenarien-kategorien';
import { KONTO_SZENARIEN } from './szenarien-konto';

type Backend = NonNullable<Parameters<typeof backendSimulieren>[1]>;

/**
 * Ein Zustand der App für Screenshots: Seite, simuliertes Backend und optionale Schritte bis zum
 * gewünschten Bild (Menü öffnen, Toast auslösen …). Neue Zustände einfach hier ergänzen.
 */
export interface Szenario {
  beschreibung: string;
  pfad: string;
  backend?: Backend;
  schritte?: (page: Page) => Promise<void>;
  /** Die ganze Seite statt nur des sichtbaren Bereichs. */
  ganzeSeite?: boolean;
  /** Bereiche, die axe in diesem Zustand nicht prüft: nur mit Begründung (e2e/barrierefreiheit.ts). */
  ausnahmen?: Ausnahme[];
}

/** Öffnet die Sprachwahl (ohne Session: Login, Registrierung, Impressum, Datenschutz). */
async function sprachwahlOeffnen(page: Page) {
  await page.getByRole('button', { name: 'Sprache Deutsch' }).click();
  await page.getByRole('list', { name: 'Sprache' }).waitFor();
}

/** „Konto anlegen“ wie im Artboard: Tagesgeld „Rücklagen“ bei der Deutschen Bank. */
async function kontoAusfuellen(page: Page, iban: string) {
  await page.getByLabel('Bank *').selectOption({ label: 'Deutsche Bank' });
  await page.getByLabel('Kontoname *').fill('Rücklagen');
  await page.getByLabel('Kontotyp *').selectOption({ label: 'Tagesgeld' });
  await page.getByLabel('Zinssatz pro Jahr').fill('2,25');
  await page.getByLabel('IBAN *').fill(iban);
}

/** Bis 900 px sendet „Sichern“ in der Leiste. */
async function kontoSpeichern(page: Page) {
  await page
    .getByRole('button', { name: /^(Konto speichern|Sichern)$/ })
    .filter({ visible: true })
    .first()
    .click();
}

/**
 * Wie im Artboard „Konto bearbeiten“: Das Haushaltskonto hat Buchungen und Importe (Währung und IBAN gesperrt), dazu
 * „Rücklagen“ als Tagesgeld mit einem Import (KontoBearbeitenPrivat).
 */
const BANKKONTEN_MIT_BUCHUNGEN: NonNullable<Backend['bankkonten']> = [
  ...BEISPIEL_BANKKONTEN.map((konto) =>
    konto.id === 'haushalt'
      ? {
          ...konto,
          waehrungAenderbar: false,
          ibanAenderbar: false,
          anzahlBuchungen: 1213,
          uebernommeneImporte: ZWEI_IMPORTE,
        }
      : konto,
  ),
  {
    ...ERSTES_BANKKONTO,
    zinssatz: '2.25',
    waehrungAenderbar: false,
    ibanAenderbar: false,
    anzahlBuchungen: 6,
    uebernommeneImporte: IMPORT_RUECKLAGEN,
  },
];

const KONTO_BEARBEITEN = '/finanzen/konten/haushalt/bearbeiten';

/** „Buchung erfassen“ über die Kopfzeile, „heute“ fest der 22.12.2026 wie im Canvas. */
async function buchungErfassenOeffnen(page: Page) {
  await page.clock.setFixedTime(new Date('2026-12-22T10:00:00'));
  await page.getByRole('link', { name: /^(Buchung erfassen|Add transaction)$/ }).click();
  await page.locator('dialog.sheet input').first().waitFor();
}

/**
 * Öffnet „Buchung bearbeiten“ ({@code eintrag}) für {@code buchung}, z. B. „Weihnachtsbaum vom 19.12.2026“: bis 900 px
 * über den Stift, breit über „…“ an der Zeile.
 */
async function buchungOeffnen(page: Page, eintrag: 'Bearbeiten', buchung: string) {
  if ((page.viewportSize()?.width ?? 0) > 900) {
    await page.getByRole('button', { name: `Aktionen für ${buchung}` }).click();
    await page.getByRole('menuitem', { name: eintrag, exact: true }).click();
  } else {
    await page.getByRole('button', { name: `${eintrag}: ${buchung}` }).click();
  }
  await page.locator('dialog.sheet input').first().waitFor();
}

/** „Buchung speichern“, bis 900 px „Sichern“ in der Leiste. */
async function buchungSpeichern(page: Page) {
  await page
    .locator('dialog.sheet')
    .getByRole('button', { name: /^(Buchung speichern|Sichern)$/ })
    .filter({ visible: true })
    .first()
    .click();
}

/** Bis 900 px sendet „Sichern“ in der Leiste. */
async function kontoBearbeitenSpeichern(page: Page) {
  await page.getByLabel('Kontoname *').fill('Gemeinsames Konto');
  await kontoSpeichern(page);
}

async function kontoLoeschenFragen(page: Page) {
  await page.getByRole('button', { name: 'Konto löschen' }).click();
  await page.getByRole('dialog', { name: '„Haushaltskonto“ löschen?' }).waitFor();
}

/** Zwei Einträge im Meldungscenter, wie die App sie speichert: Schlüssel und Parameter. */
async function meldungenSpeichern(page: Page) {
  await page.evaluate(() =>
    sessionStorage.setItem(
      'haushaltsbuch.benachrichtigungen',
      JSON.stringify({
        nutzer: 'max@beispiel.de',
        eintraege: [
          {
            id: 'a',
            art: 'erfolg',
            titel: {
              schluessel: 'gemeinsam.meldung.vertrag.wiederAufgenommen',
              parameter: { name: 'Internet', datum: { typ: 'datum', wert: '2026-12-17' } },
            },
            zeit: Date.now(),
            gelesen: false,
          },
          {
            id: 'b',
            art: 'info',
            titel: { schluessel: 'gemeinsam.meldung.vertrag.konfliktBearbeiten' },
            zeit: Date.now(),
            gelesen: true,
          },
        ],
      }),
    ),
  );
  await page.reload();
}

/** Angemeldet, alle Komponenten, Beispielverträge: Grundlage für Pfade ohne eigenes Szenario. */
export const STANDARD_BACKEND: Backend = {
  angemeldet: true,
  vertraege: BEISPIEL_VERTRAEGE,
  bankkonten: BEISPIEL_BANKKONTEN,
};

export const SZENARIEN: Record<string, Szenario> = {
  login: { beschreibung: 'Login ohne Sitzung', pfad: '/login', backend: {} },
  'login-fehler': {
    beschreibung: 'Login abgesendet ohne Passwort: Text am Feld, Box oben',
    pfad: '/login',
    backend: {},
    schritte: async (page) => {
      await page.getByLabel('E-Mail-Adresse').fill('max@beispiel.de');
      await page.getByRole('button', { name: 'Anmelden', exact: true }).click();
    },
  },
  registrierung: {
    beschreibung: 'Registrierung mit Passwortregeln',
    pfad: '/registrierung',
    backend: {},
    ganzeSeite: true,
  },
  'registrierung-fehler': {
    beschreibung: 'Registrierung abgesendet mit Fehlern an den Feldern',
    pfad: '/registrierung',
    backend: {},
    ganzeSeite: true,
    schritte: async (page) => {
      await page.getByLabel('E-Mail-Adresse').fill('max@beispiel');
      await page.getByLabel('Passwort', { exact: true }).fill('geheim');
      await page.getByRole('button', { name: 'Konto erstellen' }).click();
    },
  },
  'haushalt-einrichten': {
    beschreibung: 'Registrierung, Schritt 2: Haushalt einrichten',
    pfad: '/haushalt-einrichten',
    backend: { angemeldet: true, haushalt: false },
    ganzeSeite: true,
  },
  'haushalt-einrichten-fehler': {
    beschreibung: 'Haushalt einrichten ohne Komponente abgesendet',
    pfad: '/haushalt-einrichten',
    backend: { angemeldet: true, haushalt: false },
    ganzeSeite: true,
    schritte: async (page) => {
      await page.getByRole('checkbox', { name: /^Verträge/ }).uncheck();
      await page.getByRole('button', { name: 'Haushalt einrichten' }).click();
    },
  },
  'registrierung-ladefehler': {
    beschreibung: 'Registrierung, Passwortrichtlinie lässt sich nicht laden',
    pfad: '/registrierung',
    backend: {},
    schritte: async (page) => {
      await page.route('/api/nutzer/passwortrichtlinie', (route) =>
        problem(route, 500, 'INTERNER_FEHLER'),
      );
      await page.reload();
      await page.getByRole('button', { name: 'Erneut versuchen' }).waitFor();
    },
  },
  'wiederaufnahme-fehler': {
    beschreibung: 'Dialog „Wieder aufnehmen“ abgesendet ohne Verlängerung',
    pfad: '/vertraege/alt/wiederaufnehmen',
    schritte: async (page) => {
      // Bis 900 px sendet „Sichern“ in der Leiste.
      await page
        .getByRole('dialog')
        .getByRole('button', { name: /^(Wieder aufnehmen|Sichern)$/ })
        .filter({ visible: true })
        .last()
        .click();
      await page.getByText('Bitte wähle, wie sich der Vertrag verlängert.').waitFor();
    },
  },
  start: { beschreibung: 'Startseite mit Kacheln', pfad: '/start', ganzeSeite: true },
  'start-finanzen-fremdwaehrung': {
    beschreibung:
      'Startseite, Finanzübersicht mit Konto in Franken und einem ohne Buchungen, Info am Gesamtsaldo offen',
    pfad: '/start',
    backend: {
      ...STANDARD_BACKEND,
      bankkonten: [...BEISPIEL_BANKKONTEN, REISEKONTO_VON_ERIKA, ERSTES_BANKKONTO],
    },
    schritte: async (page) => {
      await page.getByRole('button', { name: 'Info zu Gesamtsaldo' }).click();
      await page.locator('.blase').waitFor();
    },
  },
  'start-finanzen-erstes-konto': {
    beschreibung: 'Startseite, Finanzübersicht mit dem ersten Konto, noch ohne Buchungen: „–“',
    pfad: '/start',
    backend: { ...STANDARD_BACKEND, bankkonten: [ERSTES_BANKKONTO] },
  },
  'start-finanzen-leer': {
    beschreibung: 'Startseite, Finanzübersicht ohne Konten: „Erstes Konto anlegen“',
    pfad: '/start',
    backend: { ...STANDARD_BACKEND, bankkonten: [] },
  },
  'start-finanzen-laedt': {
    beschreibung: 'Startseite, Finanzübersicht lädt',
    pfad: '/start',
    schritte: async (page) => {
      await page.route('/api/finanzen/uebersicht', () => new Promise(() => undefined));
      await page.reload();
      await page.getByRole('region', { name: 'Finanzübersicht' }).getByRole('status').waitFor();
    },
  },
  'start-finanzen-ladefehler': {
    beschreibung: 'Startseite, Finanzübersicht lässt sich nicht laden',
    pfad: '/start',
    schritte: async (page) => {
      await page.route('/api/finanzen/uebersicht', (route) =>
        problem(route, 500, 'INTERNER_FEHLER'),
      );
      await page.reload();
      await page
        .getByRole('region', { name: 'Finanzübersicht' })
        .getByRole('button', { name: 'Erneut versuchen' })
        .waitFor();
    },
  },
  'start-ausgeschaltet': {
    beschreibung:
      'Startseite, nur Portfolio eingeschaltet: Verträge aus, „Demnächst“-Bereiche bleiben',
    pfad: '/start',
    backend: { angemeldet: true, komponenten: ['PORTFOLIO'] },
  },
  vertraege: { beschreibung: 'Vertragsliste', pfad: '/vertraege', ganzeSeite: true },
  'vertraege-menue': {
    beschreibung: 'Kontextmenü einer Zeile offen (nur Desktop; bis 900 px die Liste)',
    pfad: '/vertraege',
    schritte: async (page) => {
      if ((page.viewportSize()?.width ?? 0) > 900) {
        await page.getByRole('button', { name: 'Aktionen für Kfz-Versicherung' }).click();
        await page.keyboard.press('ArrowDown');
      }
    },
  },
  'vertrag-details': { beschreibung: 'Details eines Vertrags', pfad: '/vertraege/kfz' },
  'vertrag-neu': { beschreibung: 'Formular „Neuer Vertrag“', pfad: '/vertraege/neu' },
  'auswahl-offen-kategorie': {
    beschreibung:
      'Aufgeklapptes Menü der Auswahl im Bearbeiten-Sheet: Kategorie (bis 900 px das System)',
    pfad: '/vertraege/kfz/bearbeiten',
    schritte: async (page) => {
      const kategorie = page.getByLabel('Kategorie *');
      await kategorie.focus();
      await page.keyboard.press(' ');
      await page.keyboard.press('ArrowDown');
    },
  },
  'auswahl-offen-waehrung': {
    beschreibung:
      'Aufgeklapptes Menü der Auswahl im Bearbeiten-Sheet: Währung, 13 Einträge (scrollt)',
    pfad: '/vertraege/kfz/bearbeiten',
    schritte: async (page) => {
      await page
        .getByRole('tablist', { name: 'Bereiche des Vertrags' })
        .getByRole('tab', { name: /^Kosten/ })
        .click();
      await page.getByLabel('Währung *').click();
    },
  },
  'auswahl-kosten': {
    beschreibung: 'Auswahlfelder mit eigenem Pfeil: „Neuer Vertrag“, Tab Kosten',
    pfad: '/vertraege/neu',
    schritte: async (page) => {
      await page.getByRole('tab', { name: /^Kosten/ }).click();
      await page.getByLabel('Zahlweise *').waitFor();
    },
  },
  'auswahl-erhoehung': {
    beschreibung: 'Auswahlfelder mit eigenem Pfeil: „Erhöhung um“ (schmal) und Rhythmus',
    pfad: '/vertraege/kfz/bearbeiten',
    schritte: async (page) => {
      await page
        .getByRole('tablist', { name: 'Bereiche des Vertrags' })
        .getByRole('tab', { name: /^Preisverlauf/ })
        .click();
      await page.getByRole('switch', { name: 'Preis steigt regelmäßig' }).click();
      await page.getByLabel('Einheit der Erhöhung').selectOption('BETRAG');
      await page.getByLabel('Rhythmus').waitFor();
    },
  },
  'vertrag-neu-kosten': {
    beschreibung: 'Formular „Neuer Vertrag“, Tab Kosten: Währung neben dem Betrag auf einer Höhe',
    pfad: '/vertraege/neu',
    schritte: async (page) => {
      await page.getByRole('tab', { name: /^Kosten/ }).click();
      await page.getByLabel('Währung *').waitFor();
    },
  },
  'vertrag-bearbeiten-isk': {
    beschreibung: 'Vertrag in ISK bearbeiten, Tab Kosten: Hinweis an „Währung“, Einheit im Feld',
    pfad: '/vertraege/isk/bearbeiten',
    schritte: async (page) => {
      await page
        .getByRole('tablist', { name: 'Bereiche des Vertrags' })
        .getByRole('tab', { name: /^Kosten/ })
        .click();
      await page.getByText('Beträge werden nicht umgerechnet.').waitFor();
    },
  },
  'vertrag-geloescht': {
    beschreibung: 'Erfolgs-Toast nach dem Löschen',
    // Über die Details: Das Menü „…“ der Zeile gibt es bis 900 px nicht.
    pfad: '/vertraege/kfz',
    schritte: async (page) => {
      await page
        .getByRole('complementary', { name: 'Kfz-Versicherung' })
        .getByRole('button', { name: 'Vertrag löschen' })
        .click();
      await page.getByRole('button', { name: 'Ja, löschen' }).click();
      await toasts(page).getByRole('status').waitFor();
    },
  },
  'vertrag-loeschen-frage': {
    beschreibung: 'Rückfrage „Vertrag löschen?“ (bis 900 px als Blatt)',
    pfad: '/vertraege/kfz',
    schritte: async (page) => {
      await page
        .getByRole('complementary', { name: 'Kfz-Versicherung' })
        .getByRole('button', { name: 'Vertrag löschen' })
        .click();
      const dialog = page.getByRole('dialog');
      await dialog.waitFor();
      await dialog.evaluate((e) => Promise.all(e.getAnimations().map((a) => a.finished)));
    },
  },
  einstellungen: { beschreibung: 'Einstellungen', pfad: '/einstellungen' },
  'einstellungen-kurse-fehler': {
    beschreibung: 'Einstellungen, letzter Abruf der Wechselkurse gescheitert',
    pfad: '/einstellungen',
    backend: {
      angemeldet: true,
      wechselkurse: {
        status: 'DOWN',
        details: { letzterErfolg: '2026-12-11T15:05:12Z', letzterFehler: '2026-12-12T09:00:00Z' },
      },
    },
    ganzeSeite: true,
  },
  profil: {
    beschreibung: 'Profil mit „Daten exportieren“ und „Konto löschen“',
    pfad: '/einstellungen/profil',
  },
  'profil-gesperrt': {
    beschreibung: 'Profil, „Konto löschen“ gesperrt, weil ein Dienst fehlt',
    pfad: '/einstellungen/profil',
    backend: { angemeldet: true, keycloak: false },
  },
  'profil-export-offen': {
    beschreibung: 'Profil, Datenexport gerade angefordert, mit Toast',
    pfad: '/einstellungen/profil',
    backend: { angemeldet: true },
    schritte: async (page) => {
      await page.getByRole('button', { name: 'Export anfordern' }).click();
      await toasts(page).getByText('Datenexport angefordert.').waitFor();
    },
  },
  'profil-export-gesperrt': {
    beschreibung: 'Profil, Datenexport verschickt, neuer noch gesperrt',
    pfad: '/einstellungen/profil',
    backend: { angemeldet: true, datenexport: exportVersendet(5) },
  },
  'profil-export-verschickt': {
    beschreibung: 'Profil, Datenexport verschickt, neuer möglich',
    pfad: '/einstellungen/profil',
    backend: { angemeldet: true, datenexport: exportVersendet(-1) },
  },
  'profil-export-fehlgeschlagen': {
    beschreibung: 'Profil, Datenexport fehlgeschlagen',
    pfad: '/einstellungen/profil',
    backend: {
      angemeldet: true,
      datenexport: {
        status: 'FEHLGESCHLAGEN',
        angefordertAm: '2026-12-20T09:30:00Z',
        erneutMoeglichAb: null,
      },
    },
  },
  'profil-export-ladefehler': {
    beschreibung: 'Profil, Stand des Datenexports nicht geladen',
    pfad: '/einstellungen/profil',
    backend: { angemeldet: true, datenexport: null },
  },
  'profil-export-zu-frueh': {
    beschreibung: 'Profil, Toast bei 429, weil der Export in einem zweiten Tab verschickt wurde',
    pfad: '/einstellungen/profil',
    backend: { angemeldet: true },
    schritte: async (page) => {
      await page.route('/api/nutzer/ich/export', (route) =>
        route.request().method() === 'POST'
          ? problem(route, 429, 'EXPORT_ZU_FRUEH')
          : antwort<DatenexportAntwort>(route, exportVersendet(5)),
      );
      await page.getByRole('button', { name: 'Export anfordern' }).click();
      await toasts(page).getByText('Ein neuer Export ist noch nicht möglich.').waitFor();
      await page.getByText('Zuletzt verschickt am').waitFor();
    },
  },
  'konto-loeschen': {
    beschreibung: 'Rückfrage „Konto endgültig löschen?“ mit falschem Passwort',
    pfad: '/einstellungen/profil',
    schritte: async (page) => {
      await page.getByRole('button', { name: 'Konto löschen' }).click();
      const dialog = page.getByRole('dialog', { name: 'Konto endgültig löschen?' });
      await dialog.getByLabel('Passwort', { exact: true }).fill('falsch');
      await dialog.getByRole('button', { name: 'Konto löschen' }).click();
      await dialog.getByText('Das Passwort stimmt nicht.').waitFor();
      await dialog.evaluate((e) => Promise.all(e.getAnimations().map((a) => a.finished)));
    },
  },
  'konto-geloescht': {
    beschreibung: 'Login mit der Warnung, wenn das Konto in Keycloak bleibt',
    pfad: '/einstellungen/profil',
    schritte: async (page) => {
      await page.getByRole('button', { name: 'Konto löschen' }).click();
      const dialog = page.getByRole('dialog', { name: 'Konto endgültig löschen?' });
      await dialog.getByLabel('Passwort', { exact: true }).fill(PASSWORT_KONTO_BLEIBT);
      await dialog.getByRole('button', { name: 'Konto löschen' }).click();
      await toasts(page).getByText('Deine Daten wurden gelöscht.').waitFor();
    },
  },
  'sitzung-warnung': {
    beschreibung: 'Warnung „Du wirst gleich abgemeldet“ mit Countdown',
    pfad: '/vertraege',
    backend: { ...STANDARD_BACKEND, sitzung: { rest: 122, maxRest: 36_000 } },
    schritte: async (page) => {
      const dialog = page.getByRole('alertdialog', { name: 'Du wirst gleich abgemeldet' });
      await dialog.waitFor({ timeout: 10_000 });
      await dialog.evaluate((e) => Promise.all(e.getAnimations().map((a) => a.finished)));
    },
  },
  'sitzung-abgelaufen': {
    beschreibung: 'Sitzung beim Bearbeiten abgelaufen: neu anmelden, die Seite weichgezeichnet',
    pfad: '/vertraege/kfz/bearbeiten',
    backend: { ...STANDARD_BACKEND, sitzung: { rest: 6, maxRest: 36_000 } },
    schritte: async (page) => {
      await page.getByLabel('Anbieter *').fill('Muster Versicherung AG');
      const dialog = page.getByRole('alertdialog', { name: 'Deine Sitzung ist abgelaufen' });
      await dialog.waitFor({ timeout: 15_000 });
      await dialog.getByLabel('Passwort', { exact: true }).fill('falsch');
      await dialog.getByRole('button', { name: 'Anmelden' }).click();
      await dialog.getByText('Das Passwort ist falsch.').waitFor();
      await dialog.evaluate((e) => Promise.all(e.getAnimations().map((a) => a.finished)));
    },
  },
  'sitzung-abgemeldet': {
    beschreibung:
      'In einem anderen Tab abgemeldet beim Bearbeiten: neu anmelden, die Seite weichgezeichnet',
    pfad: '/vertraege/kfz/bearbeiten',
    backend: STANDARD_BACKEND,
    schritte: async (page) => {
      await page.getByLabel('Anbieter *').fill('Muster Versicherung AG');
      // Wie aus einem anderen Tab: Ein zweiter Kanal gleichen Namens erreicht auch diese Seite.
      await page.evaluate(() =>
        new BroadcastChannel('haushaltsbuch.sitzung').postMessage({
          typ: 'abgemeldet',
          geloescht: false,
        }),
      );
      const dialog = page.getByRole('alertdialog', {
        name: 'Du wurdest in einem anderen Tab abgemeldet',
      });
      await dialog.waitFor();
      await dialog.evaluate((e) => Promise.all(e.getAnimations().map((a) => a.finished)));
    },
  },
  'sitzung-ende': {
    beschreibung: 'Toast vor dem festen Ende der Sitzung',
    pfad: '/vertraege',
    backend: { ...STANDARD_BACKEND, sitzung: { rest: 601, maxRest: 601 } },
    schritte: async (page) => {
      await toasts(page)
        .getByText(/Deine Sitzung endet um/)
        .waitFor({ timeout: 10_000 });
    },
  },
  'login-sprachwahl': {
    beschreibung: 'Login mit offener Sprachwahl',
    pfad: '/login',
    backend: {},
    schritte: sprachwahlOeffnen,
  },
  'registrierung-sprachwahl': {
    beschreibung: 'Registrierung mit offener Sprachwahl',
    pfad: '/registrierung',
    backend: {},
    schritte: sprachwahlOeffnen,
  },
  'impressum-sprachwahl': {
    beschreibung: 'Impressum ohne Sitzung mit offener Sprachwahl',
    pfad: '/impressum',
    backend: {},
    schritte: sprachwahlOeffnen,
  },
  'login-sitzung': {
    beschreibung: 'Login nach Ablauf der Sitzung mit Hinweis',
    pfad: '/login?returnUrl=%2Fvertraege&grund=sitzung',
    backend: {},
  },
  'login-anderes-konto': {
    beschreibung: 'Login, nachdem sich in einem anderen Tab ein anderer Nutzer angemeldet hat',
    pfad: '/login?grund=anderesKonto',
    backend: {},
  },
  impressum: {
    beschreibung: 'Impressum ohne Sitzung',
    pfad: '/impressum',
    backend: {},
    ganzeSeite: true,
  },
  'impressum-angemeldet': { beschreibung: 'Impressum mit Sitzung', pfad: '/impressum' },
  datenschutz: {
    beschreibung: 'Datenschutzerklärung ohne Sitzung',
    pfad: '/datenschutz',
    backend: {},
    ganzeSeite: true,
  },
  'sprache-format': {
    beschreibung: 'Sprache und Format ändern',
    pfad: '/einstellungen/sprache',
  },
  'sprache-format-gesperrt': {
    beschreibung: 'Sprache und Format gesperrt, weil ein Dienst fehlt',
    pfad: '/einstellungen/sprache',
    backend: { angemeldet: true, keycloak: false },
  },
  waehrung: { beschreibung: 'Haushaltswährung ändern', pfad: '/einstellungen/waehrung' },
  nutzermenue: {
    beschreibung: 'Nutzermenü offen (bis 900 px als Blatt)',
    pfad: '/start',
    schritte: async (page) => {
      await nutzerKnopf(page).click();
      await page.getByRole('dialog', { name: 'Dein Konto' }).waitFor();
    },
  },
  'nutzermenue-lange-email': {
    beschreibung: 'Nutzermenü mit langer E-Mail-Adresse, umbrochen nur nach @ und Punkten',
    pfad: '/start',
    backend: {
      ...STANDARD_BACKEND,
      konto: { email: 'maximilian.mustermann-schmidt@familie-beispielhausen.de' },
    },
    schritte: async (page) => {
      await nutzerKnopf(page).click();
      await page.getByRole('dialog', { name: 'Dein Konto' }).waitFor();
    },
  },
  glocke: {
    beschreibung: 'Benachrichtigungszentrale offen',
    pfad: '/start',
    schritte: async (page) => {
      await glocke(page).click();
    },
  },
  'glocke-ungelesen': {
    beschreibung: 'Benachrichtigungszentrale mit ungelesener und gelesener Meldung',
    pfad: '/start',
    schritte: async (page) => {
      await meldungenSpeichern(page);
      await glocke(page).click();
      await page.getByRole('button', { name: 'Alle als gelesen markieren' }).waitFor();
    },
  },
  'glocke-englisch': {
    beschreibung: 'Benachrichtigungszentrale auf Englisch mit Format USA',
    pfad: '/start',
    backend: { ...STANDARD_BACKEND, konto: { sprache: 'en', format: 'en-US' } },
    schritte: async (page) => {
      await meldungenSpeichern(page);
      await glocke(page).click();
      await page.getByRole('button', { name: 'Mark all as read' }).waitFor();
    },
  },
  'toast-englisch': {
    beschreibung: 'Fehler-Toast auf Englisch',
    pfad: '/einstellungen/sprache',
    backend: { ...STANDARD_BACKEND, konto: { sprache: 'en', format: 'en-US' } },
    schritte: async (page) => {
      await page.route('/api/nutzer/ich/format', (route) => problem(route, 500, 'INTERNER_FEHLER'));
      await page.getByRole('combobox', { name: 'Format', exact: true }).selectOption('en-GB');
      await toasts(page).getByRole('alert').waitFor();
    },
  },
  finanzen: {
    beschreibung:
      'Finanzübersicht: Kennzahlen, Konten je Bank mit Zwischensumme, Hinweis auf alten Auszug (Finanzen)',
    pfad: '/finanzen',
    ganzeSeite: true,
  },
  'finanzen-fremdwaehrung': {
    beschreibung:
      'Finanzübersicht mit Konto in Franken: umgerechneter Betrag, Info am Gesamtsaldo offen mit dem Kurs',
    pfad: '/finanzen',
    backend: { ...STANDARD_BACKEND, bankkonten: [...BEISPIEL_BANKKONTEN, REISEKONTO_VON_ERIKA] },
    schritte: async (page) => {
      await page.getByRole('button', { name: 'Info zu Gesamtsaldo' }).click();
      await page.locator('.blase').waitFor();
    },
  },
  'finanzen-kurs-fehlt': {
    beschreibung:
      'Finanzübersicht ohne Wechselkurs: „gerade kein Kurs“, Info an der Veränderung offen (FinanzenKursFehlt)',
    pfad: '/finanzen',
    backend: {
      ...STANDARD_BACKEND,
      kursFehlt: true,
      bankkonten: [...BEISPIEL_BANKKONTEN, REISEKONTO_VON_ERIKA],
    },
    schritte: async (page) => {
      await page.getByRole('button', { name: 'Info zu Veränderung 12/2026' }).click();
      await page.locator('.blase').waitFor();
    },
  },
  'finanzen-erstes-konto': {
    beschreibung: 'Finanzübersicht mit dem ersten Konto, noch ohne Buchungen',
    pfad: '/finanzen',
    backend: { angemeldet: true, bankkonten: [ERSTES_BANKKONTO] },
  },
  'finanzen-leer': {
    beschreibung: 'Finanzübersicht ohne Konten',
    pfad: '/finanzen',
    backend: { angemeldet: true },
  },
  'finanzen-laedt': {
    beschreibung: 'Finanzübersicht lädt',
    pfad: '/finanzen',
    schritte: async (page) => {
      await page.route('/api/finanzen/bankkonten', () => new Promise(() => undefined));
      await page.reload();
      await page.getByRole('status').getByText('Wird geladen …').waitFor();
    },
  },
  'finanzen-ladefehler': {
    beschreibung: 'Finanzübersicht lässt sich nicht laden',
    pfad: '/finanzen',
    schritte: async (page) => {
      await page.route('/api/finanzen/bankkonten', (route) =>
        problem(route, 500, 'INTERNER_FEHLER'),
      );
      await page.reload();
      await page.getByRole('button', { name: 'Erneut versuchen' }).first().waitFor();
    },
  },
  'konto-neu': {
    beschreibung: 'Formular „Konto anlegen“ (Artboard KontoNeu, allein im Haushalt)',
    pfad: '/finanzen/konten/neu',
  },
  'konto-neu-andere-bank': {
    beschreibung:
      '„Konto anlegen“ mit „Andere Bank …“: Textfeld und Hinweis, Tagesgeld mit Zinssatz',
    pfad: '/finanzen/konten/neu',
    schritte: async (page) => {
      await page.getByLabel('Bank *').selectOption({ label: 'Andere Bank …' });
      await page.getByLabel('Kontotyp *').selectOption({ label: 'Tagesgeld' });
      await page.getByLabel('Name der Bank *').waitFor();
    },
  },
  'konto-neu-fehler': {
    beschreibung:
      '„Konto anlegen“ abgesendet mit fehlenden Angaben und Zahlendreher in der IBAN (KontoNeuFehler)',
    pfad: '/finanzen/konten/neu',
    schritte: async (page) => {
      await page.getByLabel('Bank *').selectOption({ label: 'Deutsche Bank' });
      await page.getByLabel('IBAN *').fill('DE98 3704 0044 0532 0130 00');
      await kontoSpeichern(page);
      await page.getByText('Bitte prüfe die markierten Felder.').waitFor();
    },
  },
  'konto-neu-iban-andere-bank': {
    beschreibung: '„Konto anlegen“: Das Backend meldet, die IBAN gehöre zur ING (KA-12)',
    pfad: '/finanzen/konten/neu',
    schritte: async (page) => {
      await kontoAusfuellen(page, 'DE02 5001 0517 0137 0750 30');
      await kontoSpeichern(page);
      await page
        .getByText('Diese IBAN gehört zu einer anderen Bank: ING. Bitte wähle sie oben aus.')
        .waitFor();
    },
  },
  'konto-neu-serverfehler': {
    beschreibung:
      '„Konto anlegen“: Speichern fehlgeschlagen, Fehler-Toast, Eingaben bleiben (KontoNeuServerfehler)',
    pfad: '/finanzen/konten/neu',
    schritte: async (page) => {
      await kontoAusfuellen(page, 'DE47 1007 0000 0000 1234 56');
      await page.route('/api/finanzen/bankkonten', (route) =>
        route.request().method() === 'POST' ? route.abort() : route.fallback(),
      );
      await kontoSpeichern(page);
      await toasts(page).getByRole('alert').waitFor();
    },
  },
  'finanzen-neues-konto': {
    beschreibung: 'Finanzübersicht nach „Konto speichern“: Toast und das neue Konto ohne Buchungen',
    pfad: '/finanzen/konten/neu',
    schritte: async (page) => {
      await kontoAusfuellen(page, 'DE67 1007 0000 0009 8765 43');
      await kontoSpeichern(page);
      await toasts(page).getByText('„Rücklagen“ wurde angelegt.').waitFor();
    },
  },
  'finanzen-konto-menue': {
    beschreibung: 'Finanzübersicht mit offenem Menü am Konto: „Konto bearbeiten“ (nur ab 901 px)',
    pfad: '/finanzen',
    schritte: async (page) => {
      if ((page.viewportSize()?.width ?? 0) > 900) {
        await page.getByRole('button', { name: 'Aktionen für Haushaltskonto' }).click();
        await page.getByRole('menuitem', { name: 'Konto bearbeiten' }).waitFor();
      }
    },
  },
  'konto-bearbeiten': {
    beschreibung:
      '„Konto bearbeiten“: Währung und IBAN gesperrt, darunter „Importe“ und „Konto löschen“ (KontoBearbeiten)',
    pfad: KONTO_BEARBEITEN,
    backend: { angemeldet: true, bankkonten: BANKKONTEN_MIT_BUCHUNGEN },
    ganzeSeite: true,
  },
  'konto-bearbeiten-kontostand': {
    beschreibung:
      '„Konto bearbeiten“ mit eingegebenem Kontostand zum Korrigieren (KontoBearbeitenPrivat, KB-7)',
    pfad: '/finanzen/konten/ruecklagen/bearbeiten',
    backend: {
      angemeldet: true,
      bankkonten: [{ ...RUECKLAGEN_MIT_BUCHUNGEN, uebernommeneImporte: IMPORT_RUECKLAGEN }],
    },
    ganzeSeite: true,
  },
  'konto-bearbeiten-frei': {
    beschreibung: '„Konto bearbeiten“ ohne Buchungen und Importe: alle Felder änderbar',
    pfad: KONTO_BEARBEITEN,
  },
  'konto-bearbeiten-tagesgeld': {
    beschreibung:
      '„Konto bearbeiten“: Tagesgeld mit Zinssatz und einem Import (KontoBearbeitenPrivat)',
    pfad: '/finanzen/konten/ruecklagen/bearbeiten',
    backend: { angemeldet: true, bankkonten: BANKKONTEN_MIT_BUCHUNGEN },
  },
  'konto-bearbeiten-laedt': {
    beschreibung: '„Konto bearbeiten“ lädt',
    pfad: KONTO_BEARBEITEN,
    schritte: async (page) => {
      await page.route('/api/finanzen/bankkonten/haushalt', () => new Promise(() => undefined));
      await page.reload();
      await page.getByRole('status').getByText('Wird geladen …').waitFor();
    },
  },
  'konto-bearbeiten-ladefehler': {
    beschreibung: '„Konto bearbeiten“ lässt sich nicht laden',
    pfad: KONTO_BEARBEITEN,
    schritte: async (page) => {
      await page.route('/api/finanzen/bankkonten/haushalt', (route) =>
        problem(route, 500, 'INTERNER_FEHLER'),
      );
      await page.reload();
      await page.getByRole('button', { name: 'Erneut versuchen' }).first().waitFor();
    },
  },
  'konto-bearbeiten-nicht-gefunden': {
    beschreibung: '„Konto bearbeiten“ für ein gelöschtes Konto: zurück zur Finanzübersicht',
    pfad: '/finanzen/konten/geloescht/bearbeiten',
    schritte: async (page) => {
      await page.getByText('Dieses Konto gibt es nicht mehr.').waitFor();
    },
  },
  'konto-bearbeiten-konflikt': {
    beschreibung: '„Konto bearbeiten“ nach 409: Info-Toast, Formular mit dem aktuellen Stand',
    pfad: KONTO_BEARBEITEN,
    schritte: async (page) => {
      await page.route('/api/finanzen/bankkonten/haushalt', (route) =>
        route.request().method() === 'PUT' ? problem(route, 409, 'KONFLIKT') : route.fallback(),
      );
      await kontoBearbeitenSpeichern(page);
      await toasts(page)
        .getByText('Das Konto wurde inzwischen geändert.', { exact: false })
        .waitFor();
    },
  },
  'konto-bearbeiten-loeschen': {
    beschreibung:
      'Rückfrage „Konto löschen“ mit Name und Anzahl der Buchungen (KontoBearbeitenLoeschen)',
    pfad: KONTO_BEARBEITEN,
    backend: { angemeldet: true, bankkonten: BANKKONTEN_MIT_BUCHUNGEN },
    schritte: kontoLoeschenFragen,
  },
  'konto-bearbeiten-loeschen-fehler': {
    beschreibung:
      'Löschen fehlgeschlagen: Fehler-Toast, die Rückfrage bleibt offen (KontoBearbeitenLoeschenFehler)',
    pfad: KONTO_BEARBEITEN,
    backend: { angemeldet: true, bankkonten: BANKKONTEN_MIT_BUCHUNGEN },
    schritte: async (page) => {
      await page.route(/\/api\/finanzen\/bankkonten\/haushalt\?/, (route) =>
        route.request().method() === 'DELETE' ? route.abort() : route.fallback(),
      );
      await kontoLoeschenFragen(page);
      await page
        .getByRole('dialog', { name: '„Haushaltskonto“ löschen?' })
        .getByRole('button', { name: 'Konto löschen' })
        .click();
      await toasts(page).getByText('„Haushaltskonto“ konnte nicht gelöscht werden.').waitFor();
    },
  },
  'konto-gespeichert': {
    beschreibung: 'Konto nach „Konto bearbeiten“: Toast „… wurde gespeichert.“ (KontoGespeichert)',
    pfad: KONTO_BEARBEITEN,
    schritte: async (page) => {
      await kontoBearbeitenSpeichern(page);
      await toasts(page).getByText('„Gemeinsames Konto“ wurde gespeichert.').waitFor();
    },
  },
  konto: {
    beschreibung: 'Konto mit Kennzahlen, Suche und Buchungen nach Monaten (Konto)',
    pfad: '/finanzen/konten/haushalt',
    ganzeSeite: true,
  },
  'konto-ruecklagen': {
    beschreibung:
      'Tagesgeld mit Zinssatz, privat, nur Buchungen von Hand und Anfangsbestand mit offener Info (KontoRuecklagen)',
    pfad: '/finanzen/konten/ruecklagen?monat=2026-11',
    backend: { angemeldet: true, bankkonten: [RUECKLAGEN_MIT_BUCHUNGEN] },
    ausnahmen: [
      {
        // Die offene Info scrollt ans Seitenende; der Stift der zweiten Zeile steht dann halb unter der klebenden
        // Kopfzeile, axe misst nur den Rest. Scrollen gibt ihn frei, er selbst ist 44 × 44 px.
        selektor: '[id="stift-2026-12-15-Umbuchung Reparatur"]',
        begruendung: 'Stift halb unter der klebenden Kopfzeile, nur durch die Scrollposition',
      },
    ],
    schritte: async (page) => {
      await page.getByRole('button', { name: 'Info zu Anfangsbestand' }).click();
      await page.getByText('Berechnet aus dem Kontostand', { exact: false }).waitFor();
    },
  },
  'konto-fremd': {
    beschreibung: 'Konto von Erika, für den Haushalt sichtbar: nur ansehen (KontoFremd)',
    pfad: '/finanzen/konten/reise',
    backend: { angemeldet: true, bankkonten: [...BEISPIEL_BANKKONTEN, REISEKONTO_VON_ERIKA] },
  },
  'konto-leer': {
    beschreibung:
      'Konto ohne Buchungen: „Noch keine Buchungen“ ohne Kennzahlen und Suche (KontoLeer)',
    pfad: '/finanzen/konten/ruecklagen',
    backend: { angemeldet: true, bankkonten: [ERSTES_BANKKONTO] },
  },
  'konto-suche': {
    beschreibung: 'Konto mit Suche nach „86,40“: alle Treffer über alle Monate, ohne Monatswahl',
    pfad: '/finanzen/konten/haushalt',
    schritte: async (page) => {
      await page.getByRole('searchbox', { name: 'Buchungen suchen' }).fill('86,40');
      await page.waitForResponse((r) => r.url().includes('betrag=86.40'));
      await page.locator('app-monatswahl').waitFor({ state: 'detached' });
    },
  },
  'konto-keine-treffer': {
    beschreibung: 'Konto mit Suche ohne Treffer: „Keine Buchung gefunden.“',
    pfad: '/finanzen/konten/haushalt',
    schritte: async (page) => {
      await page.getByRole('searchbox', { name: 'Buchungen suchen' }).fill('Kino');
      await page.getByText('Keine Buchung gefunden.').waitFor();
    },
  },
  'konto-menue': {
    beschreibung: 'Konto bis 900 px: „…“ im Kopf offen mit „Konto bearbeiten“ (KontoMobil)',
    pfad: '/finanzen/konten/haushalt',
    schritte: async (page) => {
      if ((page.viewportSize()?.width ?? 0) <= 900) {
        await page.getByRole('button', { name: 'Weitere Aktionen' }).click();
        await page.getByRole('menuitem', { name: 'Konto bearbeiten' }).waitFor();
      }
    },
  },
  'konto-laedt': {
    beschreibung: 'Konto lädt (KontoLaedt)',
    pfad: '/finanzen/konten/haushalt',
    schritte: async (page) => {
      await page.route(/\/buchungen(\?.*)?$/, () => new Promise(() => undefined));
      await page.reload();
      await page.getByRole('status').getByText('Wird geladen …').waitFor();
    },
  },
  'konto-ladefehler': {
    beschreibung: 'Konto lässt sich nicht laden (KontoLadefehler)',
    pfad: '/finanzen/konten/haushalt',
    schritte: async (page) => {
      await page.route(/\/buchungen(\?.*)?$/, (route) => problem(route, 500, 'INTERNER_FEHLER'));
      await page.reload();
      await page.getByRole('button', { name: 'Erneut versuchen' }).first().waitFor();
    },
  },
  'buchung-erfassen': {
    beschreibung: 'Dialog „Buchung erfassen“: Ausgabe und heute vorbelegt (Konto, buchung offen)',
    pfad: '/finanzen/konten/haushalt',
    schritte: buchungErfassenOeffnen,
  },
  'buchung-erfassen-fehler': {
    beschreibung: '„Buchung erfassen“ mit Fehlern an Betrag und Name (buchung fehler)',
    pfad: '/finanzen/konten/haushalt',
    schritte: async (page) => {
      await buchungErfassenOeffnen(page);
      await page.getByLabel('Betrag *').fill('12,3456');
      await buchungSpeichern(page);
      await page.getByText('Bitte prüfe die markierten Felder.').waitFor();
    },
  },
  'buchung-erfassen-erste': {
    beschreibung: 'Erste Buchung: fragt nach dem Kontostand davor (KontoLeer, buchung offen)',
    pfad: '/finanzen/konten/ruecklagen',
    backend: { angemeldet: true, bankkonten: [ERSTES_BANKKONTO] },
    schritte: buchungErfassenOeffnen,
  },
  'buchung-erfassen-auszug': {
    beschreibung: '„Buchung erfassen“ an einem Tag mit importiertem Auszug: Hinweis BE-5',
    pfad: '/finanzen/konten/haushalt',
    schritte: async (page) => {
      await buchungErfassenOeffnen(page);
      await page.getByLabel('Datum *').fill('2026-12-19');
      await page.getByText('sind deine Auszüge schon importiert', { exact: false }).waitFor();
    },
  },
  'buchung-erfasst': {
    beschreibung:
      'Nach dem Erfassen: Toast, die neue Buchung in der Liste, Fokus auf ihrem Stift (breit auf „…“)',
    pfad: '/finanzen/konten/haushalt',
    schritte: async (page) => {
      await buchungErfassenOeffnen(page);
      await page.getByLabel('Betrag *').fill('42');
      await page.getByLabel('Name *').fill('Konzertkarten');
      await buchungSpeichern(page);
      await toasts(page).getByText('„Konzertkarten“ wurde erfasst.').waitFor();
      // Axe erst, wenn der Dialog ganz zu ist: Sonst misst es seinen Titel im Ausblenden.
      await page.locator('dialog.sheet').waitFor({ state: 'detached' });
    },
  },
  'buchung-serverfehler': {
    beschreibung:
      '„Buchung erfassen“ nach einem Serverfehler: Toast mit Fehler-ID, Dialog und Eingaben bleiben (BuchungUnerwartet)',
    pfad: '/finanzen/konten/haushalt',
    schritte: async (page) => {
      await page.route('**/api/finanzen/bankkonten/haushalt/buchungen', (route) =>
        route.request().method() === 'POST'
          ? problem(route, 500, 'INTERNER_FEHLER')
          : route.fallback(),
      );
      await buchungErfassenOeffnen(page);
      await page.getByLabel('Betrag *').fill('42');
      await page.getByLabel('Name *').fill('Konzertkarten');
      await buchungSpeichern(page);
      await toasts(page).getByText('konnte nicht gespeichert werden', { exact: false }).waitFor();
    },
  },
  'buchung-menue': {
    beschreibung:
      'Menü an einer Buchung von Hand offen: „Bearbeiten“, „Löschen“ (nur Desktop; bis 900 px die Seite; buchung menue)',
    pfad: '/finanzen/konten/haushalt',
    schritte: async (page) => {
      if ((page.viewportSize()?.width ?? 0) > 900) {
        await page
          .getByRole('button', { name: 'Aktionen für Weihnachtsbaum vom 19.12.2026' })
          .click();
        await page.getByRole('menuitem', { name: 'Löschen' }).waitFor();
      }
    },
  },
  'buchung-loeschen-menue': {
    beschreibung:
      'Rückfrage „Buchung löschen“ aus dem Menü an der Zeile, ohne Dialog darunter (nur Desktop)',
    pfad: '/finanzen/konten/haushalt',
    schritte: async (page) => {
      if ((page.viewportSize()?.width ?? 0) > 900) {
        await page
          .getByRole('button', { name: 'Aktionen für Weihnachtsbaum vom 19.12.2026' })
          .click();
        await page.getByRole('menuitem', { name: 'Löschen' }).click();
        await page.getByRole('dialog', { name: '„Weihnachtsbaum“ löschen?' }).waitFor();
      }
    },
  },
  'buchung-bearbeiten': {
    beschreibung: '„Buchung bearbeiten“: von Hand, mit „Buchung löschen“ (buchung bearbeiten)',
    pfad: '/finanzen/konten/haushalt',
    schritte: (page) => buchungOeffnen(page, 'Bearbeiten', 'Weihnachtsbaum vom 19.12.2026'),
  },
  'buchung-importiert': {
    beschreibung:
      '„Buchung bearbeiten“ bei einer Buchung aus dem Auszug: nur der Name, darunter die Angaben der Bank (BuchungImportiert)',
    pfad: '/finanzen/konten/haushalt',
    schritte: (page) => buchungOeffnen(page, 'Bearbeiten', 'Stadtwerke Musterstadt vom 18.12.2026'),
  },
  'buchung-loeschen-frage': {
    beschreibung:
      'Rückfrage „Buchung löschen“ mit dem Kontostand vorher und nachher (buchung loeschen)',
    pfad: '/finanzen/konten/haushalt',
    schritte: async (page) => {
      await buchungOeffnen(page, 'Bearbeiten', 'Weihnachtsbaum vom 19.12.2026');
      await page.locator('dialog.sheet .loeschen button').click();
      await page.getByRole('dialog', { name: '„Weihnachtsbaum“ löschen?' }).waitFor();
    },
  },
  'konto-nicht-gefunden': {
    beschreibung: 'Konto, das es nicht mehr gibt: „Zurück zu Finanzübersicht“',
    pfad: '/finanzen/konten/geloescht',
    schritte: async (page) => {
      await page.getByText('Dieses Konto gibt es nicht mehr.').waitFor();
    },
  },
  'finanzen-konto-geloescht': {
    beschreibung:
      'Finanzübersicht nach dem Löschen: Toast, das Konto fehlt (FinanzenKontoGeloescht)',
    pfad: KONTO_BEARBEITEN,
    backend: { angemeldet: true, bankkonten: BANKKONTEN_MIT_BUCHUNGEN },
    schritte: async (page) => {
      await kontoLoeschenFragen(page);
      await page
        .getByRole('dialog', { name: '„Haushaltskonto“ löschen?' })
        .getByRole('button', { name: 'Konto löschen' })
        .click();
      await toasts(page).getByText('„Haushaltskonto“ wurde gelöscht.').waitFor();
    },
  },
  'vertraege-leer': {
    beschreibung: 'Vertragsliste ohne Verträge',
    pfad: '/vertraege',
    backend: { angemeldet: true },
  },
  'vertraege-ladefehler': {
    beschreibung:
      'Vertragsliste lässt sich nicht laden, unerwartet: mit Fehler-ID (VertraegeLadefehlerUnerwartet)',
    pfad: '/vertraege',
    schritte: async (page) => {
      await page.route('/api/vertraege**', (route) => problem(route, 500, 'INTERNER_FEHLER'));
      await page.reload();
      await page.getByRole('button', { name: 'Erneut versuchen' }).first().waitFor();
    },
  },
  'vertrag-neu-fehler': {
    beschreibung: 'Formular „Neuer Vertrag“ leer abgesendet: Fehlerbox und Fehler an den Feldern',
    pfad: '/vertraege/neu',
    schritte: async (page) => {
      // Bis 900 px sendet „Sichern“ in der Leiste.
      await page
        .getByRole('button', { name: /^(Vertrag speichern|Sichern)$/ })
        .filter({ visible: true })
        .first()
        .click();
      await page.getByText('Bitte prüfe die markierten Felder.').waitFor();
    },
  },
  'vertrag-neu-betrag-mehrdeutig': {
    beschreibung: 'Betrag „1,234“ abgesendet: Fehler nennt den anderen gemeinten Betrag',
    pfad: '/vertraege/neu',
    schritte: async (page) => {
      // Pflichtfelder gefüllt, damit das Formular beim Absenden auf dem Betrag bleibt.
      await page.getByLabel('Anbieter *').fill('Stadtwerke');
      await page.getByLabel('Kategorie *').selectOption({ label: 'Versicherung' });
      await page.getByRole('tab', { name: /^Kosten/ }).click();
      await page.getByLabel('Betrag ab Vertragsbeginn *').fill('1,234');
      await page.getByLabel('Zahlweise *').selectOption({ label: 'monatlich' });
      await page.getByLabel('Vertragsbeginn *', { exact: true }).fill('2026-01-01');
      await page
        .getByRole('button', { name: /^(Vertrag speichern|Sichern)$/ })
        .filter({ visible: true })
        .first()
        .click();
      await page
        .locator('#vertrag-1-betrag-fehler')
        .getByText('Nicht eindeutig. Meinst du 1.234,00?')
        .waitFor();
    },
  },
  'vertrag-wiederaufnehmen': {
    beschreibung: 'Dialog „Wieder aufnehmen“',
    pfad: '/vertraege/alt/wiederaufnehmen',
  },
  komponenten: {
    beschreibung: 'Komponenten, nur eine eingeschaltet',
    pfad: '/einstellungen/komponenten',
    backend: { angemeldet: true, komponenten: ['VERTRAGSUEBERSICHT'] },
  },
  'komponenten-toast': {
    beschreibung: 'Toast nach dem Einschalten einer Komponente',
    pfad: '/einstellungen/komponenten',
    backend: { angemeldet: true, komponenten: ['VERTRAGSUEBERSICHT'] },
    schritte: async (page) => {
      await page.getByRole('switch', { name: 'Portfolio', exact: true }).click();
      await toasts(page).getByRole('status').waitFor();
    },
  },
};

// Kontoauszüge importieren (#352) in eigener Datei, damit diese überschaubar bleibt.
Object.assign(SZENARIEN, IMPORT_SZENARIEN);
// Kontoseite nach dem Import (#356).
Object.assign(SZENARIEN, KONTO_SZENARIEN);
// Kategorie an Buchungen (#416).
Object.assign(SZENARIEN, BUCHUNG_KATEGORIE_SZENARIEN);
Object.assign(SZENARIEN, KATEGORIE_FILTER_SZENARIEN);
// „Importe“ in „Konto bearbeiten“ (#357).
Object.assign(SZENARIEN, IMPORTE_SZENARIEN);
// Einstellungen › Kategorien (#413).
Object.assign(SZENARIEN, KATEGORIEN_SZENARIEN);

/** Angemeldet mit einem englischen Konto. */
const ENGLISCH: Szenario['backend'] = {
  ...STANDARD_BACKEND,
  konto: { sprache: 'en', format: 'en-GB' },
};

/** Wählt vor der Anmeldung English; die Seite bleibt dieselbe. */
async function englischWaehlen(page: Page) {
  await sprachwahlOeffnen(page);
  await page.getByRole('button', { name: 'English' }).click();
  await page.locator('html[lang="en"]').waitFor({ state: 'attached' });
}

// Englisch (#320, #321): Texte sind anders lang, deshalb jede übersetzte Seite einmal.
Object.assign(SZENARIEN, {
  'login-englisch': {
    beschreibung: 'Login nach der Wahl von English',
    pfad: '/login',
    backend: {},
    schritte: englischWaehlen,
  },
  'login-englisch-fehler': {
    beschreibung: 'Login auf Englisch, leer abgesendet',
    pfad: '/login',
    backend: {},
    schritte: async (page) => {
      await englischWaehlen(page);
      await page.getByRole('button', { name: 'Sign in', exact: true }).click();
      await page.getByText('Please check the highlighted fields.').waitFor();
    },
  },
  'registrierung-englisch': {
    beschreibung: 'Registrierung auf Englisch mit Anforderungen an das Passwort',
    pfad: '/registrierung',
    backend: {},
    ganzeSeite: true,
    schritte: async (page) => {
      await englischWaehlen(page);
      await page.getByLabel('Password', { exact: true }).fill('secret');
      await page.getByRole('button', { name: 'Create account' }).click();
      await page.getByText('Please check the highlighted fields.').waitFor();
    },
  },
  'haushalt-einrichten-englisch': {
    beschreibung: 'Haushalt einrichten auf Englisch',
    pfad: '/haushalt-einrichten',
    backend: { ...ENGLISCH, haushalt: false },
    ganzeSeite: true,
  },
  'einstellungen-englisch': {
    beschreibung: 'Einstellungen auf Englisch, letzter Abruf der Wechselkurse gescheitert',
    pfad: '/einstellungen',
    backend: {
      ...ENGLISCH,
      wechselkurse: {
        status: 'DOWN',
        details: { letzterErfolg: '2026-12-11T15:05:12Z', letzterFehler: '2026-12-12T09:00:00Z' },
      },
    },
    ganzeSeite: true,
  },
  'profil-englisch': {
    beschreibung: 'Profil auf Englisch',
    pfad: '/einstellungen/profil',
    backend: ENGLISCH,
  },
  'profil-export-englisch': {
    beschreibung: 'Profil auf Englisch, Datenexport verschickt, neuer noch gesperrt',
    pfad: '/einstellungen/profil',
    backend: { ...ENGLISCH, datenexport: exportVersendet(5) },
  },
  'konto-loeschen-englisch': {
    beschreibung: 'Rückfrage „Konto endgültig löschen?“ auf Englisch',
    pfad: '/einstellungen/profil',
    backend: ENGLISCH,
    schritte: async (page) => {
      await page.getByRole('button', { name: 'Delete account' }).click();
      const dialog = page.getByRole('dialog', { name: 'Delete account permanently?' });
      await dialog.waitFor();
      await dialog.evaluate((e) => Promise.all(e.getAnimations().map((a) => a.finished)));
    },
  },
  'komponenten-englisch': {
    beschreibung: 'Komponenten auf Englisch, nur eine eingeschaltet',
    pfad: '/einstellungen/komponenten',
    backend: { ...ENGLISCH, komponenten: ['VERTRAGSUEBERSICHT'] },
  },
  'waehrung-englisch': {
    beschreibung: 'Haushaltswährung ändern auf Englisch',
    pfad: '/einstellungen/waehrung',
    backend: ENGLISCH,
  },
  'nutzermenue-englisch': {
    beschreibung: 'Nutzermenü auf Englisch',
    pfad: '/einstellungen',
    backend: ENGLISCH,
    schritte: async (page) => {
      await nutzerKnopf(page, 'en').click();
      await page.getByRole('dialog', { name: 'Your account' }).waitFor();
    },
  },
  'sitzung-warnung-englisch': {
    beschreibung: 'Warnung vor dem Abmelden auf Englisch',
    pfad: '/einstellungen',
    backend: { ...ENGLISCH, sitzung: { rest: 122, maxRest: 36_000 } },
    schritte: async (page) => {
      const dialog = page.getByRole('alertdialog', { name: 'You are about to be signed out' });
      await dialog.waitFor({ timeout: 10_000 });
      await dialog.evaluate((e) => Promise.all(e.getAnimations().map((a) => a.finished)));
    },
  },
  'sitzung-abgelaufen-englisch': {
    beschreibung: 'Sitzung bei ungespeicherter Währung abgelaufen, auf Englisch',
    pfad: '/einstellungen/waehrung',
    backend: { ...ENGLISCH, sitzung: { rest: 6, maxRest: 36_000 } },
    schritte: async (page) => {
      await page.getByRole('combobox', { name: 'Currency' }).selectOption('CHF');
      const dialog = page.getByRole('alertdialog', { name: 'Your session has expired' });
      await dialog.waitFor({ timeout: 15_000 });
      await dialog.evaluate((e) => Promise.all(e.getAnimations().map((a) => a.finished)));
    },
  },
  'impressum-englisch': {
    beschreibung: 'Impressum auf Englisch',
    pfad: '/impressum',
    backend: {},
    ganzeSeite: true,
    schritte: englischWaehlen,
  },
  'datenschutz-englisch': {
    beschreibung: 'Datenschutzerklärung auf Englisch',
    pfad: '/datenschutz',
    backend: {},
    ganzeSeite: true,
    schritte: englischWaehlen,
  },
  'start-englisch': {
    beschreibung: 'Startseite mit Kacheln auf Englisch',
    pfad: '/start',
    backend: ENGLISCH,
    ganzeSeite: true,
  },
  'vertraege-englisch': {
    beschreibung: 'Vertragsliste auf Englisch',
    pfad: '/vertraege',
    backend: ENGLISCH,
    ganzeSeite: true,
  },
  'vertraege-menue-englisch': {
    beschreibung: 'Kontextmenü einer Zeile auf Englisch (nur Desktop; bis 900 px die Liste)',
    pfad: '/vertraege',
    backend: ENGLISCH,
    schritte: async (page) => {
      if ((page.viewportSize()?.width ?? 0) > 900) {
        await page.getByRole('button', { name: 'Actions for Kfz-Versicherung' }).click();
        await page.getByRole('menuitem', { name: 'Show details' }).waitFor();
      }
    },
  },
  'finanzen-englisch': {
    beschreibung: 'Finanzübersicht auf Englisch',
    pfad: '/finanzen',
    backend: { ...ENGLISCH, bankkonten: [...BEISPIEL_BANKKONTEN, ERSTES_BANKKONTO] },
  },
  'vertraege-leer-englisch': {
    beschreibung: 'Vertragsliste ohne Verträge auf Englisch',
    pfad: '/vertraege',
    backend: { ...ENGLISCH, vertraege: [] },
  },
  'vertrag-details-englisch': {
    beschreibung: 'Details eines Vertrags auf Englisch',
    pfad: '/vertraege/kfz',
    backend: ENGLISCH,
  },
  'vertrag-neu-englisch': {
    beschreibung: 'Formular „Neuer Vertrag“ auf Englisch',
    pfad: '/vertraege/neu',
    backend: ENGLISCH,
  },
  'vertrag-neu-fehler-englisch': {
    beschreibung: 'Formular „Neuer Vertrag“ auf Englisch leer abgesendet',
    pfad: '/vertraege/neu',
    backend: ENGLISCH,
    schritte: async (page) => {
      await page
        .getByRole('button', { name: /^(Save contract|Save)$/ })
        .filter({ visible: true })
        .first()
        .click();
      await page.getByText('Please check the highlighted fields.').waitFor();
    },
  },
  'buchung-erfassen-englisch': {
    beschreibung: '„Add transaction“ auf Englisch, erste Buchung mit dem Kontostand davor',
    pfad: '/finanzen/konten/ruecklagen',
    backend: {
      angemeldet: true,
      bankkonten: [ERSTES_BANKKONTO],
      konto: { sprache: 'en', format: 'en-GB' },
    },
    schritte: buchungErfassenOeffnen,
  },
  'konto-neu-fehler-englisch': {
    beschreibung: '„Konto anlegen“ auf Englisch leer abgesendet',
    pfad: '/finanzen/konten/neu',
    backend: ENGLISCH,
    schritte: async (page) => {
      await page
        .getByRole('button', { name: /^(Save account|Save)$/ })
        .filter({ visible: true })
        .first()
        .click();
      await page.getByText('Please check the highlighted fields.').waitFor();
    },
  },
  'vertrag-erhoehung-englisch': {
    beschreibung: 'Vertrag bearbeiten auf Englisch: Felder der regelmäßigen Erhöhung',
    pfad: '/vertraege/kfz/bearbeiten',
    backend: ENGLISCH,
    schritte: async (page) => {
      await page
        .getByRole('dialog')
        .getByRole('tab', { name: /^Price history/ })
        .click();
      await page.getByRole('switch', { name: 'Price goes up regularly' }).click();
      await page.getByLabel('Frequency', { exact: true }).waitFor();
    },
  },
  'vertrag-loeschen-frage-englisch': {
    beschreibung: 'Rückfrage „Vertrag löschen?“ auf Englisch',
    pfad: '/vertraege/kfz',
    backend: ENGLISCH,
    schritte: async (page) => {
      await page.getByRole('button', { name: 'Delete contract' }).click();
      const dialog = page.getByRole('dialog');
      await dialog.waitFor();
      await dialog.evaluate((e) => Promise.all(e.getAnimations().map((a) => a.finished)));
    },
  },
  'vertrag-wiederaufnehmen-englisch': {
    beschreibung: 'Dialog „Wieder aufnehmen“ auf Englisch',
    pfad: '/vertraege/alt/wiederaufnehmen',
    backend: ENGLISCH,
  },
} satisfies Record<string, Szenario>);

/** Die Tabs von Details und Formular; „Allgemein“ zeigen schon `vertrag-details`, `vertrag-neu` usw. */
const TABS = { kosten: 'Kosten', preise: 'Preisverlauf', laufzeit: 'Laufzeit' };

for (const [schluessel, tab] of Object.entries(TABS)) {
  const waehlen = async (page: Page) => {
    await page
      .getByRole('tablist', { name: 'Bereiche des Vertrags' })
      .getByRole('tab', { name: new RegExp(`^${tab}`) })
      .click();
  };
  SZENARIEN[`vertrag-details-${schluessel}`] = {
    beschreibung: `Details eines Vertrags, Tab ${tab}`,
    pfad: `/vertraege/kfz?tab=${schluessel}`,
  };
  SZENARIEN[`vertrag-neu-${schluessel}`] ??= {
    beschreibung: `Formular „Neuer Vertrag“, Tab ${tab}`,
    pfad: '/vertraege/neu',
    schritte: waehlen,
  };
  SZENARIEN[`vertrag-bearbeiten-${schluessel}`] = {
    beschreibung: `Vertrag im Sheet bearbeiten, Tab ${tab}`,
    pfad: '/vertraege/kfz/bearbeiten',
    schritte: waehlen,
  };
}

/** Dieselben Tabs auf Englisch. */
const TABS_ENGLISCH = { kosten: 'Costs', preise: 'Price history', laufzeit: 'Term' };

for (const [schluessel, tab] of Object.entries(TABS_ENGLISCH)) {
  const waehlen = async (page: Page) => {
    await page
      .getByRole('tablist', { name: /^(Edit contract|Contract) sections$/ })
      .getByRole('tab', { name: new RegExp(`^${tab}`) })
      .click();
  };
  SZENARIEN[`vertrag-details-${schluessel}-englisch`] = {
    beschreibung: `Details eines Vertrags auf Englisch, Tab ${tab}`,
    pfad: `/vertraege/kfz?tab=${schluessel}`,
    backend: ENGLISCH,
  };
  SZENARIEN[`vertrag-bearbeiten-${schluessel}-englisch`] = {
    beschreibung: `Vertrag im Sheet auf Englisch bearbeiten, Tab ${tab}`,
    pfad: '/vertraege/kfz/bearbeiten',
    backend: ENGLISCH,
    schritte: waehlen,
  };
}

SZENARIEN['vertrag-bearbeiten'] = {
  beschreibung: 'Vertrag im Sheet bearbeiten (bis 900 px Vollbild)',
  pfad: '/vertraege/kfz/bearbeiten',
};
