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
});
