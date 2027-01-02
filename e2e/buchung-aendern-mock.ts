import { Route } from '@playwright/test';
import type {
  BankkontoDetailsAntwort,
  Betrag,
  BuchungAenderung,
  BuchungAnfrage,
  BuchungAntwort,
  BuchungLoeschvorschauAntwort,
  Feldfehler,
  KategorieAntwort,
  MonatsbuchungAntwort,
  Waehrung,
} from '../src/app/core/api/api';
import { antwort, problem } from './antwort';
import { anfangsbestand, buchungKategorie } from './buchungen-mock';

/** Der Katalog des Haushalts, wie er gerade ist (auch im Test angelegte Kategorien). */
export type Katalog = () => readonly KategorieAntwort[];

/** Was die Simulation an einem Konto für Buchungen braucht; {@code kontostand} ändert sich mit jeder Buchung. */
export interface KontoMitBuchungen {
  id: string;
  waehrung: Waehrung;
  kontostand: Betrag | null;
  buchungen?: MonatsbuchungAntwort[];
  buchungenVonHand: number;
  eingegebenerKontostand?: BankkontoDetailsAntwort['eingegebenerKontostand'];
  abgedeckteZeitraeume?: BankkontoDetailsAntwort['abgedeckteZeitraeume'];
  buchungsstand?: number;
}

const zweiStellen = (wert: number) => wert.toFixed(2);
const gespeichert = (konto: KontoMitBuchungen) =>
  (konto.buchungen ?? []).filter((b) => b.richtung !== null);
const tagVerschieben = (datum: string, tage: number) => {
  const tag = new Date(`${datum}T00:00:00Z`);
  tag.setUTCDate(tag.getUTCDate() + tage);
  return tag.toISOString().slice(0, 10);
};
/** Heute wie im Backend (Europe/Berlin). */
const heute = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });

/**
 * Erster Buchungstag wie im Backend: der Tag nach dem Anfangsbestand; ohne berechneten Anfangsbestand (Konten der
 * Beispiele aus Auszügen) der Tag der ältesten Buchung, ohne bekannten Kontostand {@code null}.
 */
export function ersterBuchungstag(konto: KontoMitBuchungen): string | null {
  if (konto.eingegebenerKontostand) {
    return tagVerschieben(konto.eingegebenerKontostand.datum, 1);
  }
  return konto.kontostand ? (gespeichert(konto).at(-1)?.datum ?? null) : null;
}

/** Von Hand an einem Tag, den ein Auszug abdeckt: „noch nicht im Auszug“, sonst „von Hand erfasst“. */
const kennzeichen = (konto: KontoMitBuchungen, datum: string) =>
  (konto.abgedeckteZeitraeume ?? []).some((z) => z.von <= datum && datum <= z.bis)
    ? 'NOCH_NICHT_IM_AUSZUG'
    : 'VON_HAND_ERFASST';

const fehler = (
  feld: string,
  code: string,
  parameter: Record<string, unknown> = {},
): Feldfehler => ({
  feld,
  code,
  parameter,
});

/** Die Regeln aus „Buchung erfassen“ (docs/api/finanzen.md im Backend), soweit die Tests sie brauchen. */
function buchungsregeln(
  anfrage: BuchungAnfrage | BuchungAenderung,
  konto: KontoMitBuchungen,
  erfassen: boolean,
): Feldfehler[] {
  const felder: Feldfehler[] = [];
  const betrag = anfrage.betrag ?? '';
  if (!anfrage.betrag) {
    felder.push(fehler('betrag', 'NotNull'));
  } else if (betrag.startsWith('-')) {
    felder.push(fehler('betrag', 'OhneVorzeichen'), fehler('betrag', 'Positive'));
  } else if (!/^[0-9]+(\.[0-9]+)?$/.test(betrag)) {
    felder.push(fehler('betrag', 'Dezimalzahl'));
  } else if ((betrag.split('.')[1] ?? '').length > 2) {
    felder.push(fehler('betrag', 'Nachkommastellen', { stellen: 2 }));
  } else if (Number(betrag) <= 0) {
    felder.push(fehler('betrag', 'Positive'));
  }
  const erster = ersterBuchungstag(konto);
  if (!anfrage.datum) {
    felder.push(fehler('datum', 'NotNull'));
  } else if (anfrage.datum > heute()) {
    felder.push(fehler('datum', 'DatumInZukunft'));
  } else if (erster && anfrage.datum < erster) {
    felder.push(fehler('datum', 'VorErstemBuchungstag', { ab: erster }));
  }
  if (!anfrage.name?.trim()) {
    felder.push(fehler('name', 'NotNull'));
  }
  if (erfassen) {
    const davor = (anfrage as BuchungAnfrage).kontostandDavor ?? null;
    if (erster === null && davor === null) {
      felder.push(fehler('kontostandDavor', 'NotNull'));
    } else if (erster !== null && davor !== null) {
      felder.push(fehler('kontostandDavor', 'NichtAenderbar'));
    }
  }
  return felder;
}

/**
 * {@code kategorieId} wie im Backend: eine Kategorie für Buchungen, nicht ausgeblendet; beim Ändern darf die
 * gespeicherte ausgeblendet sein. Sonst Feldfehler {@code Unbekannt}.
 */
function kategorieAus(
  katalog: Katalog,
  id: string | null | undefined,
  gespeichert: string | null = null,
): KategorieAntwort | null | Feldfehler {
  if (!id) {
    return null;
  }
  const kategorie = katalog().find((k) => k.id === id);
  return kategorie?.fuerBuchungen && (!kategorie.ausgeblendet || id === gespeichert)
    ? kategorie
    : fehler('kategorieId', 'Unbekannt');
}

const istFehler = (wert: KategorieAntwort | Feldfehler | null): wert is Feldfehler =>
  !!wert && 'code' in wert;

/** Die Antwort des Backends auf Erfassen und Ändern. */
function alsAntwort(b: MonatsbuchungAntwort, konto: KontoMitBuchungen): BuchungAntwort {
  return {
    bankkontoId: konto.id,
    id: b.id!,
    version: b.version!,
    herkunft: b.herkunft,
    richtung: b.richtung!,
    betrag: b.betrag,
    betragMitVorzeichen: b.betragMitVorzeichen,
    datum: b.datum,
    name: b.name!,
    nameLautBank: b.nameLautBank,
    verwendungszweck: b.verwendungszweck,
    buchungstext: null,
    mandat: null,
    referenz: null,
    gegenIban: null,
    kategorie: b.kategorie,
    kategorieHerkunft: b.kategorieHerkunft,
  };
}

function kontostandAendern(konto: KontoMitBuchungen, um: number) {
  konto.kontostand = konto.kontostand && {
    ...konto.kontostand,
    wert: zweiStellen(Number(konto.kontostand.wert) + um),
  };
  konto.buchungsstand = (konto.buchungsstand ?? 0) + 1;
}

/**
 * {@code POST …/buchungen}: mit {@code kontostandDavor} wird er zum eingegebenen Kontostand am Tag davor; eine
 * Kategorie ist von Hand gesetzt.
 */
export function buchungErfassen(route: Route, konto: KontoMitBuchungen, katalog: Katalog) {
  const anfrage = route.request().postDataJSON() as BuchungAnfrage;
  const kategorie = kategorieAus(katalog, anfrage.kategorieId);
  const felder = [
    ...buchungsregeln(anfrage, konto, true),
    ...(istFehler(kategorie) ? [kategorie] : []),
  ];
  if (felder.length || istFehler(kategorie)) {
    return problem(route, 400, 'VALIDIERUNG', 'Validation failed.', felder);
  }
  const vorzeichen = anfrage.richtung === 'AUSGABE' ? '-' : '';
  const neu: MonatsbuchungAntwort = {
    id: `neu-${(konto.buchungen ?? []).length + 1}`,
    version: 0,
    herkunft: 'VON_HAND',
    kennzeichen: kennzeichen(konto, anfrage.datum),
    richtung: anfrage.richtung,
    betrag: zweiStellen(Number(anfrage.betrag)),
    betragMitVorzeichen: `${vorzeichen}${zweiStellen(Number(anfrage.betrag))}`,
    datum: anfrage.datum,
    name: anfrage.name.trim(),
    nameLautBank: null,
    verwendungszweck: anfrage.verwendungszweck?.trim() || null,
    buchungstext: null,
    mandat: null,
    referenz: null,
    gegenIban: null,
    kategorie: kategorie && buchungKategorie(kategorie),
    kategorieHerkunft: kategorie && 'VON_HAND',
    nameAenderbar: true,
    angabenAenderbar: true,
    loeschbar: true,
    berechnung: null,
  };
  if (anfrage.kontostandDavor != null) {
    const datum = tagVerschieben(anfrage.datum, -1);
    konto.eingegebenerKontostand = { datum, betrag: anfrage.kontostandDavor };
    konto.kontostand = { wert: anfrage.kontostandDavor, waehrung: konto.waehrung };
    konto.buchungen = [...(konto.buchungen ?? []), anfangsbestand(datum, anfrage.kontostandDavor)];
  }
  konto.buchungen = [neu, ...(konto.buchungen ?? [])];
  konto.buchungenVonHand++;
  kontostandAendern(konto, Number(neu.betragMitVorzeichen));
  return antwort<BuchungAntwort>(route, alsAntwort(neu, konto), { status: 201 });
}

/**
 * {@code PUT …/buchungen/{id}}: von Hand alles, aus einem Auszug nur der Name (leer: wieder der der Bank). Nur eine
 * andere Kategorie ist danach von Hand gesetzt, dieselbe lässt die Herkunft; {@code null} macht die Buchung offen.
 */
export function buchungAendern(
  route: Route,
  konto: KontoMitBuchungen,
  index: number,
  katalog: Katalog,
) {
  const alt = konto.buchungen![index];
  const anfrage = route.request().postDataJSON() as BuchungAenderung;
  if (anfrage.version !== alt.version) {
    return problem(route, 409, 'KONFLIKT', 'Version is outdated.');
  }
  const ausAuszug = alt.herkunft === 'IMPORT';
  const kategorie = kategorieAus(katalog, anfrage.kategorieId, alt.kategorie?.id ?? null);
  const felder = [
    ...(ausAuszug
      ? (['richtung', 'betrag', 'datum', 'verwendungszweck'] as const)
          .filter((f) => anfrage[f] !== alt[f])
          .map((f) => fehler(f, 'NichtAenderbar'))
      : buchungsregeln(anfrage, konto, false)),
    ...(istFehler(kategorie) ? [kategorie] : []),
  ];
  if (felder.length || istFehler(kategorie)) {
    return problem(route, 400, 'VALIDIERUNG', 'Validation failed.', felder);
  }
  const betrag = zweiStellen(Number(anfrage.betrag));
  const geaendert: MonatsbuchungAntwort = {
    ...alt,
    version: alt.version! + 1,
    name: anfrage.name?.trim() || alt.nameLautBank!,
    ...(kategorie?.id === alt.kategorie?.id
      ? {}
      : {
          kategorie: kategorie && buchungKategorie(kategorie),
          kategorieHerkunft: kategorie && 'VON_HAND',
        }),
    ...(ausAuszug
      ? {}
      : {
          richtung: anfrage.richtung,
          betrag,
          betragMitVorzeichen: `${anfrage.richtung === 'AUSGABE' ? '-' : ''}${betrag}`,
          datum: anfrage.datum,
          kennzeichen: kennzeichen(konto, anfrage.datum),
          verwendungszweck: anfrage.verwendungszweck?.trim() || null,
        }),
  };
  konto.buchungen![index] = geaendert;
  kontostandAendern(konto, Number(geaendert.betragMitVorzeichen) - Number(alt.betragMitVorzeichen));
  return antwort<BuchungAntwort>(route, alsAntwort(geaendert, konto));
}

/** Ohne Auszug fällt mit der letzten Buchung auch der eingegebene Kontostand weg. */
const letzte = (konto: KontoMitBuchungen) =>
  gespeichert(konto).length === 1 && !konto.abgedeckteZeitraeume?.length;

export function loeschvorschau(route: Route, konto: KontoMitBuchungen, index: number) {
  const b = konto.buchungen![index];
  if (b.herkunft === 'IMPORT') {
    return problem(route, 409, 'AUS_KONTOAUSZUG', 'Booking is from a bank statement.');
  }
  const vorher = konto.kontostand!;
  return antwort<BuchungLoeschvorschauAntwort>(route, {
    kontostandVorher: vorher,
    kontostandNachher: letzte(konto)
      ? null
      : { ...vorher, wert: zweiStellen(Number(vorher.wert) - Number(b.betragMitVorzeichen)) },
  });
}

/** {@code DELETE …/buchungen/{id}?version=}. */
export function buchungLoeschen(route: Route, konto: KontoMitBuchungen, index: number) {
  const b = konto.buchungen![index];
  if (b.herkunft === 'IMPORT') {
    return problem(route, 409, 'AUS_KONTOAUSZUG', 'Booking is from a bank statement.');
  }
  if (Number(new URL(route.request().url()).searchParams.get('version')) !== b.version) {
    return problem(route, 409, 'KONFLIKT', 'Version is outdated.');
  }
  const ohneKontostand = letzte(konto);
  konto.buchungen = konto.buchungen!.filter((_, i) => i !== index);
  konto.buchungenVonHand--;
  kontostandAendern(konto, -Number(b.betragMitVorzeichen));
  if (ohneKontostand) {
    konto.buchungen = [];
    konto.kontostand = null;
    konto.eingegebenerKontostand = null;
  }
  return route.fulfill({ status: 204 });
}

/**
 * Kontostand in {@code PUT …/bankkonten/{id}} (KB-7): Pflicht mit eingegebenem Kontostand, sonst
 * {@code NichtAenderbar}. Gibt die Feldfehler zurück; ohne Fehler ändert {@code uebernehmen()} Anfangsbestand und
 * Kontostand um den Unterschied.
 */
export function kontostandKorrigieren(
  konto: KontoMitBuchungen,
  kontostand: string | null | undefined,
) {
  const eingegeben = konto.eingegebenerKontostand;
  const felder: Feldfehler[] = [];
  if (eingegeben && kontostand == null) {
    felder.push(fehler('kontostand', 'NotNull'));
  } else if (!eingegeben && kontostand != null) {
    felder.push(fehler('kontostand', 'NichtAenderbar'));
  }
  const uebernehmen = () => {
    if (!eingegeben || kontostand == null) {
      return;
    }
    kontostandAendern(konto, Number(kontostand) - Number(eingegeben.betrag));
    konto.eingegebenerKontostand = { ...eingegeben, betrag: kontostand };
    konto.buchungen = (konto.buchungen ?? []).map((b) =>
      b.herkunft === 'ANFANGSBESTAND' ? anfangsbestand(b.datum, kontostand) : b,
    );
  };
  return { felder, uebernehmen };
}
