import { Feldfehler, VertragAntwort } from '../../../core/api/api';
import { TextFunktion } from '../../../core/sprache/schluessel';
import { betragFehlerText, UNLESBAR } from '../../../shared/formular/zahl-fehler';
import { UNTERBRECHUNG_UNBEKANNT_TEXT, unterbrechungFehlerText } from './unterbrechungen';
import {
  EinmalkostenWerte,
  einmalkostenFeld,
  PreisEingabeFeld,
  preisFeld,
  VertragFeld,
} from './vertrag-werte';

// Feldfehler des Backends an den Feldern des Formulars und die eigenen Texte des Formulars dazu.

const ANTEIL_TEXT = 'Bitte eine Zahl von 1 bis 100 mit höchstens einer Nachkommastelle.';

const ERHOEHUNG_TEXT = 'Bitte eine Zahl größer 0 bis 100 mit höchstens zwei Nachkommastellen.';

const PFLICHT_TEXT = {
  anbieter: 'Bitte gib den Anbieter ein.',
  kategorieId: 'Bitte wähle eine Kategorie.',
  waehrung: 'Bitte wähle die Währung.',
  zahlweise: 'Bitte wähle die Zahlweise.',
  beginn: 'Bitte gib an, wann der Vertrag beginnt.',
  gekuendigtZum: 'Bitte gib an, zu wann der Vertrag gekündigt ist.',
} as const;

/** Ohne Betrag: Den Text dazu gibt {@code betragFehlerText}, im Format. */
const EINMALKOSTEN_PFLICHT_TEXT: Readonly<Record<'bezeichnung' | 'faelligAm', string>> = {
  bezeichnung: 'Bitte gib an, wofür die Kosten anfallen.',
  faelligAm: 'Bitte gib an, wann die Kosten fällig sind.',
};

const STEIGERUNG_PFLICHT_TEXT = {
  steigerungswert: 'Bitte gib an, um wie viel der Preis steigt.',
  naechsteErhoehungAm: 'Bitte gib an, wann der Preis zum ersten Mal steigt.',
} as const;

const GUELTIG_AB_TEXT = 'Bitte gib an, ab wann dieser Preis gilt.';

/** Für {@code Positive} an einem Betrag, wie im Design; allgemein heißt es „Der Wert …“. */
export const BETRAG_POSITIV_TEXT = 'Der Betrag muss größer als 0 sein.';

const ERSTER_PREIS_TEXT = 'Der früheste Preis muss ab Vertragsbeginn gelten.';

const FELD_ZUM_API_FELD: Readonly<Record<string, VertragFeld>> = {
  anbieter: 'anbieter',
  bezeichnung: 'bezeichnung',
  kategorieId: 'kategorieId',
  vertragsnummer: 'vertragsnummer',
  waehrung: 'waehrung',
  preise: 'betrag',
  zahlweise: 'zahlweise',
  beginn: 'beginn',
  zahlungsweg: 'zahlungsweg',
  kuendbar: 'nichtKuendbar',
  laufzeitende: 'laufzeitende',
  verlaengerung: 'verlaengerung',
  kuendigungsfristMonate: 'kuendigungsfristMonate',
  gekuendigtZum: 'gekuendigtZum',
  notiz: 'notiz',
  anteilProzent: 'anteilProzent',
  einmalkosten: 'einmalkosten',
  preisgarantieBis: 'preisgarantieBis',
  'preissteigerung.art': 'steigerungsart',
  'preissteigerung.prozent': 'steigerungswert',
  'preissteigerung.betrag': 'steigerungswert',
  'preissteigerung.rhythmus': 'rhythmus',
  'preissteigerung.naechsteAm': 'naechsteErhoehungAm',
};

const UNTERBRECHUNG_MUSTER = /^unterbrechungIds\b/;

const PREIS_MUSTER = /^preise\[(\d+)\]\.(gueltigAb|betrag)\b/;

const EINMALKOSTEN_MUSTER = /^einmalkosten\[(\d+)\]\.(bezeichnung|betrag|faelligAm)\b/;

/**
 * {@code preise[0]} ist der Betrag, sein Datum der Vertragsbeginn; {@code preise[i]} sonst die Zeile
 * i − 1 der Liste. {@code einmalkosten[i]} ist die Zeile i.
 */
export function formularFeld(apiFeld: string): VertragFeld | undefined {
  if (UNTERBRECHUNG_MUSTER.test(apiFeld)) {
    return 'entfernteUnterbrechungen';
  }
  const einmal = EINMALKOSTEN_MUSTER.exec(apiFeld);
  if (einmal) {
    return einmalkostenFeld(Number(einmal[1]), einmal[2] as keyof EinmalkostenWerte);
  }
  const preis = PREIS_MUSTER.exec(apiFeld);
  if (!preis) {
    return FELD_ZUM_API_FELD[apiFeld];
  }
  const index = Number(preis[1]);
  const teil = preis[2] as PreisEingabeFeld;
  if (index > 0) {
    return preisFeld(index - 1, teil);
  }
  return teil === 'betrag' ? 'betrag' : 'beginn';
}

function istBetrag(feld: VertragFeld): boolean {
  return feld === 'betrag' || feld.endsWith('.betrag');
}

/** Der Teil nach der Zeile, z. B. {@code faelligAm}; {@code null} außerhalb der Einmalkosten. */
function einmalkostenTeil(feld: VertragFeld): keyof EinmalkostenWerte | null {
  return feld.startsWith('einmalkosten.') ? (feld.split('.')[2] as keyof EinmalkostenWerte) : null;
}

/** Was die Texte außer dem Fehler brauchen: Format, Nachkommastellen der gewählten Währung und Übersetzung. */
export interface FehlertextKontext {
  /** Die übrigen Unterbrechungen, die die Texte zu ihnen nennen. */
  unterbrechungen: VertragAntwort['unterbrechungen'];
  format: string;
  stellen: number;
  text: TextFunktion;
}

/**
 * Eigener Text des Formulars für einen Fehler an diesem Feld; {@code undefined}, wenn der allgemeine aus
 * {@code core/fehler} passt. Texte an Beträgen nennen Beispiele im Format ({@code betragFehlerText}).
 */
export function vertragFehlerText(
  feld: VertragFeld,
  fehler: Feldfehler,
  { unterbrechungen, format, stellen, text }: FehlertextKontext,
): string | undefined {
  const { feld: apiFeld, code, parameter } = fehler;
  const einmal = einmalkostenTeil(feld);
  if (feld === 'entfernteUnterbrechungen') {
    return UNTERBRECHUNG_UNBEKANNT_TEXT;
  }
  const zuUnterbrechungen = unterbrechungFehlerText(code, unterbrechungen, format);
  if (zuUnterbrechungen) {
    return zuUnterbrechungen;
  }
  // Ohne Wert der Erhöhung um einen Betrag bleibt der Text „um wie viel“.
  const amBetrag = istBetrag(feld) || (apiFeld === 'preissteigerung.betrag' && code !== 'NotNull');
  const zuBetrag = amBetrag ? betragFehlerText(fehler, format, stellen, text) : undefined;
  if (zuBetrag) {
    return zuBetrag;
  }
  const zahl = ['DecimalMin', 'DecimalMax', 'Digits', UNLESBAR].includes(code);
  if (feld === 'anteilProzent' && zahl) {
    return ANTEIL_TEXT;
  }
  if (apiFeld === 'preissteigerung.prozent' && zahl) {
    return ERHOEHUNG_TEXT;
  }
  switch (code) {
    case 'NotNull':
    case 'NotEmpty':
    case UNLESBAR:
      if (einmal && einmal !== 'betrag') {
        return EINMALKOSTEN_PFLICHT_TEXT[einmal];
      }
      if (feld in STEIGERUNG_PFLICHT_TEXT) {
        return STEIGERUNG_PFLICHT_TEXT[feld as keyof typeof STEIGERUNG_PFLICHT_TEXT];
      }
      if (feld.endsWith('.gueltigAb')) {
        return GUELTIG_AB_TEXT;
      }
      return feld in PFLICHT_TEXT ? PFLICHT_TEXT[feld as keyof typeof PFLICHT_TEXT] : undefined;
    case 'Size':
      if (apiFeld === 'preise') {
        return `Höchstens ${parameter['max']} Preise.`;
      }
      return apiFeld === 'einmalkosten' ? `Höchstens ${parameter['max']} Einmalkosten.` : undefined;
    case 'Positive':
      return istBetrag(feld) || apiFeld === 'preissteigerung.betrag'
        ? BETRAG_POSITIV_TEXT
        : undefined;
    case 'ErsterPreisAbBeginn':
      return ERSTER_PREIS_TEXT;
    case 'GueltigAbEindeutig':
      return 'Für dieses Datum gibt es schon einen Preis.';
    case 'PreisNichtVorBeginn':
      return 'Ein Preis kann nicht vor dem Vertragsbeginn gelten.';
    case 'PassenderWert':
      return STEIGERUNG_PFLICHT_TEXT.steigerungswert;
    case 'Unbekannt':
      return 'Diese Kategorie gibt es nicht mehr. Bitte wähle eine andere.';
    case 'LaufzeitendeNachBeginn':
      return 'Das Laufzeitende liegt vor dem Vertragsbeginn.';
    case 'Min':
      return `Mindestens ${parameter['value']} Monate.`;
    case 'Max':
      return `Höchstens ${parameter['value']} Monate.`;
    default:
      return undefined;
  }
}
