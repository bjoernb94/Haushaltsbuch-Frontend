import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { HaushaltZustand } from './haushalt-zustand';
import { HAUSHALT_URL } from './haushalt.service';

const KEIN_HAUSHALT = {
  body: { code: 'KEIN_HAUSHALT' },
  optionen: { status: 404, statusText: 'Not Found' },
};

describe('HaushaltZustand', () => {
  let zustand: HaushaltZustand;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    zustand = TestBed.inject(HaushaltZustand);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('ist vor dem Laden weder fehlerhaft noch ohne Haushalt', () => {
    expect(zustand.komponenten()).toEqual([]);
    expect(zustand.komponentenFehler()).toBe(false);
    expect(zustand.komponentenFehlerGrund()).toBeNull();
    expect(zustand.komponentenFehlerId()).toBeNull();
    expect(zustand.ohneHaushalt()).toBe(false);
  });

  it('lädt die Komponenten mit dem Haushalt', () => {
    let fertig = false;
    zustand.laden().subscribe(() => (fertig = true));
    http
      .expectOne({ method: 'GET', url: HAUSHALT_URL })
      .flush({ waehrung: 'EUR', komponenten: ['PORTFOLIO'], version: 0 });

    expect(fertig).toBe(true);
    expect(zustand.komponenten()).toEqual(['PORTFOLIO']);
    expect(zustand.komponentenFehler()).toBe(false);
  });

  it('merkt sich einen Ladefehler mit Grund und lädt erneut', () => {
    let fertig = false;
    zustand.laden().subscribe(() => (fertig = true));
    http
      .expectOne(HAUSHALT_URL)
      .flush(
        { code: 'INTERNER_FEHLER', traceId: '4bf92f3577b34da6a3ce929d0e0e4736' },
        { status: 500, statusText: 'Server Error' },
      );

    expect(fertig).toBe(true);
    expect(zustand.komponenten()).toEqual([]);
    expect(zustand.komponentenFehler()).toBe(true);
    expect(zustand.komponentenFehlerGrund()).toBe('gemeinsam.fehler.grund.unerwartet');
    expect(zustand.komponentenFehlerId()).toBe('4bf92f3577b34da6a3ce929d0e0e4736');

    zustand.laden().subscribe();
    http.expectOne(HAUSHALT_URL).flush(null, { status: 502, statusText: 'Bad Gateway' });
    expect(zustand.komponentenFehlerGrund()).toBe('gemeinsam.fehler.grund.nichtErreichbar');

    zustand.laden().subscribe();
    http
      .expectOne(HAUSHALT_URL)
      .flush({ waehrung: 'EUR', komponenten: ['VERTRAGSUEBERSICHT'], version: 0 });

    expect(zustand.komponenten()).toEqual(['VERTRAGSUEBERSICHT']);
    expect(zustand.komponentenFehler()).toBe(false);
    expect(zustand.komponentenFehlerGrund()).toBeNull();
  });

  it('erkennt einen fehlenden Haushalt an KEIN_HAUSHALT, ohne Fehler', () => {
    zustand.laden().subscribe();
    http.expectOne(HAUSHALT_URL).flush(KEIN_HAUSHALT.body, KEIN_HAUSHALT.optionen);

    expect(zustand.ohneHaushalt()).toBe(true);
    expect(zustand.komponentenFehler()).toBe(false);
    expect(zustand.komponenten()).toEqual([]);
  });

  it('übernimmt Komponenten aus einem geänderten Haushalt ohne eigene Anfrage', () => {
    zustand.laden().subscribe();
    http.expectOne(HAUSHALT_URL).flush(null, { status: 500, statusText: 'Server Error' });

    zustand.uebernehmen(['FINANZUEBERSICHT', 'PORTFOLIO']);

    expect(zustand.komponenten()).toEqual(['FINANZUEBERSICHT', 'PORTFOLIO']);
    expect(zustand.komponentenFehler()).toBe(false);
    expect(zustand.komponentenFehlerGrund()).toBeNull();
  });

  it('richtet den Haushalt ein und übernimmt seine Komponenten ohne weitere Anfrage', () => {
    zustand.laden().subscribe();
    http.expectOne(HAUSHALT_URL).flush(KEIN_HAUSHALT.body, KEIN_HAUSHALT.optionen);

    let fertig = false;
    zustand
      .einrichten({ waehrung: 'CHF', komponenten: ['VERTRAGSUEBERSICHT'] })
      .subscribe(() => (fertig = true));
    const einrichten = http.expectOne({ method: 'POST', url: HAUSHALT_URL });
    expect(einrichten.request.body).toEqual({
      waehrung: 'CHF',
      komponenten: ['VERTRAGSUEBERSICHT'],
    });
    einrichten.flush(
      { waehrung: 'CHF', komponenten: ['VERTRAGSUEBERSICHT'], version: 0 },
      { status: 201, statusText: 'Created' },
    );

    expect(fertig).toBe(true);
    expect(zustand.ohneHaushalt()).toBe(false);
    expect(zustand.komponenten()).toEqual(['VERTRAGSUEBERSICHT']);
  });

  it('lädt den Haushalt, wenn es ihn beim Einrichten schon gibt (409 KONFLIKT)', () => {
    let fertig = false;
    zustand
      .einrichten({ waehrung: 'EUR', komponenten: ['PORTFOLIO'] })
      .subscribe(() => (fertig = true));
    http
      .expectOne({ method: 'POST', url: HAUSHALT_URL })
      .flush({ code: 'KONFLIKT' }, { status: 409, statusText: 'Conflict' });
    http
      .expectOne({ method: 'GET', url: HAUSHALT_URL })
      .flush({ waehrung: 'EUR', komponenten: ['VERTRAGSUEBERSICHT'], version: 3 });

    expect(fertig).toBe(true);
    expect(zustand.komponenten()).toEqual(['VERTRAGSUEBERSICHT']);
  });

  it('gibt andere Fehler beim Einrichten weiter', () => {
    let fehler: unknown;
    zustand
      .einrichten({ waehrung: 'EUR', komponenten: [] })
      .subscribe({ error: (e: unknown) => (fehler = e) });
    http
      .expectOne({ method: 'POST', url: HAUSHALT_URL })
      .flush({ code: 'VALIDIERUNG' }, { status: 400, statusText: 'Bad Request' });

    expect(fehler).toBeDefined();
    http.expectNone(HAUSHALT_URL);
  });

  it('vergisst Komponenten und „ohne Haushalt“ beim Zurücksetzen', () => {
    zustand.uebernehmen(['PORTFOLIO']);
    zustand.zuruecksetzen();
    expect(zustand.komponenten()).toEqual([]);

    zustand.laden().subscribe();
    http.expectOne(HAUSHALT_URL).flush(KEIN_HAUSHALT.body, KEIN_HAUSHALT.optionen);
    zustand.zuruecksetzen();
    expect(zustand.ohneHaushalt()).toBe(false);
    expect(zustand.komponentenFehler()).toBe(false);
  });
});
