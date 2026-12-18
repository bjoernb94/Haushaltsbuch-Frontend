import { Zahleingabe, zahlLesen } from '../../../shared/format/zahl-eingabe';
import { VertragWerte } from './vertrag-werte';
import { OHNE_STEIGERUNG } from './vertrag-anfrage';

// Formularwerte für die Specs des Vertragsformulars; nicht Teil der App (tsconfig.app.json).

/** Ein Betrag, wie das Feld ihn bei {@code de-DE} liest: „19,99“ → 19.99, „abc“ → nicht lesbar. */
export function deBetrag(text: string): Zahleingabe {
  return zahlLesen(text, 'de-DE', 'betrag');
}

/** Prozent, wie das Feld sie bei {@code de-DE} liest: „33,3“ → 33.3. */
export function deProzent(text: string): Zahleingabe {
  return zahlLesen(text, 'de-DE', 'prozent');
}

/** Alles leer wie ein neues Formular, Währung EUR. */
export const LEER: VertragWerte = {
  anbieter: '',
  bezeichnung: '',
  kategorieId: '',
  vertragsnummer: '',
  waehrung: 'EUR',
  betrag: null,
  preise: [],
  anteilProzent: null,
  zahlweise: '',
  beginn: '',
  zahlungsweg: '',
  nichtKuendbar: false,
  laufzeitende: '',
  verlaengerung: '',
  kuendigungsfristMonate: '',
  gekuendigt: false,
  gekuendigtZum: '',
  notiz: '',
  einmalkosten: [],
  preisgarantieBis: '',
  ...OHNE_STEIGERUNG,
  erinnerungSonderkuendigung: true,
  entfernteUnterbrechungen: [],
};

/** Nur die Pflichtfelder ausgefüllt. */
export const PFLICHT: VertragWerte = {
  ...LEER,
  anbieter: 'Anbieter',
  kategorieId: 'k1',
  betrag: '19.99',
  zahlweise: 'MONATLICH',
  beginn: '2027-01-01',
};
