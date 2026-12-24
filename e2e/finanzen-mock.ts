import { Page, Route } from '@playwright/test';
import type {
  BankAntwort,
  BankkontoAnfrage,
  BankkontoAntwort,
  BankMitBankkontenAntwort,
  Feldfehler,
} from '../src/app/core/api/api';
import { antwort, problem } from './antwort';

const ING: BankAntwort = { schluessel: 'ING', name: 'ING', lesbareFormate: [] };
const DEUTSCHE_BANK: BankAntwort = {
  schluessel: 'DEUTSCHE_BANK',
  name: 'Deutsche Bank',
  lesbareFormate: [],
};
const FNZ: BankAntwort = { schluessel: 'FNZ', name: 'FNZ Bank', lesbareFormate: [] };

const KONTO = {
  version: 0,
  waehrung: 'EUR',
  zinssatz: null,
  inhaberId: '0b7e5e8c-2a4f-4f39-9a51-6f0d2c7c1e2a',
  sichtbarFuerHaushalt: false,
  buchungenVonHand: 0,
} as const;

/** Die Konten wie im Canvas „Finanzübersicht“ (Fassung „Allein im Haushalt“). */
export const BEISPIEL_BANKKONTEN: BankkontoAntwort[] = [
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
  },
];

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

/** Wie das Backend: Banken alphabetisch, darin die Konten nach Name. */
function nachBank(konten: BankkontoAntwort[]): BankMitBankkontenAntwort[] {
  const banken = new Map<string, BankMitBankkontenAntwort>();
  for (const konto of [...konten].sort((a, b) => a.name.localeCompare(b.name, 'de'))) {
    const bank = banken.get(konto.bank.name) ?? { bank: konto.bank, bankkonten: [] };
    bank.bankkonten.push(konto);
    banken.set(konto.bank.name, bank);
  }
  return [...banken.values()].sort((a, b) =>
    a.bank.name.localeCompare(b.bank.name, 'de', { sensitivity: 'base' }),
  );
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

/**
 * Simuliert {@code GET /api/finanzen/bankkonten}, {@code GET /api/finanzen/banken} und
 * {@code POST /api/finanzen/bankkonten} (docs/api/finanzen.md im Backend). Neue Konten bleiben bis zum Ende des Tests.
 */
export async function finanzenSimulieren(
  page: Page,
  beispiel: BankkontoAntwort[],
  zugriff: () => 'ok' | 'abgemeldet' | 'nicht-gebucht',
) {
  // Eine Kopie: Neue Konten bleiben in diesem Test.
  const konten = [...beispiel];
  const gesperrt = (route: Route) => {
    const stand = zugriff();
    if (stand === 'abgemeldet') {
      return problem(route, 401, 'NICHT_ANGEMELDET', 'Authentication required.');
    }
    return stand === 'nicht-gebucht' ? problem(route, 403, 'KEIN_ZUGRIFF', 'Access denied.') : null;
  };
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
      return antwort<BankMitBankkontenAntwort[]>(route, nachBank(konten));
    }
    if (methode !== 'POST') {
      return route.fallback();
    }
    const anfrage = route.request().postDataJSON() as BankkontoAnfrage;
    const bank = BEKANNTE_BANKEN.find((b) => b.schluessel === anfrage.bankSchluessel) ??
      bankenAuswahl(konten).find(
        (b) => b.name.toLowerCase() === anfrage.bankName?.toLowerCase(),
      ) ?? { schluessel: null, name: anfrage.bankName ?? '', lesbareFormate: [] };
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
      iban: anfrage.iban.replace(/\s+/g, '').toUpperCase(),
      zinssatz: anfrage.zinssatz ? Number(anfrage.zinssatz).toFixed(2) : null,
      kontostand: null,
      stand: null,
    };
    konten.push(neu);
    return antwort<BankkontoAntwort>(route, neu, {
      status: 201,
      headers: { Location: `/api/finanzen/bankkonten/${neu.id}` },
    });
  });
}
