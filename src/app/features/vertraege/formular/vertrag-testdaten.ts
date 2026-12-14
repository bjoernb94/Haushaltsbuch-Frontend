import { VertragWerte } from './vertrag-werte';
import { OHNE_STEIGERUNG } from './vertrag-anfrage';

// Formularwerte für die Specs des Vertragsformulars; nicht Teil der App (tsconfig.app.json).

/** Alles leer wie ein neues Formular, Währung EUR. */
export const LEER: VertragWerte = {
  anbieter: '',
  bezeichnung: '',
  kategorieId: '',
  vertragsnummer: '',
  waehrung: 'EUR',
  betrag: '',
  preise: [],
  anteilProzent: '',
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
  betrag: '19,99',
  zahlweise: 'MONATLICH',
  beginn: '2027-01-01',
};
