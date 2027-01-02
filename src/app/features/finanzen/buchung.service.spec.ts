import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { BuchungService } from './buchung.service';

const URL = '/api/finanzen/bankkonten/haushalt/buchungen';

describe('BuchungService', () => {
  let service: BuchungService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(BuchungService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('listet ohne leere Filter auf', () => {
    service.auflisten('haushalt', { monat: '2026-10', suche: '' }).subscribe();
    http.expectOne({ method: 'GET', url: `${URL}?monat=2026-10` }).flush({});
  });

  it('erfasst eine Buchung', () => {
    const anfrage = {
      richtung: 'AUSGABE',
      betrag: '42',
      datum: '2026-12-18',
      name: 'Konzertkarten',
      verwendungszweck: null,
      kontostandDavor: '1250',
      kategorieId: 'k1',
    } as const;
    service.erfassen('haushalt', anfrage).subscribe();
    const req = http.expectOne({ method: 'POST', url: URL });
    expect(req.request.body).toEqual(anfrage);
    req.flush({});
  });

  it('ändert eine Buchung mit ihrer Version', () => {
    const aenderung = {
      version: 2,
      richtung: 'EINNAHME',
      betrag: '5',
      datum: '2026-12-18',
      name: null,
      verwendungszweck: null,
      kategorieId: null,
    } as const;
    service.aendern('haushalt', 'b-1', aenderung).subscribe();
    const req = http.expectOne({ method: 'PUT', url: `${URL}/b-1` });
    expect(req.request.body).toEqual(aenderung);
    req.flush({});
  });

  it('holt die Löschvorschau und löscht mit der Version', () => {
    service.loeschvorschau('haushalt', 'b-1').subscribe();
    http.expectOne({ method: 'GET', url: `${URL}/b-1/loeschvorschau` }).flush({});
    service.loeschen('haushalt', 'b-1', 3).subscribe();
    http.expectOne({ method: 'DELETE', url: `${URL}/b-1?version=3` }).flush(null);
  });
});
