import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { BehaviorSubject } from 'rxjs';
import { Benachrichtigungen } from '../../../core/benachrichtigungen/benachrichtigungen';
import { Systemstatus, SystemstatusService } from '../../../core/systemstatus/systemstatus.service';
import { UngespeicherteEingaben } from '../../../core/ungespeichert/ungespeicherte-eingaben';
import { Seitenaktionen } from '../../../shared/seitenaktionen/seitenaktionen';
import { WaehrungSeite } from './waehrung-seite';

const URL = '/api/haushalt';
const PUT_URL = '/api/haushalt/waehrung';

const problem = (status: number, code: string, felder?: unknown[]) => ({
  body: { type: 'about:blank', status, code, ...(felder ? { felder } : {}) },
  optionen: { status, statusText: 'Fehler' },
});

const ALLE_DA: Systemstatus = { backend: true, datenbank: true, anmeldeserver: true };

describe('WaehrungSeite', () => {
  let http: HttpTestingController;
  const melden = vi.fn();
  let systemstatus: BehaviorSubject<Systemstatus>;

  async function seite() {
    melden.mockClear();
    systemstatus = new BehaviorSubject(ALLE_DA);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'einstellungen', children: [] },
          { path: 'einstellungen/waehrung', component: WaehrungSeite },
        ]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Benachrichtigungen, useValue: { melden } },
        { provide: SystemstatusService, useValue: { beobachten: () => systemstatus } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    const harness = await RouterTestingHarness.create();
    await TestBed.inject(Router).navigateByUrl('/einstellungen/waehrung');
    // Nicht whenStable: Das wartete auf die offene Anfrage, die der Test erst beantwortet.
    harness.detectChanges();
    const element = harness.routeNativeElement!;
    return {
      element,
      stabil: () => harness.fixture.whenStable(),
      /** Neues Laden der Resource beginnt im nächsten Durchlauf, nicht schon beim Klick; whenStable wartete auf die Antwort. */
      anstossen: () => harness.detectChanges(),
      auswahl: () => element.querySelector<HTMLSelectElement>('select'),
      knopf: () => element.querySelector<HTMLButtonElement>('button[type="submit"]')!,
      meldung: () => element.querySelector('app-hinweis-box [role]'),
      ungespeichert: () => TestBed.inject(UngespeicherteEingaben).vorhanden(),
    };
  }

  type Seite = Awaited<ReturnType<typeof seite>>;

  async function geladen(waehrung = 'EUR', version = 3) {
    const s = await seite();
    http.expectOne(URL).flush({ waehrung, komponenten: ['VERTRAGSUEBERSICHT'], version });
    await s.stabil();
    return s;
  }

  async function waehlen(s: Seite, wert: string) {
    const auswahl = s.auswahl()!;
    auswahl.value = wert;
    auswahl.dispatchEvent(new Event('change'));
    await s.stabil();
  }

  async function speichern(s: Seite) {
    s.knopf().click();
    await s.stabil();
  }

  afterEach(() => http.verify());

  it('lädt die Währung und zeigt sie ausgewählt; „Speichern“ ohne Änderung gesperrt', async () => {
    const s = await seite();
    expect(s.element.querySelector('[role="status"].laedt')?.textContent).toBe('Wird geladen …');
    expect(s.auswahl()).toBeNull();
    http.expectOne(URL).flush({ waehrung: 'CHF', komponenten: ['VERTRAGSUEBERSICHT'], version: 3 });
    await s.stabil();

    expect(s.element.querySelector('h1')?.textContent).toBe('Währung');
    expect(s.element.querySelector('.titel p')?.textContent).toContain(
      'Bestehende Einträge behalten ihre Währung.',
    );
    expect(s.element.querySelector('h2')?.textContent).toBe('Währung des Haushalts');
    expect(s.auswahl()?.value).toBe('CHF');
    expect(s.auswahl()?.options).toHaveLength(13);
    expect(s.auswahl()?.selectedOptions[0].textContent).toBe('CHF – Schweizer Franken');
    expect(s.element.querySelector('label[for="waehrung-auswahl"]')?.textContent).toBe('Währung');
    expect(s.knopf().disabled).toBe(true);
    expect(s.element.querySelector('.gesperrt')).toBeNull();
  });

  it('bietet nach einem Ladefehler einen neuen Versuch an', async () => {
    const s = await seite();
    http.expectOne(URL).flush(null, { status: 503, statusText: 'Fehler' });
    await s.stabil();
    expect(s.meldung()?.textContent).toContain(
      'Die Währung konnte nicht geladen werden. Der Server ist gerade nicht erreichbar.',
    );
    expect(s.auswahl()).toBeNull();

    s.element.querySelector<HTMLButtonElement>('app-hinweis-box button')!.click();
    s.anstossen();
    http.expectOne(URL).flush({ waehrung: 'EUR', komponenten: ['VERTRAGSUEBERSICHT'], version: 1 });
    await s.stabil();
    expect(s.auswahl()?.value).toBe('EUR');
  });

  it('speichert erst mit „Speichern“ und meldet den Erfolg als Toast', async () => {
    const s = await geladen();
    await waehlen(s, 'USD');
    http.expectNone({ method: 'PUT' });
    expect(s.knopf().disabled).toBe(false);
    expect(s.ungespeichert()).toBe(true);

    await speichern(s);
    const anfrage = http.expectOne({ url: PUT_URL, method: 'PUT' });
    expect(anfrage.request.body).toEqual({ waehrung: 'USD', version: 3 });
    expect(s.knopf().disabled).toBe(true);
    expect(s.knopf().getAttribute('aria-busy')).toBe('true');
    expect(s.knopf().textContent?.trim()).toBe('Wird gespeichert …');
    anfrage.flush({ waehrung: 'USD', komponenten: ['VERTRAGSUEBERSICHT'], version: 4 });
    await s.stabil();

    expect(melden).toHaveBeenCalledExactlyOnceWith({
      art: 'erfolg',
      titel: { schluessel: 'gemeinsam.meldung.waehrung.geaendert', parameter: { waehrung: 'USD' } },
      text: {
        schluessel: 'gemeinsam.meldung.waehrung.geaendertText',
        parameter: { name: { typ: 'text', schluessel: 'gemeinsam.waehrung.USD' } },
      },
    });
    expect(s.auswahl()?.value).toBe('USD');
    expect(s.knopf().disabled).toBe(true);
    expect(s.ungespeichert()).toBe(false);

    // Die nächste Änderung geht mit der neuen version.
    await waehlen(s, 'GBP');
    await speichern(s);
    expect(http.expectOne(PUT_URL).request.body).toEqual({ waehrung: 'GBP', version: 4 });
  });

  it('zurück zur gespeicherten Währung gilt nicht als ungespeichert', async () => {
    const s = await geladen();
    await waehlen(s, 'USD');
    await waehlen(s, 'EUR');
    expect(s.ungespeichert()).toBe(false);
    expect(s.knopf().disabled).toBe(true);
  });

  it('sperrt „Speichern“ mit Hinweis, solange ein Dienst fehlt', async () => {
    const s = await geladen();
    await waehlen(s, 'USD');
    systemstatus.next({ ...ALLE_DA, datenbank: false });
    await s.stabil();
    expect(s.knopf().disabled).toBe(true);
    expect(s.element.querySelector('.gesperrt')?.textContent).toBe(
      'Ändern ist gerade nicht möglich.',
    );
    expect(s.knopf().getAttribute('aria-describedby')).toBe('waehrung-gesperrt');

    systemstatus.next(ALLE_DA);
    await s.stabil();
    expect(s.knopf().disabled).toBe(false);
    expect(s.element.querySelector('.gesperrt')).toBeNull();
  });

  it('verwirft bei 409 die Auswahl, lädt den aktuellen Stand und meldet es als Info-Toast', async () => {
    const s = await geladen();
    await waehlen(s, 'USD');
    await speichern(s);
    const { body, optionen } = problem(409, 'KONFLIKT');
    http.expectOne(PUT_URL).flush(body, optionen);
    s.anstossen();
    expect(melden).toHaveBeenCalledExactlyOnceWith({
      art: 'info',
      titel: { schluessel: 'gemeinsam.meldung.haushalt.konflikt' },
    });
    expect(s.element.querySelector('[role="status"].laedt')?.textContent).toBe('Wird geladen …');

    http
      .expectOne({ url: URL, method: 'GET' })
      .flush({ waehrung: 'SEK', komponenten: ['VERTRAGSUEBERSICHT'], version: 5 });
    await s.stabil();
    expect(s.auswahl()?.value).toBe('SEK');
    expect(s.knopf().disabled).toBe(true);
    expect(s.ungespeichert()).toBe(false);

    await waehlen(s, 'NOK');
    await speichern(s);
    expect(http.expectOne(PUT_URL).request.body).toEqual({ waehrung: 'NOK', version: 5 });
  });

  it('ohne Auswahl: Fehler am Feld und Fokus dorthin, nichts gesendet', async () => {
    const s = await geladen();
    await waehlen(s, '');
    await speichern(s);

    expect(s.element.querySelector('#waehrung-fehler')?.textContent?.trim()).toBe(
      'Bitte wähle eine Währung aus.',
    );
    expect(document.activeElement).toBe(s.auswahl());
    http.expectNone(PUT_URL);
  });

  it('sendet ohne Änderung auch nicht per Enter', async () => {
    const s = await geladen();
    s.element.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await s.stabil();
    http.expectNone(PUT_URL);
  });

  it('ein Fehler des Backends an einem anderen Feld kommt als Toast', async () => {
    const s = await geladen();
    await waehlen(s, 'USD');
    await speichern(s);
    const { body, optionen } = problem(400, 'VALIDIERUNG', [
      { feld: 'version', code: 'NotNull', parameter: {} },
    ]);
    http.expectOne(PUT_URL).flush(body, optionen);
    await s.stabil();

    expect(melden).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        art: 'fehler',
        titel: { schluessel: 'gemeinsam.meldung.waehrung.fehler' },
      }),
    );
    expect(s.element.querySelector('#waehrung-fehler')).toBeNull();
  });

  it('zeigt einen Feldfehler des Backends am Feld, mit Fehlerbox', async () => {
    const s = await geladen();
    await waehlen(s, 'USD');
    await speichern(s);
    const { body, optionen } = problem(400, 'VALIDIERUNG', [
      { feld: 'waehrung', code: 'ErlaubteWaehrung', parameter: { waehrungen: ['EUR'] } },
    ]);
    http.expectOne(PUT_URL).flush(body, optionen);
    await s.stabil();

    expect(melden).not.toHaveBeenCalled();
    expect(s.meldung()?.textContent).toContain('Bitte prüfe die markierten Felder.');
    expect(s.auswahl()?.getAttribute('aria-invalid')).toBe('true');
    expect(s.element.querySelector('#waehrung-fehler')?.textContent).toBeTruthy();
    expect(s.auswahl()?.value).toBe('USD');

    await waehlen(s, 'GBP');
    expect(s.element.querySelector('#waehrung-fehler')).toBeNull();
  });

  it.each([
    [problem(500, 'INTERNER_FEHLER'), 'gemeinsam.fehler.erneut.unerwartet'],
    [
      { body: null, optionen: { status: 0, statusText: 'Netzwerk' } },
      'gemeinsam.fehler.erneut.nichtErreichbar',
    ],
  ])(
    'meldet andere Fehler als Toast, die Auswahl bleibt (%#)',
    async ({ body, optionen }, text) => {
      const s = await geladen();
      await waehlen(s, 'USD');
      await speichern(s);
      http.expectOne(PUT_URL).flush(body, optionen);
      await s.stabil();

      expect(melden).toHaveBeenCalledExactlyOnceWith({
        art: 'fehler',
        titel: { schluessel: 'gemeinsam.meldung.waehrung.fehler' },
        text: { schluessel: text },
      });
      expect(s.auswahl()?.value).toBe('USD');
      expect(s.knopf().disabled).toBe(false);
      expect(s.ungespeichert()).toBe(true);
      expect(s.meldung()).toBeNull();
    },
  );

  it('meldet Titel und Pfad „Einstellungen“', async () => {
    await geladen();
    const aktionen = TestBed.inject(Seitenaktionen).aktionen();
    expect(aktionen.titel).toBe('Währung');
    expect(aktionen.pfad).toMatchObject({ ziel: '/einstellungen', text: 'Einstellungen' });
    expect(aktionen.zurueck?.label).toBe('Zurück zu Einstellungen');
  });
});
