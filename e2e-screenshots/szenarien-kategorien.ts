import { Page } from '@playwright/test';
import { problem } from '../e2e/antwort';
import { BEISPIEL_KATEGORIEN } from '../e2e/kategorien-mock';
import type { Szenario } from './szenarien';

// Einstellungen › Kategorien (#413) wie das Artboard EinstellungenKategorien (#412): Liste je Art mit Filtern,
// Formular zum Anlegen und Bearbeiten, Rückfragen beim Ändern der Art, Ausblenden und Löschen mit Ersatz.

const SEITE = '/einstellungen/kategorien';

async function geladen(page: Page) {
  await page.getByRole('heading', { name: 'Ausgaben' }).waitFor();
}

/** Das Menü „…“ an einer Zeile; bis 900 px gibt es keins, dort geht es über das Formular. */
async function zeilenaktion(page: Page, kategorie: string, aktion: string) {
  const schmal = (page.viewportSize()?.width ?? 1280) <= 900;
  if (schmal) {
    await page.getByRole('button', { name: `${kategorie} bearbeiten` }).click();
    const dialog = page.getByRole('dialog');
    if (aktion === 'Löschen') {
      await dialog.getByRole('button', { name: 'Kategorie löschen' }).click();
      return;
    }
    // Aus- und Einblenden: der Schalter „In Auswahlen anzeigen“, gespeichert mit „Sichern“.
    await dialog.getByRole('switch', { name: 'In Auswahlen anzeigen' }).click();
    await dialog.getByRole('button', { name: 'Sichern' }).click();
    return;
  }
  await page.getByRole('button', { name: `Aktionen für ${kategorie}` }).click();
  await page.getByRole('menuitem', { name: aktion }).click();
}

async function formular(page: Page, kategorie: string) {
  await page.getByRole('button', { name: `${kategorie} bearbeiten` }).click();
  await page.getByRole('dialog').getByLabel('Name *').waitFor();
}

/** Nur die Verträge gebucht: Art und „Verwenden für“ fehlen im Formular. */
const NUR_VERTRAEGE: Szenario['backend'] = {
  angemeldet: true,
  komponenten: ['VERTRAGSUEBERSICHT'],
};

export const KATEGORIEN_SZENARIEN: Record<string, Szenario> = {
  kategorien: {
    beschreibung:
      'Einstellungen › Kategorien: je Art eine Karte, Filter „Alle“ (EinstellungenKategorien)',
    pfad: SEITE,
    ganzeSeite: true,
    schritte: geladen,
  },
  'kategorien-ausgeblendet': {
    beschreibung: 'Filter „Ausgeblendet“: nur „Kino“ mit Zeichen (KategorienAusgeblendet)',
    pfad: SEITE,
    schritte: async (page) => {
      await geladen(page);
      await page.getByRole('tab', { name: 'Ausgeblendet' }).click();
      await page.getByText('Kino', { exact: true }).waitFor();
    },
  },
  'kategorien-filter-leer': {
    beschreibung: 'Filter „Ausgeblendet“ ohne ausgeblendete Kategorien (KategorienFilterLeer)',
    pfad: SEITE,
    backend: {
      angemeldet: true,
      kategorien: BEISPIEL_KATEGORIEN.filter((k) => !k.ausgeblendet),
    },
    schritte: async (page) => {
      await geladen(page);
      await page.getByRole('tab', { name: 'Ausgeblendet' }).click();
      await page.getByText('Keine ausgeblendeten Kategorien').waitFor();
    },
  },
  'kategorien-leer': {
    beschreibung:
      'Katalog ohne Kategorien: Leerzustand mit „Erste Kategorie anlegen“ (KategorienLeer)',
    pfad: SEITE,
    backend: { angemeldet: true, kategorien: [] },
    schritte: async (page) => {
      await page.getByRole('button', { name: 'Erste Kategorie anlegen' }).waitFor();
    },
  },
  'kategorien-ladefehler': {
    beschreibung: 'Katalog lädt nicht: Fehlerbox mit „Erneut versuchen“',
    pfad: SEITE,
    schritte: async (page) => {
      await page.route(/\/api\/kategorien$/, (route) =>
        problem(route, 500, 'INTERNER_FEHLER', 'Internal error.'),
      );
      await page.reload();
      await page.getByRole('button', { name: 'Erneut versuchen' }).waitFor();
    },
  },
  'kategorien-nur-vertraege': {
    beschreibung: 'Nur Verträge gebucht: nur Ausgaben für Verträge, ohne Filter „Buchungen“',
    pfad: SEITE,
    backend: NUR_VERTRAEGE,
    schritte: geladen,
  },
  'kategorien-menue': {
    beschreibung: 'Menü „…“ an „Haustiere“: Bearbeiten, Ausblenden, Löschen (KategorienMenue)',
    pfad: SEITE,
    schritte: async (page) => {
      await geladen(page);
      // Bis 900 px ohne Menü: dort stehen die Aktionen im Formular.
      if ((page.viewportSize()?.width ?? 1280) <= 900) {
        return formular(page, 'Haustiere');
      }
      await page.getByRole('button', { name: 'Aktionen für Haustiere' }).click();
      await page.getByRole('menu').waitFor();
    },
  },
  'kategorie-neu': {
    beschreibung:
      'Neue Kategorie: Name leer, Ausgabe, für Buchungen, freie Farbe vorgeschlagen (KategorieNeu)',
    pfad: `${SEITE}/neu`,
    schritte: async (page) => {
      await page.getByRole('dialog').getByLabel('Name *').waitFor();
    },
  },
  'kategorie-neu-nur-vertraege': {
    beschreibung:
      'Neue Kategorie mit nur Verträgen: ohne Art und „Verwenden für“ (KategorieNeuVertraege)',
    pfad: `${SEITE}/neu`,
    backend: NUR_VERTRAEGE,
    schritte: async (page) => {
      await page.getByRole('dialog').getByLabel('Name *').waitFor();
    },
  },
  'kategorie-feldfehler': {
    beschreibung:
      'Neue Kategorie „Wohnen“: Name vergeben, keine Verwendung gewählt (KategorieFehler)',
    pfad: `${SEITE}/neu`,
    schritte: async (page) => {
      const dialog = page.getByRole('dialog');
      await dialog.getByLabel('Name *').fill('wohnen');
      await dialog.getByRole('switch', { name: 'Buchungen' }).uncheck();
      await page
        .getByRole('button', { name: /^(Kategorie anlegen|Sichern)$/ })
        .filter({ visible: true })
        .first()
        .click();
      await dialog
        .getByText('Diese Kategorie gibt es schon, vielleicht ist sie ausgeblendet.')
        .waitFor();
    },
  },
  'kategorie-bearbeiten': {
    beschreibung:
      'Streaming & Abos bearbeiten: Standardname, beide Verwendungen gesperrt, Nutzung oben (KategorieBearbeiten)',
    pfad: SEITE,
    ausnahmen: [
      {
        // axe kennt den Top-Layer nicht: Die feste Tab-Leiste (nav.seitennavigation) liegt bis 900 px unter dem
        // modalen Vollbild und gilt für axe als Überdeckung der Knöpfe am unteren Rand. Zu sehen und zu tippen sind sie
        // ganz; die Seite darunter ist inert.
        selektor: '.extra .knopf',
        begruendung: 'Tab-Leiste unter dem modalen Dialog, für axe fälschlich darüber',
      },
    ],
    schritte: async (page) => {
      await formular(page, 'Streaming & Abos');
      // Bis 900 px bis zu „In Auswahlen anzeigen“ und Löschen unter dem Formular gescrollt, wie im Artboard.
      await page
        .getByRole('dialog')
        .getByRole('button', { name: 'Kategorie löschen' })
        .scrollIntoViewIfNeeded();
    },
  },
  'kategorie-bearbeiten-ausgeblendet': {
    beschreibung:
      'Kino bearbeiten: ausgeblendet, „In Auswahlen anzeigen“ aus (KategorieAusgeblendetBearbeiten)',
    pfad: SEITE,
    schritte: async (page) => {
      await geladen(page);
      await page.getByRole('tab', { name: 'Ausgeblendet' }).click();
      await formular(page, 'Kino');
    },
  },
  'kategorie-art-aendern': {
    beschreibung:
      'Art von Kleidung auf Einnahme: Rückfrage mit der Zahl der Buchungen (KategorieArtAendern)',
    pfad: SEITE,
    schritte: async (page) => {
      await formular(page, 'Kleidung');
      await page.getByRole('dialog').getByLabel('Art *').selectOption({ label: 'Einnahme' });
      await page
        .getByRole('button', { name: /^(Speichern|Sichern)$/ })
        .filter({ visible: true })
        .first()
        .click();
      await page.getByRole('dialog', { name: 'Art ändern?' }).waitFor();
    },
  },
  'kategorie-ausblenden': {
    beschreibung:
      'Lebensmittel ausblenden: Regeln ordnen ihr weiter zu, Rückfrage (KategorieAusblenden)',
    pfad: SEITE,
    schritte: async (page) => {
      await geladen(page);
      await zeilenaktion(page, 'Lebensmittel', 'Ausblenden');
      await page.getByRole('dialog', { name: '„Lebensmittel“ ausblenden?' }).waitFor();
    },
  },
  'kategorie-loeschen': {
    beschreibung: 'Haustiere löschen: unbenutzt, einfache Rückfrage (KategorieLoeschen)',
    pfad: SEITE,
    schritte: async (page) => {
      await geladen(page);
      await zeilenaktion(page, 'Haustiere', 'Löschen');
      await page.getByRole('dialog', { name: '„Haustiere“ löschen?' }).waitFor();
    },
  },
  'kategorie-ersetzen': {
    beschreibung:
      'Streaming & Abos löschen: benutzt, Ersatz wählen, Hinweis auf nicht sichtbare Konten (KategorieErsetzen)',
    pfad: SEITE,
    schritte: async (page) => {
      await geladen(page);
      await zeilenaktion(page, 'Streaming & Abos', 'Löschen');
      await page
        .getByRole('dialog', { name: /löschen/ })
        .getByLabel('Ersatzkategorie')
        .waitFor();
    },
  },
  'kategorie-geloescht': {
    beschreibung: 'Kleidung gelöscht und ersetzt: Toast mit dem Ersatz',
    pfad: SEITE,
    schritte: async (page) => {
      await geladen(page);
      await zeilenaktion(page, 'Kleidung', 'Löschen');
      const dialog = page.getByRole('dialog', { name: /löschen/ });
      await dialog.getByLabel('Ersatzkategorie').selectOption({ label: 'Haustiere' });
      await dialog.getByRole('button', { name: 'Löschen und ersetzen' }).click();
      await page.getByRole('status').filter({ hasText: 'gelöscht' }).waitFor();
    },
  },

  // Kategorie im Vertrag (#414): Auswahl mit „Neue Kategorie anlegen …“, darunter Name und Farbe.
  'vertrag-kategorie-neu': {
    beschreibung:
      '„Neuer Vertrag“: „Neue Kategorie anlegen …“ offen, Name und Farbe (Kategorieauswahl, stelle vertrag)',
    pfad: '/vertraege/neu',
    schritte: async (page) => {
      await page.getByLabel('Anbieter *').fill('Tierarztpraxis');
      await page.getByLabel('Kategorie *').selectOption({ label: 'Neue Kategorie anlegen …' });
      await page
        .getByRole('group', { name: 'Neue Kategorie' })
        .getByLabel('Name *')
        .fill('Tierarzt');
    },
  },
  'vertrag-kategorie-neu-fehler': {
    beschreibung: '„Neue Kategorie anlegen …“: Name schon vergeben',
    pfad: '/vertraege/neu',
    schritte: async (page) => {
      await page.getByLabel('Kategorie *').selectOption({ label: 'Neue Kategorie anlegen …' });
      const name = page.getByRole('group', { name: 'Neue Kategorie' }).getByLabel('Name *');
      await name.fill('Haustiere');
      await name.press('Enter');
      await page.getByText('Diese Kategorie gibt es schon').waitFor();
    },
  },
  'vertrag-kategorie-angelegt': {
    beschreibung: '„Tierarzt“ angelegt: gewählt, Toast, die übrigen Eingaben bleiben',
    pfad: '/vertraege/neu',
    schritte: async (page) => {
      await page.getByLabel('Anbieter *').fill('Tierarztpraxis');
      await page.getByLabel('Kategorie *').selectOption({ label: 'Neue Kategorie anlegen …' });
      const name = page.getByRole('group', { name: 'Neue Kategorie' }).getByLabel('Name *');
      await name.fill('Tierarzt');
      await name.press('Enter');
      await page.getByRole('status').filter({ hasText: 'angelegt' }).waitFor();
    },
  },
  'vertrag-bearbeiten-kategorie-neu': {
    beschreibung: 'Bearbeiten-Sheet: „Neue Kategorie anlegen …“ offen',
    pfad: '/vertraege/kfz/bearbeiten',
    schritte: async (page) => {
      await page.getByLabel('Kategorie *').selectOption({ label: 'Neue Kategorie anlegen …' });
      await page.getByRole('group', { name: 'Neue Kategorie' }).waitFor();
    },
  },
};
