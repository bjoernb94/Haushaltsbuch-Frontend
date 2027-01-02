import type {
  BuchungKategorieAntwort,
  BuchungslisteAntwort,
  BuchungsmonatAntwort,
  KategorieAntwort,
  Kategorieherkunft,
  MonatsbuchungAntwort,
  Waehrung,
} from '../src/app/core/api/api';
import { LAUFENDER_MONAT } from './finanzuebersicht-mock';
import { BEISPIEL_KATEGORIEN, katId } from './kategorien-mock';

/** Höchstens so viele Treffer liefert eine Suche, die neuesten zuerst; gibt es mehr, meldet sie {@code weitereTreffer}. */
const HOECHSTENS_TREFFER = 200;

type Art = 'import' | 'hand' | 'offen';

/** Angaben der Bank aus dem Auszug; ohne Angabe {@code null}. */
type Bankangaben = Partial<
  Pick<MonatsbuchungAntwort, 'buchungstext' | 'mandat' | 'referenz' | 'gegenIban'>
>;

/** Eine Kategorie des Katalogs, wie Buchungen sie nennen (ID, Schlüssel, Name, Farbe). */
export function buchungKategorie(kategorie: KategorieAntwort): BuchungKategorieAntwort {
  const { id, schluessel, name, farbe } = kategorie;
  return { id, schluessel, name, farbe };
}

/**
 * Kategorien der Beispiele wie im Canvas (Konto, katStart): nach dem Namen der Buchung, „Umbuchung …“ zu Umbuchung.
 * Zugeordnet haben sie die Regeln; ohne Eintrag ist die Buchung offen.
 */
const BEISPIEL_ZUORDNUNG: Readonly<Record<string, string>> = {
  'Stadtwerke Musterstadt': katId('wohnen'),
  Stadtwerke: katId('wohnen'),
  Wocheneinkauf: katId('lebensmittel'),
  'Restaurant Zur Linde': katId('freizeit'),
  Tanken: katId('mobilitaet'),
  'Hausverwaltung Nord': katId('wohnen'),
  'Muster GmbH': katId('gehalt'),
  Konzertkarten: katId('freizeit'),
  Fitnessstudio: katId('gesundheit'),
  'Hotel Seeblick': katId('freizeit'),
  'Bahnfahrt Zürich': katId('mobilitaet'),
  'Dauerauftrag Sparen': katId('umbuchung'),
};

function beispielKategorie(name: string): BuchungKategorieAntwort | null {
  const id = name.startsWith('Umbuchung') ? katId('umbuchung') : BEISPIEL_ZUORDNUNG[name];
  const kategorie = BEISPIEL_KATEGORIEN.find((k) => k.id === id);
  return kategorie ? buchungKategorie(kategorie) : null;
}

/** Eine gespeicherte Buchung; {@code betrag} mit Vorzeichen, Ausgaben negativ. */
export function buchung(
  name: string,
  datum: string,
  betrag: string,
  {
    zweck = null,
    art = 'import',
    bank = {},
    kategorie = beispielKategorie(name),
    kategorieHerkunft = 'REGEL',
  }: {
    zweck?: string | null;
    art?: Art;
    bank?: Bankangaben;
    kategorie?: BuchungKategorieAntwort | null;
    kategorieHerkunft?: Kategorieherkunft;
  } = {},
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
    buchungstext: bank.buchungstext ?? null,
    mandat: bank.mandat ?? null,
    referenz: bank.referenz ?? null,
    gegenIban: bank.gegenIban ?? null,
    kategorie,
    kategorieHerkunft: kategorie ? kategorieHerkunft : null,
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
    buchungstext: null,
    mandat: null,
    referenz: null,
    gegenIban: null,
    kategorie: null,
    kategorieHerkunft: null,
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

/** Ein Monat wie im Backend: Einnahmen und Ausgaben ohne Anfangsbestand und Ausgleich, beide positiv (KO-8). */
function alsMonat(monat: string, liste: MonatsbuchungAntwort[]): BuchungsmonatAntwort {
  const betraege = liste
    .filter((b) => b.richtung !== null)
    .map((b) => Number(b.betragMitVorzeichen));
  const summeVon = (werte: number[]) => werte.reduce((s, b) => s + b, 0);
  return {
    monat,
    buchungen: liste,
    summe: summe(liste),
    einnahmen: zweiStellen(summeVon(betraege.filter((b) => b > 0))),
    ausgaben: zweiStellen(-summeVon(betraege.filter((b) => b < 0))),
  };
}

function nachMonaten(buchungen: MonatsbuchungAntwort[]): BuchungsmonatAntwort[] {
  const monate = new Map<string, MonatsbuchungAntwort[]>();
  for (const b of [...buchungen].sort((x, y) => y.datum.localeCompare(x.datum))) {
    const monat = b.datum.slice(0, 7);
    monate.set(monat, [...(monate.get(monat) ?? []), b]);
  }
  return [...monate].map(([monat, liste]) => alsMonat(monat, liste));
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
const MONAT = /^([0-9]{4}-(0[1-9]|1[0-2]))?$/;
const KATEGORIE =
  /^(OHNE|[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})?$/;

/** Passt zum Filter nach Kategorie (AN-15): {@code OHNE} die offenen, sonst diese Kategorie; ohne Filter alle. */
function passt(b: MonatsbuchungAntwort, kategorie: string | null): boolean {
  if (!kategorie) {
    return true;
  }
  return kategorie === 'OHNE' ? !!b.id && !b.kategorie : b.kategorie?.id === kategorie;
}

/**
 * {@code GET …/buchungen} (docs/api/finanzen.md im Backend, „Buchungen auflisten“): ohne Suche genau ein Monat, ohne
 * {@code monat} der laufende, davor oder danach die nächste Grenze, auch leer; mit Suche die neuesten
 * {@link HOECHSTENS_TREFFER} Treffer auf einmal. Ein Wert in anderer Form: {@code null} (400 {@code ANFRAGE_UNGUELTIG}).
 */
export function buchungsliste(
  buchungen: MonatsbuchungAntwort[],
  waehrung: Waehrung,
  anfrage: URLSearchParams,
): BuchungslisteAntwort | null {
  if (
    !BETRAG.test(anfrage.get('betrag') ?? '') ||
    !DATUM.test(anfrage.get('datum') ?? '') ||
    !MONAT.test(anfrage.get('monat') ?? '') ||
    !KATEGORIE.test(anfrage.get('kategorie') ?? '')
  ) {
    return null;
  }
  const kategorie = anfrage.get('kategorie') || null;
  const suche = ['suche', 'betrag', 'datum'].some((p) => anfrage.get(p));
  const alleMonate = anfrage.get('alleMonate') === 'true';
  // alleMonate nur mit kategorie=OHNE und ohne Suche.
  if (alleMonate && (kategorie !== 'OHNE' || suche)) {
    return null;
  }
  const alle = nachMonaten(buchungen);
  const grenzen = {
    waehrung,
    ersterMonat: alle.at(-1)?.monat ?? null,
    // Der laufende oder, mit einer Buchung danach, deren Monat.
    letzterMonat: alle.length ? [alle[0].monat, LAUFENDER_MONAT].sort().at(-1)! : null,
    laufenderMonat: LAUFENDER_MONAT,
    // Mit Filter nur Monate mit gespeicherten Buchungen, die passen.
    monateMitBuchungen: kategorie
      ? nachMonaten(buchungen.filter((b) => passt(b, kategorie))).map((m) => m.monat)
      : alle.map((m) => m.monat),
    // Offen sind gespeicherte Buchungen ohne Kategorie; Anfangsbestand und Ausgleich zählen nicht (AN-15).
    anzahlOhneKategorie: buchungen.filter((b) => b.id && !b.kategorie).length,
    kategorienImKonto: [
      ...new Set(buchungen.flatMap((b) => (b.kategorie ? [b.kategorie.id] : []))),
    ],
  };
  if (suche || alleMonate) {
    const treffer = buchungen
      .filter((b) => (alleMonate || trifft(b, anfrage)) && passt(b, kategorie))
      .sort((x, y) => y.datum.localeCompare(x.datum));
    return {
      ...grenzen,
      monate: nachMonaten(treffer.slice(0, HOECHSTENS_TREFFER)),
      weitereTreffer: treffer.length > HOECHSTENS_TREFFER,
    };
  }
  if (!grenzen.ersterMonat || !grenzen.letzterMonat) {
    return { ...grenzen, monate: [], weitereTreffer: false };
  }
  const gewuenscht = anfrage.get('monat') || LAUFENDER_MONAT;
  const monat =
    gewuenscht < grenzen.ersterMonat
      ? grenzen.ersterMonat
      : gewuenscht > grenzen.letzterMonat
        ? grenzen.letzterMonat
        : gewuenscht;
  const ganz = alle.find((m) => m.monat === monat) ?? alsMonat(monat, []);
  // Mit Filter nur die Treffer samt ihrer Summe, Einnahmen und Ausgaben bleiben die des ganzen Monats.
  const gefiltert = ganz.buchungen.filter((b) => passt(b, kategorie));
  return {
    ...grenzen,
    monate: [kategorie ? { ...ganz, buchungen: gefiltert, summe: summe(gefiltert) } : ganz],
    weitereTreffer: false,
  };
}

/**
 * Ältere Monate des Haushaltskontos wie im Artboard „Konto“: von September 2026 zurück bis zur ersten Buchung im
 * November 2022, damit man blättern kann; im August 2024 keine Buchung (Monat ohne Buchungen).
 */
function aeltereMonate(): MonatsbuchungAntwort[] {
  const liste: MonatsbuchungAntwort[] = [];
  for (let i = 1; i < 48; i++) {
    const erster = new Date(Date.UTC(2026, 9 - i, 1));
    const monat = erster.toISOString().slice(0, 7);
    if (monat === '2024-08') {
      continue;
    }
    const ende = new Date(Date.UTC(erster.getUTCFullYear(), erster.getUTCMonth() + 1, 0));
    const tag = (t: number) => `${monat}-${String(t).padStart(2, '0')}`;
    liste.push(
      buchung('Muster GmbH', ende.toISOString().slice(0, 10), '3450.00', { zweck: 'Gehalt' }),
      buchung('Supermarkt', tag(24), zweiStellen(-(58.45 + ((i * 7) % 40))), {
        zweck: 'Kartenzahlung',
      }),
      buchung('Stadtwerke', tag(18), '-92.00', { zweck: 'Abschlag Strom' }),
      buchung('Tanken', tag(12), zweiStellen(-(54.1 + ((i * 3) % 20))), {
        zweck: 'Tankstelle Nord',
      }),
      buchung('Umbuchung Rücklagen', tag(5), '-150.00'),
      buchung('Hausverwaltung Nord', tag(1), '-980.00', { zweck: 'Miete' }),
    );
  }
  return liste;
}

/** Haushaltskonto wie im Artboard „Konto“: Dezember bis Oktober 2026, davor {@link aeltereMonate}. */
export const BUCHUNGEN_HAUSHALT: MonatsbuchungAntwort[] = [
  buchung('Weihnachtsbaum', '2026-12-19', '-39.90', { art: 'offen' }),
  buchung('Stadtwerke Musterstadt', '2026-12-18', '-92.00', {
    zweck: 'Abschlag Strom Dezember',
    bank: {
      buchungstext: 'Lastschrift',
      mandat: 'SWM-2019-004711',
      referenz: 'ABSCHLAG-12-2026-881204',
      gegenIban: 'DE89370400440532013000',
    },
  }),
  buchung('Drogerie am Markt', '2026-12-16', '-23.85', { zweck: 'Kartenzahlung' }),
  buchung('Wocheneinkauf', '2026-12-14', '-86.40', { zweck: 'Supermarkt Musterstadt' }),
  buchung('Restaurant Zur Linde', '2026-12-10', '-54.30', { zweck: 'Kartenzahlung' }),
  buchung('Tanken', '2026-12-07', '-62.10', {
    zweck: 'Tankstelle Nord 0815',
    bank: { buchungstext: 'Kartenzahlung' },
  }),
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
  ...aeltereMonate(),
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
