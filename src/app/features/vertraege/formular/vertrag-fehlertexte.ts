import { Feldfehler, VertragAntwort } from '../../../core/api/api';
import { Schluessel } from '../../../core/sprache/schluessel';
import { betragFehlerText, UNLESBAR } from '../../../shared/formular/zahl-fehler';
import { Darstellung } from '../vertrag-texte';
import { unterbrechungFehlerText } from './unterbrechungen';
import {
  EinmalkostenWerte,
  einmalkostenFeld,
  PreisEingabeFeld,
  preisFeld,
  VertragFeld,
} from './vertrag-werte';

// Feldfehler des Backends an den Feldern des Formulars und die eigenen Texte des Formulars dazu.

/** Felder mit eigenem Text, wenn der Wert fehlt; zum Betrag gibt ihn {@code betragFehlerText}, im Format. */
const PFLICHT_TEXT: Readonly<Record<string, Schluessel>> = {
  anbieter: 'vertrag.fehler.anbieterFehlt',
  kategorieId: 'vertrag.fehler.kategorieFehlt',
  waehrung: 'vertrag.fehler.waehrungFehlt',
  zahlweise: 'vertrag.fehler.zahlweiseFehlt',
  beginn: 'vertrag.fehler.beginnFehlt',
  gekuendigtZum: 'vertrag.fehler.gekuendigtZumFehlt',
  steigerungswert: 'vertrag.fehler.erhoehungFehlt',
  naechsteErhoehungAm: 'vertrag.fehler.ersteErhoehungFehlt',
};

const EINMALKOSTEN_PFLICHT_TEXT: Readonly<Record<'bezeichnung' | 'faelligAm', Schluessel>> = {
  bezeichnung: 'vertrag.fehler.wofuerFehlt',
  faelligAm: 'vertrag.fehler.faelligFehlt',
};

/** Für {@code Positive} an einem Betrag, wie im Design; allgemein heißt es „Der Wert …“. */
export const BETRAG_POSITIV_TEXT: Schluessel = 'vertrag.fehler.betragPositiv';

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

/** Was die Texte außer dem Fehler brauchen, dazu die Nachkommastellen der gewählten Währung. */
export interface FehlertextKontext extends Darstellung {
  /** Die übrigen Unterbrechungen, die die Texte zu ihnen nennen. */
  unterbrechungen: VertragAntwort['unterbrechungen'];
  stellen: number;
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
    return text('vertrag.fehler.unterbrechungUnbekannt');
  }
  const zuUnterbrechungen = unterbrechungFehlerText(code, unterbrechungen, { text, format });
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
    return text('vertrag.fehler.anteil');
  }
  if (apiFeld === 'preissteigerung.prozent' && zahl) {
    return text('vertrag.fehler.erhoehung');
  }
  switch (code) {
    case 'NotNull':
    case 'NotEmpty':
    case UNLESBAR:
      if (einmal && einmal !== 'betrag') {
        return text(EINMALKOSTEN_PFLICHT_TEXT[einmal]);
      }
      if (feld.endsWith('.gueltigAb')) {
        return text('vertrag.fehler.gueltigAbFehlt');
      }
      return Object.hasOwn(PFLICHT_TEXT, feld) ? text(PFLICHT_TEXT[feld]) : undefined;
    case 'Size':
      if (apiFeld === 'preise') {
        return text('vertrag.fehler.maxPreise', { max: Number(parameter['max']) });
      }
      return apiFeld === 'einmalkosten'
        ? text('vertrag.fehler.maxEinmalkosten', { max: Number(parameter['max']) })
        : undefined;
    case 'Positive':
      return istBetrag(feld) || apiFeld === 'preissteigerung.betrag'
        ? text(BETRAG_POSITIV_TEXT)
        : undefined;
    case 'ErsterPreisAbBeginn':
      return text('vertrag.fehler.ersterPreis');
    case 'GueltigAbEindeutig':
      return text('vertrag.fehler.preisDoppelt');
    case 'PreisNichtVorBeginn':
      return text('vertrag.fehler.preisVorBeginn');
    case 'PassenderWert':
      return text('vertrag.fehler.erhoehungFehlt');
    case 'Unbekannt':
      return text('vertrag.fehler.kategorieUnbekannt');
    case 'LaufzeitendeNachBeginn':
      return text('vertrag.fehler.laufzeitendeVorBeginn');
    case 'Min':
      return text('vertrag.fehler.minMonate', { monate: Number(parameter['value']) });
    case 'Max':
      return text('vertrag.fehler.maxMonate', { monate: Number(parameter['value']) });
    default:
      return undefined;
  }
}
