import { Page } from '@playwright/test';
import type {
  BankAntwort,
  BankkontoAntwort,
  BankMitBankkontenAntwort,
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

/** Simuliert {@code GET /api/finanzen/bankkonten} (docs/api/finanzen.md im Backend). */
export async function finanzenSimulieren(
  page: Page,
  konten: BankkontoAntwort[],
  zugriff: () => 'ok' | 'abgemeldet' | 'nicht-gebucht',
) {
  await page.route(/\/api\/finanzen\/bankkonten(\?.*)?$/, (route) => {
    const stand = zugriff();
    if (stand === 'abgemeldet') {
      return problem(route, 401, 'NICHT_ANGEMELDET', 'Authentication required.');
    }
    if (stand === 'nicht-gebucht') {
      return problem(route, 403, 'KEIN_ZUGRIFF', 'Access denied.');
    }
    if (route.request().method() !== 'GET') {
      return route.fallback();
    }
    return antwort<BankMitBankkontenAntwort[]>(route, nachBank(konten));
  });
}
