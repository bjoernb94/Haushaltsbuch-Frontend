import { HttpErrorResponse } from '@angular/common/http';
import { fehlerGrund, fehlerId, fehlerSchluessel } from './fehler-text';

const NICHT_ERREICHBAR = 'gemeinsam.fehler.grund.nichtErreichbar';
const UNERWARTET = 'gemeinsam.fehler.grund.unerwartet';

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

  it('nennt bei einem Konto eines anderen Mitglieds den Grund statt eines neuen Versuchs', () => {
    expect(fehlerSchluessel(antwort(403, { code: 'NUR_FUER_INHABER' }))).toBe(
      'gemeinsam.fehler.nurFuerInhaber',
    );
  });
});

describe('fehlerId', () => {
  const ID = '4bf92f3577b34da6a3ce929d0e0e4736';

  it('nennt bei einem unerwarteten Fehler die Trace-ID des Backends', () => {
    expect(fehlerId(antwort(500, { code: 'INTERNER_FEHLER', traceId: ID }))).toBe(ID);
    expect(fehlerId(antwort(400, { code: 'ANFRAGE_UNGUELTIG', traceId: ID }))).toBe(ID);
    expect(fehlerId(antwort(418, { code: 'GIBT_ES_NICHT', traceId: ID }))).toBe(ID);
  });

  it('fehlt ohne Trace-ID, bei nicht erreichbarem Server und beim Konto eines anderen Mitglieds', () => {
    expect(fehlerId(antwort(500, { code: 'INTERNER_FEHLER' }))).toBeNull();
    expect(fehlerId(antwort(503, { code: 'KEYCLOAK_NICHT_ERREICHBAR', traceId: ID }))).toBeNull();
    expect(fehlerId(antwort(502, '<html>'))).toBeNull();
    expect(fehlerId(antwort(0))).toBeNull();
    expect(fehlerId(antwort(403, { code: 'NUR_FUER_INHABER', traceId: ID }))).toBeNull();
    expect(fehlerId(new Error('x'))).toBeNull();
  });
});
