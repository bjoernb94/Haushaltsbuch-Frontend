import { HttpErrorResponse } from '@angular/common/http';
import { Benachrichtigungen } from '../benachrichtigungen/benachrichtigungen';
import { problemCode } from './problem';

/** Keine Antwort (Status 0) oder die Fehlerseite von nginx, weil das Backend nicht antwortet. */
const NICHT_ERREICHBAR = new Set([0, 502, 503, 504]);

/**
 * Grund eines Fehlers, den keine Seite selbst behandelt, als ein Satz: Backend nicht erreichbar (keine Antwort,
 * 502–504, auch Keycloak hinter dem Backend) oder ein unerwarteter Fehler (500, Fehler im Programm wie
 * {@code ANFRAGE_UNGUELTIG}, {@code METHODE_NICHT_ERLAUBT}, {@code CSRF_TOKEN_UNGUELTIG} und alles Unbekannte).
 * Die Seite stellt ihren eigenen Satz davor, z. B. „Die Verträge konnten nicht geladen werden.“
 */
export function fehlerGrund(error: unknown): string {
  return nichtErreichbar(error)
    ? 'Der Server ist gerade nicht erreichbar.'
    : 'Es ist ein unerwarteter Fehler aufgetreten.';
}

/** {@link fehlerGrund} mit der Bitte, es erneut zu versuchen; Text eines Fehler-Toasts nach einer Aktion. */
export function fehlerText(error: unknown): string {
  return nichtErreichbar(error)
    ? `${fehlerGrund(error)} Bitte versuche es später erneut.`
    : `${fehlerGrund(error)} Bitte versuche es erneut.`;
}

function nichtErreichbar(error: unknown): boolean {
  return (
    (error instanceof HttpErrorResponse && NICHT_ERREICHBAR.has(error.status)) ||
    problemCode(error) === 'KEYCLOAK_NICHT_ERREICHBAR'
  );
}

/**
 * Meldet einen Fehler nach einer Aktion als Fehler-Toast: {@code titel} von der Seite (z. B. „Der Vertrag konnte
 * nicht gelöscht werden.“), darunter {@link fehlerText}. Nicht bei {@code NICHT_ANGEMELDET}, das behandelt der Ablauf der Sitzung.
 */
export function fehlerMelden(
  benachrichtigungen: Benachrichtigungen,
  titel: string,
  error: unknown,
): void {
  // Die Sitzung ist fort; darum kümmert sich der Ablauf der Sitzung (Dialog oder Login), kein Fehler-Toast.
  if (problemCode(error) === 'NICHT_ANGEMELDET') {
    return;
  }
  benachrichtigungen.melden({ art: 'fehler', titel, text: fehlerText(error) });
}
