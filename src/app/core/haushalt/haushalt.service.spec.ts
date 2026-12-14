import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { HaushaltAntwort } from '../api/api';
import { HaushaltService } from './haushalt.service';

describe('HaushaltService', () => {
  const antwort: HaushaltAntwort = { waehrung: 'EUR', komponenten: ['PORTFOLIO'], version: 2 };
  let service: HaushaltService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(HaushaltService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('liest den ganzen Haushalt', () => {
    let gelesen: unknown;
    service.lesen().subscribe((a) => (gelesen = a));
    http.expectOne({ url: '/api/haushalt', method: 'GET' }).flush(antwort);
    expect(gelesen).toEqual(antwort);
  });

  it('richtet den Haushalt per POST ein und liefert ihn', () => {
    let eingerichtet: unknown;
    service
      .einrichten({ waehrung: 'EUR', komponenten: ['PORTFOLIO'] })
      .subscribe((a) => (eingerichtet = a));
    const req = http.expectOne({ url: '/api/haushalt', method: 'POST' });
    expect(req.request.body).toEqual({ waehrung: 'EUR', komponenten: ['PORTFOLIO'] });
    req.flush(antwort, { status: 201, statusText: 'Created' });
    expect(eingerichtet).toEqual(antwort);
  });

  it('ändert Währung und Komponenten je mit eigenem PUT und liefert den ganzen Haushalt', () => {
    let geaendert: unknown;
    service.waehrungAendern({ waehrung: 'CHF', version: 2 }).subscribe();
    const waehrung = http.expectOne({ url: '/api/haushalt/waehrung', method: 'PUT' });
    expect(waehrung.request.body).toEqual({ waehrung: 'CHF', version: 2 });
    waehrung.flush({ ...antwort, waehrung: 'CHF', version: 3 });

    service
      .komponentenAendern({ komponenten: ['PORTFOLIO', 'VERTRAGSUEBERSICHT'], version: 3 })
      .subscribe((a) => (geaendert = a));
    const komponenten = http.expectOne({ url: '/api/haushalt/komponenten', method: 'PUT' });
    expect(komponenten.request.body).toEqual({
      komponenten: ['PORTFOLIO', 'VERTRAGSUEBERSICHT'],
      version: 3,
    });
    const neu = { ...antwort, komponenten: ['PORTFOLIO', 'VERTRAGSUEBERSICHT'], version: 4 };
    komponenten.flush(neu);
    expect(geaendert).toEqual(neu);
  });
});
