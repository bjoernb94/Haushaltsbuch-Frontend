import { HttpClient, HttpContext, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Benachrichtigungen } from '../benachrichtigungen/benachrichtigungen';
import { OHNE_ANMELDE_UMLEITUNG } from './auth-context';
import { authInterceptor } from './auth.interceptor';
import { HaushaltZustand } from '../haushalt/haushalt-zustand';
import { HAUSHALT_URL } from '../haushalt/haushalt.service';
import { AuthService } from './auth.service';
import { Sitzung } from '../sitzung/sitzung';
import { UngespeicherteEingaben } from '../ungespeichert/ungespeicherte-eingaben';

describe('authInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let navigiert: ReturnType<typeof vi.spyOn>;
  const melden = vi.fn();

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: Benachrichtigungen, useValue: { melden } },
      ],
    });
    melden.mockClear();
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    navigiert = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  });

  it('leitet bei 401 zum Login um, mit Hinweis auf die abgelaufene Sitzung', () => {
    http.get('/api/finanzen/buchungen').subscribe({ error: () => undefined });
    backend
      .expectOne('/api/finanzen/buchungen')
      .flush(null, { status: 401, statusText: 'Unauthorized' });

    expect(navigiert).toHaveBeenCalledWith(['/login'], {
      queryParams: { returnUrl: '/', grund: 'sitzung' },
    });
    // Statt eines Toasts steht der Hinweis auf dem Login.
    expect(melden).not.toHaveBeenCalled();
  });

  it('bleibt bei 401 mit ungespeicherten Eingaben auf der Seite: neu anmelden im Dialog', () => {
    TestBed.inject(UngespeicherteEingaben).melden(true);
    vi.spyOn(TestBed.inject(AuthService), 'angemeldet').mockReturnValue(true);

    http.get('/api/finanzen/buchungen').subscribe({ error: () => undefined });
    backend
      .expectOne('/api/finanzen/buchungen')
      .flush(null, { status: 401, statusText: 'Unauthorized' });

    expect(navigiert).not.toHaveBeenCalled();
    expect(TestBed.inject(Sitzung).zustand()).toBe('neu-anmelden');
    expect(TestBed.inject(UngespeicherteEingaben).vorhanden()).toBe(true);
  });

  it('gibt die Restzeit aus den Headern an die Sitzung, auch bei Fehlern', () => {
    const kopf = vi.spyOn(TestBed.inject(Sitzung), 'kopf');
    const headers = { 'Sitzung-Rest': '1800', 'Sitzung-Max-Rest': '36000' };
    http.get('/api/finanzen/buchungen').subscribe();
    backend.expectOne('/api/finanzen/buchungen').flush([], { headers });
    http.get('/api/vertraege').subscribe({ error: () => undefined });
    backend
      .expectOne('/api/vertraege')
      .flush(null, { status: 500, statusText: 'Server Error', headers });

    expect(kopf).toHaveBeenCalledTimes(2);
    expect(kopf.mock.calls.map(([h]) => h.get('Sitzung-Rest'))).toEqual(['1800', '1800']);
  });

  it('erhält die returnUrl, wenn ein weiteres 401 auf dem Login ankommt', () => {
    const zuruecksetzen = vi.spyOn(TestBed.inject(AuthService), 'zuruecksetzen');
    vi.spyOn(TestBed.inject(Router), 'url', 'get').mockReturnValue('/login?returnUrl=%2Fvertraege');

    http.get('/api/finanzen/buchungen').subscribe({ error: () => undefined });
    backend
      .expectOne('/api/finanzen/buchungen')
      .flush(null, { status: 401, statusText: 'Unauthorized' });

    expect(navigiert).not.toHaveBeenCalled();
    expect(melden).not.toHaveBeenCalled();
    expect(zuruecksetzen).toHaveBeenCalled();
  });

  it('lässt 401 bei Aufrufen mit erwarteter 401 durch', () => {
    const context = new HttpContext().set(OHNE_ANMELDE_UMLEITUNG, true);
    http.post('/api/anmeldung', {}, { context }).subscribe({ error: () => undefined });
    backend.expectOne('/api/anmeldung').flush(null, { status: 401, statusText: 'Unauthorized' });

    expect(navigiert).not.toHaveBeenCalled();
  });

  it('leitet bei anderen Fehlern nicht um', () => {
    http.get('/api/finanzen/buchungen').subscribe({ error: () => undefined });
    backend
      .expectOne('/api/finanzen/buchungen')
      .flush(null, { status: 403, statusText: 'Forbidden' });

    expect(navigiert).not.toHaveBeenCalled();
  });

  describe('bei 403', () => {
    const verboten = (code: string) => ({
      body: { status: 403, code },
      optionen: { status: 403, statusText: 'Forbidden' },
    });
    let zurStartseite: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
      zurStartseite = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    });

    it('lädt bei KEIN_ZUGRIFF die Komponenten neu und geht zur Startseite', () => {
      let fehler: unknown;
      http.get('/api/vertraege').subscribe({ error: (e: unknown) => (fehler = e) });
      const { body, optionen } = verboten('KEIN_ZUGRIFF');
      backend.expectOne('/api/vertraege').flush(body, optionen);

      expect(fehler).toBeDefined();
      expect(zurStartseite).not.toHaveBeenCalled();
      backend
        .expectOne(HAUSHALT_URL)
        .flush({ waehrung: 'EUR', komponenten: ['PORTFOLIO'], version: 0 });

      expect(TestBed.inject(HaushaltZustand).komponenten()).toEqual(['PORTFOLIO']);
      expect(zurStartseite).toHaveBeenCalledWith('/start');
    });

    it('lädt bei mehreren gleichzeitigen KEIN_ZUGRIFF nur einmal und navigiert einmal', () => {
      const { body, optionen } = verboten('KEIN_ZUGRIFF');
      http.get('/api/vertraege').subscribe({ error: () => undefined });
      http.get('/api/vertraege/uebersicht').subscribe({ error: () => undefined });
      backend.expectOne('/api/vertraege').flush(body, optionen);
      backend.expectOne('/api/vertraege/uebersicht').flush(body, optionen);

      backend
        .expectOne(HAUSHALT_URL)
        .flush({ waehrung: 'EUR', komponenten: ['PORTFOLIO'], version: 0 });
      expect(zurStartseite).toHaveBeenCalledOnce();

      // Ein späteres 403 lädt wieder.
      http.get('/api/vertraege').subscribe({ error: () => undefined });
      backend.expectOne('/api/vertraege').flush(body, optionen);
      backend
        .expectOne(HAUSHALT_URL)
        .flush({ waehrung: 'EUR', komponenten: ['PORTFOLIO'], version: 0 });
      expect(zurStartseite).toHaveBeenCalledTimes(2);
    });

    it('lässt CSRF_TOKEN_UNGUELTIG unberührt', () => {
      http.post('/api/vertraege', {}).subscribe({ error: () => undefined });
      const { body, optionen } = verboten('CSRF_TOKEN_UNGUELTIG');
      backend.expectOne('/api/vertraege').flush(body, optionen);

      backend.expectNone(HAUSHALT_URL);
      expect(zurStartseite).not.toHaveBeenCalled();
    });

    it('lädt nicht in einer Schleife, wenn der Komponentenabruf selbst 403 liefert', () => {
      TestBed.inject(HaushaltZustand).laden().subscribe();
      const { body, optionen } = verboten('KEIN_ZUGRIFF');
      backend.expectOne(HAUSHALT_URL).flush(body, optionen);

      backend.expectNone(HAUSHALT_URL);
    });
  });
});
