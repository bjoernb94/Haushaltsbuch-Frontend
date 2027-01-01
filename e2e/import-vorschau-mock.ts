import type { Route } from '@playwright/test';
import type {
  BankkontoAntwort,
  KontoimportAntwort,
  KontoimportDublettenAntwort,
  KontoimportEntscheidungen,
  KontoimportUebernahme,
  KontoimportUebernahmeAntwort,
  KontoimportVorschauAntwort,
} from '../src/app/core/api/api';
import { antwort, problem } from './antwort';

/**
 * Was ein Konto für die Vorschau seines Imports mitbringt: {@code importVorschau} ersetzt die aus den Dateien
 * gebaute (je gelesene Datei 26 Buchungen, sonst nichts auffällig); mit {@code importVeraltet} scheitert der erste
 * Import mit {@code VORSCHAU_VERALTET}, die Vorschau danach hat eine Buchung mehr. {@code importDubletten}: die
 * einzelnen Dubletten je Datei; ohne Eintrag eine leere Liste.
 */
export interface VorschauVomKonto {
  importVorschau?: KontoimportVorschauAntwort;
  importVeraltet?: boolean;
  importDubletten?: Record<string, KontoimportDublettenAntwort>;
}

type Konto = BankkontoAntwort & VorschauVomKonto;

/** Die Vorschau zu einem gelesenen Import, wie {@link VorschauVomKonto} sie beschreibt. */
function gebaut(eintrag: KontoimportAntwort): KontoimportVorschauAntwort {
  const gelesen = eintrag.dateien.filter((d) => d.ergebnis === 'GELESEN');
  return {
    id: eintrag.id,
    bankkontoId: eintrag.bankkontoId,
    buchungsstand: 1,
    neueBuchungen: gelesen.length * 26,
    schonVorhanden: 0,
    vervollstaendigteBuchungen: 0,
    von: gelesen.length ? '2026-12-01' : null,
    bis: gelesen.length ? '2026-12-20' : null,
    kontostandDanach: gelesen.length ? '2480.50' : null,
    stand: gelesen.length ? '2026-12-20' : null,
    kontostandLautAuszug: null,
    abweichungVomAuszug: null,
    kontostandBleibt: false,
    dateienGelesen: gelesen.length,
    dateienGesamt: eintrag.dateien.length,
    kontostand: null,
    ausgelassen: [],
    dubletten: [],
    nichtGefunden: [],
    ergaenzt: [],
    jahre: gelesen.length
      ? [
          {
            jahr: 2026,
            dateien: gelesen.length,
            buchungen: gelesen.length * 26,
            eintraege: gelesen.map((d) => ({
              id: d.id,
              name: d.name,
              buchungen: 26,
              ergebnis: 'GELESEN' as const,
            })),
          },
        ]
      : [],
  };
}

/** Wie viele Dubletten einer Datei nach ihrer Auswahl neue Buchungen werden („Beide behalten“). */
function behalten(d: KontoimportVorschauAntwort['dubletten'][number]): number {
  if (d.auswahl === 'AUSLASSEN') {
    return 0;
  }
  const abweichend = d.einzeln.filter((e) => e.auswahl !== d.auswahl).length;
  return d.auswahl === 'BEIDE_BEHALTEN' ? d.dubletten - abweichend : abweichend;
}

/**
 * Die Auswahl bei Dubletten wie das Backend: Eine behaltene Dublette wird eine neue Buchung, eine Datei nur aus
 * Dubletten lässt sich auslassen; „für alle“ ohne {@code einzeln} verwirft die einzelnen.
 */
function dublettenEntscheiden(v: KontoimportVorschauAntwort, e: KontoimportEntscheidungen) {
  const vorher = v.dubletten.reduce((n, d) => n + behalten(d), 0);
  for (const d of v.dubletten) {
    const wahl = e.dateien?.find((w) => w.dateiId === d.id);
    const auswahl = wahl?.auswahl ?? (d.nurDubletten ? 'AUSLASSEN' : 'ZUSAMMENFUEHREN');
    d.auswahl = auswahl === 'AUSLASSEN' && !d.nurDubletten ? 'ZUSAMMENFUEHREN' : auswahl;
    d.einzeln = d.auswahl === 'AUSLASSEN' ? [] : (wahl?.einzeln ?? []);
    d.einzelnGewaehlt = d.einzeln.some((x) => x.auswahl !== d.auswahl);
  }
  const nachher = v.dubletten.reduce((n, d) => n + behalten(d), 0);
  v.neueBuchungen += nachher - vorher;
  v.schonVorhanden -= nachher - vorher;
  for (const n of v.nichtGefunden) {
    n.auswahl = e.nichtGefunden?.find((w) => w.buchungId === n.id)?.auswahl ?? 'BEHALTEN';
  }
}

/** Die einzelnen Dubletten einer Datei mit der Auswahl, die für sie gilt. */
function dubletten(konto: Konto, v: KontoimportVorschauAntwort, dateiId: string) {
  const datei = v.dubletten.find((d) => d.id === dateiId);
  const liste = konto.importDubletten?.[dateiId] ?? { dateiId, name: '', dubletten: [] };
  return {
    ...liste,
    dubletten: liste.dubletten.map((d) => ({
      ...d,
      auswahl:
        datei?.einzeln.find((e) => e.position === d.position)?.auswahl ??
        (datei?.auswahl === 'BEIDE_BEHALTEN' ? 'BEIDE_BEHALTEN' : 'ZUSAMMENFUEHREN'),
    })),
  } satisfies KontoimportDublettenAntwort;
}

/**
 * Speichert die Antwort zum Kontostand wie das Backend: „Kontostand danach“ ist der eingegebene Betrag, bei „Ja“ der
 * berechnete. Dubletten und nicht gefundene Buchungen: {@link dublettenEntscheiden}.
 */
function entscheiden(v: KontoimportVorschauAntwort, e: KontoimportEntscheidungen) {
  dublettenEntscheiden(v, e);
  if (!v.kontostand) {
    return;
  }
  const antwortWert = e.kontostandAntwort ?? null;
  const betrag = e.kontostandBetrag ?? null;
  v.kontostand = {
    ...v.kontostand,
    antwort: antwortWert,
    betrag,
    beantwortet: antwortWert !== null || betrag !== null,
  };
  v.kontostandDanach = antwortWert === 'JA' ? v.kontostand.berechnet : betrag;
}

/** Fehlt eine nötige Antwort zum Kontostand, der Feldfehler wie im Backend. */
function unbeantwortet(route: Route, v: KontoimportVorschauAntwort, e: KontoimportUebernahme) {
  const k = v.kontostand;
  if (!k?.antwortPflicht) {
    return null;
  }
  const feld =
    k.art === 'VERGLEICH' && !e.kontostandAntwort
      ? 'kontostandAntwort'
      : (k.art === 'FRAGE' || e.kontostandAntwort === 'NEIN') && !e.kontostandBetrag
        ? 'kontostandBetrag'
        : null;
  return feld
    ? problem(route, 400, 'VALIDIERUNG', 'Validation failed.', [
        { feld, code: 'NotNull', parameter: {} },
      ])
    : null;
}

/**
 * Simuliert Vorschau, Entscheidungen und Übernahme eines Imports in {@code PRUEFEN} (docs/api/finanzen.md im
 * Backend). Nach der Übernahme steht der Import in {@code UEBERNOMMEN} und das Konto hat keinen offenen mehr.
 */
export function vorschauSimulieren(
  route: Route,
  teil: 'vorschau' | 'dubletten' | 'entscheidungen' | 'uebernahme',
  eintrag: KontoimportAntwort,
  konto: Konto | undefined,
  zustand: (neu: KontoimportAntwort['zustand']) => void,
) {
  if (eintrag.zustand !== 'PRUEFEN' || !konto) {
    return problem(route, 409, 'IMPORT_NICHT_AENDERBAR', 'Import cannot be changed.');
  }
  konto.importVorschau ??= gebaut(eintrag);
  const v = konto.importVorschau;
  if (teil === 'vorschau') {
    return antwort<KontoimportVorschauAntwort>(route, v);
  }
  if (teil === 'dubletten') {
    const dateiId = decodeURIComponent(new URL(route.request().url()).pathname.split('/')[7]);
    return v.dubletten.some((d) => d.id === dateiId) || konto.importDubletten?.[dateiId]
      ? antwort<KontoimportDublettenAntwort>(route, dubletten(konto, v, dateiId))
      : problem(route, 404, 'NICHT_GEFUNDEN', 'File not found.');
  }
  if (teil === 'entscheidungen') {
    entscheiden(v, route.request().postDataJSON() as KontoimportEntscheidungen);
    return antwort<KontoimportVorschauAntwort>(route, v);
  }
  const anfrage = route.request().postDataJSON() as KontoimportUebernahme;
  // Die Entscheidungen der Anfrage gelten auch bei einem Fehler, wie im Backend.
  dublettenEntscheiden(v, anfrage);
  if (konto.importVeraltet || anfrage.buchungsstand !== v.buchungsstand) {
    konto.importVeraltet = false;
    v.buchungsstand++;
    v.neueBuchungen++;
    return problem(route, 409, 'VORSCHAU_VERALTET', 'Preview is outdated.');
  }
  const fehler = unbeantwortet(route, v, anfrage);
  if (fehler) {
    return fehler;
  }
  if (!v.neueBuchungen && !v.vervollstaendigteBuchungen) {
    return problem(route, 409, 'KEINE_NEUEN_BUCHUNGEN', 'No new bookings.');
  }
  // Hat er nur vervollständigt, löscht das Backend den Import danach: keine id.
  zustand('UEBERNOMMEN');
  konto.offenerImport = null;
  delete konto.importVorschau;
  return antwort<KontoimportUebernahmeAntwort>(route, {
    id: v.neueBuchungen ? eintrag.id : null,
    bankkontoId: konto.id,
    buchungen: v.neueBuchungen,
    vervollstaendigteBuchungen: v.vervollstaendigteBuchungen,
    ausgelassen: v.ausgelassen.length,
    nurDubletten: 0,
  });
}
