import type {
  Auslassungsgrund,
  BankkontoAntwort,
  Betrag,
  FinanzuebersichtAntwort,
  MonatsbilanzAntwort,
  MonatsbuchungAntwort,
  Waehrung,
} from '../src/app/core/api/api';
import { KURS_VOM, summe, Umrechnung } from './vertraege-mock';

// Kennzahlen der Finanzübersicht wie im Backend (docs/api/finanzen.md, „Kennzahlen“), vereinfacht: Der abgedeckte
// Monat steht am Konto, statt aus den Auszügen berechnet zu werden.

/** Was die Simulation je Konto dafür braucht. */
export type KontoFuerKennzahlen = BankkontoAntwort & {
  abgedeckteZeitraeume?: { von: string; bis: string }[];
  /** Der letzte Monat, den die Auszüge ganz abdecken („2026-11“); ohne keiner. */
  abgedeckterMonat?: string;
  buchungen?: MonatsbuchungAntwort[];
};

const ERSPARTES = ['TAGESGELD', 'FESTGELD', 'SPARKONTO'];

function wert(konto: BankkontoAntwort) {
  return { wert: konto.kontostand!.wert, waehrung: konto.kontostand!.waehrung as Waehrung };
}

/** Der Kontostand in der Währung des Haushalts, nur bei einer anderen Währung und mit Kurs (FÜ-6). */
export function umgerechnet(konto: BankkontoAntwort, ziel: Umrechnung): Betrag | null {
  if (!konto.kontostand || konto.kontostand.waehrung === ziel.waehrung || ziel.kursFehlt) {
    return null;
  }
  return summe([wert(konto)], ziel);
}

/** Zwischensumme einer Bank ab zwei Konten mit Buchungen (FÜ-4). */
export function zwischensumme(konten: BankkontoAntwort[], ziel: Umrechnung): Betrag | null {
  const mitBuchungen = konten.filter((k) => k.kontostand);
  return mitBuchungen.length < 2 ? null : summe(mitBuchungen.map(wert), ziel);
}

/** Einnahmen und Ausgaben (positiv) des abgedeckten Monats, ohne Anfangsbestand und Ausgleich (KO-8). */
export function monatsbilanz(konto: KontoFuerKennzahlen): MonatsbilanzAntwort | null {
  const monat = konto.abgedeckterMonat;
  if (!monat) {
    return null;
  }
  const betraege = (konto.buchungen ?? [])
    .filter(
      (b) => b.datum.startsWith(monat) && (b.herkunft === 'IMPORT' || b.herkunft === 'VON_HAND'),
    )
    .map((b) => Number(b.betragMitVorzeichen));
  const summeVon = (liste: number[]) => liste.reduce((s, b) => s + b, 0);
  return {
    monat,
    einnahmen: summeVon(betraege.filter((b) => b > 0)).toFixed(2),
    ausgaben: (-summeVon(betraege.filter((b) => b < 0))).toFixed(2),
  };
}

function grund(konto: KontoFuerKennzahlen): Auslassungsgrund | null {
  if (konto.kontotyp === 'FESTGELD') {
    return 'FESTGELD';
  }
  if (!konto.abgedeckteZeitraeume?.length) {
    return 'OHNE_KONTOAUSZUG';
  }
  if (konto.tageOhneNeuenAuszug !== null) {
    return 'ALTER_AUSZUG';
  }
  return konto.abgedeckterMonat ? null : 'MONAT_NICHT_ABGEDECKT';
}

/** {@code GET /api/finanzen/uebersicht}; die Konten nach Bank und Name wie in der Liste. */
export function finanzuebersicht(
  konten: KontoFuerKennzahlen[],
  ziel: Umrechnung,
): FinanzuebersichtAntwort {
  const mitBuchungen = konten.filter((k) => k.kontostand);
  const summeVon = (liste: KontoFuerKennzahlen[]) =>
    mitBuchungen.length ? summe(liste.map(wert), ziel) : null;
  // Einbezogen in die Veränderung: der früheste der abgedeckten Monate gilt für alle (vereinfacht).
  const einbezogen = mitBuchungen.filter((k) => !grund(k));
  const monat = einbezogen.map((k) => k.abgedeckterMonat!).sort()[0] ?? null;
  const veraenderung = einbezogen.map((k) => {
    const bilanz = monatsbilanz({ ...k, abgedeckterMonat: monat ?? undefined })!;
    return {
      wert: (Number(bilanz.einnahmen) - Number(bilanz.ausgaben)).toFixed(2),
      waehrung: k.kontostand!.waehrung as Waehrung,
    };
  });
  const staende = mitBuchungen
    .filter((k) => k.stand)
    .sort((a, b) => a.stand!.localeCompare(b.stand!));
  const aeltester = new Set(staende.map((k) => k.stand)).size > 1 ? staende[0] : null;
  const fremd = mitBuchungen.some((k) => k.kontostand!.waehrung !== ziel.waehrung);
  return {
    gesamtsaldo: summeVon(mitBuchungen),
    girokonten: summeVon(mitBuchungen.filter((k) => !ERSPARTES.includes(k.kontotyp))),
    erspartes: summeVon(mitBuchungen.filter((k) => ERSPARTES.includes(k.kontotyp))),
    veraenderung: monat ? summe(veraenderung, ziel) : null,
    veraenderungMonat: monat,
    ausgelasseneKonten: monat
      ? mitBuchungen
          .filter((k) => grund(k))
          .map((k) => ({ id: k.id, name: k.name, grund: grund(k)! }))
      : [],
    aeltesterStand: aeltester && {
      id: aeltester.id,
      name: aeltester.name,
      stand: aeltester.stand!,
    },
    kontenOhneBuchungen: mitBuchungen.length < konten.length,
    umgerechnet: fremd && !ziel.kursFehlt,
    unvollstaendig: fremd && ziel.kursFehlt,
    kursVom: fremd && !ziel.kursFehlt ? KURS_VOM : null,
    startseite: [],
  };
}
