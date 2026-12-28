import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { KontoimportService } from './kontoimport.service';

describe('KontoimportService', () => {
  let service: KontoimportService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(KontoimportService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('legt den Import am Konto an und ruft ihn ab', () => {
    service.anlegen('giro').subscribe();
    http.expectOne({ method: 'POST', url: '/api/finanzen/bankkonten/giro/importe' }).flush({});
    service.abrufen('i1').subscribe();
    http.expectOne({ method: 'GET', url: '/api/finanzen/importe/i1' }).flush({});
  });

  it('lädt eine Datei als Teil „datei“ hoch und entfernt sie', () => {
    const datei = new File(['a;b'], 'umsaetze.csv');
    service.hochladen('i1', datei).subscribe();
    const anfrage = http.expectOne({ method: 'POST', url: '/api/finanzen/importe/i1/dateien' });
    const teile = anfrage.request.body as FormData;
    expect((teile.get('datei') as File).name).toBe('umsaetze.csv');
    anfrage.flush({});
    service.entfernen('i1', 'd1').subscribe();
    http.expectOne({ method: 'DELETE', url: '/api/finanzen/importe/i1/dateien/d1' }).flush(null);
  });

  it('lässt lesen und verwirft', () => {
    service.lesen('i1').subscribe();
    http.expectOne({ method: 'POST', url: '/api/finanzen/importe/i1/lesen' }).flush({});
    service.verwerfen('i1').subscribe();
    http.expectOne({ method: 'DELETE', url: '/api/finanzen/importe/i1' }).flush(null);
  });

  it('listet die übernommenen Importe des Kontos und holt die Rückfrage zum Löschen (IL-1, IL-3)', () => {
    service.uebernommene('k1').subscribe();
    http.expectOne({ method: 'GET', url: '/api/finanzen/bankkonten/k1/importe' }).flush([]);
    service.loeschvorschau('i1').subscribe();
    http.expectOne({ method: 'GET', url: '/api/finanzen/importe/i1/loeschvorschau' }).flush({});
  });

  it('ruft die Vorschau ab, speichert Entscheidungen und übernimmt', () => {
    service.vorschau('i1').subscribe();
    http.expectOne({ method: 'GET', url: '/api/finanzen/importe/i1/vorschau' }).flush({});
    service.entscheidungenSpeichern('i1', { kontostandBetrag: '1528.62' }).subscribe();
    const speichern = http.expectOne({
      method: 'PUT',
      url: '/api/finanzen/importe/i1/entscheidungen',
    });
    expect(speichern.request.body).toEqual({ kontostandBetrag: '1528.62' });
    speichern.flush({});
    service.uebernehmen('i1', { buchungsstand: 4 }).subscribe();
    const uebernahme = http.expectOne({
      method: 'POST',
      url: '/api/finanzen/importe/i1/uebernahme',
    });
    expect(uebernahme.request.body).toEqual({ buchungsstand: 4 });
    uebernahme.flush({});
  });
});
