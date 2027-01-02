import {
  AbgedeckterZeitraumAntwort,
  BankkontoDetailsAntwort,
  Buchungsrichtung,
  Feldfehler,
  MonatsbuchungAntwort,
} from '../../../core/api/api';
import { Dezimal } from '../../../core/dezimal/dezimal';
import {
  anfragePruefen,
  nachkommastellenPruefen,
  textBereinigen,
} from '../../../core/pruefung/pruefung';
import { TextFunktion } from '../../../core/sprache/schluessel';
import { datumText } from '../../../shared/format/datum.pipe';
import {
  betragStellen,
  istLesefehler,
  Zahleingabe,
  zahlEingabeText,
  zahlWert,
} from '../../../shared/format/zahl-eingabe';
import {
  betragFehlerText,
  lesefehlerPruefen,
  UNLESBAR,
} from '../../../shared/formular/zahl-fehler';
import { BuchungAenderungEingabe, BuchungEingabe } from '../buchung.service';

// Werte des Dialogs „Buchung erfassen“ und „Buchung bearbeiten“, die Anfragen daraus, ihre Prüfung und die Texte der
// Feldfehler (BE-1 bis BE-6, BU-1 bis BU-5).

/**
 * Was der Dialog zeigt: {@code neu} erfasst, {@code hand} ändert eine Buchung von Hand ganz (BU-2), {@code auszug}
 * bei einer aus einem Kontoauszug nur den Namen (BU-4).
 */
export type BuchungModus = 'neu' | 'hand' | 'auszug';

export interface BuchungWerte {
  richtung: Buchungsrichtung;
  /** Ohne Vorzeichen (BE-4); wie gelesen. */
  betrag: Zahleingabe;
  /** ISO-Datum aus dem Datumsfeld, leer ohne. */
  datum: string;
  name: string;
  verwendungszweck: string;
  /** Nur bei der ersten Buchung (BE-6), darf im Minus sein. */
  kontostandDavor: Zahleingabe;
  /** Freiwillig (AN-21), leer: ohne Kategorie, die Buchung ist offen. */
  kategorieId: string;
}

export type BuchungFeld = keyof BuchungWerte;

/** Die Felder in der Reihenfolge des Dialogs. */
export const BUCHUNG_FELDER: readonly BuchungFeld[] = [
  'richtung',
  'betrag',
  'datum',
  'name',
  'verwendungszweck',
  'kontostandDavor',
  'kategorieId',
];

/** Beispiele der Platzhalter und Fehlertexte wie in der Spec („z. B. 42,00“, „z. B. 1.250,00“). */
const BETRAG_BEISPIEL = '42';
/** Leer, nicht lesbar oder mehr als zwei Nachkommastellen: „Bitte gib einen gültigen Betrag ein, z. B. 42,00.“ */
const UNGUELTIG = new Set(['NotNull', UNLESBAR, 'Digits']);
const KONTOSTAND_BEISPIEL = '1250';

/** Der Modus zu einer Buchung der Liste; Anfangsbestand und Ausgleich lassen sich nicht öffnen ({@code null}). */
export function modusVon(buchung: MonatsbuchungAntwort): BuchungModus | null {
  if (!buchung.id) {
    return null;
  }
  if (buchung.angabenAenderbar) {
    return 'hand';
  }
  return buchung.nameAenderbar ? 'auszug' : null;
}

/** Vorbelegung beim Erfassen (BE-3): Ausgabe und das heutige Datum (nur vorbelegt, ADR 0010). */
export function leereWerte(heute: string): BuchungWerte {
  return {
    richtung: 'AUSGABE',
    betrag: null,
    datum: heute,
    name: '',
    verwendungszweck: '',
    kontostandDavor: null,
    kategorieId: '',
  };
}

/**
 * Die Werte einer Buchung zum Bearbeiten. Bei einer aus einem Auszug steht im Feld nur ein eigener Name; der Name der
 * Bank ist dann der Platzhalter (BU-4, BU-5).
 */
export function werteAusBuchung(buchung: MonatsbuchungAntwort): BuchungWerte {
  const eigenerName =
    buchung.herkunft === 'IMPORT' && buchung.name === buchung.nameLautBank ? '' : buchung.name;
  return {
    richtung: buchung.richtung ?? 'AUSGABE',
    betrag: buchung.betrag,
    datum: buchung.datum,
    name: eigenerName ?? '',
    verwendungszweck: buchung.verwendungszweck ?? '',
    kontostandDavor: null,
    kategorieId: buchung.kategorie?.id ?? '',
  };
}

/** Heute im Browser als ISO-Datum; nur zum Vorbelegen, die Grenze prüft das Backend. */
export function heuteIso(jetzt = new Date()): string {
  const zwei = (zahl: number) => String(zahl).padStart(2, '0');
  return `${jetzt.getFullYear()}-${zwei(jetzt.getMonth() + 1)}-${zwei(jetzt.getDate())}`;
}

/** Ohne bekannten Kontostand fragt das Erfassen nach dem Kontostand davor (BE-6). */
export function mitKontostandDavor(modus: BuchungModus, konto: BankkontoDetailsAntwort): boolean {
  return modus === 'neu' && konto.ersterBuchungstag === null;
}

/**
 * Der Zeitraum mit Kontoauszug, in dem das Datum liegt (BE-5), sonst {@code null}. Die Zeiträume kommen fertig vom
 * Backend (beide Tage eingeschlossen); ISO-Daten lassen sich als Text vergleichen.
 */
export function zeitraumMitAuszug(
  datum: string,
  zeitraeume: readonly AbgedeckterZeitraumAntwort[],
): AbgedeckterZeitraumAntwort | null {
  return (datum && zeitraeume.find(({ von, bis }) => von <= datum && datum <= bis)) || null;
}

/** Die Anfrage zum Erfassen; was fehlt, ist {@code null} (das zeigt die Prüfung an). */
export function erfassenAnfrage(w: BuchungWerte, erste: boolean): BuchungEingabe {
  return {
    richtung: w.richtung,
    betrag: zahlWert(w.betrag),
    datum: w.datum || null,
    name: textBereinigen(w.name),
    verwendungszweck: textBereinigen(w.verwendungszweck),
    kontostandDavor: erste ? zahlWert(w.kontostandDavor) : null,
    kategorieId: w.kategorieId || null,
  };
}

/**
 * Die Anfrage zum Ändern. Aus einem Auszug gehen die übrigen Angaben wie geliefert mit, ein leerer Name stellt den
 * der Bank wieder her (BU-4). Die Kategorie geht immer mit, unverändert wie geliefert: Nur eine andere zählt im Backend
 * als von Hand gesetzt, so bleibt die Herkunft einer Regel beim Speichern ohne Änderung (AN-11).
 */
export function aendernAnfrage(
  w: BuchungWerte,
  modus: BuchungModus,
  buchung: MonatsbuchungAntwort,
): BuchungAenderungEingabe {
  const geliefert = modus === 'auszug' ? werteAusBuchung(buchung) : w;
  return {
    version: buchung.version ?? 0,
    richtung: geliefert.richtung,
    betrag: zahlWert(geliefert.betrag),
    datum: geliefert.datum || null,
    name: textBereinigen(w.name),
    verwendungszweck: textBereinigen(geliefert.verwendungszweck),
    kategorieId: w.kategorieId || null,
  };
}

const pflicht = (feld: string, wert: unknown): Feldfehler[] =>
  wert === null ? [{ feld, code: 'NotNull', parameter: {} }] : [];

/**
 * Ein Plus vor dem Betrag liest das Zahlenfeld nicht; gemeint ist trotzdem eine Zahl mit Vorzeichen, der Text ist
 * deshalb der von {@code OhneVorzeichen} (BE-4), wie beim Minus aus den Feldregeln.
 */
function mitPlus(feld: string, eingabe: Zahleingabe): Feldfehler[] {
  return istLesefehler(eingabe) && eingabe.text.trim().startsWith('+')
    ? [{ feld, code: 'OhneVorzeichen', parameter: {} }]
    : lesefehlerPruefen(feld, eingabe);
}

/** Zu viele Nachkommastellen nur, wenn das Feld sonst passt. */
function stellenPruefen(
  fehler: Feldfehler[],
  feld: string,
  wert: Dezimal | null,
  waehrung: string,
): Feldfehler[] {
  return fehler.some((f) => f.feld === feld) ? [] : nachkommastellenPruefen(feld, wert, waehrung);
}

/**
 * Feldfehler vor dem Absenden, Pfade wie im Backend: Zahlen, die sich nicht lesen ließen, die Feldregeln der Anfrage,
 * Pflichtfelder, die die Anfrage offen lässt (Name einer Buchung von Hand, Kontostand bei der ersten Buchung), und die
 * Nachkommastellen der Währung. Zukunft und erster Buchungstag prüft nur das Backend (ADR 0010).
 */
export function buchungPruefen(
  w: BuchungWerte,
  modus: BuchungModus,
  konto: BankkontoDetailsAntwort,
  buchung: MonatsbuchungAntwort | null,
): Feldfehler[] {
  if (modus !== 'neu') {
    const anfrage = aendernAnfrage(w, modus, buchung!);
    const fehler = [
      ...(modus === 'hand' ? mitPlus('betrag', w.betrag) : []),
      ...anfragePruefen('BuchungAenderung', anfrage),
      ...(modus === 'hand' ? pflicht('name', anfrage.name) : []),
    ];
    return [...fehler, ...stellenPruefen(fehler, 'betrag', anfrage.betrag, konto.waehrung)];
  }
  const erste = mitKontostandDavor(modus, konto);
  const anfrage = erfassenAnfrage(w, erste);
  const fehler = [
    ...mitPlus('betrag', w.betrag),
    ...(erste ? lesefehlerPruefen('kontostandDavor', w.kontostandDavor) : []),
    ...anfragePruefen('BuchungAnfrage', anfrage),
  ];
  if (erste && !fehler.some((f) => f.feld === 'kontostandDavor')) {
    fehler.push(...pflicht('kontostandDavor', anfrage.kontostandDavor));
  }
  return [
    ...fehler,
    ...stellenPruefen(fehler, 'betrag', anfrage.betrag, konto.waehrung),
    ...stellenPruefen(fehler, 'kontostandDavor', anfrage.kontostandDavor, konto.waehrung),
  ];
}

/** Die {@code id} des Eingabefelds; Fehler und Hinweis hängen {@code -fehler} bzw. {@code -hinweis} an. */
export function buchungFeldId(feld: BuchungFeld): string {
  return `buchung-${feld}`;
}

/** Das Feld des Dialogs zum Pfad eines Feldfehlers; {@code version} hat keines. */
export function buchungFeld(pfad: string): BuchungFeld | undefined {
  return (BUCHUNG_FELDER as readonly string[]).includes(pfad) ? (pfad as BuchungFeld) : undefined;
}

/** Ein Beispielbetrag im Format und mit den Nachkommastellen der Währung, z. B. „42,00“. */
export function beispielBetrag(
  art: 'betrag' | 'kontostand',
  format: string,
  waehrung: string,
): string {
  const wert = art === 'betrag' ? BETRAG_BEISPIEL : KONTOSTAND_BEISPIEL;
  return zahlEingabeText(wert, format, 'betrag', betragStellen(waehrung));
}

/**
 * Eigener Text des Dialogs für einen Fehler an diesem Feld (Spec „Felder und Prüfungen“); {@code undefined}, wenn der
 * allgemeine aus {@code core/fehler} passt (Länge, Vorzeichen, Nachkommastellen).
 */
export function buchungFehlerText(
  feld: BuchungFeld,
  fehler: Feldfehler,
  format: string,
  waehrung: string,
  text: TextFunktion,
): string | undefined {
  const { code, parameter } = fehler;
  switch (feld) {
    case 'betrag':
      return UNGUELTIG.has(code) || code === 'Positive'
        ? text('gemeinsam.zahl.betragUngueltig', {
            beispiel: beispielBetrag('betrag', format, waehrung),
          })
        : betragFehlerText(fehler, format, betragStellen(waehrung), text);
    case 'kontostandDavor':
      return UNGUELTIG.has(code)
        ? text('finanzen.buchung.fehler.kontostand', {
            beispiel: beispielBetrag('kontostand', format, waehrung),
          })
        : betragFehlerText(fehler, format, betragStellen(waehrung), text);
    case 'datum':
      return datumFehlerText(code, parameter, format, text);
    case 'name':
      return code === 'NotNull' ? text('finanzen.buchung.fehler.name') : undefined;
    case 'kategorieId':
      return code === 'Unbekannt' ? text('finanzen.buchung.fehler.kategorie') : undefined;
    default:
      return undefined;
  }
}

function datumFehlerText(
  code: string,
  parameter: Feldfehler['parameter'],
  format: string,
  text: TextFunktion,
): string | undefined {
  switch (code) {
    case 'NotNull':
      return text('finanzen.buchung.fehler.datum');
    case 'DatumInZukunft':
      return text('finanzen.buchung.fehler.zukunft');
    case 'VorErstemBuchungstag':
      return text('finanzen.buchung.fehler.vorErstemTag', {
        datum: datumText(String(parameter['ab']), format),
      });
    default:
      return undefined;
  }
}
