import { Schluessel, TextFunktion } from '../../../../core/sprache/schluessel';
import {
  Feldfehler,
  Verlaengerung,
  VertragAntwort,
  VertragWiederaufnahme,
} from '../../../../core/api/api';
import { datumText } from '../../../../shared/format/datum.pipe';
import { anfragePruefen, nachkommastellenPruefen } from '../../../../core/pruefung/pruefung';
import { Eingabe } from '../../vertrag.service';
import { Zahleingabe, zahlWert } from '../../../../shared/format/zahl-eingabe';
import { betragFehlerText, lesefehlerPruefen } from '../../../../shared/formular/zahl-fehler';
import { BETRAG_POSITIV_TEXT } from '../vertrag-fehlertexte';

/** Werte der Felder im Dialog „Wieder aufnehmen“: Texte wie eingegeben, der Betrag wie gelesen. */
export interface WiederaufnahmeWerte {
  datum: string;
  verlaengerung: Verlaengerung | '';
  laufzeitende: string;
  kuendigungsfristMonate: string;
  /** Leer, wenn sich der Preis nicht ändert. */
  betrag: Zahleingabe;
}

export type WiederaufnahmeFeld = keyof WiederaufnahmeWerte;

const PFLICHT_TEXT: Readonly<Partial<Record<WiederaufnahmeFeld, Schluessel>>> = {
  datum: 'vertrag.fehler.wiederaufnahmeFehlt',
  verlaengerung: 'vertrag.fehler.verlaengerungFehlt',
};

/**
 * Vorbelegung: Datum aus {@code berechnet.wiederaufnahme.vorschlag}, Verlängerung und Frist wie
 * bisher (ohne Verlängerung, {@code KEINE}, bleibt sie leer), kein Laufzeitende, kein neuer Betrag.
 */
export function wiederaufnahmeWerte(v: VertragAntwort): WiederaufnahmeWerte {
  return {
    datum: v.berechnet.wiederaufnahme?.vorschlag ?? '',
    verlaengerung: v.verlaengerung === 'KEINE' ? '' : (v.verlaengerung ?? ''),
    laufzeitende: '',
    kuendigungsfristMonate: v.kuendigungsfristMonate?.toString() ?? '',
    betrag: null,
  };
}

/**
 * Feldfehler vor dem Absenden, Pfade wie im Backend: ein Betrag, der sich nicht lesen lässt (er fehlte sonst still in
 * der Anfrage), die Feldregeln der Anfrage (ADR 0025 im Backend) und einer mit mehr Nachkommastellen,
 * als die Währung des Vertrags hat (Regel {@code Nachkommastellen} des Vertrags, ISK ohne). Ob Datum und Laufzeit passen und ob
 * ein kündbarer Vertrag eine Verlängerung braucht, prüft nur das Backend (Regeln über mehrere Felder).
 */
export function wiederaufnahmePruefen(w: WiederaufnahmeWerte, v: VertragAntwort): Feldfehler[] {
  const anfrage = wiederaufnahmeAnfrage(w, v);
  const fehler = [
    ...lesefehlerPruefen('betrag', w.betrag),
    ...anfragePruefen('VertragWiederaufnahme', anfrage),
  ];
  return fehler.some(({ feld }) => feld === 'betrag')
    ? fehler
    : [...fehler, ...nachkommastellenPruefen('betrag', anfrage.betrag ?? null, v.waehrung)];
}

/**
 * Anfrage aus den Werten. Bei nicht kündbaren Verträgen fehlt die Laufzeit (auch das Laufzeitende,
 * der Dialog zeigt es nicht); der Betrag als Zahl in der Währung des Vertrags.
 */
export function wiederaufnahmeAnfrage(
  w: WiederaufnahmeWerte,
  v: VertragAntwort,
): Eingabe<VertragWiederaufnahme> {
  return {
    version: v.version,
    datum: w.datum || null,
    laufzeitende: v.kuendbar ? w.laufzeitende || null : null,
    verlaengerung: v.kuendbar ? w.verlaengerung || null : null,
    kuendigungsfristMonate:
      v.kuendbar && w.kuendigungsfristMonate ? Number(w.kuendigungsfristMonate) : null,
    betrag: zahlWert(w.betrag),
  };
}

const FELD_ZUM_API_FELD: Readonly<Record<string, WiederaufnahmeFeld>> = {
  datum: 'datum',
  verlaengerung: 'verlaengerung',
  laufzeitende: 'laufzeitende',
  kuendigungsfristMonate: 'kuendigungsfristMonate',
  betrag: 'betrag',
};

/** Das Feld des Dialogs zum Pfad eines Feldfehlers; {@code version} hat keines. */
export function wiederaufnahmeFeld(pfad: string): WiederaufnahmeFeld | undefined {
  return FELD_ZUM_API_FELD[pfad];
}

/**
 * Eigener Text des Dialogs für einen Fehler an diesem Feld, auch zu den Regeln über mehrere Felder;
 * {@code undefined}, wenn der allgemeine aus {@code core/fehler} passt. Am Betrag mit Beispiel im Format und den
 * Nachkommastellen der Währung des Vertrags ({@code stellen}).
 */
export function wiederaufnahmeFehlerText(
  feld: WiederaufnahmeFeld,
  fehler: Feldfehler,
  format: string,
  stellen: number,
  text: TextFunktion,
): string | undefined {
  const { code, parameter } = fehler;
  const zuBetrag = feld === 'betrag' ? betragFehlerText(fehler, format, stellen, text) : undefined;
  if (zuBetrag) {
    return zuBetrag;
  }
  switch (code) {
    case 'NotNull': {
      const pflicht = PFLICHT_TEXT[feld];
      return pflicht && text(pflicht);
    }
    case 'Positive':
      return text(BETRAG_POSITIV_TEXT);
    case 'NachVertragsende':
      return text('vertrag.fehler.nachVertragsende', {
        datum: datumText(String(parameter['vertragsende']), format),
      });
    case 'LaufzeitendeBeiEnde':
      return text('vertrag.fehler.laufzeitendeNoetig');
    case 'LaufzeitendeNachBeginn':
      return text('vertrag.fehler.laufzeitendeVorWiederaufnahme');
    case 'Min':
      return text('vertrag.fehler.minMonate', { monate: Number(parameter['value']) });
    case 'Max':
      return text('vertrag.fehler.maxMonate', { monate: Number(parameter['value']) });
    case 'GueltigAbEindeutig':
      return text('vertrag.fehler.preisDoppeltWiederaufnahme');
    default:
      return undefined;
  }
}
