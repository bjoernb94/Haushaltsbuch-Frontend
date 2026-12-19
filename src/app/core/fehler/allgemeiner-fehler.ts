import { Benachrichtigungen } from '../benachrichtigungen/benachrichtigungen';
import { Nachricht } from '../benachrichtigungen/nachricht';
import { fehlerSchluessel } from './fehler-text';
import { problemCode } from './problem';

/**
 * Meldet einen Fehler nach einer Aktion als Fehler-Toast: {@code titel} von der Seite (z. B. „Der Vertrag konnte
 * nicht gelöscht werden.“), darunter {@link fehlerSchluessel}. Nicht bei {@code NICHT_ANGEMELDET}, das behandelt der Ablauf der Sitzung.
 */
export function fehlerMelden(
  benachrichtigungen: Benachrichtigungen,
  titel: Nachricht,
  error: unknown,
): void {
  // Die Sitzung ist fort; darum kümmert sich der Ablauf der Sitzung (Dialog oder Login), kein Fehler-Toast.
  if (problemCode(error) === 'NICHT_ANGEMELDET') {
    return;
  }
  benachrichtigungen.melden({
    art: 'fehler',
    titel,
    text: { schluessel: fehlerSchluessel(error) },
  });
}
