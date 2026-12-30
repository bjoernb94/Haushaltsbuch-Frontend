import { Benachrichtigungen } from '../benachrichtigungen/benachrichtigungen';
import { Nachricht } from '../benachrichtigungen/nachricht';
import { fehlerId, fehlerSchluessel } from './fehler-text';
import { problemCode } from './problem';

/**
 * Meldet einen Fehler nach einer Aktion als Fehler-Toast: {@code titel} von der Seite (z. B. „Der Vertrag konnte
 * nicht gelöscht werden.“), darunter {@link fehlerSchluessel} und bei einem unerwarteten Fehler die Fehler-ID
 * ({@link fehlerId}). Nicht bei {@code NICHT_ANGEMELDET}, das behandelt der Ablauf der Sitzung.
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
  const id = fehlerId(error);
  benachrichtigungen.melden({
    art: 'fehler',
    titel,
    text: { schluessel: fehlerSchluessel(error) },
    ...(id && { fehlerId: id }),
  });
}
