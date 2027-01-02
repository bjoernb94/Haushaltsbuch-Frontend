import { Page } from '@playwright/test';
import { BEISPIEL_BANKKONTEN } from '../e2e/backend-mock';
import { buchung, BUCHUNGEN_HAUSHALT } from '../e2e/buchungen-mock';
import type { SimuliertesKonto } from '../e2e/finanzen-mock';
import { katId } from '../e2e/kategorien-mock';
import type { Szenario } from './szenarien';

// Filter nach Kategorie und Mehrfachauswahl auf der Kontoseite (#417), wie die Artboards KontoFilterKategorie,
// KontoOhneKategorie, KontoAllesZugeordnet, KontoAuswahl, KontoAuswahlMenue und KontoVieleTreffer.

const HAUSHALT = '/finanzen/konten/haushalt';
const OHNE = `${HAUSHALT}?kategorie=OHNE`;

/** „Auswählen“ und die ersten beiden Buchungen. */
async function auswaehlen(page: Page) {
  await page.getByRole('button', { name: 'Auswählen', exact: true }).click();
  const kaestchen = page.getByRole('region', { name: 'Buchungen' }).getByRole('checkbox');
  await kaestchen.nth(0).check();
  await kaestchen.nth(1).check();
  await page.getByRole('status').filter({ hasText: '2 ausgewählt' }).waitFor();
}

/** Das Haushaltskonto, alle Buchungen mit Kategorie: im Filter „Ohne Kategorie“ ist alles zugeordnet. */
function haushaltZugeordnet(): SimuliertesKonto[] {
  const wohnen = { id: katId('wohnen'), schluessel: 'WOHNEN', name: null, farbe: 'BRAUN' } as const;
  return BEISPIEL_BANKKONTEN.map((konto) =>
    konto.id === 'haushalt'
      ? {
          ...konto,
          buchungen: BUCHUNGEN_HAUSHALT.map((b) =>
            b.id && !b.kategorie ? { ...b, kategorie: wohnen, kategorieHerkunft: 'VON_HAND' } : b,
          ),
        }
      : konto,
  );
}

/** Das Haushaltskonto mit 250 offenen Einkäufen: „Alle zuordnen“ zeigt die neuesten 200. */
function haushaltMitVielenOffenen(): SimuliertesKonto[] {
  const einkaeufe = Array.from({ length: 250 }, (_, i) => {
    const tag = new Date(Date.UTC(2026, 9, 31 - i)).toISOString().slice(0, 10);
    return buchung('Kiosk', tag, `-${3 + (i % 9)}.50`, { kategorie: null });
  });
  return BEISPIEL_BANKKONTEN.map((konto) =>
    konto.id === 'haushalt'
      ? { ...konto, buchungen: [...BUCHUNGEN_HAUSHALT, ...einkaeufe] }
      : konto,
  );
}

export const KATEGORIE_FILTER_SZENARIEN: Record<string, Szenario> = {
  'konto-filter-kategorie': {
    beschreibung:
      'Kontoseite gefiltert nach „Wohnen“: der Monat bleibt, nur die Buchungen der Kategorie (KontoFilterKategorie)',
    pfad: `${HAUSHALT}?kategorie=${katId('wohnen')}`,
  },
  'konto-filter-kategorie-leer': {
    beschreibung:
      'Filter „Freizeit“ im Oktober 2026: „Keine Buchungen in „Freizeit“ in diesem Monat“',
    pfad: `${HAUSHALT}?monat=2026-10&kategorie=${katId('freizeit')}`,
  },
  'konto-ohne-kategorie': {
    beschreibung:
      'Filter „Ohne Kategorie“: die offenen des Monats und „Im ganzen Konto sind es …“ mit „Alle zuordnen“ (KontoOhneKategorie)',
    pfad: OHNE,
  },
  'konto-alles-zugeordnet': {
    beschreibung:
      'Filter „Ohne Kategorie“, im ganzen Konto ist nichts mehr offen (KontoAllesZugeordnet)',
    pfad: OHNE,
    backend: { angemeldet: true, bankkonten: haushaltZugeordnet() },
  },
  'konto-auswahl': {
    beschreibung:
      'Mehrfachauswahl im Filter „Ohne Kategorie“, zwei gewählt, die Auswahlleiste (KontoAuswahl)',
    pfad: OHNE,
    schritte: auswaehlen,
  },
  'konto-auswahl-menue': {
    beschreibung:
      'Mehrfachauswahl mit offenem Kategoriemenü: ab 901 px ein Popover, bis 900 px ein Blatt (KontoAuswahlMenue)',
    pfad: OHNE,
    schritte: async (page) => {
      await auswaehlen(page);
      await page.getByRole('button', { name: /^(Kategorie zuordnen|Zuordnen)$/ }).click();
      await page.getByRole('menu').waitFor();
    },
  },
  'konto-auswahl-neue-kategorie': {
    beschreibung: '„Neue Kategorie anlegen …“ aus dem Kategoriemenü: Dialog mit Name und Farbe',
    pfad: OHNE,
    schritte: async (page) => {
      await auswaehlen(page);
      await page.getByRole('button', { name: /^(Kategorie zuordnen|Zuordnen)$/ }).click();
      await page.getByRole('menuitem', { name: 'Neue Kategorie anlegen …' }).click();
      await page.getByRole('dialog', { name: 'Neue Kategorie' }).waitFor();
    },
  },
  'konto-auswahl-zugeordnet': {
    beschreibung:
      'Nach „Alle zuordnen“ zwei zugeordnet: Toast mit „Rückgängig“ (ab 901 px unten rechts), die Auswahl läuft weiter',
    pfad: OHNE,
    schritte: async (page) => {
      await page.getByRole('button', { name: 'Alle zuordnen' }).click();
      await page.getByRole('heading', { name: 'November 2026' }).waitFor();
      const kaestchen = page.getByRole('region', { name: 'Buchungen' }).getByRole('checkbox');
      await kaestchen.nth(0).check();
      await kaestchen.nth(1).check();
      await page.getByRole('button', { name: /^(Kategorie zuordnen|Zuordnen)$/ }).click();
      await page.getByRole('menuitem', { name: 'Lebensmittel' }).click();
      await page.getByText('2 Buchungen zugeordnet: Lebensmittel').waitFor();
    },
  },
  'konto-alle-zuordnen': {
    beschreibung: 'Nach „Alle zuordnen“: die offenen aller Monate in der Mehrfachauswahl',
    pfad: OHNE,
    schritte: async (page) => {
      await page.getByRole('button', { name: 'Alle zuordnen' }).click();
      await page.getByRole('heading', { name: 'November 2026' }).waitFor();
    },
  },
  'konto-alle-zuordnen-viele': {
    beschreibung:
      '„Alle zuordnen“ mit mehr als 200 offenen: Hinweis unter der Liste (KontoVieleTreffer)',
    pfad: OHNE,
    backend: { angemeldet: true, bankkonten: haushaltMitVielenOffenen() },
    ganzeSeite: true,
    schritte: async (page) => {
      await page.getByRole('button', { name: 'Alle zuordnen' }).click();
      await page.getByText('Mehr als 200 Buchungen ohne Kategorie.', { exact: false }).waitFor();
    },
  },
};
