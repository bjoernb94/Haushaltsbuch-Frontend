import { computed, inject, Signal } from '@angular/core';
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
import { FormatZustand } from '../../core/sprache/format-zustand';
import { Schluessel, TextFunktion } from '../../core/sprache/schluessel';
import { SpracheZustand } from '../../core/sprache/sprache-zustand';
import { ChipSymbol, ChipTon } from '../../shared/chip/chip';
import { geldText } from '../../shared/format/betrag.pipe';
import { datumText } from '../../shared/format/datum.pipe';

/** Was jede Anzeige braucht: Texte der Sprache, Datum und Beträge im Format. */
export interface Darstellung {
  format: string;
  text: TextFunktion;
}

/**
 * Aktuelle Sprache und aktuelles Format (Injection-Kontext). Wer sie in einem {@code computed()} liest, rechnet nach
 * einem Wechsel von beiden neu: Das Format ist Teil des Werts, die Sprache liest {@code text()} beim Aufruf.
 */
export function aktuelleDarstellung(): Signal<Darstellung> {
  const sprache = inject(SpracheZustand);
  const format = inject(FormatZustand).aktuell;
  const text: TextFunktion = (schluessel, platzhalter) => sprache.text(schluessel, platzhalter);
  return computed(() => ({ format: format(), text }));
}

// Schlüssel je Code. Record stellt sicher, dass kein Code vergessen wird, und gibt den Auswahlfeldern ihre Reihenfolge.

export const ZAHLWEISE_TEXT: Record<Zahlweise, Schluessel> = {
  MONATLICH: 'gemeinsam.zahlweise.MONATLICH',
  VIERTELJAEHRLICH: 'gemeinsam.zahlweise.VIERTELJAEHRLICH',
  HALBJAEHRLICH: 'gemeinsam.zahlweise.HALBJAEHRLICH',
  JAEHRLICH: 'gemeinsam.zahlweise.JAEHRLICH',
};

/** Für „586,80 €/Jahr“. */
export const ZAHLWEISE_EINHEIT: Record<Zahlweise, Schluessel> = {
  MONATLICH: 'gemeinsam.zahlweiseEinheit.MONATLICH',
  VIERTELJAEHRLICH: 'gemeinsam.zahlweiseEinheit.VIERTELJAEHRLICH',
  HALBJAEHRLICH: 'gemeinsam.zahlweiseEinheit.HALBJAEHRLICH',
  JAEHRLICH: 'gemeinsam.zahlweiseEinheit.JAEHRLICH',
};

export const RHYTHMUS_TEXT: Record<Erhoehungsrhythmus, Schluessel> = {
  VIERTELJAEHRLICH: 'gemeinsam.erhoehungsrhythmus.VIERTELJAEHRLICH',
  HALBJAEHRLICH: 'gemeinsam.erhoehungsrhythmus.HALBJAEHRLICH',
  JAEHRLICH: 'gemeinsam.erhoehungsrhythmus.JAEHRLICH',
  ZWEIJAEHRLICH: 'gemeinsam.erhoehungsrhythmus.ZWEIJAEHRLICH',
  DREIJAEHRLICH: 'gemeinsam.erhoehungsrhythmus.DREIJAEHRLICH',
};

export const ZAHLUNGSWEG_TEXT: Record<Zahlungsweg, Schluessel> = {
  LASTSCHRIFT: 'gemeinsam.zahlungsweg.LASTSCHRIFT',
  KREDITKARTE: 'gemeinsam.zahlungsweg.KREDITKARTE',
  PAYPAL: 'gemeinsam.zahlungsweg.PAYPAL',
  WERO: 'gemeinsam.zahlungsweg.WERO',
  UEBERWEISUNG: 'gemeinsam.zahlungsweg.UEBERWEISUNG',
  DAUERAUFTRAG: 'gemeinsam.zahlungsweg.DAUERAUFTRAG',
};

export const VERLAENGERUNG_TEXT: Record<Verlaengerung, Schluessel> = {
  ZAHLUNGSINTERVALL: 'gemeinsam.verlaengerung.ZAHLUNGSINTERVALL',
  MONATLICH: 'gemeinsam.verlaengerung.MONATLICH',
  ZWOELF_MONATE: 'gemeinsam.verlaengerung.ZWOELF_MONATE',
  KEINE: 'gemeinsam.verlaengerung.KEINE',
};

export const STATUS_TEXT: Record<Vertragsstatus, Schluessel> = {
  NICHT_BEGONNEN: 'gemeinsam.vertragsstatus.NICHT_BEGONNEN',
  AKTIV: 'gemeinsam.vertragsstatus.AKTIV',
  GEKUENDIGT: 'gemeinsam.vertragsstatus.GEKUENDIGT',
  UNTERBROCHEN: 'gemeinsam.vertragsstatus.UNTERBROCHEN',
  BEENDET: 'gemeinsam.vertragsstatus.BEENDET',
  STORNIERT: 'gemeinsam.vertragsstatus.STORNIERT',
};

const KATEGORIE_TEXT: Record<VertragKategorieSchluessel, Schluessel> = {
  STREAMING_ABOS: 'gemeinsam.vertragskategorie.STREAMING_ABOS',
  SOFTWARE_APPS: 'gemeinsam.vertragskategorie.SOFTWARE_APPS',
  VERSICHERUNG: 'gemeinsam.vertragskategorie.VERSICHERUNG',
  MOBILFUNK_INTERNET: 'gemeinsam.vertragskategorie.MOBILFUNK_INTERNET',
  MITGLIEDSCHAFTEN: 'gemeinsam.vertragskategorie.MITGLIEDSCHAFTEN',
  GEBUEHREN_BEITRAEGE: 'gemeinsam.vertragskategorie.GEBUEHREN_BEITRAEGE',
  SONSTIGES: 'gemeinsam.vertragskategorie.SONSTIGES',
};

/** Standardkategorien haben einen Schlüssel, eigene Kategorien einen Namen, der bleibt, wie er ist. */
export function kategorieText(
  { schluessel, name }: VertragKategorieAntwort,
  text: TextFunktion,
): string {
  return schluessel ? text(KATEGORIE_TEXT[schluessel]) : (name ?? '');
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
export const JETZT_KUENDIGEN: Schluessel = 'gemeinsam.kuendigung.jetztKuendigen';

/** Text einer dringenden Frist, damit sie auch ohne Farbe auffällt: „Jetzt kündigen: bis 30.11.2026“. */
export function jetztKuendigenText(
  kuendigenBis: string | null,
  { text, format }: Darstellung,
): string {
  return text('gemeinsam.kuendigung.jetztKuendigenBis', {
    datum: datumText(kuendigenBis, format),
  });
}

const NEUTRAL = { ton: 'neutral', symbol: null } as const;

/** Dauer der hinterlegten Frist für die Details, {@code null} ohne Angabe. */
export function fristDauerText(fristMonate: number | null, text: TextFunktion): string | null {
  return fristMonate === null ? null : text('vertrag.frist.dauer', { monate: fristMonate });
}

const KUENDIGUNG_ANZEIGE: Record<
  Kuendigungsart,
  (k: Kuendigung, d: Darstellung) => KuendigungAnzeige
> = {
  KUENDIGEN_BIS: (k, d) => ({
    text: k.dringend
      ? jetztKuendigenText(k.kuendigenBis, d)
      : d.text('gemeinsam.kuendigung.kuendbarBis', { datum: datumText(k.kuendigenBis, d.format) }),
    zusatz: d.text('gemeinsam.kuendigung.endetZum', { datum: datumText(k.zum, d.format) }),
    ...fristChip(k.dringend),
  }),
  MONATLICH_KUENDBAR: (k, d) => ({
    text: d.text('gemeinsam.kuendigung.monatlich'),
    zusatz: d.text('gemeinsam.kuendigung.kuendbarZum', { datum: datumText(k.zum, d.format) }),
    ...NEUTRAL,
  }),
  ENDET: (k, d) => ({
    text: d.text('gemeinsam.kuendigung.endetAm', { datum: datumText(k.zum, d.format) }),
    zusatz: d.text('gemeinsam.kuendigung.verlaengertNicht'),
    ...NEUTRAL,
  }),
  KEINE_LAUFZEIT: (_k, d) => ({
    text: d.text('gemeinsam.kuendigung.keinTermin'),
    zusatz: '',
    ...NEUTRAL,
  }),
  NICHT_KUENDBAR: (_k, d) => ({
    text: d.text('gemeinsam.kuendigung.nichtKuendbar'),
    zusatz: d.text('gemeinsam.kuendigung.pflichtbeitrag'),
    ...NEUTRAL,
  }),
  GEKUENDIGT: (k, d) => ({
    text: d.text('gemeinsam.kuendigung.gekuendigtZum', { datum: datumText(k.zum, d.format) }),
    zusatz: '',
    ...NEUTRAL,
  }),
  WIEDER_AB: (k, d) => ({
    text: d.text('gemeinsam.kuendigung.wiederAb', { datum: datumText(k.zum, d.format) }),
    zusatz: d.text('gemeinsam.kuendigung.wirdWiederAufgenommen'),
    ...NEUTRAL,
  }),
  BEENDET: (_k, d) => ({ text: d.text(STATUS_TEXT.BEENDET), zusatz: '', ...NEUTRAL }),
  STORNIERT: (_k, d) => ({ text: d.text(STATUS_TEXT.STORNIERT), zusatz: '', ...NEUTRAL }),
};

/** Badge aus {@code berechnet.kuendigung}; Termine und Art kommen vom Backend (ADR 0010). */
export function kuendigungAnzeige(kuendigung: Kuendigung, d: Darstellung): KuendigungAnzeige {
  return KUENDIGUNG_ANZEIGE[kuendigung.art](kuendigung, d);
}

/** Als Fließtext: „Kündbar bis 30.11.2026. Vertrag endet zum 31.12.2026“. */
export function kuendigungText(kuendigung: Kuendigung, d: Darstellung): string {
  const { text, zusatz } = kuendigungAnzeige(kuendigung, d);
  return zusatz ? `${text}. ${zusatz}` : text;
}

/** Kennzeichen eines vom Backend aus der Preissteigerung angelegten Preises (ADR 0022). */
export const AUTOMATISCH_TEXT: Schluessel = 'gemeinsam.preisart.AUTOMATISCH';

/** Etikett eines Preises nach seiner Art, in den Details und in der Preisliste des Formulars; frühere haben keins. */
export const PREISZEILE_ETIKETT: Record<Preiszeilenart, Schluessel | null> = {
  FRUEHER: null,
  AKTUELL: 'gemeinsam.preisart.AKTUELL',
  ANGEKUENDIGT: 'gemeinsam.preisart.ANGEKUENDIGT',
};

/** Kennzeichen einer seit dem letzten Speichern fälligen, nur errechneten Stufe. */
export const ERRECHNET_TEXT: Schluessel = 'gemeinsam.preisart.ERRECHNET';

/** „ab 01.01.2026: 586,80 €“, dahinter die Kennzeichen mit „ · “. */
function preisZeile(
  ab: string,
  betrag: Dezimal,
  kennzeichen: (Schluessel | null)[],
  waehrung: string,
  { text, format }: Darstellung,
): string {
  const preis = text('vertrag.preis.abBetrag', {
    datum: datumText(ab, format),
    betrag: geldText(betrag, waehrung, format),
  });
  return [preis, ...kennzeichen.filter((k) => k !== null).map((k) => text(k))].join(' · ');
}

/** „ab 01.01.2026: 586,80 € · aktuell“, dazu „· automatisch“. */
export function preisText(
  {
    gueltigAb,
    betrag,
    art,
    automatisch,
  }: Pick<VertragPreisAntwort, 'gueltigAb' | 'betrag' | 'art'> & { automatisch?: boolean },
  waehrung: string,
  d: Darstellung,
): string {
  const kennzeichen = [PREISZEILE_ETIKETT[art], automatisch ? AUTOMATISCH_TEXT : null];
  return preisZeile(gueltigAb, betrag, kennzeichen, waehrung, d);
}

/** „ab 12.11.2026: 110,40 € · aktuell · errechnet“ für einen Punkt {@code ERRECHNET} des Verlaufs. */
export function errechnetText(
  { ab, betrag }: Prognosepreis,
  aktuell: boolean,
  waehrung: string,
  d: Darstellung,
): string {
  const kennzeichen = [aktuell ? PREISZEILE_ETIKETT.AKTUELL : null, ERRECHNET_TEXT];
  return preisZeile(ab, betrag, kennzeichen, waehrung, d);
}

/** „ab 01.01.2027: 601,47 € · Prognose“. */
export function prognoseText(
  { ab, betrag }: Prognosepreis,
  waehrung: string,
  d: Darstellung,
): string {
  return preisZeile(ab, betrag, ['gemeinsam.preisart.PROGNOSE'], waehrung, d);
}

/**
 * Statt „Beginn – Ende“: Status, Vertragsende, Tag der Wiederaufnahme ({@code kuendigung.zum}) und
 * aktueller Beginn kommen vom Backend (ADR 0010). Beendete zeigen die ganze Zeit ab {@code beginn}.
 */
export function laufzeitZeile({ beginn, berechnet }: VertragAntwort, d: Darstellung): string {
  const { text, format } = d;
  switch (berechnet.status) {
    case 'NICHT_BEGONNEN':
      return text('vertrag.laufzeit.beginntAm', { datum: datumText(beginn, format) });
    case 'UNTERBROCHEN':
      return text('vertrag.laufzeit.gekuendigtWiederAb', {
        datum: datumText(berechnet.kuendigung.zum, format),
      });
    case 'BEENDET':
      return `${datumText(beginn, format)} – ${datumText(berechnet.vertragsende, format)}`;
    case 'STORNIERT':
      return text('vertrag.laufzeit.storniertBeginn', { datum: datumText(beginn, format) });
    default:
      return seitText(beginn, berechnet.aktuellerBeginn, d);
  }
}

/** „Seit 01.04.2023“, nach einer Wiederaufnahme „Wieder seit 01.09.2025“. */
export function seitText(
  beginn: string,
  aktuellerBeginn: string,
  { text, format }: Darstellung,
): string {
  return aktuellerBeginn > beginn
    ? text('vertrag.laufzeit.wiederSeit', { datum: datumText(aktuellerBeginn, format) })
    : text('vertrag.laufzeit.seit', { datum: datumText(beginn, format) });
}

/** Beendet, storniert oder unterbrochen: in der Liste ausgegraut. */
export function vorbei({ status }: VertragAntwort['berechnet']): boolean {
  return status === 'BEENDET' || status === 'STORNIERT' || status === 'UNTERBROCHEN';
}

/** „Gekündigt zum 31.05.2026.“ bzw. „Beendet am …“ für einen Vertrag, der sich wieder aufnehmen lässt. */
export function endeText(
  { status, vertragsende }: VertragAntwort['berechnet'],
  { text, format }: Darstellung,
): string {
  return text(
    status === 'BEENDET' ? 'vertrag.laufzeit.beendetAm' : 'vertrag.laufzeit.gekuendigtZum',
    { datum: datumText(vertragsende, format) },
  );
}

export const UNTERBRECHUNG_ART_TEXT: Record<Unterbrechungsart, Schluessel> = {
  KUENDIGUNG: 'gemeinsam.unterbrechungsart.KUENDIGUNG',
};

/** „01.06.2025 – 31.08.2025“. */
export function zeitraumText(
  { von, bis }: Pick<VertragUnterbrechungAntwort, 'von' | 'bis'>,
  format: string,
): string {
  return `${datumText(von, format)} – ${datumText(bis, format)}`;
}

/** Info an „Unterbrechungen“ in den Details. */
export const INFO_UNTERBRECHUNG: readonly Schluessel[] = [
  'vertrag.info.unterbrechungAbbuchung',
  'vertrag.info.unterbrechungPreise',
];

/** Info zu einer Kennzahl, wenn das Backend {@code hatAnteile} meldet. */
export const INFO_NUR_ANTEIL: Schluessel = 'vertrag.info.nurAnteil';

/** Info zu „Kosten pro Monat“, wenn das Backend {@code hatNichtBegonnene} meldet. */
export const INFO_OHNE_NICHT_BEGONNENE: Schluessel = 'vertrag.info.ohneNichtBegonnene';

/** Info zu „Kosten im Jahr“; die Prognose nur, wenn das Backend {@code kostenImJahrMitPrognose} meldet. */
export const INFO_KALENDERJAHR: Schluessel = 'vertrag.info.kalenderjahr';
export const INFO_KALENDERJAHR_MIT_PROGNOSE: Schluessel = 'vertrag.info.kalenderjahrMitPrognose';

/** Info an jeder Kennzahl der Übersicht, wenn das Backend {@code unvollstaendig} meldet (kein Kurs). */
export const INFO_UNVOLLSTAENDIG: Schluessel = 'vertrag.info.unvollstaendig';

const INFO_UMRECHNUNG = {
  monat: 'vertrag.info.umrechnungMonat',
  jahr: 'vertrag.info.umrechnungJahr',
  einmal: 'vertrag.info.umrechnungEinmal',
} as const;

/**
 * Wie die Summen der Übersicht umgerechnet sind: „Stand heute“ (Kosten pro Monat) zum Kurs vom {@code kursVom}, die
 * im Jahr zum Kurs ihres Tages (Abbuchung bzw. Fälligkeit der Einmalkosten), künftige zum neuesten. Die Flags gelten
 * für alle Summen einer Antwort (ADR 0033 im Backend), daher an jeder Kennzahl.
 */
export function infoUmrechnung(
  uebersicht: VertragsuebersichtAntwort | null | undefined,
  kennzahl: keyof typeof INFO_UMRECHNUNG,
  { text, format }: Darstellung,
): string[] {
  if (!uebersicht) {
    return [];
  }
  const { umgerechnet, unvollstaendig, kursVom } = uebersicht;
  const waehrung = uebersicht.kostenProMonat.waehrung;
  const kurs = datumText(kursVom, format);
  const saetze: string[] = [];
  if (umgerechnet && kursVom) {
    saetze.push(text(INFO_UMRECHNUNG[kennzahl], { kurs, waehrung }));
  }
  if (unvollstaendig) {
    saetze.push(text(INFO_UNVOLLSTAENDIG));
  }
  return saetze;
}

// Rundung: Das Backend rundet erst bei der Ausgabe, verbindlich ist nur der Betrag je Abbuchung. Die
// SPA erklärt oder korrigiert die Abweichung nicht (ADR 0010). Nie am Betrag je Abbuchung selbst.

/** Info an einem umgerechneten Wert (pro Monat, im Jahr, Anteil, Summen). */
export const INFO_RUNDUNG: Schluessel = 'vertrag.info.rundung';

/** Info an „Kosten pro Monat“ der Details; gilt für alle umgerechneten Werte dort, auch im Tab Kosten. */
export const INFO_RUNDUNG_DETAILS: Schluessel = 'vertrag.info.rundungDetails';

/** Info an der Prognose; dort steht schon, dass es keine Abbuchung ist. */
export const INFO_RUNDUNG_PROGNOSE: Schluessel = 'vertrag.info.rundungPrognose';

/**
 * „33,3 %“ bzw. „33.3%“: Prozent wie vom Backend, das Zeichen steht wie das der Währung nach dem Format. Beim Anteil
 * höchstens eine Nachkommastelle, bei der Erhöhung zwei („2,75 %“).
 */
export function prozentText(wert: Dezimal, format: string, stellen = 1): string {
  return new Intl.NumberFormat(format, {
    style: 'unit',
    unit: 'percent',
    maximumFractionDigits: stellen,
  }).format(wert as Intl.StringNumericLiteral);
}

/** „Jährlich um 2,5 %“, ohne Datum: {@code naechsteAm} ist nur der Anker im Rhythmus. */
export function steigerungText(
  { art, prozent, betrag, rhythmus }: VertragPreissteigerungAntwort,
  waehrung: string,
  { text, format }: Darstellung,
): string {
  const wert =
    art === 'PROZENT'
      ? prozentText(prozent ?? '0', format, 2)
      : geldText(betrag!, waehrung, format);
  const satz = text('vertrag.details.erhoehung', { rhythmus: text(RHYTHMUS_TEXT[rhythmus]), wert });
  return satz[0].toUpperCase() + satz.slice(1);
}

export const PREISAENDERUNG_ART_TEXT: Record<Preisaenderung['art'], Schluessel> = {
  ANGEKUENDIGT: 'gemeinsam.preisart.ANGEKUENDIGT',
  PROGNOSE: 'gemeinsam.preisart.PROGNOSE',
};
