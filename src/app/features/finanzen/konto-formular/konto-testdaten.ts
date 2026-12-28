import { BankAntwort, BankkontoDetailsAntwort } from '../../../core/api/api';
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
  kontostand: null,
};

/** „Haushaltskonto“ wie im Artboard „Konto bearbeiten“, nichts gesperrt; Tests ändern einzelne Angaben. */
export const KONTO_DETAILS: BankkontoDetailsAntwort = {
  id: 'haushalt',
  version: 3,
  bank: BANKEN[0],
  name: 'Haushaltskonto',
  kontotyp: 'GIROKONTO',
  zinssatz: null,
  waehrung: 'EUR',
  iban: 'DE23500105170000123456',
  inhaberId: '0b7e5e8c-2a4f-4f39-9a51-6f0d2c7c1e2a',
  inhaberVorname: null,
  sichtbarFuerHaushalt: false,
  bearbeitbar: true,
  kontostand: { wert: '2480.5', waehrung: 'EUR' },
  kontostandUmgerechnet: null,
  stand: '2026-12-20',
  buchungenVonHand: 0,
  tageOhneNeuenAuszug: null,
  offenerImport: null,
  waehrungAenderbar: true,
  ibanAenderbar: true,
  anzahlBuchungen: 1213,
  abgedeckteZeitraeume: [{ von: '2022-11-01', bis: '2026-12-20' }],
  buchungsstand: 0,
  eingegebenerKontostand: null,
  kontostandLautAuszug: null,
  abweichungVomAuszug: null,
  letzterAbgedeckterMonat: null,
  ersterBuchungstag: '2022-11-01',
};
