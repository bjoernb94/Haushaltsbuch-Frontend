import { HttpErrorResponse } from '@angular/common/http';
import { fehlerGrund, fehlerSchluessel } from './fehler-text';

const NICHT_ERREICHBAR = 'Der Server ist gerade nicht erreichbar.';
const UNERWARTET = 'Es ist ein unerwarteter Fehler aufgetreten.';

function antwort(status: number, error: unknown = null): HttpErrorResponse {
  return new HttpErrorResponse({ status, error });
}

describe('fehlerGrund', () => {
  it('ohne Antwort und bei der Fehlerseite von nginx: nicht erreichbar', () => {
    expect(fehlerGrund(antwort(0, new ProgressEvent('error')))).toBe(NICHT_ERREICHBAR);
    for (const status of [502, 503, 504]) {
      expect(fehlerGrund(antwort(status, '<html>Bad Gateway</html>'))).toBe(NICHT_ERREICHBAR);
    }
  });

  it('Keycloak hinter dem Backend nicht erreichbar: nicht erreichbar', () => {
    expect(fehlerGrund(antwort(503, { code: 'KEYCLOAK_NICHT_ERREICHBAR' }))).toBe(NICHT_ERREICHBAR);
  });

  it('Serverfehler, Fehler im Programm und Unbekanntes: unerwartet', () => {
    for (const code of [
      'INTERNER_FEHLER',
      'ANFRAGE_UNGUELTIG',
      'METHODE_NICHT_ERLAUBT',
      'CSRF_TOKEN_UNGUELTIG',
      'NEU',
    ]) {
      expect(fehlerGrund(antwort(500, { code }))).toBe(UNERWARTET);
    }
    expect(fehlerGrund(antwort(500, '<html>'))).toBe(UNERWARTET);
    expect(fehlerGrund(antwort(404))).toBe(UNERWARTET);
    expect(fehlerGrund(new Error('x'))).toBe(UNERWARTET);
  });
});

describe('fehlerSchluessel', () => {
  it('bittet bei nicht erreichbarem Server um einen späteren Versuch', () => {
    expect(fehlerSchluessel(antwort(0))).toBe('gemeinsam.fehler.erneut.nichtErreichbar');
  });

  it('bittet bei einem unerwarteten Fehler um einen neuen Versuch', () => {
    expect(fehlerSchluessel(antwort(500, { code: 'INTERNER_FEHLER' }))).toBe(
      'gemeinsam.fehler.erneut.unerwartet',
    );
  });
});
