import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { OHNE_ANMELDE_UMLEITUNG } from './auth-context';
import { ProfilAntwort } from '../api/api';
import { HAUSHALT_URL } from '../haushalt/haushalt.service';
import { AuthService } from './auth.service';

const MAX: ProfilAntwort = { vorname: 'Max', name: 'Muster', email: 'max@beispiel.de' };

describe('AuthService', () => {
  let auth: AuthService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    auth = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('fragt den Status nur beim ersten Mal ab', () => {
    const ergebnisse: boolean[] = [];
    auth.sitzungPruefen().subscribe((a) => ergebnisse.push(a));
    const req = http.expectOne('/api/nutzer/ich');
    expect(req.request.context.get(OHNE_ANMELDE_UMLEITUNG)).toBe(true);
    req.flush(MAX);
    http.expectOne(HAUSHALT_URL).flush({ waehrung: 'EUR', komponenten: ['PORTFOLIO'], version: 0 });

    auth.sitzungPruefen().subscribe((a) => ergebnisse.push(a));
    http.expectNone('/api/nutzer/ich');

    expect(ergebnisse).toEqual([true, true]);
    expect(auth.nutzer()).toEqual(MAX);
    expect(auth.komponenten()).toEqual(['PORTFOLIO']);
    expect(auth.komponentenFehler()).toBe(false);
  });

  it('wertet 401 beim Status als abgemeldet', () => {
    let angemeldet: boolean | undefined;
    auth.sitzungPruefen().subscribe((a) => (angemeldet = a));
    http.expectOne('/api/nutzer/ich').flush(null, { status: 401, statusText: 'Unauthorized' });

    expect(angemeldet).toBe(false);
    expect(auth.angemeldet()).toBe(false);
  });

  it('wertet ein nicht erreichbares Backend als abgemeldet und fragt erneut', () => {
    const ergebnisse: boolean[] = [];
    auth.sitzungPruefen().subscribe((a) => ergebnisse.push(a));
    http.expectOne('/api/nutzer/ich').flush(null, { status: 504, statusText: 'Gateway Timeout' });

    auth.sitzungPruefen().subscribe((a) => ergebnisse.push(a));
    http.expectOne('/api/nutzer/ich').flush(MAX);
    http.expectOne(HAUSHALT_URL).flush({ waehrung: 'EUR', komponenten: [], version: 0 });

    expect(ergebnisse).toEqual([false, true]);
  });

  it('meldet an und lädt danach den Nutzer', () => {
    let fertig = false;
    auth.anmelden('max@beispiel.de', 'geheim123').subscribe(() => (fertig = true));

    const req = http.expectOne({ method: 'POST', url: '/api/anmeldung' });
    expect(req.request.body).toEqual({ email: 'max@beispiel.de', passwort: 'geheim123' });
    expect(req.request.context.get(OHNE_ANMELDE_UMLEITUNG)).toBe(true);
    req.flush(null, { status: 204, statusText: 'No Content' });
    http.expectOne('/api/nutzer/ich').flush(MAX);
    http.expectOne(HAUSHALT_URL).flush({ waehrung: 'EUR', komponenten: ['PORTFOLIO'], version: 0 });

    expect(fertig).toBe(true);
    expect(auth.angemeldet()).toBe(true);
  });

  it('registriert und übernimmt die Anmeldung des Backends', () => {
    let angemeldet: boolean | undefined;
    const registrierung = {
      email: 'max@beispiel.de',
      passwort: 'Geheim12!',
      vorname: 'Max',
      name: 'Muster',
      komponenten: ['PORTFOLIO' as const],
    };
    auth.registrieren(registrierung).subscribe((a) => (angemeldet = a));

    const req = http.expectOne({ method: 'POST', url: '/api/registrierung' });
    expect(req.request.body).toEqual(registrierung);
    expect(req.request.context.get(OHNE_ANMELDE_UMLEITUNG)).toBe(true);
    req.flush(null, { status: 201, statusText: 'Created' });
    http.expectOne('/api/nutzer/ich').flush(MAX);
    http.expectOne(HAUSHALT_URL).flush({ waehrung: 'EUR', komponenten: ['PORTFOLIO'], version: 0 });

    expect(angemeldet).toBe(true);
    expect(auth.nutzer()).toEqual(MAX);
  });

  it('meldet nach der Registrierung, wenn die automatische Anmeldung gescheitert ist', () => {
    let angemeldet: boolean | undefined;
    auth
      .registrieren({
        email: 'max@beispiel.de',
        passwort: 'Geheim12!',
        vorname: 'Max',
        name: 'Muster',
      })
      .subscribe((a) => (angemeldet = a));
    http.expectOne('/api/registrierung').flush(null, { status: 201, statusText: 'Created' });
    http.expectOne('/api/nutzer/ich').flush(null, { status: 401, statusText: 'Unauthorized' });

    expect(angemeldet).toBe(false);
  });

  it('lädt die Regeln der Passwortrichtlinie, ohne Umleitung zum Login', () => {
    let regeln: unknown;
    auth.passwortrichtlinie().subscribe((r) => (regeln = r));
    const req = http.expectOne({ method: 'GET', url: '/api/nutzer/passwortrichtlinie' });
    expect(req.request.context.get(OHNE_ANMELDE_UMLEITUNG)).toBe(true);
    req.flush({ regeln: [{ code: 'Size', parameter: { min: 8 } }] });

    expect(regeln).toEqual([{ code: 'Size', parameter: { min: 8 } }]);
  });

  it('vergisst den Nutzer beim Abmelden', () => {
    auth.anmelden('max@beispiel.de', 'geheim123').subscribe();
    http.expectOne('/api/anmeldung').flush(null, { status: 204, statusText: 'No Content' });
    http.expectOne('/api/nutzer/ich').flush(MAX);
    http.expectOne(HAUSHALT_URL).flush({ waehrung: 'EUR', komponenten: ['PORTFOLIO'], version: 0 });
    expect(auth.komponenten()).toEqual(['PORTFOLIO']);

    auth.abmelden().subscribe();
    http.expectOne({ method: 'POST', url: '/api/abmeldung' }).flush(null, {
      status: 204,
      statusText: 'No Content',
    });

    expect(auth.angemeldet()).toBe(false);
    expect(auth.komponenten()).toEqual([]);
    expect(auth.komponentenFehler()).toBe(false);
  });

  it('teilt eine laufende Abfrage, statt eine zweite zu starten', () => {
    const ergebnisse: boolean[] = [];
    auth.sitzungPruefen().subscribe((a) => ergebnisse.push(a));
    auth.sitzungPruefen().subscribe((a) => ergebnisse.push(a));
    http.expectOne('/api/nutzer/ich').flush(MAX);
    http.expectOne(HAUSHALT_URL).flush({ waehrung: 'EUR', komponenten: ['PORTFOLIO'], version: 0 });

    expect(ergebnisse).toEqual([true, true]);
  });

  it('bleibt angemeldet, wenn die Komponenten nicht laden, und lädt sie erneut', () => {
    let angemeldet: boolean | undefined;
    auth.sitzungPruefen().subscribe((a) => (angemeldet = a));
    http.expectOne('/api/nutzer/ich').flush(MAX);
    http.expectOne(HAUSHALT_URL).flush(null, { status: 500, statusText: 'Server Error' });

    expect(angemeldet).toBe(true);
    expect(auth.komponenten()).toEqual([]);
    expect(auth.komponentenFehler()).toBe(true);
    expect(auth.komponentenFehlerGrund()).toBe('Es ist ein unerwarteter Fehler aufgetreten.');

    auth.komponentenLaden().subscribe();
    http.expectOne(HAUSHALT_URL).flush(null, { status: 502, statusText: 'Bad Gateway' });
    expect(auth.komponentenFehlerGrund()).toBe('Der Server ist gerade nicht erreichbar.');

    auth.komponentenLaden().subscribe();
    http
      .expectOne(HAUSHALT_URL)
      .flush({ waehrung: 'EUR', komponenten: ['VERTRAGSUEBERSICHT'], version: 0 });

    expect(auth.komponenten()).toEqual(['VERTRAGSUEBERSICHT']);
    expect(auth.komponentenFehler()).toBe(false);
    expect(auth.komponentenFehlerGrund()).toBeNull();
  });

  it('vergisst die Komponenten, wenn die Session endet', () => {
    auth.sitzungPruefen().subscribe();
    http.expectOne('/api/nutzer/ich').flush(MAX);
    http.expectOne(HAUSHALT_URL).flush({ waehrung: 'EUR', komponenten: ['PORTFOLIO'], version: 0 });

    auth.zuruecksetzen();

    expect(auth.komponenten()).toEqual([]);
  });

  it('erkennt einen Nutzer ohne Haushalt an KEIN_HAUSHALT, ohne Fehler', () => {
    let angemeldet: boolean | undefined;
    auth.sitzungPruefen().subscribe((a) => (angemeldet = a));
    http.expectOne('/api/nutzer/ich').flush(MAX);
    http.expectOne(HAUSHALT_URL).flush(
      { code: 'KEIN_HAUSHALT' },
      {
        status: 404,
        statusText: 'Not Found',
        headers: { 'Content-Type': 'application/problem+json' },
      },
    );

    expect(angemeldet).toBe(true);
    expect(auth.ohneHaushalt()).toBe(true);
    expect(auth.komponentenFehler()).toBe(false);
    expect(auth.komponenten()).toEqual([]);

    auth.haushaltEinrichten({ waehrung: 'CHF', komponenten: ['VERTRAGSUEBERSICHT'] }).subscribe();
    const einrichten = http.expectOne('/api/haushalt');
    expect(einrichten.request.method).toBe('POST');
    expect(einrichten.request.body).toEqual({
      waehrung: 'CHF',
      komponenten: ['VERTRAGSUEBERSICHT'],
    });
    einrichten.flush(
      { waehrung: 'CHF', komponenten: ['VERTRAGSUEBERSICHT'], version: 0 },
      { status: 201, statusText: 'Created' },
    );

    auth.komponentenLaden().subscribe();
    http
      .expectOne(HAUSHALT_URL)
      .flush({ waehrung: 'EUR', komponenten: ['VERTRAGSUEBERSICHT'], version: 0 });
    expect(auth.ohneHaushalt()).toBe(false);
    expect(auth.komponenten()).toEqual(['VERTRAGSUEBERSICHT']);
  });

  it('übernimmt Komponenten aus einem geänderten Haushalt ohne eigene Anfrage', () => {
    auth.sitzungPruefen().subscribe();
    http.expectOne('/api/nutzer/ich').flush(MAX);
    http.expectOne(HAUSHALT_URL).flush(null, { status: 500, statusText: 'Server Error' });
    expect(auth.komponentenFehler()).toBe(true);

    auth.komponentenUebernehmen(['FINANZUEBERSICHT', 'PORTFOLIO']);

    expect(auth.komponenten()).toEqual(['FINANZUEBERSICHT', 'PORTFOLIO']);
    expect(auth.komponentenFehler()).toBe(false);
    expect(auth.komponentenFehlerGrund()).toBeNull();
  });

  it('vergisst „ohne Haushalt“, wenn die Session endet', () => {
    auth.sitzungPruefen().subscribe();
    http.expectOne('/api/nutzer/ich').flush(MAX);
    http
      .expectOne(HAUSHALT_URL)
      .flush({ code: 'KEIN_HAUSHALT' }, { status: 404, statusText: 'Not Found' });

    auth.zuruecksetzen();

    expect(auth.ohneHaushalt()).toBe(false);
  });
});
