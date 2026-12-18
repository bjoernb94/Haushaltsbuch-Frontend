import { Dezimal } from '../../core/dezimal/dezimal';
import {
  Erhoehungsrhythmus,
  Kuendigung,
  Kuendigungsart,
  Preisaenderung,
  Preiszeilenart,
  Prognosepreis,
  Unterbrechungsart,
  Verlaengerung,
  VertragPreissteigerungAntwort,
  VertragAntwort,
  VertragPreisAntwort,
  VertragKategorieAntwort,
  VertragKategorieSchluessel,
  VertragUnterbrechungAntwort,
  Vertragsstatus,
  VertragsuebersichtAntwort,
  Zahlungsweg,
  Zahlweise,
} from '../../core/api/api';
import { ChipSymbol, ChipTon } from '../../shared/chip/chip';
import { geldText } from '../../shared/format/betrag.pipe';
import { datumText } from '../../shared/format/datum.pipe';

// Texte je Code, wie im Design. Record stellt sicher, dass kein Code vergessen wird.

export const ZAHLWEISE_TEXT: Record<Zahlweise, string> = {
  MONATLICH: 'monatlich',
  VIERTELJAEHRLICH: 'vierteljährlich',
  HALBJAEHRLICH: 'halbjährlich',
  JAEHRLICH: 'jährlich',
};

/** Für „586,80 €/Jahr“. */
export const ZAHLWEISE_EINHEIT: Record<Zahlweise, string> = {
  MONATLICH: 'Monat',
  VIERTELJAEHRLICH: 'Quartal',
  HALBJAEHRLICH: 'Halbjahr',
  JAEHRLICH: 'Jahr',
};

export const RHYTHMUS_TEXT: Record<Erhoehungsrhythmus, string> = {
  VIERTELJAEHRLICH: 'vierteljährlich',
  HALBJAEHRLICH: 'halbjährlich',
  JAEHRLICH: 'jährlich',
  ZWEIJAEHRLICH: 'alle 2 Jahre',
  DREIJAEHRLICH: 'alle 3 Jahre',
};

export const ZAHLUNGSWEG_TEXT: Record<Zahlungsweg, string> = {
  LASTSCHRIFT: 'Lastschrift',
  KREDITKARTE: 'Kreditkarte',
  PAYPAL: 'PayPal',
  WERO: 'Wero',
  UEBERWEISUNG: 'Überweisung',
  DAUERAUFTRAG: 'Dauerauftrag',
};

export const VERLAENGERUNG_TEXT: Record<Verlaengerung, string> = {
  ZAHLUNGSINTERVALL: 'Jederzeit zum Ende des Zahlungsintervalls',
  MONATLICH: 'Nach Laufzeitende monatlich',
  ZWOELF_MONATE: 'Nach Laufzeitende um 12 Monate',
  KEINE: 'Keine, Vertrag endet',
};

export const STATUS_TEXT: Record<Vertragsstatus, string> = {
  NICHT_BEGONNEN: 'Noch nicht begonnen',
  AKTIV: 'Aktiv',
  GEKUENDIGT: 'Gekündigt',
  UNTERBROCHEN: 'Unterbrochen',
  BEENDET: 'Beendet',
  STORNIERT: 'Storniert',
};

const KATEGORIE_TEXT: Record<VertragKategorieSchluessel, string> = {
  STREAMING_ABOS: 'Streaming & Abos',
  SOFTWARE_APPS: 'Software & Apps',
  VERSICHERUNG: 'Versicherung',
  MOBILFUNK_INTERNET: 'Mobilfunk & Internet',
  MITGLIEDSCHAFTEN: 'Mitgliedschaften',
  GEBUEHREN_BEITRAEGE: 'Gebühren & Beiträge',
  SONSTIGES: 'Sonstiges',
};

/** Standardkategorien haben einen Schlüssel, eigene Kategorien einen Namen. */
export function kategorieText({ schluessel, name }: VertragKategorieAntwort): string {
  return schluessel ? KATEGORIE_TEXT[schluessel] : (name ?? '');
}

export function vertragName(vertrag: { bezeichnung: string | null; anbieter: string }): string {
  return vertrag.bezeichnung || vertrag.anbieter;
}

interface KuendigungAnzeige {
  text: string;
  /** Zusatztext unter dem Badge, leer wenn es keinen gibt. */
  zusatz: string;
  ton: ChipTon;
  symbol: ChipSymbol | null;
}

/**
 * Chip einer Kündigungsfrist (Baustein Chips, DS-01): dringend Warnung mit Symbol, sonst Neutral; Erfolg nie, denn
 * eine Frist ist eine Aufgabe. {@code dringend} setzt das Backend (ADR 0010). Gilt für Liste, Details und Startseite.
 */
export function fristChip(dringend: boolean): Pick<KuendigungAnzeige, 'ton' | 'symbol'> {
  return dringend ? { ton: 'warnung', symbol: 'warnung' } : { ton: 'neutral', symbol: null };
}

/** Hinweis einer dringenden Frist; in den Details als kleine Zeile über „bis …“. */
export const JETZT_KUENDIGEN = 'Jetzt kündigen';

/** Text einer dringenden Frist, damit sie auch ohne Farbe auffällt: „Jetzt kündigen: bis 30.11.2026“. */
export function jetztKuendigenText(kuendigenBis: string | null, format: string): string {
  return `${JETZT_KUENDIGEN}: bis ${datumText(kuendigenBis, format)}`;
}

const NEUTRAL = { ton: 'neutral', symbol: null } as const;

/** Dauer der hinterlegten Frist für die Details, {@code null} ohne Angabe. */
export function fristDauerText(fristMonate: number | null): string | null {
  switch (fristMonate) {
    case null:
      return null;
    case 0:
      return 'ohne';
    case 1:
      return '1 Monat';
    default:
      return `${fristMonate} Monate`;
  }
}

const KUENDIGUNG_ANZEIGE: Record<
  Kuendigungsart,
  (k: Kuendigung, format: string) => KuendigungAnzeige
> = {
  KUENDIGEN_BIS: (k, format) => ({
    text: k.dringend
      ? jetztKuendigenText(k.kuendigenBis, format)
      : `Kündbar bis ${datumText(k.kuendigenBis, format)}`,
    zusatz: `Vertrag endet zum ${datumText(k.zum, format)}`,
    ...fristChip(k.dringend),
  }),
  MONATLICH_KUENDBAR: (k, format) => ({
    text: 'Monatlich kündbar',
    zusatz: `Kündbar zum ${datumText(k.zum, format)}`,
    ...NEUTRAL,
  }),
  ENDET: (k, format) => ({
    text: `Endet am ${datumText(k.zum, format)}`,
    zusatz: 'Verlängert sich nicht',
    ...NEUTRAL,
  }),
  KEINE_LAUFZEIT: () => ({ text: 'Kein Termin bekannt', zusatz: '', ...NEUTRAL }),
  NICHT_KUENDBAR: () => ({ text: 'Nicht kündbar', zusatz: 'Pflichtbeitrag', ...NEUTRAL }),
  GEKUENDIGT: (k, format) => ({
    text: `Gekündigt zum ${datumText(k.zum, format)}`,
    zusatz: '',
    ...NEUTRAL,
  }),
  WIEDER_AB: (k, format) => ({
    text: `Wieder ab ${datumText(k.zum, format)}`,
    zusatz: 'Gekündigt, wird wieder aufgenommen',
    ...NEUTRAL,
  }),
  BEENDET: () => ({ text: 'Beendet', zusatz: '', ...NEUTRAL }),
  STORNIERT: () => ({ text: 'Storniert', zusatz: '', ...NEUTRAL }),
};

/** Badge aus {@code berechnet.kuendigung}; Termine und Art kommen vom Backend (ADR 0010). */
export function kuendigungAnzeige(kuendigung: Kuendigung, format: string): KuendigungAnzeige {
  return KUENDIGUNG_ANZEIGE[kuendigung.art](kuendigung, format);
}

/** Als Fließtext: „Kündbar bis 30.11.2026. Vertrag endet zum 31.12.2026“. */
export function kuendigungText(kuendigung: Kuendigung, format: string): string {
  const { text, zusatz } = kuendigungAnzeige(kuendigung, format);
  return zusatz ? `${text}. ${zusatz}` : text;
}

const PREISZEILE_ZUSATZ: Record<Preiszeilenart, string> = {
  FRUEHER: '',
  AKTUELL: ' · aktuell',
  ANGEKUENDIGT: ' · angekündigt',
};

/** Kennzeichen eines vom Backend aus der Preissteigerung angelegten Preises (ADR 0022). */
export const AUTOMATISCH_TEXT = 'automatisch';

/** Etikett einer Zeile der Preisliste im Formular nach ihrer Art in der Vorschau. */
export const PREISZEILE_ETIKETT: Record<Preiszeilenart, string | null> = {
  FRUEHER: null,
  AKTUELL: 'aktuell',
  ANGEKUENDIGT: 'angekündigt',
};

/** Kennzeichen einer seit dem letzten Speichern fälligen, nur errechneten Stufe. */
export const ERRECHNET_TEXT = 'errechnet';

/** „ab 01.01.2026: 586,80 € · aktuell“, dazu „· automatisch“. */
export function preisText(
  {
    gueltigAb,
    betrag,
    art,
    automatisch,
  }: Pick<VertragPreisAntwort, 'gueltigAb' | 'betrag' | 'art'> & { automatisch?: boolean },
  waehrung: string,
  format: string,
): string {
  const kennzeichen = automatisch ? ` · ${AUTOMATISCH_TEXT}` : '';
  return `ab ${datumText(gueltigAb, format)}: ${geldText(betrag, waehrung, format)}${PREISZEILE_ZUSATZ[art]}${kennzeichen}`;
}

/** „ab 12.11.2026: 110,40 € · aktuell · errechnet“ für einen Punkt {@code ERRECHNET} des Verlaufs. */
export function errechnetText(
  { ab, betrag }: Prognosepreis,
  aktuell: boolean,
  waehrung: string,
  format: string,
): string {
  return `ab ${datumText(ab, format)}: ${geldText(betrag, waehrung, format)}${aktuell ? ' · aktuell' : ''} · ${ERRECHNET_TEXT}`;
}

/** „ab 01.01.2027: 601,47 € · Prognose“. */
export function prognoseText(
  { ab, betrag }: Prognosepreis,
  waehrung: string,
  format: string,
): string {
  return `ab ${datumText(ab, format)}: ${geldText(betrag, waehrung, format)} · Prognose`;
}

/**
 * Statt „Beginn – Ende“: Status, Vertragsende, Tag der Wiederaufnahme ({@code kuendigung.zum}) und
 * aktueller Beginn kommen vom Backend (ADR 0010). Beendete zeigen die ganze Zeit ab {@code beginn}.
 */
export function laufzeitZeile({ beginn, berechnet }: VertragAntwort, format: string): string {
  switch (berechnet.status) {
    case 'NICHT_BEGONNEN':
      return `Beginnt am ${datumText(beginn, format)}`;
    case 'UNTERBROCHEN':
      return `Gekündigt, wieder ab ${datumText(berechnet.kuendigung.zum, format)}`;
    case 'BEENDET':
      return `${datumText(beginn, format)} – ${datumText(berechnet.vertragsende, format)}`;
    case 'STORNIERT':
      return `Storniert, Beginn wäre ${datumText(beginn, format)}`;
    default:
      return berechnet.aktuellerBeginn > beginn
        ? `Wieder seit ${datumText(berechnet.aktuellerBeginn, format)}`
        : `Seit ${datumText(beginn, format)}`;
  }
}

/** Beendet, storniert oder unterbrochen: in der Liste ausgegraut. */
export function vorbei({ status }: VertragAntwort['berechnet']): boolean {
  return status === 'BEENDET' || status === 'STORNIERT' || status === 'UNTERBROCHEN';
}

/** „Gekündigt zum 31.05.2026.“ bzw. „Beendet am …“ für einen Vertrag, der sich wieder aufnehmen lässt. */
export function endeText(
  { status, vertragsende }: VertragAntwort['berechnet'],
  format: string,
): string {
  return `${status === 'BEENDET' ? 'Beendet am' : 'Gekündigt zum'} ${datumText(vertragsende, format)}.`;
}

export const UNTERBRECHUNG_ART_TEXT: Record<Unterbrechungsart, string> = {
  KUENDIGUNG: 'Gekündigt, danach wieder aufgenommen',
};

/** „01.06.2025 – 31.08.2025“. */
export function zeitraumText(
  { von, bis }: Pick<VertragUnterbrechungAntwort, 'von' | 'bis'>,
  format: string,
): string {
  return `${datumText(von, format)} – ${datumText(bis, format)}`;
}

/** Info an „Unterbrechungen“ in den Details. */
export const INFO_UNTERBRECHUNG = [
  'In einer Unterbrechung wird nichts abgebucht.',
  'Preise und Erhöhungen gelten nach Kalender weiter.',
];

/** Info zu einer Kennzahl, wenn das Backend {@code hatAnteile} meldet. */
export const INFO_NUR_ANTEIL = 'Bei geteilten Verträgen zählt nur dein Anteil.';

/** Info zu „Kosten pro Monat“, wenn das Backend {@code hatNichtBegonnene} meldet. */
export const INFO_OHNE_NICHT_BEGONNENE =
  'Verträge, die erst später beginnen, sind noch nicht enthalten.';

/** Info zu „Kosten im Jahr“; die Prognose nur, wenn das Backend {@code kostenImJahrMitPrognose} meldet. */
export const INFO_KALENDERJAHR = 'Alle Abbuchungen im Kalenderjahr.';
export const INFO_KALENDERJAHR_MIT_PROGNOSE =
  'Alle Abbuchungen im Kalenderjahr, inklusive Prognose.';

/** Info an jeder Kennzahl der Übersicht, wenn das Backend {@code unvollstaendig} meldet (kein Kurs). */
export const INFO_UNVOLLSTAENDIG =
  'Nicht alle Werte konnten aufgrund technischer Probleme berücksichtigt werden.';

/**
 * Wie die Summen der Übersicht umgerechnet sind: „Stand heute“ (Kosten pro Monat) zum Kurs vom {@code kursVom}, die
 * im Jahr zum Kurs ihres Tages (Abbuchung bzw. Fälligkeit der Einmalkosten), künftige zum neuesten. Die Flags gelten
 * für alle Summen einer Antwort (ADR 0033 im Backend), daher an jeder Kennzahl.
 */
export function infoUmrechnung(
  uebersicht: VertragsuebersichtAntwort | null | undefined,
  kennzahl: 'monat' | 'jahr' | 'einmal',
  format: string,
): string[] {
  if (!uebersicht) {
    return [];
  }
  const { umgerechnet, unvollstaendig, kursVom } = uebersicht;
  const waehrung = uebersicht.kostenProMonat.waehrung;
  const kurs = datumText(kursVom, format);
  const tag = kennzahl === 'einmal' ? 'Fälligkeitstags' : 'Abbuchungstags';
  const saetze: string[] = [];
  if (umgerechnet && kursVom) {
    saetze.push(
      kennzahl === 'monat'
        ? `Beträge in anderen Währungen sind zum Kurs vom ${kurs} in ${waehrung} umgerechnet.`
        : `Beträge in anderen Währungen sind zum Kurs des jeweiligen ${tag} in ${waehrung} umgerechnet, künftige zum Kurs vom ${kurs}.`,
    );
  }
  if (unvollstaendig) {
    saetze.push(INFO_UNVOLLSTAENDIG);
  }
  return saetze;
}

// Rundung: Das Backend rundet erst bei der Ausgabe, verbindlich ist nur der Betrag je Abbuchung. Die
// SPA erklärt oder korrigiert die Abweichung nicht (ADR 0010). Nie am Betrag je Abbuchung selbst.

/** Info an einem umgerechneten Wert (pro Monat, im Jahr, Anteil, Summen). */
export const INFO_RUNDUNG =
  'Gerundet, kann um wenige Cent abweichen. Verbindlich ist der Betrag je Abbuchung.';

/** Info an „Kosten pro Monat“ der Details; gilt für alle umgerechneten Werte dort, auch im Tab Kosten. */
export const INFO_RUNDUNG_DETAILS =
  'Umgerechnete Werte (pro Monat, im Jahr, dein Anteil) sind gerundet und können um wenige Cent abweichen. Verbindlich ist der Betrag je Abbuchung.';

/** Info an der Prognose; dort steht schon, dass es keine Abbuchung ist. */
export const INFO_RUNDUNG_PROGNOSE =
  'Prognosewerte sind gerundet und können um wenige Cent abweichen.';

/**
 * „33,3“: Prozent wie vom Backend, beim Anteil höchstens eine Nachkommastelle, bei der Erhöhung
 * zwei („2,75“).
 */
export function prozentText(wert: Dezimal, format: string, stellen = 1): string {
  return new Intl.NumberFormat(format, { maximumFractionDigits: stellen }).format(
    wert as Intl.StringNumericLiteral,
  );
}

/** „Jährlich um 2,5 %“, ohne Datum: {@code naechsteAm} ist nur der Anker im Rhythmus. */
export function steigerungText(
  { art, prozent, betrag, rhythmus }: VertragPreissteigerungAntwort,
  waehrung: string,
  format: string,
): string {
  const um =
    art === 'PROZENT'
      ? `${prozentText(prozent ?? '0', format, 2)} %`
      : geldText(betrag!, waehrung, format);
  const text = `${RHYTHMUS_TEXT[rhythmus]} um ${um}`;
  return text[0].toUpperCase() + text.slice(1);
}

export const PREISAENDERUNG_ART_TEXT: Record<Preisaenderung['art'], string> = {
  ANGEKUENDIGT: 'angekündigt',
  PROGNOSE: 'Prognose',
};
