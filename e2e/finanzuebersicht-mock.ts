import type {
  Auslassungsgrund,
  BankkontoAntwort,
  Betrag,
  FinanzuebersichtAntwort,
  MonatsbuchungAntwort,
  StartseitenkontoAntwort,
  Waehrung,
} from '../src/app/core/api/api';
import { KURS_VOM, summe, Umrechnung } from './vertraege-mock';

// Kennzahlen der Finanzübersicht wie im Backend (docs/api/finanzen.md, „Kennzahlen“).

/** Der laufende Monat der Simulation: Die Beispieldaten spielen im Dezember 2026, das Backend nimmt den Kalender. */
export const LAUFENDER_MONAT = '2026-12';

/** Was die Simulation je Konto dafür braucht. */
export type KontoFuerKennzahlen = BankkontoAntwort & {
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

/** Einnahmen und Ausgaben (positiv) im laufenden Monat, ohne Anfangsbestand und Ausgleich; ohne Buchungen keine (KO-8). */
export function monatsbilanz(
  konto: KontoFuerKennzahlen,
): { monat: string; einnahmen: string; ausgaben: string } | null {
  if (!konto.kontostand) {
    return null;
  }
  const monat = LAUFENDER_MONAT;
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
  return konto.tageOhneNeuenAuszug !== null ? 'ALTER_AUSZUG' : null;
}

/** Der Kontostand in der Währung des Haushalts zum Vergleichen; ohne Buchungen oder ohne Kurs {@code null}. */
function vergleichswert(konto: BankkontoAntwort, ziel: Umrechnung): number | null {
  if (!konto.kontostand) {
    return null;
  }
  if (konto.kontostand.waehrung === ziel.waehrung) {
    return Number(konto.kontostand.wert);
  }
  return konto.kontostandUmgerechnet ? Number(konto.kontostandUmgerechnet.wert) : null;
}

/**
 * Höchstens sechs Konten für die Kachel der Startseite (ST-2): erst mit altem Auszug (die meisten Tage zuerst), dann im
 * Minus (die niedrigsten zuerst), dann die übrigen mit Buchungen (die höchsten zuerst), zuletzt ohne Buchungen; ohne
 * Kurs ans Ende der Gruppe, bei Gleichstand nach Name.
 */
function startseite(konten: BankkontoAntwort[], ziel: Umrechnung): StartseitenkontoAntwort[] {
  const gruppe = (k: BankkontoAntwort) => {
    if (k.tageOhneNeuenAuszug !== null) {
      return 0;
    }
    if (!k.kontostand) {
      return 3;
    }
    return Number(k.kontostand.wert) < 0 ? 1 : 2;
  };
  const schluessel = (k: BankkontoAntwort) => {
    const wert = vergleichswert(k, ziel);
    const g = gruppe(k);
    if (g === 0) {
      return -k.tageOhneNeuenAuszug!;
    }
    if (wert === null) {
      return Infinity;
    }
    return g === 1 ? wert : -wert;
  };
  return [...konten]
    .sort(
      (a, b) =>
        gruppe(a) - gruppe(b) ||
        schluessel(a) - schluessel(b) ||
        a.name.localeCompare(b.name, 'de'),
    )
    .slice(0, 6)
    .map((k) => ({
      id: k.id,
      name: k.name,
      bank: k.bank,
      kontotyp: k.kontotyp,
      kontostand: k.kontostand,
      kontostandUmgerechnet: k.kontostandUmgerechnet,
      stand: k.stand,
      tageOhneNeuenAuszug: k.tageOhneNeuenAuszug,
    }));
}

/** {@code GET /api/finanzen/uebersicht}; die Konten nach Bank und Name wie in der Liste. */
export function finanzuebersicht(
  konten: KontoFuerKennzahlen[],
  ziel: Umrechnung,
): FinanzuebersichtAntwort {
  const mitBuchungen = konten.filter((k) => k.kontostand);
  const summeVon = (liste: KontoFuerKennzahlen[]) =>
    mitBuchungen.length ? summe(liste.map(wert), ziel) : null;
  const einbezogen = mitBuchungen.filter((k) => !grund(k));
  const monat = mitBuchungen.length ? LAUFENDER_MONAT : null;
  const veraenderung = einbezogen.map((k) => {
    const bilanz = monatsbilanz(k)!;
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
    veraenderung: einbezogen.length ? summe(veraenderung, ziel) : null,
    veraenderungMonat: monat,
    ausgelasseneKonten: mitBuchungen
      .filter((k) => grund(k))
      .map((k) => ({ id: k.id, name: k.name, grund: grund(k)! })),
    aeltesterStand: aeltester && {
      id: aeltester.id,
      name: aeltester.name,
      stand: aeltester.stand!,
    },
    kontenOhneBuchungen: mitBuchungen.length < konten.length,
    umgerechnet: fremd && !ziel.kursFehlt,
    unvollstaendig: fremd && ziel.kursFehlt,
    kursVom: fremd && !ziel.kursFehlt ? KURS_VOM : null,
    startseite: startseite(konten, ziel),
  };
}
