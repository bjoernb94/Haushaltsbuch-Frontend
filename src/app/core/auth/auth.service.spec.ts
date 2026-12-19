import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { OHNE_ANMELDE_UMLEITUNG } from './auth-context';
import { ProfilAntwort } from '../api/api';
import { HaushaltZustand } from '../haushalt/haushalt-zustand';
import { HAUSHALT_URL } from '../haushalt/haushalt.service';
import { FORMAT_SPEICHER, FormatZustand } from '../sprache/format-zustand';
import { SPRACHE_SPEICHER, SpracheZustand } from '../sprache/sprache-zustand';
import { AuthService } from './auth.service';

const MAX: ProfilAntwort = {
  vorname: 'Max',
  name: 'Muster',
  email: 'max@beispiel.de',
  sprache: 'de',
  format: 'de-DE',
  version: 0,
};

describe('AuthService', () => {
  let auth: AuthService;
  let haushalt: HaushaltZustand;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    auth = TestBed.inject(AuthService);
    haushalt = TestBed.inject(HaushaltZustand);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
    document.documentElement.lang = 'de';
  });

  it('übernimmt Sprache und Format des Kontos und merkt sie, bevor der Nutzer gilt', async () => {
    const sprache = TestBed.inject(SpracheZustand);
    const format = TestBed.inject(FormatZustand);
    let angemeldet: boolean | undefined;
    auth.sitzungPruefen().subscribe((a) => (angemeldet = a));
    http.expectOne('/api/nutzer/ich').flush({ ...MAX, sprache: 'en', format: 'en-US' });

    // Bis die englischen Texte da sind, gilt der Nutzer noch nicht; die erste Seite zeichnet dann schon englisch.
    expect(auth.nutzer()).toBeNull();
    await vi.waitFor(() => expect(sprache.aktuell()).toBe('en'));
    http.expectOne(HAUSHALT_URL).flush({ waehrung: 'EUR', komponenten: [], version: 0 });

    expect(angemeldet).toBe(true);
    expect(format.aktuell()).toBe('en-US');
    expect(localStorage.getItem(SPRACHE_SPEICHER)).toBe('en');
    expect(localStorage.getItem(FORMAT_SPEICHER)).toBe('en-US');
  });

  it('merkt die Sprache des Kontos auch, wenn sie schon gilt, ohne zu warten', () => {
    auth.sitzungPruefen().subscribe();
    http.expectOne('/api/nutzer/ich').flush(MAX);
    http.expectOne(HAUSHALT_URL).flush({ waehrung: 'EUR', komponenten: [], version: 0 });
    expect(localStorage.getItem(SPRACHE_SPEICHER)).toBe('de');
  });

  it('meldet auch an, wenn die Sprache des Kontos nicht lädt', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const sprache = TestBed.inject(SpracheZustand);
    vi.spyOn(sprache, 'wechseln').mockRejectedValue(new Error('offline'));
    let angemeldet: boolean | undefined;
    auth.sitzungPruefen().subscribe((a) => (angemeldet = a));
    http.expectOne('/api/nutzer/ich').flush({ ...MAX, sprache: 'en' });

    await vi.waitFor(() =>
      http.expectOne(HAUSHALT_URL).flush({ waehrung: 'EUR', komponenten: [], version: 0 }),
    );
    expect(angemeldet).toBe(true);
    expect(sprache.aktuell()).toBe('de');
    expect(console.error).toHaveBeenCalled();
  });

  it('übernimmt ein geändertes Konto samt Version, Sprache und Format', async () => {
    await auth.kontoAktualisieren({ ...MAX, sprache: 'en', format: 'en-US', version: 4 });
    expect(auth.nutzer()?.version).toBe(4);
    expect(TestBed.inject(SpracheZustand).aktuell()).toBe('en');
    expect(TestBed.inject(FormatZustand).aktuell()).toBe('en-US');
    expect(localStorage.getItem(SPRACHE_SPEICHER)).toBe('en');
  });

  it('lädt das Konto neu, ohne den Haushalt', async () => {
    let fertig = false;
    auth.kontoNeuLaden().subscribe(() => (fertig = true));
    const anfrage = http.expectOne('/api/nutzer/ich');
    // Mit Umleitung zum Login: Die Seite ist angemeldet, 401 heißt Ablauf der Sitzung.
    expect(anfrage.request.context.get(OHNE_ANMELDE_UMLEITUNG)).toBe(false);
    anfrage.flush({ ...MAX, format: 'en-GB', version: 7 });
    await vi.waitFor(() => expect(fertig).toBe(true));
    expect(auth.nutzer()?.version).toBe(7);
    expect(TestBed.inject(FormatZustand).aktuell()).toBe('en-GB');
    http.expectNone(HAUSHALT_URL);
  });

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
    expect(haushalt.komponenten()).toEqual(['PORTFOLIO']);
    expect(haushalt.komponentenFehler()).toBe(false);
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
      sprache: 'de' as const,
      format: 'de-DE' as const,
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
        sprache: 'de',
        format: 'de-DE',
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
    expect(haushalt.komponenten()).toEqual(['PORTFOLIO']);

    auth.abmelden().subscribe();
    http.expectOne({ method: 'POST', url: '/api/abmeldung' }).flush(null, {
      status: 204,
      statusText: 'No Content',
    });

    expect(auth.angemeldet()).toBe(false);
    expect(haushalt.komponenten()).toEqual([]);
    expect(haushalt.komponentenFehler()).toBe(false);
  });

  it('teilt eine laufende Abfrage, statt eine zweite zu starten', () => {
    const ergebnisse: boolean[] = [];
    auth.sitzungPruefen().subscribe((a) => ergebnisse.push(a));
    auth.sitzungPruefen().subscribe((a) => ergebnisse.push(a));
    http.expectOne('/api/nutzer/ich').flush(MAX);
    http.expectOne(HAUSHALT_URL).flush({ waehrung: 'EUR', komponenten: ['PORTFOLIO'], version: 0 });

    expect(ergebnisse).toEqual([true, true]);
  });

  it('bleibt angemeldet, wenn die Komponenten nicht laden', () => {
    let angemeldet: boolean | undefined;
    auth.sitzungPruefen().subscribe((a) => (angemeldet = a));
    http.expectOne('/api/nutzer/ich').flush(MAX);
    http.expectOne(HAUSHALT_URL).flush(null, { status: 500, statusText: 'Server Error' });

    expect(angemeldet).toBe(true);
    expect(haushalt.komponentenFehler()).toBe(true);
  });

  it('vergisst die Komponenten, wenn die Session endet', () => {
    auth.sitzungPruefen().subscribe();
    http.expectOne('/api/nutzer/ich').flush(MAX);
    http.expectOne(HAUSHALT_URL).flush({ waehrung: 'EUR', komponenten: ['PORTFOLIO'], version: 0 });

    auth.zuruecksetzen();

    expect(haushalt.komponenten()).toEqual([]);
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
    expect(haushalt.ohneHaushalt()).toBe(true);
    expect(haushalt.komponentenFehler()).toBe(false);
  });

  it('vergisst „ohne Haushalt“, wenn die Session endet', () => {
    auth.sitzungPruefen().subscribe();
    http.expectOne('/api/nutzer/ich').flush(MAX);
    http
      .expectOne(HAUSHALT_URL)
      .flush({ code: 'KEIN_HAUSHALT' }, { status: 404, statusText: 'Not Found' });

    auth.zuruecksetzen();

    expect(haushalt.ohneHaushalt()).toBe(false);
  });
});
