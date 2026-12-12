import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ANTWORT_TIMEOUT_MS } from './systemstatus.service';
import { Wechselkursstand, WechselkurseService } from './wechselkurse.service';

const URL = '/actuator/health/wechselkurse';

describe('WechselkurseService', () => {
  let service: WechselkurseService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(WechselkurseService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    vi.useRealTimers();
  });

  function lesen() {
    const ergebnis: { stand?: Wechselkursstand; fehler?: unknown } = {};
    service.lesen().subscribe({
      next: (stand) => (ergebnis.stand = stand),
      error: (fehler: unknown) => (ergebnis.fehler = fehler),
    });
    return ergebnis;
  }

  it('liest Status und Details der Komponente ezb', () => {
    const ergebnis = lesen();
    http.expectOne(URL).flush({
      status: 'UP',
      components: {
        ezb: {
          status: 'UP',
          details: { letzterErfolg: '2026-12-11T15:05:12Z', neuesterKurs: '2026-12-11' },
        },
      },
    });
    expect(ergebnis.stand).toEqual({
      status: 'UP',
      letzterErfolg: '2026-12-11T15:05:12Z',
      letzterFehler: undefined,
      neuesterKurs: '2026-12-11',
    });
  });

  it('liest DOWN aus der 503', () => {
    const ergebnis = lesen();
    http.expectOne(URL).flush(
      {
        status: 'DOWN',
        components: {
          ezb: { status: 'DOWN', details: { letzterFehler: '2026-12-12T09:00:00Z' } },
        },
      },
      { status: 503, statusText: 'Service Unavailable' },
    );
    expect(ergebnis.stand).toMatchObject({
      status: 'DOWN',
      letzterFehler: '2026-12-12T09:00:00Z',
    });
    expect(ergebnis.stand?.letzterErfolg).toBeUndefined();
  });

  it.each([
    ['UNKNOWN', { status: 'UNKNOWN' }],
    ['einen unbekannten Status', { status: 'OUT_OF_SERVICE' }],
    ['eine fehlende Komponente', undefined],
  ])('liest %s als UNKNOWN', (_, ezb) => {
    const ergebnis = lesen();
    http.expectOne(URL).flush({ status: 'UNKNOWN', components: ezb ? { ezb } : {} });
    expect(ergebnis.stand?.status).toBe('UNKNOWN');
  });

  it('meldet andere Fehler und eine 503 ohne Komponenten als Fehler', () => {
    let ergebnis = lesen();
    http.expectOne(URL).flush(null, { status: 500, statusText: 'Server Error' });
    expect(ergebnis.fehler).toBeDefined();

    ergebnis = lesen();
    http.expectOne(URL).flush('', { status: 503, statusText: 'Service Unavailable' });
    expect(ergebnis.fehler).toBeDefined();
    expect(ergebnis.stand).toBeUndefined();
  });

  it('gibt nach dem Timeout auf', () => {
    vi.useFakeTimers();
    const ergebnis = lesen();
    const anfrage = http.expectOne(URL);
    vi.advanceTimersByTime(ANTWORT_TIMEOUT_MS);
    expect(ergebnis.fehler).toBeDefined();
    expect(anfrage.cancelled).toBe(true);
  });
});
