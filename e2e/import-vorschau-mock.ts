import type { Route } from '@playwright/test';
import type {
  BankkontoAntwort,
  KontoimportAntwort,
  KontoimportEntscheidungen,
  KontoimportUebernahme,
  KontoimportUebernahmeAntwort,
  KontoimportVorschauAntwort,
} from '../src/app/core/api/api';
import { antwort, problem } from './antwort';

/**
 * Was ein Konto für die Vorschau seines Imports mitbringt: {@code importVorschau} ersetzt die aus den Dateien
 * gebaute (je gelesene Datei 26 Buchungen, sonst nichts auffällig); mit {@code importVeraltet} scheitert der erste
 * Import mit {@code VORSCHAU_VERALTET}, die Vorschau danach hat eine Buchung mehr.
 */
export interface VorschauVomKonto {
  importVorschau?: KontoimportVorschauAntwort;
  importVeraltet?: boolean;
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
    von: gelesen.length ? '2026-12-01' : null,
    bis: gelesen.length ? '2026-12-20' : null,
    kontostandDanach: gelesen.length ? '2480.50' : null,
    stand: gelesen.length ? '2026-12-20' : null,
    kontostandLautAuszug: null,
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

/**
 * Speichert die Antwort zum Kontostand wie das Backend: „Kontostand danach“ ist der eingegebene Betrag, bei „Ja“ der
 * berechnete. Die übrigen Entscheidungen behält die Simulation nicht (bis #355).
 */
function entscheiden(v: KontoimportVorschauAntwort, e: KontoimportEntscheidungen) {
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
  teil: 'vorschau' | 'entscheidungen' | 'uebernahme',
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
  if (teil === 'entscheidungen') {
    entscheiden(v, route.request().postDataJSON() as KontoimportEntscheidungen);
    return antwort<KontoimportVorschauAntwort>(route, v);
  }
  const anfrage = route.request().postDataJSON() as KontoimportUebernahme;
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
  if (!v.neueBuchungen) {
    return problem(route, 409, 'KEINE_NEUEN_BUCHUNGEN', 'No new bookings.');
  }
  zustand('UEBERNOMMEN');
  konto.offenerImport = null;
  delete konto.importVorschau;
  return antwort<KontoimportUebernahmeAntwort>(route, {
    id: eintrag.id,
    bankkontoId: konto.id,
    buchungen: v.neueBuchungen,
    ausgelassen: v.ausgelassen.length,
    nurDubletten: 0,
  });
}
