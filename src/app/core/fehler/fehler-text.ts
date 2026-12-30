import { HttpErrorResponse } from '@angular/common/http';
import { Schluessel } from '../sprache/schluessel';
import { problemCode, problemTraceId } from './problem';

// Rein, ohne DI: HaushaltZustand (und damit AuthService) braucht fehlerGrund(), ohne über Benachrichtigungen einen
// Import-Zyklus zu bilden.

/** Keine Antwort (Status 0) oder die Fehlerseite von nginx, weil das Backend nicht antwortet. */
const NICHT_ERREICHBAR = new Set([0, 502, 503, 504]);

/**
 * Grund eines Fehlers, den keine Seite selbst behandelt, als Schlüssel zu einem Satz: Backend nicht
 * erreichbar (keine Antwort, 502–504, auch Keycloak hinter dem Backend) oder ein unerwarteter Fehler (500, Fehler im Programm wie
 * {@code ANFRAGE_UNGUELTIG}, {@code METHODE_NICHT_ERLAUBT}, {@code CSRF_TOKEN_UNGUELTIG} und alles Unbekannte).
 * Die Seite stellt ihren eigenen Satz davor, z. B. „Die Verträge konnten nicht geladen werden.“
 */
export function fehlerGrund(error: unknown): Schluessel {
  return nichtErreichbar(error)
    ? 'gemeinsam.fehler.grund.nichtErreichbar'
    : 'gemeinsam.fehler.grund.unerwartet';
}

/**
 * {@link fehlerGrund} mit der Bitte, es erneut zu versuchen, als Schlüssel: Text eines Fehler-Toasts nach einer Aktion.
 * Ausnahme {@code NUR_FUER_INHABER} (Konto eines anderen Mitglieds, nur ansehen): Ein neuer Versuch hilft nicht.
 */
export function fehlerSchluessel(error: unknown): Schluessel {
  if (problemCode(error) === 'NUR_FUER_INHABER') {
    return 'gemeinsam.fehler.nurFuerInhaber';
  }
  return nichtErreichbar(error)
    ? 'gemeinsam.fehler.erneut.nichtErreichbar'
    : 'gemeinsam.fehler.erneut.unerwartet';
}

/**
 * Fehler-ID zu {@link fehlerGrund}: die Trace-ID des Backends, aber nur bei einem unerwarteten Fehler, damit der Nutzer
 * sie dem Betreiber nennen kann. Nicht, wenn der Server nicht erreichbar war (es kam keine Antwort des Backends), und
 * nicht bei {@code NUR_FUER_INHABER} (kein Fehler im Programm). Sonst und ohne Trace-ID {@code null}.
 */
export function fehlerId(error: unknown): string | null {
  return nichtErreichbar(error) || problemCode(error) === 'NUR_FUER_INHABER'
    ? null
    : problemTraceId(error);
}

function nichtErreichbar(error: unknown): boolean {
  return (
    (error instanceof HttpErrorResponse && NICHT_ERREICHBAR.has(error.status)) ||
    problemCode(error) === 'KEYCLOAK_NICHT_ERREICHBAR'
  );
}
