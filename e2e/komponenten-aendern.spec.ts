import { expect, Page, Route, test } from '@playwright/test';
import type { HaushaltAntwort } from '../src/app/core/api/api';
import { antwort, problem } from './antwort';
import { backendSimulieren, nutzerKnopf, toasts } from './backend-mock';

const HAUSHALT_URL = '/api/haushalt';
const KOMPONENTEN_URL = '/api/haushalt/komponenten';

const navigation = (page: Page) => page.getByRole('navigation', { name: 'Hauptmenü' });
const schalter = (page: Page, name: string) => page.getByRole('switch', { name, exact: true });
const zaehler = (page: Page) => page.getByRole('heading', { level: 2, name: /von 4 aktiv/ });

/** Von den Verträgen über das Kontomenü und den Abschnitt Haushalt zu den Komponenten. */
async function zuDenKomponenten(page: Page) {
  await page.goto('/vertraege');
  await nutzerKnopf(page).click();
  await page
    .getByRole('dialog', { name: 'Dein Konto' })
    .getByRole('link', { name: 'Einstellungen' })
    .click();
  await page
    .getByRole('region', { name: 'Haushalt' })
    .getByRole('link', { name: 'Komponenten' })
    .click();
  await expect(page).toHaveURL(/\/einstellungen\/komponenten$/);
}

/** „Einstellungen ›“ vor dem Titel in der Kopfzeile. */
const pfad = (page: Page) =>
  page.getByRole('banner').getByRole('link', { name: 'Einstellungen', exact: true });

/** Zählt die PUTs; mit {@code halten} wartet jede Antwort, bis der Test {@code freigeben()} ruft. */
async function puts(page: Page, { halten = false } = {}) {
  let anzahl = 0;
  const wartend: Route[] = [];
  await page.route(KOMPONENTEN_URL, (route) => {
    if (route.request().method() !== 'PUT') {
      return route.fallback();
    }
    anzahl++;
    return halten ? void wartend.push(route) : route.fallback();
  });
  return {
    anzahl: () => anzahl,
    freigeben: () => Promise.all(wartend.splice(0).map((route) => route.fallback())),
  };
}

test('Komponente ausschalten speichert sofort: Toast, Hauptmenü und Kachel folgen', async ({
  page,
}) => {
  await backendSimulieren(page, {
    angemeldet: true,
    komponenten: ['VERTRAGSUEBERSICHT', 'PORTFOLIO'],
  });
  await zuDenKomponenten(page);

  await expect(page).toHaveTitle('Komponenten – Haushaltsbuch');
  await expect(page.getByText('Jede Änderung gilt sofort.')).toBeVisible();
  await expect(zaehler(page)).toHaveText('2 von 4 aktiv');
  await expect(page.getByRole('button', { name: 'Speichern' })).toHaveCount(0);
  await expect(navigation(page).getByRole('link', { name: 'Verträge' })).toBeVisible();

  await schalter(page, 'Vertragsübersicht').uncheck();

  const toast = toasts(page).getByRole('status');
  await expect(toast).toContainText('Vertragsübersicht ausgeschaltet.');
  await expect(toast).toContainText('Deine Daten bleiben erhalten.');
  await expect(zaehler(page)).toHaveText('1 von 4 aktiv');
  await expect(navigation(page).getByRole('link', { name: 'Verträge' })).toHaveCount(0);
  await expect(navigation(page)).toContainText(/Verträge\s*Ausgeschaltet/);

  // Nichts ungespeichert: Zurück ohne Rückfrage.
  await pfad(page).click();
  await expect(page).toHaveURL(/\/einstellungen$/);
  await expect(page.getByRole('dialog', { name: 'Änderungen verwerfen?' })).toHaveCount(0);
  await page.goto('/start');
  await expect(page.getByRole('region', { name: 'Vertragsübersicht' })).toHaveCount(0);
});

test('Komponente einschalten: Toast, der Bereich steht im Hauptmenü', async ({ page }) => {
  await backendSimulieren(page, { angemeldet: true, komponenten: ['PORTFOLIO'] });
  await page.goto('/einstellungen/komponenten');
  await expect(navigation(page).getByRole('link', { name: 'Verträge' })).toHaveCount(0);

  await schalter(page, 'Vertragsübersicht').check();

  await expect(toasts(page).getByRole('status')).toContainText('Vertragsübersicht eingeschaltet.');
  await expect(navigation(page).getByRole('link', { name: 'Verträge' })).toBeVisible();
  // Nach dem Neuladen derselbe Stand: gespeichert.
  await page.reload();
  await expect(schalter(page, 'Vertragsübersicht')).toBeChecked();
});

test('die letzte eingeschaltete Komponente ist gesperrt und nennt den Grund', async ({ page }) => {
  await backendSimulieren(page, { angemeldet: true, komponenten: ['VERTRAGSUEBERSICHT'] });
  const zaehlung = await puts(page);
  await page.goto('/einstellungen/komponenten');

  const letzte = schalter(page, 'Vertragsübersicht');
  await expect(letzte).toBeDisabled();
  await expect(letzte).toHaveAccessibleDescription(
    'Laufende Verträge, Laufzeiten und Fristen Mindestens eine Komponente bleibt eingeschaltet.',
  );
  // Fokussierbar (aria-disabled), aber der Klick legt nichts um.
  await letzte.focus();
  await expect(letzte).toBeFocused();
  await letzte.click({ force: true });
  await page.keyboard.press('Space');
  await expect(letzte).toBeChecked();
  expect(zaehlung.anzahl()).toBe(0);

  await schalter(page, 'Portfolio').check();
  await expect(toasts(page)).toContainText('Portfolio eingeschaltet.');
  await expect(letzte).toBeEnabled();
  await expect(page.getByText('Mindestens eine Komponente bleibt eingeschaltet.')).toHaveCount(0);
});

test('während des Speicherns nehmen die Schalter nichts an', async ({ page }) => {
  await backendSimulieren(page, { angemeldet: true, komponenten: ['VERTRAGSUEBERSICHT'] });
  const zaehlung = await puts(page, { halten: true });
  await page.goto('/einstellungen/komponenten');

  await schalter(page, 'Portfolio').click();
  await expect(schalter(page, 'Portfolio')).toBeChecked();
  await expect(schalter(page, 'Finanzübersicht')).toBeDisabled();
  await schalter(page, 'Finanzübersicht').click({ force: true });
  await expect(schalter(page, 'Finanzübersicht')).not.toBeChecked();

  await zaehlung.freigeben();
  await expect(toasts(page)).toContainText('Portfolio eingeschaltet.');
  await expect(schalter(page, 'Finanzübersicht')).toBeEnabled();
  expect(zaehlung.anzahl()).toBe(1);
});

test('schlägt das Speichern fehl, springt der Schalter zurück und ein Fehler-Toast bleibt', async ({
  page,
}) => {
  await backendSimulieren(page, {
    angemeldet: true,
    komponenten: ['VERTRAGSUEBERSICHT', 'PORTFOLIO'],
  });
  await page.route(KOMPONENTEN_URL, (route) =>
    route.request().method() === 'PUT' ? route.fulfill({ status: 500 }) : route.fallback(),
  );
  await page.goto('/einstellungen/komponenten');

  await schalter(page, 'Portfolio').click();

  const fehler = toasts(page).getByRole('alert');
  await expect(fehler).toContainText('Portfolio konnte nicht ausgeschaltet werden.');
  await expect(fehler).toContainText(
    'Es ist ein unerwarteter Fehler aufgetreten. Bitte versuche es erneut.',
  );
  await expect(schalter(page, 'Portfolio')).toBeChecked();
  await expect(zaehler(page)).toHaveText('2 von 4 aktiv');
  await expect(navigation(page)).toContainText('Portfolio');
});

test('bei 409 lädt die Seite den aktuellen Stand und weist darauf hin', async ({ page }) => {
  await backendSimulieren(page, { angemeldet: true, komponenten: ['VERTRAGSUEBERSICHT'] });
  let geaendert = false;
  await page.route(KOMPONENTEN_URL, (route) => {
    geaendert = true;
    return problem(route, 409, 'KONFLIKT');
  });
  await page.route(HAUSHALT_URL, (route) =>
    geaendert
      ? antwort<HaushaltAntwort>(route, {
          waehrung: 'EUR',
          komponenten: ['FINANZUEBERSICHT'],
          version: 7,
        })
      : route.fallback(),
  );
  await page.goto('/einstellungen/komponenten');
  await schalter(page, 'Portfolio').click();

  await expect(page.getByRole('main').getByRole('status')).toContainText(
    'Dein Haushalt wurde inzwischen an anderer Stelle geändert',
  );
  await expect(schalter(page, 'Finanzübersicht')).toBeChecked();
  await expect(schalter(page, 'Portfolio')).not.toBeChecked();
  await expect(toasts(page)).not.toContainText('Portfolio');
});

test(
  'auf dem Handy: „Einstellungen“ im Kopf, Toast sichtbar, nichts zu breit',
  { tag: '@mobil' },
  async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await backendSimulieren(page, { angemeldet: true, komponenten: ['VERTRAGSUEBERSICHT'] });
    await zuDenKomponenten(page);
    await expect(
      page.getByRole('banner').getByRole('link', { name: 'Zurück zu Einstellungen' }),
    ).toHaveText('Einstellungen');
    await expect(page.getByText('Mindestens eine Komponente bleibt eingeschaltet.')).toBeVisible();

    await schalter(page, 'Portfolio').check();
    const toast = toasts(page).getByRole('status');
    await expect(toast).toContainText('Portfolio eingeschaltet.');
    await expect(toast).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  },
);
