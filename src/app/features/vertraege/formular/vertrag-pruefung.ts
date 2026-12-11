import {
  Erhoehungsrhythmus,
  Feldfehler,
  Steigerungsart,
  VertragAenderung,
  Verlaengerung,
  VertragAntwort,
  Waehrung,
  Zahlungsweg,
  Zahlweise,
} from '../../../core/api/api';
import {
  EinmalkostenEingabe,
  PreisEingabe,
  PreissteigerungEingabe,
  VertragEingabe,
} from '../vertrag.service';
import {
  UNTERBRECHUNG_UNBEKANNT_TEXT,
  unterbrechungFehlerText,
  verbleibendeUnterbrechungen,
} from './unterbrechungen';
import { anfragePruefen, nachkommastellenPruefen } from '../../../core/pruefung/pruefung';
import { waehrungStellen } from '../../../core/waehrung/waehrung';

/** Eine Zeile der Liste „Preise“ nach dem Betrag ab Vertragsbeginn. */
export interface PreisWerte {
  gueltigAb: string;
  betrag: string;
  /**
   * Vom Backend aus der Preissteigerung angelegt; geht unverändert zurück, ob es bleibt, entscheidet
   * das Backend (ADR 0022).
   */
  automatisch: boolean;
}

/** Die Eingabefelder einer Preiszeile, an denen Fehler stehen können. */
export type PreisEingabeFeld = Exclude<keyof PreisWerte, 'automatisch'>;

/** Eine Zeile der Einmalkosten. */
export interface EinmalkostenWerte {
  bezeichnung: string;
  betrag: string;
  faelligAm: string;
}

/** Werte der Formularfelder, unverändert wie eingegeben. */
export interface VertragWerte {
  anbieter: string;
  bezeichnung: string;
  kategorieId: string;
  vertragsnummer: string;
  /** Gilt für alle Beträge des Vertrags; neu mit der Währung des Haushalts vorbelegt. */
  waehrung: Waehrung | '';
  /** Der erste Preis; er gilt ab {@link beginn}. */
  betrag: string;
  /** Alle späteren Preise, in der Reihenfolge der Antwort bzw. der Eingabe. */
  preise: PreisWerte[];
  /** Leer = 100 %. */
  anteilProzent: string;
  zahlweise: Zahlweise | '';
  beginn: string;
  zahlungsweg: Zahlungsweg | '';
  nichtKuendbar: boolean;
  laufzeitende: string;
  verlaengerung: Verlaengerung | '';
  kuendigungsfristMonate: string;
  gekuendigt: boolean;
  gekuendigtZum: string;
  notiz: string;
  /** In der Reihenfolge der Antwort bzw. der Eingabe. */
  einmalkosten: EinmalkostenWerte[];
  preisgarantieBis: string;
  /** Schalter „Preis steigt regelmäßig“; aus, gehen die Felder darunter nicht mit. */
  steigt: boolean;
  steigerungsart: Steigerungsart;
  /** Prozent oder Betrag, je nach {@link steigerungsart}. */
  steigerungswert: string;
  rhythmus: Erhoehungsrhythmus;
  naechsteErhoehungAm: string;
  erinnerungSonderkuendigung: boolean;
  /** IDs der Unterbrechungen, die beim Sichern entfernt werden (nur beim Bearbeiten). */
  entfernteUnterbrechungen: string[];
}

/**
 * Was das Formular zum Speichern meldet; beim Bearbeiten mit den IDs der Unterbrechungen, die bleiben.
 */
export type VertragSpeichern = Required<VertragEingabe> &
  Partial<Pick<VertragAenderung, 'unterbrechungIds'>>;

/** {@code einmalkosten} steht für Fehler an der ganzen Liste, z. B. zu viele Einträge. */
export type EinzelFeld = Exclude<keyof VertragWerte, 'preise'>;

/** Feld einer Zeile der Preisliste, z. B. {@code preise.0.gueltigAb}. */
export type PreisFeld = `preise.${number}.${PreisEingabeFeld}`;

/** Feld einer Zeile der Einmalkosten, z. B. {@code einmalkosten.0.faelligAm}. */
export type EinmalkostenFeld = `einmalkosten.${number}.${keyof EinmalkostenWerte}`;

export type VertragFeld = EinzelFeld | PreisFeld | EinmalkostenFeld;

export function preisFeld(index: number, feld: PreisEingabeFeld): PreisFeld {
  return `preise.${index}.${feld}`;
}

export function einmalkostenFeld(index: number, feld: keyof EinmalkostenWerte): EinmalkostenFeld {
  return `einmalkosten.${index}.${feld}`;
}

// Ohne Tausenderpunkte oder mit korrekt gesetzten. „12.50“ passt absichtlich nicht: Das ist weder
// deutsch noch eindeutig und darf nicht still zu 1250 werden.
const BETRAG_MUSTER = /^-?(\d+|\d{1,3}(\.\d{3})+)(,\d+)?$/;

// Mehr Stellen kann eine JSON-Zahl aus dem Browser nicht genau wiedergeben.
const BETRAG_MAX_STELLEN = 15;

/** Liest einen Betrag mit Komma, {@code null} wenn das nicht eindeutig geht. Nicht gerundet. */
export function betragLesen(eingabe: string): number | null {
  const text = eingabe.trim();
  if (!BETRAG_MUSTER.test(text) || text.replace(/\D/g, '').length > BETRAG_MAX_STELLEN) {
    return null;
  }
  return Number(text.replaceAll('.', '').replace(',', '.'));
}

// Mit Komma wie im Design; was sich nicht lesen lässt, darf nicht still zu 100 % werden.
const PROZENT_MUSTER = /^\d+(,\d+)?$/;

const ANTEIL_TEXT = 'Bitte eine Zahl von 1 bis 100 mit höchstens einer Nachkommastelle.';

/**
 * Liest Prozent mit Komma (Anteil, Erhöhung), {@code null} wenn das nicht geht. Grenzen prüft das
 * Backend.
 */
export function prozentLesen(eingabe: string): number | null {
  const text = eingabe.trim();
  return PROZENT_MUSTER.test(text) ? Number(text.replace(',', '.')) : null;
}

const ERHOEHUNG_TEXT = 'Bitte eine Zahl größer 0 bis 100 mit höchstens zwei Nachkommastellen.';

const PFLICHT_TEXT = {
  anbieter: 'Bitte gib den Anbieter ein.',
  kategorieId: 'Bitte wähle eine Kategorie.',
  waehrung: 'Bitte wähle die Währung.',
  betrag: 'Bitte gib einen gültigen Betrag ein, z. B. 19,99.',
  zahlweise: 'Bitte wähle die Zahlweise.',
  beginn: 'Bitte gib an, wann der Vertrag beginnt.',
  gekuendigtZum: 'Bitte gib an, zu wann der Vertrag gekündigt ist.',
} as const;

const EINMALKOSTEN_PFLICHT_TEXT: Readonly<Record<keyof EinmalkostenWerte, string>> = {
  bezeichnung: 'Bitte gib an, wofür die Kosten anfallen.',
  betrag: PFLICHT_TEXT.betrag,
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

/** Für Eingaben, die das Formular nicht lesen kann (z. B. „abc“ als Anteil); nur in der SPA. */
export const UNLESBAR = 'Unlesbar';

function unlesbar(
  feld: string,
  eingabe: string,
  lesen: (eingabe: string) => number | null,
): Feldfehler[] {
  return eingabe.trim() && lesen(eingabe) === null ? [{ feld, code: UNLESBAR, parameter: {} }] : [];
}

/**
 * Feldfehler vor dem Absenden, Pfade wie im Backend: die Feldregeln der Anfrage (ADR 0025 im Backend) und was
 * sonst still fehlte: Eingaben, die sich nicht lesen lassen (Anteil, Erhöhung), und der Wert zu einem Schalter,
 * den es nur im Formular gibt („Gekündigt“, „Preis steigt regelmäßig“). Ein Betrag, der sich nicht lesen lässt,
 * fehlt in der Anfrage und verletzt so schon {@code NotNull}. Regeln über mehrere Felder prüft nur das Backend.
 */
export function vertragPruefen(
  w: VertragWerte,
  gespeichert: VertragAntwort | null = null,
): Feldfehler[] {
  const steigerung = w.steigerungsart === 'BETRAG' ? 'betrag' : 'prozent';
  const fehlt = (feld: string, eingabe: string, an: boolean): Feldfehler[] =>
    an && !eingabe.trim() ? [{ feld, code: 'NotNull', parameter: {} }] : [];
  const anfrage = anfrageAus(w, gespeichert);
  const fehler = [
    ...fehlt('gekuendigtZum', w.gekuendigtZum, w.gekuendigt),
    ...fehlt(`preissteigerung.${steigerung}`, w.steigerungswert, w.steigt),
    ...anfragePruefen(gespeichert ? 'VertragAenderung' : 'VertragAnfrage', anfrage),
    ...unlesbar('anteilProzent', w.anteilProzent, prozentLesen),
    ...(w.steigt
      ? unlesbar(
          `preissteigerung.${steigerung}`,
          w.steigerungswert,
          steigerung === 'betrag' ? betragLesen : prozentLesen,
        )
      : []),
  ];
  // Nur, wo das Feld nicht schon einen Fehler hat (z. B. Digits bei mehr als 2 Stellen).
  const belegt = new Set(fehler.map(({ feld }) => feld));
  return [
    ...fehler,
    ...betraege(anfrage)
      .filter(([feld]) => !belegt.has(feld))
      .flatMap(([feld, wert]) => nachkommastellenPruefen(feld, wert, anfrage.waehrung)),
  ];
}

/**
 * Alle Beträge der Anfrage mit ihrem Pfad wie im Backend: Preise, Einmalkosten und der Betrag der Preissteigerung.
 * Die Regel {@code Nachkommastellen} gilt für das ganze Objekt; das Formular prüft sie mit der gewählten Währung
 * immer, auch nach einem Wechsel beim Bearbeiten (dann rundete das Backend still).
 */
function betraege(a: VertragSpeichern): [string, number | null][] {
  return [
    ...a.preise.map((preis, i): [string, number | null] => [`preise[${i}].betrag`, preis.betrag]),
    ...a.einmalkosten.map((zeile, i): [string, number | null] => [
      `einmalkosten[${i}].betrag`,
      zeile.betrag,
    ]),
    ['preissteigerung.betrag', a.preissteigerung?.betrag ?? null],
  ];
}

/** Platzhalter der Betragsfelder mit den Nachkommastellen der Währung: „0,00“, ohne (ISK) „0“. */
export function betragPlatzhalter(waehrung: string): string {
  return waehrung && waehrungStellen(waehrung) === 0 ? '0' : '0,00';
}

/** Wie das Backend ihn speichert, mit Komma und den Stellen der Währung (EUR „12,50“, ISK „12500“). */
export function betragEingabe(wert: number, waehrung: string): string {
  return wert.toFixed(waehrungStellen(waehrung)).replace('.', ',');
}

function textOderNull(eingabe: string): string | null {
  return eingabe.trim() || null;
}

/**
 * Vorbelegung zum Bearbeiten. Das Backend sortiert die Preise nach Datum, der erste gilt ab Vertragsbeginn;
 * er steht unter „Betrag“, die übrigen in der Liste.
 */
export function werteAus(v: VertragAntwort): VertragWerte {
  const [erster, ...spaetere] = v.preise;
  const betrag = (wert: number) => betragEingabe(wert, v.waehrung);
  return {
    anbieter: v.anbieter,
    bezeichnung: v.bezeichnung ?? '',
    kategorieId: v.kategorie.id,
    vertragsnummer: v.vertragsnummer ?? '',
    waehrung: v.waehrung,
    betrag: betrag(erster?.betrag ?? v.betrag),
    preise: spaetere.map((preis) => ({
      gueltigAb: preis.gueltigAb,
      betrag: betrag(preis.betrag),
      automatisch: preis.automatisch,
    })),
    anteilProzent: v.anteilProzent?.toString().replace('.', ',') ?? '',
    zahlweise: v.zahlweise,
    beginn: v.beginn,
    zahlungsweg: v.zahlungsweg ?? '',
    nichtKuendbar: !v.kuendbar,
    laufzeitende: v.laufzeitende ?? '',
    verlaengerung: v.verlaengerung ?? '',
    kuendigungsfristMonate: v.kuendigungsfristMonate?.toString() ?? '',
    gekuendigt: !!v.gekuendigtZum,
    gekuendigtZum: v.gekuendigtZum ?? '',
    notiz: v.notiz ?? '',
    einmalkosten: v.einmalkosten.map((zeile) => ({
      bezeichnung: zeile.bezeichnung,
      betrag: betrag(zeile.betrag),
      faelligAm: zeile.faelligAm,
    })),
    preisgarantieBis: v.preisgarantieBis ?? '',
    ...steigerungWerte(v.preissteigerung, v.waehrung),
    erinnerungSonderkuendigung: v.erinnerungSonderkuendigung,
    entfernteUnterbrechungen: [],
  };
}

type SteigerungWerte = Pick<
  VertragWerte,
  'steigt' | 'steigerungsart' | 'steigerungswert' | 'rhythmus' | 'naechsteErhoehungAm'
>;

/** Ohne Regel wie im Design: Prozent, jährlich. */
export const OHNE_STEIGERUNG: SteigerungWerte = {
  steigt: false,
  steigerungsart: 'PROZENT',
  steigerungswert: '',
  rhythmus: 'JAEHRLICH',
  naechsteErhoehungAm: '',
};

function steigerungWerte(
  regel: VertragAntwort['preissteigerung'],
  waehrung: Waehrung,
): SteigerungWerte {
  if (!regel) {
    return OHNE_STEIGERUNG;
  }
  return {
    steigt: true,
    steigerungsart: regel.art,
    steigerungswert:
      regel.art === 'PROZENT'
        ? (regel.prozent?.toString().replace('.', ',') ?? '')
        : regel.betrag
          ? betragEingabe(regel.betrag, waehrung)
          : '',
    rhythmus: regel.rhythmus,
    naechsteErhoehungAm: regel.naechsteAm,
  };
}

function preisEingabe(gueltigAb: string, betrag: string, automatisch = false): PreisEingabe {
  return {
    gueltigAb: gueltigAb || null,
    betrag: betragLesen(betrag),
    // Nur gesetzt, wenn die Antwort es so lieferte; fehlt es, zählt es als eingetragen.
    ...(automatisch && { automatisch }),
  };
}

function einmalkostenEingabe(zeile: EinmalkostenWerte): EinmalkostenEingabe {
  return {
    bezeichnung: textOderNull(zeile.bezeichnung),
    betrag: betragLesen(zeile.betrag),
    faelligAm: zeile.faelligAm || null,
  };
}

/** Zur Art nur der passende Wert, der andere {@code null} (sonst {@code PassenderWert}). */
function steigerungEingabe(w: VertragWerte): PreissteigerungEingabe | null {
  if (!w.steigt) {
    return null;
  }
  return {
    art: w.steigerungsart,
    prozent: w.steigerungsart === 'PROZENT' ? prozentLesen(w.steigerungswert) : null,
    betrag: w.steigerungsart === 'BETRAG' ? betragLesen(w.steigerungswert) : null,
    rhythmus: w.rhythmus,
    naechsteAm: w.naechsteErhoehungAm || null,
  };
}

/**
 * Anfrage aus den Formularwerten. Leere Felder gehen als {@code null}, denn {@code ""} wäre bei Enums
 * und Datum {@code ANFRAGE_UNGUELTIG} ohne Bezug zum Feld. Beträge sind Zahlen in {@code waehrung}.
 * Der Betrag ist der erste Preis und gilt ab Vertragsbeginn, die Liste folgt ({@code preise[i]} der
 * Feldfehler).
 */
export function anfrageAus(
  w: VertragWerte,
  gespeichert: VertragAntwort | null = null,
): VertragSpeichern {
  return {
    ...(gespeichert && {
      unterbrechungIds: verbleibendeUnterbrechungen(gespeichert, w.entfernteUnterbrechungen).map(
        ({ id }) => id,
      ),
    }),
    anbieter: textOderNull(w.anbieter),
    bezeichnung: textOderNull(w.bezeichnung),
    kategorieId: textOderNull(w.kategorieId),
    vertragsnummer: textOderNull(w.vertragsnummer),
    waehrung: w.waehrung || null,
    preise: [
      preisEingabe(w.beginn, w.betrag),
      ...w.preise.map((preis) => preisEingabe(preis.gueltigAb, preis.betrag, preis.automatisch)),
    ],
    zahlweise: w.zahlweise || null,
    beginn: w.beginn || null,
    zahlungsweg: w.zahlungsweg || null,
    kuendbar: !w.nichtKuendbar,
    laufzeitende: w.laufzeitende || null,
    verlaengerung: w.nichtKuendbar ? null : w.verlaengerung || null,
    kuendigungsfristMonate:
      w.nichtKuendbar || !w.kuendigungsfristMonate ? null : Number(w.kuendigungsfristMonate),
    gekuendigtZum: w.gekuendigt ? w.gekuendigtZum || null : null,
    notiz: textOderNull(w.notiz),
    anteilProzent: prozentLesen(w.anteilProzent),
    einmalkosten: w.einmalkosten.map(einmalkostenEingabe),
    preissteigerung: steigerungEingabe(w),
    preisgarantieBis: w.preisgarantieBis || null,
    erinnerungSonderkuendigung: w.erinnerungSonderkuendigung,
  };
}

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

/**
 * Eigener Text des Formulars für einen Fehler an diesem Feld; {@code undefined}, wenn der allgemeine aus
 * {@code core/fehler} passt. Die Texte zu den Unterbrechungen nennen die übrigen {@code unterbrechungen}.
 */
export function vertragFehlerText(
  feld: VertragFeld,
  { feld: apiFeld, code, parameter }: Feldfehler,
  unterbrechungen: VertragAntwort['unterbrechungen'],
): string | undefined {
  const einmal = einmalkostenTeil(feld);
  if (feld === 'entfernteUnterbrechungen') {
    return UNTERBRECHUNG_UNBEKANNT_TEXT;
  }
  const zuUnterbrechungen = unterbrechungFehlerText(code, unterbrechungen);
  if (zuUnterbrechungen) {
    return zuUnterbrechungen;
  }
  const zahl = ['DecimalMin', 'DecimalMax', 'Digits', UNLESBAR].includes(code);
  if (feld === 'anteilProzent' && zahl) {
    return ANTEIL_TEXT;
  }
  if (apiFeld === 'preissteigerung.prozent' && zahl) {
    return ERHOEHUNG_TEXT;
  }
  if (apiFeld === 'preissteigerung.betrag' && code === UNLESBAR) {
    return PFLICHT_TEXT.betrag;
  }
  switch (code) {
    case 'NotNull':
    case 'NotEmpty':
    case UNLESBAR:
      if (einmal) {
        return EINMALKOSTEN_PFLICHT_TEXT[einmal];
      }
      if (istBetrag(feld)) {
        return PFLICHT_TEXT.betrag;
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
