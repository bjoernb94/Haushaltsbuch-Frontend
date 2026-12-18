import {
  Feldfehler,
  Verlaengerung,
  VertragAntwort,
  VertragWiederaufnahme,
} from '../../../../core/api/api';
import { datumText } from '../../../../shared/format/datum.pipe';
import { anfragePruefen, nachkommastellenPruefen } from '../../../../core/pruefung/pruefung';
import { Eingabe } from '../../vertrag.service';
import { BETRAG_POSITIV_TEXT, UNLESBAR } from '../vertrag-fehlertexte';
import { betragLesen } from '../vertrag-werte';

/** Werte der Felder im Dialog „Wieder aufnehmen“, unverändert wie eingegeben. */
export interface WiederaufnahmeWerte {
  datum: string;
  verlaengerung: Verlaengerung | '';
  laufzeitende: string;
  kuendigungsfristMonate: string;
  /** Leer, wenn sich der Preis nicht ändert. */
  betrag: string;
}

export type WiederaufnahmeFeld = keyof WiederaufnahmeWerte;

const PFLICHT_TEXT = {
  datum: 'Bitte gib das Datum der Wiederaufnahme ein.',
  verlaengerung: 'Bitte wähle, wie sich der Vertrag verlängert.',
} as const;

const BETRAG_TEXT = 'Bitte gib einen gültigen Betrag ein, z. B. 13,99.';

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
    betrag: '',
  };
}

/**
 * Feldfehler vor dem Absenden, Pfade wie im Backend: die Feldregeln der Anfrage (ADR 0025 im Backend), ein
 * Betrag, der sich nicht lesen lässt (er fehlte sonst still in der Anfrage), und einer mit mehr Nachkommastellen,
 * als die Währung des Vertrags hat (Regel {@code Nachkommastellen} des Vertrags, ISK ohne). Ob Datum und Laufzeit passen und ob
 * ein kündbarer Vertrag eine Verlängerung braucht, prüft nur das Backend (Regeln über mehrere Felder).
 */
export function wiederaufnahmePruefen(w: WiederaufnahmeWerte, v: VertragAntwort): Feldfehler[] {
  const anfrage = wiederaufnahmeAnfrage(w, v);
  const fehler = [
    ...anfragePruefen('VertragWiederaufnahme', anfrage),
    ...(w.betrag.trim() && betragLesen(w.betrag) === null
      ? [{ feld: 'betrag', code: UNLESBAR, parameter: {} }]
      : []),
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
    betrag: w.betrag.trim() ? betragLesen(w.betrag) : null,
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
 * {@code undefined}, wenn der allgemeine aus {@code core/fehler} passt.
 */
export function wiederaufnahmeFehlerText(
  feld: WiederaufnahmeFeld,
  { code, parameter }: Feldfehler,
  format: string,
): string | undefined {
  switch (code) {
    case 'NotNull':
      if (feld === 'betrag') {
        return BETRAG_TEXT;
      }
      return feld in PFLICHT_TEXT ? PFLICHT_TEXT[feld as keyof typeof PFLICHT_TEXT] : undefined;
    case UNLESBAR:
      return BETRAG_TEXT;
    case 'Positive':
      return BETRAG_POSITIV_TEXT;
    case 'NachVertragsende':
      return `Das Datum muss nach dem Vertragsende (${datumText(String(parameter['vertragsende']), format)}) liegen.`;
    case 'LaufzeitendeBeiEnde':
      return 'Ohne Laufzeitende kann der Vertrag nicht zum Laufzeitende enden.';
    case 'LaufzeitendeNachBeginn':
      return 'Das Laufzeitende liegt vor der Wiederaufnahme.';
    case 'Min':
      return `Mindestens ${parameter['value']} Monate.`;
    case 'Max':
      return `Höchstens ${parameter['value']} Monate.`;
    case 'GueltigAbEindeutig':
      return 'Für dieses Datum gibt es schon einen Preis. Trag die Änderung im Tab Preisverlauf ein.';
    default:
      return undefined;
  }
}
