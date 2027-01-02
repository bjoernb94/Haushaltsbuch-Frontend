import { Page, Route } from '@playwright/test';
import type {
  BankAntwort,
  BankkontoAenderung,
  BankkontoAnfrage,
  BankkontoAntwort,
  BankkontoDetailsAntwort,
  BankMitBankkontenAntwort,
  BuchungslisteAntwort,
  Feldfehler,
  FinanzuebersichtAntwort,
  MonatsbuchungAntwort,
} from '../src/app/core/api/api';
import { antwort, problem } from './antwort';
import { finanzuebersicht, umgerechnet, zwischensumme } from './finanzuebersicht-mock';
import { HAUSHALT_WAEHRUNG, Umrechnung } from './vertraege-mock';
import { importeSimulieren, KontoMitImport } from './import-mock';
import {
  buchungAendern,
  buchungErfassen,
  buchungLoeschen,
  ersterBuchungstag,
  Katalog,
  kontostandKorrigieren,
  loeschvorschau,
} from './buchung-aendern-mock';
import {
  BUCHUNGEN_GIRO,
  BUCHUNGEN_HAUSHALT,
  BUCHUNGEN_REISE,
  BUCHUNGEN_RUECKLAGEN,
  BUCHUNGEN_URLAUB,
  buchungsliste,
} from './buchungen-mock';
import { zuordnungSimulieren } from './zuordnen-mock';

const ING: BankAntwort = { schluessel: 'ING', name: 'ING', lesbareFormate: [] };
/** Die einzige lesbare Bank der Simulation, wie im Canvas (CSV und PDF). */
const DEUTSCHE_BANK: BankAntwort = {
  schluessel: 'DEUTSCHE_BANK',
  name: 'Deutsche Bank',
  lesbareFormate: ['CSV', 'PDF'],
};
const FNZ: BankAntwort = { schluessel: 'FNZ', name: 'FNZ Bank', lesbareFormate: [] };

const KONTO = {
  version: 0,
  waehrung: 'EUR',
  zinssatz: null,
  inhaberId: '0b7e5e8c-2a4f-4f39-9a51-6f0d2c7c1e2a',
  inhaberVorname: null,
  sichtbarFuerHaushalt: false,
  bearbeitbar: true,
  buchungenVonHand: 0,
  offenerImport: null,
  kontostandUmgerechnet: null,
  tageOhneNeuenAuszug: null,
} as const;

/**
 * Ein Konto der Simulation: wie in der Liste, dazu was nur der Abruf eines Kontos liefert, und seine Buchungen (neueste
 * zuerst, mit Anfangsbestand). Ohne Angabe ist nichts gesperrt und es gibt keine Buchungen, wie im Backend vor
 * Buchungen und Importen.
 */
export type SimuliertesKonto = BankkontoAntwort &
  Partial<
    Pick<
      BankkontoDetailsAntwort,
      | 'waehrungAenderbar'
      | 'ibanAenderbar'
      | 'anzahlBuchungen'
      | 'abgedeckteZeitraeume'
      | 'buchungsstand'
      | 'eingegebenerKontostand'
      | 'kontostandLautAuszug'
    >
  > &
  KontoMitImport & {
    buchungen?: MonatsbuchungAntwort[];
  };

/** Wie das Backend: Die Liste hat die Angaben des Abrufs nicht; umgerechnet in die Währung des Haushalts (FÜ-6). */
function alsListe(konto: SimuliertesKonto, ziel: Umrechnung): BankkontoAntwort {
  const liste = { ...konto, kontostandUmgerechnet: umgerechnet(konto, ziel) };
  delete liste.waehrungAenderbar;
  delete liste.ibanAenderbar;
  delete liste.anzahlBuchungen;
  delete liste.abgedeckteZeitraeume;
  delete liste.buchungsstand;
  delete liste.eingegebenerKontostand;
  delete liste.kontostandLautAuszug;
  delete liste.buchungen;
  delete liste.importDateien;
  delete liste.importVorschau;
  delete liste.importVeraltet;
  delete liste.uebernommeneImporte;
  return liste;
}

/** Summen der Buchungen von Hand bis zum Stand und danach; ohne Kontostand laut Auszug oder ohne solche {@code null}. */
function abweichungVomAuszug(
  konto: SimuliertesKonto,
): BankkontoDetailsAntwort['abweichungVomAuszug'] {
  const stand = konto.kontostandLautAuszug?.datum;
  const vonHand = (konto.buchungen ?? []).filter((b) => b.herkunft === 'VON_HAND');
  if (!stand || !vonHand.length) {
    return null;
  }
  const summe = (liste: MonatsbuchungAntwort[]) =>
    liste.length ? liste.reduce((s, b) => s + Number(b.betragMitVorzeichen), 0).toFixed(2) : null;
  return {
    nichtImAuszug: summe(vonHand.filter((b) => b.datum <= stand)),
    vonHandNachStand: summe(vonHand.filter((b) => b.datum > stand)),
  };
}

function alsDetails(konto: SimuliertesKonto, ziel: Umrechnung): BankkontoDetailsAntwort {
  const gespeichert = (konto.buchungen ?? []).filter((b) => b.richtung !== null);
  return {
    ...alsListe(konto, ziel),
    waehrungAenderbar: konto.waehrungAenderbar ?? true,
    ibanAenderbar: konto.ibanAenderbar ?? true,
    anzahlBuchungen: konto.anzahlBuchungen ?? gespeichert.length,
    abgedeckteZeitraeume: konto.abgedeckteZeitraeume ?? [],
    buchungsstand: konto.buchungsstand ?? 0,
    eingegebenerKontostand: konto.eingegebenerKontostand ?? null,
    // Laut Auszug je Konto angegeben, die Abweichung daraus wie im Backend (KS-9).
    kontostandLautAuszug: konto.kontostandLautAuszug ?? null,
    abweichungVomAuszug: abweichungVomAuszug(konto),
    ersterBuchungstag: ersterBuchungstag(konto),
  };
}

/** Die Konten wie im Canvas „Finanzübersicht“ (Fassung „Allein im Haushalt“). */
export const BEISPIEL_BANKKONTEN: SimuliertesKonto[] = [
  {
    ...KONTO,
    id: 'giro',
    bank: DEUTSCHE_BANK,
    name: 'Mein Girokonto',
    kontotyp: 'GIROKONTO',
    iban: 'DE89370400440532013000',
    kontostand: { wert: '-124.8', waehrung: 'EUR' },
    stand: '2026-12-18',
    buchungenVonHand: 1,
  },
  {
    ...KONTO,
    id: 'notgroschen',
    bank: FNZ,
    name: 'Notgroschen',
    kontotyp: 'TAGESGELD',
    iban: 'DE02120300000000202051',
    zinssatz: '2.25',
    kontostand: { wert: '9250', waehrung: 'EUR' },
    stand: '2026-09-17',
    abgedeckteZeitraeume: [{ von: '2026-06-01', bis: '2026-09-17' }],
    // Wie im Canvas: Tagesgeld nach mehr als 100 Tagen ohne neuen Auszug (FÜ-7).
    tageOhneNeuenAuszug: 104,
  },
  {
    ...KONTO,
    id: 'haushalt',
    bank: ING,
    name: 'Haushaltskonto',
    kontotyp: 'GIROKONTO',
    iban: 'DE41500105170123456789',
    kontostand: { wert: '2480.5', waehrung: 'EUR' },
    stand: '2026-12-20',
    abgedeckteZeitraeume: [{ von: '2026-10-01', bis: '2026-12-20' }],
    // „Weihnachtsbaum“ steht noch in keinem Auszug (Artboard „KontoImportiert“).
    kontostandLautAuszug: { datum: '2026-12-20', betrag: '2520.40' },
    buchungen: BUCHUNGEN_HAUSHALT,
  },
  {
    ...KONTO,
    id: 'urlaub',
    bank: ING,
    name: 'Urlaubskasse',
    kontotyp: 'SPARKONTO',
    iban: 'DE12500105170648489890',
    kontostand: { wert: '750', waehrung: 'EUR' },
    stand: '2026-12-20',
    abgedeckteZeitraeume: [
      { von: '2026-10-01', bis: '2026-10-31' },
      { von: '2026-12-01', bis: '2026-12-20' },
    ],
    kontostandLautAuszug: { datum: '2026-12-20', betrag: '750.00' },
    buchungen: BUCHUNGEN_URLAUB,
  },
];

/** Mein Girokonto mit einer Buchung von Hand nach dem letzten Auszug (Artboard „KontoHand“). */
export const GIRO_MIT_HAND: SimuliertesKonto = {
  ...BEISPIEL_BANKKONTEN[0],
  sichtbarFuerHaushalt: false,
  abgedeckteZeitraeume: [{ von: '2026-12-01', bis: '2026-12-18' }],
  kontostandLautAuszug: { datum: '2026-12-18', betrag: '-82.80' },
  buchungen: BUCHUNGEN_GIRO,
};

/** Ein neues Konto ohne Buchungen: „–“ und „Noch keine Buchungen“. */
export const ERSTES_BANKKONTO: BankkontoAntwort = {
  ...KONTO,
  id: 'ruecklagen',
  bank: DEUTSCHE_BANK,
  name: 'Rücklagen',
  kontotyp: 'TAGESGELD',
  iban: 'DE75512108001245126199',
  kontostand: null,
  stand: null,
};

/** Tagesgeld mit Zinssatz, nur Buchungen von Hand und dem Anfangsbestand daraus (Artboard „KontoRuecklagen“). */
export const RUECKLAGEN_MIT_BUCHUNGEN: SimuliertesKonto = {
  ...ERSTES_BANKKONTO,
  zinssatz: '2.25',
  kontostand: { wert: '1528.62', waehrung: 'EUR' },
  stand: null,
  buchungenVonHand: 6,
  eingegebenerKontostand: { datum: '2026-11-30', betrag: '1000.00' },
  buchungen: BUCHUNGEN_RUECKLAGEN,
};

/** Für den Haushalt sichtbares Konto von Erika: nur ansehen (HR-3, Artboard „KontoFremd“). */
export const REISEKONTO_VON_ERIKA: SimuliertesKonto = {
  ...KONTO,
  id: 'reise',
  bank: DEUTSCHE_BANK,
  name: 'Reisekonto',
  kontotyp: 'GIROKONTO',
  waehrung: 'CHF',
  iban: 'DE44500105175407324931',
  inhaberId: '7c1d9a52-3e0b-4a7e-9f0e-2b6d8c4a1f33',
  inhaberVorname: 'Erika',
  sichtbarFuerHaushalt: true,
  bearbeitbar: false,
  kontostand: { wert: '1250', waehrung: 'CHF' },
  stand: '2026-12-15',
  buchungen: BUCHUNGEN_REISE,
};

/** Wie das Backend: Banken alphabetisch, darin die Konten nach Name, ab zwei mit Buchungen mit Zwischensumme. */
function nachBank(konten: SimuliertesKonto[], ziel: Umrechnung): BankMitBankkontenAntwort[] {
  const banken = new Map<string, BankMitBankkontenAntwort>();
  for (const konto of [...konten].sort((a, b) => a.name.localeCompare(b.name, 'de'))) {
    const bank = banken.get(konto.bank.name) ?? {
      bank: konto.bank,
      bankkonten: [],
      zwischensumme: null,
    };
    bank.bankkonten.push(alsListe(konto, ziel));
    banken.set(konto.bank.name, bank);
  }
  return [...banken.values()]
    .map((bank) => ({ ...bank, zwischensumme: zwischensumme(bank.bankkonten, ziel) }))
    .sort((a, b) => a.bank.name.localeCompare(b.bank.name, 'de', { sensitivity: 'base' }));
}

/** Bekannte Banken wie im Bankkatalog des Backends, in dessen Reihenfolge. */
const BEKANNTE_BANKEN = [ING, DEUTSCHE_BANK, FNZ];

/** Bankleitzahl der ING; nur sie prüft die Simulation (im Backend alle bekannten Banken, KA-12). */
const BLZ_ING = '50010517';

/** Wie das Backend: erst die bekannten Banken, dann die anderen aus den Konten, alphabetisch. */
function bankenAuswahl(konten: BankkontoAntwort[]): BankAntwort[] {
  const andere = [
    ...new Set(konten.filter((k) => k.bank.schluessel === null).map((k) => k.bank.name)),
  ].sort((a, b) => a.localeCompare(b, 'de'));
  return [
    ...BEKANNTE_BANKEN,
    ...andere.map((name) => ({ schluessel: null, name, lesbareFormate: [] })),
  ];
}

/**
 * Regeln des Backends beim Anlegen, die die SPA nicht kennt (docs/api/finanzen.md im Backend): bekannte Bank als
 * „Andere Bank“, vergebene IBAN (KA-10), IBAN der ING bei einer anderen Bank und umgekehrt (KA-12).
 */
function kontoregeln(
  anfrage: BankkontoAnfrage,
  bank: BankAntwort,
  konten: BankkontoAntwort[],
): Feldfehler[] {
  const iban = anfrage.iban.replace(/\s+/g, '').toUpperCase();
  const bekannt = BEKANNTE_BANKEN.find(
    (b) => b.name.toLowerCase() === anfrage.bankName?.toLowerCase().trim(),
  );
  if (anfrage.bankName && bekannt) {
    return [{ feld: 'bankName', code: 'BankInAuswahl', parameter: { bank: bekannt.name } }];
  }
  if (konten.some((k) => k.iban === iban)) {
    return [{ feld: 'iban', code: 'IbanVergeben', parameter: {} }];
  }
  const vonIng = iban.startsWith('DE') && iban.slice(4, 12) === BLZ_ING;
  if (vonIng && bank.schluessel !== 'ING') {
    return [{ feld: 'iban', code: 'IbanAndererBank', parameter: { bank: ING.name } }];
  }
  if (!vonIng && bank.schluessel === 'ING' && iban.startsWith('DE')) {
    return [{ feld: 'iban', code: 'IbanNichtVonBank', parameter: { bank: ING.name } }];
  }
  return [];
}

/** Die Bank einer Anfrage: aus dem Katalog, eine schon verwendete andere oder eine neue andere. */
function bankAus(anfrage: BankkontoAnfrage, konten: BankkontoAntwort[]): BankAntwort {
  return (
    BEKANNTE_BANKEN.find((b) => b.schluessel === anfrage.bankSchluessel) ??
    bankenAuswahl(konten).find((b) => b.name.toLowerCase() === anfrage.bankName?.toLowerCase()) ?? {
      schluessel: null,
      name: anfrage.bankName ?? '',
      lesbareFormate: [],
    }
  );
}

const ibanBereinigt = (iban: string) => iban.replace(/\s+/g, '').toUpperCase();
const zinssatzBereinigt = (zinssatz: string | null | undefined) =>
  zinssatz ? Number(zinssatz).toFixed(2) : null;

/** Gesperrte Angaben beim Ändern (KB-4, KB-8): {@code NichtAenderbar}, die übrigen Prüfungen der IBAN entfallen. */
function nichtAenderbar(anfrage: BankkontoAenderung, konto: SimuliertesKonto): Feldfehler[] {
  const fehler: Feldfehler[] = [];
  if (konto.waehrungAenderbar === false && anfrage.waehrung !== konto.waehrung) {
    fehler.push({ feld: 'waehrung', code: 'NichtAenderbar', parameter: {} });
  }
  if (konto.ibanAenderbar === false && ibanBereinigt(anfrage.iban) !== konto.iban) {
    fehler.push({ feld: 'iban', code: 'NichtAenderbar', parameter: {} });
  }
  return fehler;
}

/**
 * Simuliert {@code GET /api/finanzen/bankkonten}, {@code GET /api/finanzen/uebersicht} (Kennzahlen in der Währung
 * des Haushalts, {@code umrechnung}), {@code GET /api/finanzen/banken}, {@code POST},
 * {@code GET}, {@code PUT} und {@code DELETE /api/finanzen/bankkonten/{id}} sowie
 * {@code GET} und {@code POST /api/finanzen/bankkonten/{id}/buchungen}, {@code PUT} und {@code DELETE …/buchungen/{buchungId}}
 * sowie ihre {@code loeschvorschau} (docs/api/finanzen.md im Backend, Simulation in buchung-aendern-mock.ts), das
 * gemeinsame Zuordnen und Zurücknehmen ({@link zuordnungSimulieren}) und den
 * Kontoimport ({@link importeSimulieren}).
 * Änderungen bleiben bis zum Ende des Tests; eine veraltete {@code version} gibt 409 {@code KONFLIKT}.
 */
export async function finanzenSimulieren(
  page: Page,
  beispiel: SimuliertesKonto[],
  zugriff: () => 'ok' | 'abgemeldet' | 'nicht-gebucht',
  umrechnung: () => Umrechnung = () => ({ waehrung: HAUSHALT_WAEHRUNG, kursFehlt: false }),
  katalog: Katalog = () => [],
) {
  // Eine Kopie, auch der Buchungen: Änderungen bleiben in diesem Test.
  const konten: SimuliertesKonto[] = beispiel.map((k) => ({
    ...k,
    buchungen: k.buchungen && [...k.buchungen],
  }));
  const gesperrt = (route: Route) => {
    const stand = zugriff();
    if (stand === 'abgemeldet') {
      return problem(route, 401, 'NICHT_ANGEMELDET', 'Authentication required.');
    }
    return stand === 'nicht-gebucht' ? problem(route, 403, 'KEIN_ZUGRIFF', 'Access denied.') : null;
  };
  await page.route(/\/api\/finanzen\/uebersicht(\?.*)?$/, (route) => {
    const ziel = umrechnung();
    const sortiert = nachBank(konten, ziel).flatMap((bank) =>
      bank.bankkonten.map((liste) => ({ ...konten.find((k) => k.id === liste.id)!, ...liste })),
    );
    return (
      gesperrt(route) ?? antwort<FinanzuebersichtAntwort>(route, finanzuebersicht(sortiert, ziel))
    );
  });
  await page.route(/\/api\/finanzen\/banken(\?.*)?$/, (route) => {
    return gesperrt(route) ?? antwort<BankAntwort[]>(route, bankenAuswahl(konten));
  });
  await page.route(/\/api\/finanzen\/bankkonten(\?.*)?$/, (route) => {
    const fehler = gesperrt(route);
    if (fehler) {
      return fehler;
    }
    const methode = route.request().method();
    if (methode === 'GET') {
      return antwort<BankMitBankkontenAntwort[]>(route, nachBank(konten, umrechnung()));
    }
    if (methode !== 'POST') {
      return route.fallback();
    }
    const anfrage = route.request().postDataJSON() as BankkontoAnfrage;
    const bank = bankAus(anfrage, konten);
    const felder = kontoregeln(anfrage, bank, konten);
    if (felder.length) {
      return problem(route, 400, 'VALIDIERUNG', 'Validation failed.', felder);
    }
    const neu: BankkontoAntwort = {
      ...KONTO,
      id: `konto-${konten.length + 1}`,
      bank,
      name: anfrage.name,
      kontotyp: anfrage.kontotyp,
      waehrung: anfrage.waehrung,
      iban: ibanBereinigt(anfrage.iban),
      zinssatz: zinssatzBereinigt(anfrage.zinssatz),
      kontostand: null,
      stand: null,
    };
    konten.push(neu);
    return antwort<BankkontoAntwort>(route, neu, {
      status: 201,
      headers: { Location: `/api/finanzen/bankkonten/${neu.id}` },
    });
  });
  await page.route(/\/api\/finanzen\/bankkonten\/([^/?]+)\/buchungen(\?.*)?$/, (route) => {
    const fehler = gesperrt(route);
    if (fehler) {
      return fehler;
    }
    const url = new URL(route.request().url());
    const id = decodeURIComponent(url.pathname.split('/').at(-2)!);
    const konto = konten.find((k) => k.id === id);
    if (!konto) {
      return problem(route, 404, 'NICHT_GEFUNDEN', 'Bank account not found.');
    }
    if (route.request().method() === 'POST') {
      return buchungErfassen(route, konto, katalog);
    }
    if (route.request().method() !== 'GET') {
      return route.fallback();
    }
    const liste = buchungsliste(konto.buchungen ?? [], konto.waehrung, url.searchParams);
    return liste
      ? antwort<BuchungslisteAntwort>(route, liste)
      : problem(route, 400, 'ANFRAGE_UNGUELTIG', 'Invalid query parameter.');
  });
  await page.route(
    /\/api\/finanzen\/bankkonten\/[^/?]+\/buchungen\/[^/?]+(\/loeschvorschau)?(\?.*)?$/,
    (route) => {
      const fehler = gesperrt(route);
      if (fehler) {
        return fehler;
      }
      const [, , kontoId, , buchungId, vorschau] = new URL(route.request().url()).pathname
        .split('/')
        .slice(2)
        .map(decodeURIComponent);
      const konto = konten.find((k) => k.id === kontoId);
      const index = konto?.buchungen?.findIndex((b) => b.id === buchungId) ?? -1;
      if (!konto || index < 0) {
        return problem(route, 404, 'NICHT_GEFUNDEN', 'Booking not found.');
      }
      const methode = route.request().method();
      if (vorschau) {
        return loeschvorschau(route, konto, index);
      }
      if (methode === 'PUT') {
        return buchungAendern(route, konto, index, katalog);
      }
      return methode === 'DELETE' ? buchungLoeschen(route, konto, index) : route.fallback();
    },
  );
  // Nach der Route für einzelne Buchungen: Später eingerichtete Routen gehen vor („…/buchungen/kategorien“).
  await zuordnungSimulieren(page, konten, gesperrt, katalog);
  await page.route(/\/api\/finanzen\/bankkonten\/([^/?]+)(\?.*)?$/, (route) => {
    const fehler = gesperrt(route);
    if (fehler) {
      return fehler;
    }
    const url = new URL(route.request().url());
    const id = decodeURIComponent(url.pathname.split('/').pop()!);
    const index = konten.findIndex((k) => k.id === id);
    if (index < 0) {
      return problem(route, 404, 'NICHT_GEFUNDEN', 'Bank account not found.');
    }
    const konto = konten[index];
    const methode = route.request().method();
    if (methode === 'GET') {
      return antwort<BankkontoDetailsAntwort>(route, alsDetails(konto, umrechnung()));
    }
    if (methode === 'DELETE') {
      if (Number(url.searchParams.get('version')) !== konto.version) {
        return problem(route, 409, 'KONFLIKT', 'Version is outdated.');
      }
      konten.splice(index, 1);
      return route.fulfill({ status: 204 });
    }
    if (methode !== 'PUT') {
      return route.fallback();
    }
    const anfrage = route.request().postDataJSON() as BankkontoAenderung;
    if (anfrage.version !== konto.version) {
      return problem(route, 409, 'KONFLIKT', 'Version is outdated.');
    }
    const bank = bankAus(anfrage, konten);
    const felder = nichtAenderbar(anfrage, konto);
    const andere = konten.filter((k) => k.id !== id);
    if (!felder.some((f) => f.feld === 'iban')) {
      felder.push(...kontoregeln(anfrage, bank, andere));
    }
    const kontostand = kontostandKorrigieren(konto, anfrage.kontostand);
    felder.push(...kontostand.felder);
    if (felder.length) {
      return problem(route, 400, 'VALIDIERUNG', 'Validation failed.', felder);
    }
    kontostand.uebernehmen();
    const geaendert: SimuliertesKonto = {
      ...konto,
      version: konto.version + 1,
      bank,
      name: anfrage.name,
      kontotyp: anfrage.kontotyp,
      waehrung: anfrage.waehrung,
      iban: ibanBereinigt(anfrage.iban),
      zinssatz: zinssatzBereinigt(anfrage.zinssatz),
    };
    konten[index] = geaendert;
    return antwort<BankkontoDetailsAntwort>(route, alsDetails(geaendert, umrechnung()));
  });
  await importeSimulieren(page, konten, gesperrt);
}
