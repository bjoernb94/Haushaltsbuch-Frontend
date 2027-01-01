import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { KategorieAenderung, KategorieAnfrage } from '../api/api';
import { KategorieService } from './kategorie.service';

describe('KategorieService', () => {
  let service: KategorieService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(KategorieService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('liest den Katalog', () => {
    let gelesen: unknown;
    service.abrufen().subscribe((a) => (gelesen = a));
    http.expectOne({ url: '/api/kategorien', method: 'GET' }).flush([]);
    expect(gelesen).toEqual([]);
  });

  it('legt per POST an und ändert per PUT', () => {
    const anfrage: KategorieAnfrage = {
      name: 'Haustiere',
      art: 'AUSGABE',
      fuerBuchungen: true,
      fuerVertraege: false,
      farbe: 'GELB',
    };
    service.anlegen(anfrage).subscribe();
    expect(http.expectOne({ url: '/api/kategorien', method: 'POST' }).request.body).toEqual(
      anfrage,
    );

    const aenderung: KategorieAenderung = {
      ...anfrage,
      version: 3,
      schluessel: null,
      ausgeblendet: true,
    };
    service.aendern('k1', aenderung).subscribe();
    expect(http.expectOne({ url: '/api/kategorien/k1', method: 'PUT' }).request.body).toEqual(
      aenderung,
    );
  });

  it('löscht mit Version und, wenn angegeben, Ersatz', () => {
    service.loeschen('k1', 2, null).subscribe();
    http.expectOne({ url: '/api/kategorien/k1?version=2', method: 'DELETE' }).flush(null);

    service.loeschen('k1', 2, 'k2').subscribe();
    http
      .expectOne({ url: '/api/kategorien/k1?version=2&ersatzId=k2', method: 'DELETE' })
      .flush(null);
  });
});
