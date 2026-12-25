import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { BankkontoService } from './bankkonto.service';

describe('BankkontoService', () => {
  let service: BankkontoService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(BankkontoService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('listet die Konten je Bank auf', () => {
    let antwort: unknown;
    service.auflisten().subscribe((banken) => (antwort = banken));
    http.expectOne({ method: 'GET', url: '/api/finanzen/bankkonten' }).flush([]);
    expect(antwort).toEqual([]);
  });

  it('lädt die Auswahl der Banken', () => {
    let antwort: unknown;
    service.banken().subscribe((banken) => (antwort = banken));
    http.expectOne({ method: 'GET', url: '/api/finanzen/banken' }).flush([]);
    expect(antwort).toEqual([]);
  });

  it('legt ein Konto an', () => {
    const anfrage = {
      bankSchluessel: 'ING',
      bankName: null,
      name: 'Rücklagen',
      kontotyp: 'TAGESGELD',
      waehrung: 'EUR',
      iban: 'DE89 3704 0044 0532 0130 00',
      zinssatz: null,
    } as const;
    service.anlegen(anfrage).subscribe();
    const anfrageHttp = http.expectOne({ method: 'POST', url: '/api/finanzen/bankkonten' });
    expect(anfrageHttp.request.body).toEqual(anfrage);
    anfrageHttp.flush({});
  });

  it('ruft ein Konto ab', () => {
    service.abrufen('haushalt').subscribe();
    http.expectOne({ method: 'GET', url: '/api/finanzen/bankkonten/haushalt' }).flush({});
  });

  it('ändert ein Konto mit seiner Version und dem eingegebenen Kontostand (KB-7)', () => {
    const aenderung = {
      version: 3,
      bankSchluessel: 'ING',
      bankName: null,
      name: 'Haushaltskonto',
      kontotyp: 'GIROKONTO',
      waehrung: 'EUR',
      iban: 'DE41500105170123456789',
      zinssatz: null,
      kontostand: '1250.5',
    } as const;
    service.aendern('haushalt', aenderung).subscribe();
    const anfrage = http.expectOne({ method: 'PUT', url: '/api/finanzen/bankkonten/haushalt' });
    expect(anfrage.request.body).toEqual(aenderung);
    anfrage.flush({});
  });

  it('löscht ein Konto mit seiner Version', () => {
    service.loeschen('haushalt', 3).subscribe();
    http
      .expectOne({ method: 'DELETE', url: '/api/finanzen/bankkonten/haushalt?version=3' })
      .flush(null, { status: 204, statusText: 'No Content' });
  });
});
