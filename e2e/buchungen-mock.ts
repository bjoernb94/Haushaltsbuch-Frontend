import type {
  BuchungslisteAntwort,
  BuchungsmonatAntwort,
  MonatsbuchungAntwort,
  Waehrung,
} from '../src/app/core/api/api';

/**
 * Wie viele Buchungen eine Seite mindestens sammelt, bevor sie endet. Im Backend 50; hier weniger, damit die Beispiele
 * wie im Canvas nach zwei Monaten „Ältere Buchungen anzeigen“ zeigen.
 */
const JE_SEITE = 12;

/** Höchstens so viele Treffer liefert eine Suche, die neuesten zuerst; gibt es mehr, meldet sie {@code weitereTreffer}. */
const HOECHSTENS_TREFFER = 200;

type Art = 'import' | 'hand' | 'offen';

/** Eine gespeicherte Buchung; {@code betrag} mit Vorzeichen, Ausgaben negativ. */
export function buchung(
  name: string,
  datum: string,
  betrag: string,
  { zweck = null, art = 'import' }: { zweck?: string | null; art?: Art } = {},
): MonatsbuchungAntwort {
  const negativ = betrag.startsWith('-');
  const vonHand = art !== 'import';
  return {
    id: `${datum}-${name}`,
    version: 0,
    herkunft: vonHand ? 'VON_HAND' : 'IMPORT',
    kennzeichen:
      art === 'hand' ? 'VON_HAND_ERFASST' : art === 'offen' ? 'NOCH_NICHT_IM_AUSZUG' : null,
    richtung: negativ ? 'AUSGABE' : 'EINNAHME',
    betrag: negativ ? betrag.slice(1) : betrag,
    betragMitVorzeichen: betrag,
    datum,
    name,
    nameLautBank: vonHand ? null : name.toUpperCase(),
    verwendungszweck: zweck,
    nameAenderbar: true,
    angabenAenderbar: vonHand,
    loeschbar: vonHand,
    berechnung: null,
  };
}

type Berechnung = NonNullable<MonatsbuchungAntwort['berechnung']>;

const OHNE_ANGABEN = {
  fehltVon: null,
  fehltBis: null,
  saldoDavor: null,
  saldoDanach: null,
  datei: null,
} as const;

/**
 * Anfangsbestand, wie ihn das Backend beim Lesen berechnet; ohne {@code berechnung} aus einem eingegebenen Kontostand
 * (KS-3).
 */
export function anfangsbestand(
  datum: string,
  betrag: string,
  berechnung: Berechnung = { ...OHNE_ANGABEN, grund: 'EINGEGEBENER_KONTOSTAND' },
): MonatsbuchungAntwort {
  return berechnet('ANFANGSBESTAND', datum, betrag, berechnung);
}

/** Ausgleich mit seinem Grund (KS-5, KS-13, KS-16); fehlende Angaben {@code null}. */
export function ausgleich(
  datum: string,
  betrag: string,
  berechnung: Partial<Berechnung> & Pick<Berechnung, 'grund'>,
): MonatsbuchungAntwort {
  return berechnet('AUSGLEICH', datum, betrag, { ...OHNE_ANGABEN, ...berechnung });
}

function berechnet(
  herkunft: 'ANFANGSBESTAND' | 'AUSGLEICH',
  datum: string,
  betrag: string,
  berechnung: Berechnung,
): MonatsbuchungAntwort {
  return {
    id: null,
    version: null,
    herkunft,
    kennzeichen: 'AUTOMATISCH_BERECHNET',
    richtung: null,
    betrag: betrag.replace(/^-/, ''),
    betragMitVorzeichen: betrag,
    datum,
    name: null,
    nameLautBank: null,
    verwendungszweck: null,
    nameAenderbar: false,
    angabenAenderbar: false,
    loeschbar: false,
    berechnung,
  };
}

/** Wie {@code Geld} im Backend: zwei Nachkommastellen. */
const zweiStellen = (wert: number) => wert.toFixed(2);

/** Monatssumme wie im Backend: ohne Anfangsbestand und Ausgleich, erst ab zwei Buchungen (KO-2). */
function summe(buchungen: MonatsbuchungAntwort[]): string | null {
  const gespeichert = buchungen.filter((b) => b.richtung !== null);
  return gespeichert.length < 2
    ? null
    : zweiStellen(gespeichert.reduce((s, b) => s + Number(b.betragMitVorzeichen), 0));
}

function nachMonaten(buchungen: MonatsbuchungAntwort[]): BuchungsmonatAntwort[] {
  const monate = new Map<string, MonatsbuchungAntwort[]>();
  for (const b of [...buchungen].sort((x, y) => y.datum.localeCompare(x.datum))) {
    const monat = b.datum.slice(0, 7);
    monate.set(monat, [...(monate.get(monat) ?? []), b]);
  }
  return [...monate].map(([monat, liste]) => ({ monat, buchungen: liste, summe: summe(liste) }));
}

/** Treffer wie im Backend: Text irgendwo, Betrag und Datum als Anfang; Anfangsbestand nur über Betrag und Datum. */
function trifft(b: MonatsbuchungAntwort, suche: URLSearchParams): boolean {
  const text = suche.get('suche')?.toLowerCase();
  const betrag = suche.get('betrag');
  const datum = suche.get('datum');
  const texte = [b.name, b.nameLautBank, b.verwendungszweck].filter((t): t is string => !!t);
  return (
    (!!text && texte.some((t) => t.toLowerCase().includes(text))) ||
    (!!betrag && zweiStellen(Number(b.betrag)).startsWith(betrag)) ||
    (!!datum && b.datum.startsWith(datum))
  );
}

const BETRAG = /^([0-9]+(\.[0-9]{0,2})?)?$/;
const DATUM = /^([0-9]{4}(-([0-9]{0,2}|[0-9]{2}-[0-9]{0,2}))?)?$/;

/**
 * {@code GET …/buchungen} (docs/api/finanzen.md im Backend, „Buchungen auflisten“): ganze Monate, bis eine Seite
 * {@link JE_SEITE} gespeicherte Buchungen hat; mit Suche die neuesten {@link HOECHSTENS_TREFFER} Treffer auf einmal. Ein
 * Wert in anderer Form: {@code null} (400 {@code ANFRAGE_UNGUELTIG}).
 */
export function buchungsliste(
  buchungen: MonatsbuchungAntwort[],
  waehrung: Waehrung,
  anfrage: URLSearchParams,
): BuchungslisteAntwort | null {
  if (!BETRAG.test(anfrage.get('betrag') ?? '') || !DATUM.test(anfrage.get('datum') ?? '')) {
    return null;
  }
  if (['suche', 'betrag', 'datum'].some((p) => anfrage.get(p))) {
    const treffer = buchungen
      .filter((b) => trifft(b, anfrage))
      .sort((x, y) => y.datum.localeCompare(x.datum));
    return {
      waehrung,
      monate: nachMonaten(treffer.slice(0, HOECHSTENS_TREFFER)),
      naechsterMonat: null,
      weitereTreffer: treffer.length > HOECHSTENS_TREFFER,
    };
  }
  const ab = anfrage.get('monat');
  const alle = nachMonaten(buchungen).filter((m) => !ab || m.monat <= ab);
  const seite: BuchungsmonatAntwort[] = [];
  let anzahl = 0;
  while (seite.length < alle.length && anzahl < JE_SEITE) {
    const monat = alle[seite.length];
    seite.push(monat);
    anzahl += monat.buchungen.filter((b) => b.richtung !== null).length;
  }
  return {
    waehrung,
    monate: seite,
    naechsterMonat: alle[seite.length]?.monat ?? null,
    weitereTreffer: false,
  };
}

/** Haushaltskonto wie im Artboard „Konto“: Dezember und November, davor Oktober zum Nachladen. */
export const BUCHUNGEN_HAUSHALT: MonatsbuchungAntwort[] = [
  buchung('Weihnachtsbaum', '2026-12-19', '-39.90', { art: 'offen' }),
  buchung('Stadtwerke Musterstadt', '2026-12-18', '-92.00', { zweck: 'Abschlag Strom Dezember' }),
  buchung('Drogerie am Markt', '2026-12-16', '-23.85', { zweck: 'Kartenzahlung' }),
  buchung('Wocheneinkauf', '2026-12-14', '-86.40', { zweck: 'Supermarkt Musterstadt' }),
  buchung('Restaurant Zur Linde', '2026-12-10', '-54.30', { zweck: 'Kartenzahlung' }),
  buchung('Tanken', '2026-12-07', '-62.10', { zweck: 'Tankstelle Nord 0815' }),
  buchung('Umbuchung Rücklagen', '2026-12-05', '-150.00'),
  buchung('Hausverwaltung Nord', '2026-12-01', '-980.00', { zweck: 'Miete Dezember' }),
  buchung('Muster GmbH', '2026-11-30', '3450.00', { zweck: 'Gehalt November' }),
  buchung('Geschenk für Erika', '2026-11-30', '-49.95', { zweck: 'Kaufhaus am Markt' }),
  buchung('Stadtwerke Musterstadt', '2026-11-18', '-92.00', { zweck: 'Abschlag Strom November' }),
  buchung('Umbuchung Rücklagen', '2026-11-16', '-210.00'),
  buchung('Supermarkt Musterstadt', '2026-11-11', '-71.25', { zweck: 'Kartenzahlung' }),
  buchung('Hausverwaltung Nord', '2026-11-02', '-980.00', { zweck: 'Miete November' }),
  buchung('Muster GmbH', '2026-10-30', '3450.00', { zweck: 'Gehalt Oktober' }),
  buchung('Möbelhaus', '2026-10-24', '-1234.50', { zweck: 'Regal und Lampe' }),
  buchung('Hausverwaltung Nord', '2026-10-01', '-980.00', { zweck: 'Miete Oktober' }),
];

/** Rücklagen wie im Artboard „KontoRuecklagen“: Anfangsbestand aus dem eingegebenen Kontostand. */
export const BUCHUNGEN_RUECKLAGEN: MonatsbuchungAntwort[] = [
  buchung('Zinsen', '2026-12-18', '4.12', { art: 'hand' }),
  buchung('Umbuchung Reparatur', '2026-12-15', '-45.50', { art: 'hand' }),
  buchung('Sonderzahlung', '2026-12-12', '300.00', { art: 'hand' }),
  buchung('Umbuchung Girokonto', '2026-12-09', '-80.00', { art: 'hand' }),
  buchung('Umbuchung Haushaltskonto', '2026-12-05', '150.00', { art: 'hand' }),
  buchung('Dauerauftrag Sparen', '2026-12-01', '200.00', { art: 'hand' }),
  anfangsbestand('2026-11-30', '1000.00'),
];

/** Reisekonto von Erika wie im Artboard „KontoFremd“: nur ansehen, alle Flags {@code false}. */
export const BUCHUNGEN_REISE: MonatsbuchungAntwort[] = [
  buchung('Hotel Seeblick', '2026-12-12', '-184.00', { zweck: 'Kartenzahlung' }),
  buchung('Umbuchung Reisekasse', '2026-12-02', '400.00'),
  buchung('Bahnfahrt Zürich', '2026-11-21', '-51.50', { zweck: 'Kartenzahlung' }),
  buchung('Umbuchung Reisekasse', '2026-11-02', '200.00'),
].map((b) => ({ ...b, nameAenderbar: false, angabenAenderbar: false, loeschbar: false }));

/** Urlaubskasse wie im Artboard „KontoAusgleich“: Der Auszug für November fehlt. */
export const BUCHUNGEN_URLAUB: MonatsbuchungAntwort[] = [
  buchung('Umbuchung Haushaltskonto', '2026-12-05', '100.00'),
  ausgleich('2026-11-30', '-120.00', {
    grund: 'FEHLENDE_AUSZUEGE',
    fehltVon: '2026-11-01',
    fehltBis: '2026-11-30',
    saldoDavor: '770.00',
    saldoDanach: '650.00',
  }),
  buchung('Zinsen', '2026-10-30', '1.92'),
  buchung('Umbuchung Haushaltskonto', '2026-10-05', '100.00'),
  anfangsbestand('2026-09-30', '668.08', {
    ...OHNE_ANGABEN,
    grund: 'AELTESTER_AUSZUG',
    datei: 'Kontoauszug_2026-10.pdf',
  }),
];

/** Mein Girokonto wie im Artboard „KontoHand“: „Konzertkarten“ nach dem letzten Auszug. */
export const BUCHUNGEN_GIRO: MonatsbuchungAntwort[] = [
  buchung('Konzertkarten', '2026-12-20', '-42.00', { art: 'hand' }),
  buchung('Buchhandlung am Markt', '2026-12-17', '-24.90', { zweck: 'Kartenzahlung' }),
  buchung('Umbuchung Rücklagen', '2026-12-09', '80.00'),
  buchung('Fitnessstudio', '2026-12-01', '-29.90', { zweck: 'Beitrag Dezember' }),
];
