import { Page } from '@playwright/test';
import type {
  Feldfehler,
  KategorieAenderung,
  KategorieAnfrage,
  KategorieAntwort,
  KategorienutzungAntwort,
  KategorieSchluessel,
} from '../src/app/core/api/api';
import { antwort, problem } from './antwort';

const UNBENUTZT: KategorienutzungAntwort = {
  buchungen: 0,
  vertraege: 0,
  regeln: 0,
  weitereNichtSichtbare: false,
};

/**
 * ID einer Kategorie der Simulation, lesbar über ihren Namen ({@code katId('lebensmittel')}), in der Form des
 * Backends (UUID): Die SPA schickt nur solche als {@code ?kategorie=}.
 */
export function katId(name: string): string {
  // FNV-1a über den Namen, zweimal mit anderem Startwert: 16 Hex-Ziffern, die übrigen fest.
  const hash = (start: number) => {
    let h = start;
    for (const zeichen of name) {
      h = Math.imul(h ^ zeichen.charCodeAt(0), 16777619) >>> 0;
    }
    return h.toString(16).padStart(8, '0');
  };
  const a = hash(2166136261);
  const b = hash(33554467);
  return `${a}-${b.slice(0, 4)}-4${b.slice(5, 8)}-8000-00000000${name.length.toString(16).padStart(4, '0')}`;
}

function standard(
  schluessel: KategorieSchluessel,
  angaben: Pick<KategorieAntwort, 'art' | 'fuerBuchungen' | 'fuerVertraege' | 'farbe'>,
  nutzung: Partial<KategorienutzungAntwort> = {},
): KategorieAntwort {
  return {
    id: katId(schluessel.toLowerCase()),
    version: 0,
    schluessel,
    name: null,
    ausgeblendet: false,
    ...angaben,
    nutzung: { ...UNBENUTZT, ...nutzung },
  };
}

function eigene(
  id: string,
  name: string,
  angaben: Pick<KategorieAntwort, 'art' | 'fuerBuchungen' | 'fuerVertraege' | 'farbe'> &
    Partial<Pick<KategorieAntwort, 'ausgeblendet'>>,
  nutzung: Partial<KategorieAntwort['nutzung']> = {},
): KategorieAntwort {
  return {
    id,
    version: 0,
    schluessel: null,
    name,
    ausgeblendet: false,
    ...angaben,
    nutzung: { ...UNBENUTZT, ...nutzung },
  };
}

const AUSGABE_BEIDES = { art: 'AUSGABE', fuerBuchungen: true, fuerVertraege: true } as const;
const AUSGABE_BUCHUNGEN = { art: 'AUSGABE', fuerBuchungen: true, fuerVertraege: false } as const;

/**
 * Der Katalog wie im Artboard „Kategorien“ (Canvas, EinstellungenKategorien): die Standardkategorien mit Anzahlen,
 * dazu „Haustiere“ (unbenutzt), „Kino“ (ausgeblendet) und „Erstattungen“ (Einnahme). Farben wie im Backend (KategorieSchluessel, seit Backend #427 wie im Canvas).
 */
export const BEISPIEL_KATEGORIEN: KategorieAntwort[] = [
  standard(
    'STREAMING_ABOS',
    { ...AUSGABE_BEIDES, farbe: 'VIOLETT' },
    { buchungen: 36, vertraege: 3, regeln: 2, weitereNichtSichtbare: true },
  ),
  standard(
    'SOFTWARE_APPS',
    { ...AUSGABE_BEIDES, farbe: 'BLAU' },
    { buchungen: 30, vertraege: 4, regeln: 1 },
  ),
  standard(
    'VERSICHERUNG',
    { ...AUSGABE_BEIDES, farbe: 'TUERKIS' },
    { buchungen: 14, vertraege: 5 },
  ),
  standard(
    'MOBILFUNK_INTERNET',
    { ...AUSGABE_BEIDES, farbe: 'PINK' },
    { buchungen: 24, vertraege: 2, regeln: 1 },
  ),
  standard(
    'MITGLIEDSCHAFTEN',
    { ...AUSGABE_BEIDES, farbe: 'ORANGE' },
    { buchungen: 24, vertraege: 2 },
  ),
  standard(
    'GEBUEHREN_BEITRAEGE',
    { ...AUSGABE_BEIDES, farbe: 'GELB' },
    { buchungen: 12, vertraege: 2 },
  ),
  standard('SONSTIGES', { ...AUSGABE_BEIDES, farbe: 'GRAU' }, { vertraege: 1 }),
  standard('LEBENSMITTEL', { ...AUSGABE_BUCHUNGEN, farbe: 'GRUEN' }, { buchungen: 212, regeln: 2 }),
  standard(
    'WOHNEN',
    { ...AUSGABE_BEIDES, farbe: 'BRAUN' },
    { buchungen: 48, vertraege: 3, regeln: 1 },
  ),
  standard(
    'MOBILITAET',
    { ...AUSGABE_BEIDES, farbe: 'INDIGO' },
    { buchungen: 41, vertraege: 1, regeln: 1 },
  ),
  standard('GESUNDHEIT', { ...AUSGABE_BEIDES, farbe: 'PINK' }, { buchungen: 18, vertraege: 1 }),
  standard('FREIZEIT', { ...AUSGABE_BEIDES, farbe: 'PFLAUME' }, { buchungen: 64 }),
  standard('KLEIDUNG', { ...AUSGABE_BUCHUNGEN, farbe: 'OLIV' }, { buchungen: 23 }),
  standard(
    'GEHALT',
    { art: 'EINNAHME', fuerBuchungen: true, fuerVertraege: false, farbe: 'GRUEN' },
    { buchungen: 36, regeln: 1 },
  ),
  standard(
    'UMBUCHUNG',
    { art: 'UMBUCHUNG', fuerBuchungen: true, fuerVertraege: false, farbe: 'GRAU' },
    { buchungen: 85, regeln: 1 },
  ),
  eigene(katId('haustiere'), 'Haustiere', { ...AUSGABE_BUCHUNGEN, farbe: 'GELB' }),
  eigene(
    katId('kino'),
    'Kino',
    { ...AUSGABE_BUCHUNGEN, farbe: 'VIOLETT', ausgeblendet: true },
    { buchungen: 9, regeln: 1 },
  ),
  eigene(
    katId('erstattungen'),
    'Erstattungen',
    { art: 'EINNAHME', fuerBuchungen: true, fuerVertraege: false, farbe: 'TUERKIS' },
    { buchungen: 7 },
  ),
];

/** Höchstens so viele Kategorien je Haushalt, wie im Backend. */
const HOECHSTENS = 100;

function vergeben(kategorien: readonly KategorieAntwort[], name: string | null, id?: string) {
  const gesucht = name?.trim().toLocaleLowerCase();
  return kategorien.some((k) => k.id !== id && k.name?.trim().toLocaleLowerCase() === gesucht);
}

/** Regeln über mehrere Felder und gegen den Katalog, wie beim Anlegen im Backend. */
function regelnPruefen(
  kategorien: readonly KategorieAntwort[],
  anfrage: KategorieAnfrage | KategorieAenderung,
  id?: string,
): Feldfehler[] {
  const fehler: Feldfehler[] = [];
  if (!anfrage.fuerBuchungen && !anfrage.fuerVertraege) {
    fehler.push({ feld: 'fuerBuchungen', code: 'MindestensEineVerwendung', parameter: {} });
  }
  if (anfrage.fuerVertraege && anfrage.art !== 'AUSGABE') {
    fehler.push({ feld: 'art', code: 'VertraegeNurBeiAusgabe', parameter: {} });
  }
  if (anfrage.name && vergeben(kategorien, anfrage.name, id)) {
    fehler.push({ feld: 'name', code: 'NameVergeben', parameter: {} });
  }
  return fehler;
}

function benutzt({ nutzung }: KategorieAntwort): boolean {
  return (
    nutzung.buchungen + nutzung.vertraege + nutzung.regeln > 0 || nutzung.weitereNichtSichtbare
  );
}

/**
 * Endpunkte unter /api/kategorien wie im Backend ({@code docs/api/kategorien.md}): Anlegen, Ändern und Löschen ändern
 * den Stand im Test; eine veraltete {@code version} gibt 409, ein benutztes Löschen ohne Ersatz 409
 * {@code WIRD_VERWENDET}. Mit Ersatz wandern die Anzahlen zur Ersatzkategorie.
 */
export async function kategorienSimulieren(
  page: Page,
  start: KategorieAntwort[],
  zugriff: () => 'ok' | 'abgemeldet' | 'nicht-gebucht',
): Promise<() => readonly KategorieAntwort[]> {
  let kategorien = structuredClone(start);
  let naechsteId = 1;

  await page.route(/\/api\/kategorien(\/[^?]*)?(\?.*)?$/, (route) => {
    const stand = zugriff();
    if (stand === 'abgemeldet') {
      return problem(route, 401, 'NICHT_ANGEMELDET', 'Authentication required.');
    }
    if (stand === 'nicht-gebucht') {
      return problem(route, 403, 'KEIN_ZUGRIFF', 'Access denied.');
    }
    const anfrage = route.request();
    const url = new URL(anfrage.url());
    const id = url.pathname.replace('/api/kategorien', '').replace('/', '');

    if (!id && anfrage.method() === 'GET') {
      return antwort<KategorieAntwort[]>(route, kategorien);
    }
    if (!id && anfrage.method() === 'POST') {
      const neu: KategorieAnfrage = anfrage.postDataJSON();
      const fehler = regelnPruefen(kategorien, neu);
      if (fehler.length) {
        return problem(route, 400, 'VALIDIERUNG', 'Validation failed.', fehler);
      }
      if (kategorien.length >= HOECHSTENS) {
        return problem(route, 409, 'ZU_VIELE_KATEGORIEN', 'Too many categories.');
      }
      const kategorie = eigene(katId(`neu-${naechsteId++}`), neu.name.trim(), neu);
      kategorien = [...kategorien, kategorie];
      return antwort<KategorieAntwort>(route, kategorie, {
        status: 201,
        headers: { Location: `${url.origin}/api/kategorien/${kategorie.id}` },
      });
    }

    const vorhanden = kategorien.find((k) => k.id === id);
    if (!vorhanden) {
      return problem(route, 404, 'NICHT_GEFUNDEN', `Category ${id} not found.`);
    }
    if (anfrage.method() === 'PUT') {
      const aenderung: KategorieAenderung = anfrage.postDataJSON();
      if (aenderung.version !== vorhanden.version) {
        return problem(route, 409, 'KONFLIKT', 'Category was changed in the meantime.');
      }
      const fehler = regelnPruefen(kategorien, aenderung, id);
      if (vorhanden.fuerVertraege && !aenderung.fuerVertraege && vorhanden.nutzung.vertraege) {
        fehler.push({ feld: 'fuerVertraege', code: 'VerwendungGebraucht', parameter: {} });
      }
      if (fehler.length) {
        return problem(route, 400, 'VALIDIERUNG', 'Validation failed.', fehler);
      }
      const geaendert: KategorieAntwort = {
        ...vorhanden,
        ...aenderung,
        schluessel: aenderung.schluessel ?? null,
        name: aenderung.name ?? null,
        version: vorhanden.version + 1,
      };
      kategorien = kategorien.map((k) => (k.id === id ? geaendert : k));
      return antwort<KategorieAntwort>(route, geaendert);
    }

    // DELETE
    if (Number(url.searchParams.get('version')) !== vorhanden.version) {
      return problem(route, 409, 'KONFLIKT', 'Category was changed in the meantime.');
    }
    const ersatzId = url.searchParams.get('ersatzId');
    const ersatz = ersatzId ? kategorien.find((k) => k.id === ersatzId) : undefined;
    if (ersatzId && (!ersatz || ersatz.ausgeblendet)) {
      return problem(route, 400, 'VALIDIERUNG', 'Replacement unknown.', [
        { feld: 'ersatzId', code: 'Unbekannt', parameter: {} },
      ]);
    }
    if (ersatz && (ersatz.id === id || ersatz.art !== vorhanden.art)) {
      return problem(route, 400, 'VALIDIERUNG', 'Replacement does not fit.', [
        { feld: 'ersatzId', code: 'ErsatzPasstNicht', parameter: {} },
      ]);
    }
    if (benutzt(vorhanden) && !ersatz) {
      return problem(route, 409, 'WIRD_VERWENDET', 'Category is in use.');
    }
    kategorien = kategorien
      .filter((k) => k.id !== id)
      .map((k) =>
        k.id === ersatz?.id
          ? {
              ...k,
              version: k.version + 1,
              nutzung: {
                buchungen: k.nutzung.buchungen + vorhanden.nutzung.buchungen,
                vertraege: k.nutzung.vertraege + vorhanden.nutzung.vertraege,
                regeln: k.nutzung.regeln + vorhanden.nutzung.regeln,
                weitereNichtSichtbare:
                  k.nutzung.weitereNichtSichtbare || vorhanden.nutzung.weitereNichtSichtbare,
              },
            }
          : k,
      );
    return route.fulfill({ status: 204 });
  });
  return () => kategorien;
}
