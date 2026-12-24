import { BankAntwort } from '../../../core/api/api';
import { KontoWerte } from './konto-werte';

/** Die Auswahl wie im Backend: erst die bekannten Banken, dann eine schon verwendete andere. */
export const BANKEN: BankAntwort[] = [
  { schluessel: 'ING', name: 'ING', lesbareFormate: [] },
  { schluessel: 'DEUTSCHE_BANK', name: 'Deutsche Bank', lesbareFormate: [] },
  { schluessel: 'FNZ', name: 'FNZ Bank', lesbareFormate: ['CSV'] },
  { schluessel: null, name: 'Sparkasse Köln', lesbareFormate: [] },
];

/** Gültige Werte wie im Artboard „Konto anlegen“ (Tagesgeld bei der Deutschen Bank); Tests ändern einzelne. */
export const GUELTIGE_WERTE: KontoWerte = {
  bank: 'schluessel:DEUTSCHE_BANK',
  bankName: '',
  name: 'Rücklagen',
  kontotyp: 'TAGESGELD',
  zinssatz: '2.25',
  waehrung: 'EUR',
  iban: 'DE89 3704 0044 0532 0130 00',
};
