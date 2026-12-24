import { expect, test } from '@playwright/test';
import { backendSimulieren, BEISPIEL_VERTRAEGE, toasts } from './backend-mock';

const KFZ = 'Kfz-Versicherung';
const NICHT_ERREICHBAR = 'Der Server ist gerade nicht erreichbar.';

test('Backend fällt während der Arbeit aus: Toast nach Aktionen, Grund bei Ladefehlern', async ({
  page,
}) => {
  await backendSimulieren(page, { angemeldet: true, vertraege: BEISPIEL_VERTRAEGE });
  await page.goto('/vertraege');
  await expect(page.locator('app-vertrag-zeile').filter({ hasText: KFZ })).toBeVisible();

  // Erst antwortet nginx mit seiner Fehlerseite (Backend weg), dann gar nichts mehr.
  let ausfall: 'nginx' | 'keine-antwort' | null = 'nginx';
  await page.route('/api/**', (route) => {
    if (ausfall === 'nginx') {
      return route.fulfill({
        status: 502,
        contentType: 'text/html',
        body: '<html><body>502 Bad Gateway</body></html>',
      });
    }
    return ausfall ? route.abort() : route.fallback();
  });

  await page.getByRole('button', { name: `Aktionen für ${KFZ}` }).click();
  await page.getByRole('menuitem', { name: 'Löschen' }).click();
  await page.getByRole('button', { name: 'Ja, löschen' }).click();
  const fehler = toasts(page).getByRole('alert');
  await expect(fehler).toContainText('Der Vertrag konnte nicht gelöscht werden.');
  await expect(fehler).toContainText(`${NICHT_ERREICHBAR} Bitte versuche es später erneut.`);
  await expect(page.getByText('Bad Gateway')).toHaveCount(0);
  await expect(page.locator('app-vertrag-zeile').filter({ hasText: KFZ })).toBeVisible();

  ausfall = 'keine-antwort';
  await page
    .getByRole('navigation', { name: 'Hauptmenü' })
    .getByRole('link', { name: 'Übersicht', exact: true })
    .click();
  const kachel = page.locator('app-vertrag-kachel');
  await expect(kachel.getByRole('alert')).toHaveText(
    `Die Verträge konnten nicht geladen werden. ${NICHT_ERREICHBAR}`,
  );

  ausfall = null;
  await kachel.getByRole('button', { name: 'Erneut versuchen' }).click();
  await expect(kachel.getByRole('alert')).toHaveCount(0);
  await expect(kachel.getByRole('link', { name: 'Alle Verträge' })).toBeVisible();
});
