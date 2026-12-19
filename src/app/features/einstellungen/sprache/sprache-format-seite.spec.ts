import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { ProfilAntwort } from '../../../core/api/api';
import { AuthService } from '../../../core/auth/auth.service';
import { Benachrichtigungen } from '../../../core/benachrichtigungen/benachrichtigungen';
import { FormatZustand } from '../../../core/sprache/format-zustand';
import { SpracheZustand } from '../../../core/sprache/sprache-zustand';
import { TEXTE_LADEN, texteLaden } from '../../../core/sprache/texte-laden';
import { Systemstatus, SystemstatusService } from '../../../core/systemstatus/systemstatus.service';
import { Seitenaktionen } from '../../../shared/seitenaktionen/seitenaktionen';
import { SpracheFormatSeite } from './sprache-format-seite';

const MAX: ProfilAntwort = {
  vorname: 'Max',
  name: 'Mustermann',
  email: 'max@beispiel.de',
  sprache: 'de',
  format: 'de-DE',
  version: 3,
};

const KONFLIKT = { status: 409, statusText: 'Conflict', error: { code: 'KONFLIKT' } };

describe('SpracheFormatSeite', () => {
  let systemstatus: BehaviorSubject<Systemstatus>;
  let nutzer: ReturnType<typeof signal<ProfilAntwort | null>>;
  let melden: ReturnType<typeof vi.fn>;
  let kontoNeuLaden: ReturnType<typeof vi.fn>;
  let laden: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    systemstatus = new BehaviorSubject<Systemstatus>({
      backend: true,
      datenbank: true,
      anmeldeserver: true,
    });
    nutzer = signal<ProfilAntwort | null>(MAX);
    melden = vi.fn();
    kontoNeuLaden = vi.fn(() => of(undefined));
    laden = vi.fn(texteLaden);
  });

  afterEach(() => localStorage.clear());

  async function seite() {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'einstellungen', children: [] },
          { path: 'einstellungen/sprache', component: SpracheFormatSeite },
        ]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: TEXTE_LADEN, useValue: laden },
        { provide: Benachrichtigungen, useValue: { melden } },
        { provide: SystemstatusService, useValue: { beobachten: () => systemstatus } },
        {
          provide: AuthService,
          useValue: {
            nutzer,
            // Wie im Dienst: Konto setzen, Format und Sprache übernehmen.
            kontoAktualisieren: async (profil: ProfilAntwort) => {
              nutzer.set(profil);
              TestBed.inject(FormatZustand).uebernehmen(profil.format);
              await TestBed.inject(SpracheZustand).wechseln(profil.sprache);
            },
            kontoNeuLaden,
          },
        },
      ],
    });
    const harness = await RouterTestingHarness.create();
    await TestBed.inject(Router).navigateByUrl('/einstellungen/sprache');
    await harness.fixture.whenStable();
    const element = harness.routeNativeElement!;
    return {
      harness,
      element,
      sprache: element.querySelector<HTMLSelectElement>('#einst-sprache')!,
      format: element.querySelector<HTMLSelectElement>('#einst-format')!,
      http: TestBed.inject(HttpTestingController),
    };
  }

  function waehlen(select: HTMLSelectElement, wert: string) {
    select.value = wert;
    select.dispatchEvent(new Event('change'));
  }

  it('zeigt Sprache und Format des Kontos, Sprachen in ihrer eigenen Sprache, Formate mit Schreibweise', async () => {
    const { element, sprache, format } = await seite();
    expect(element.querySelector('h1')?.textContent).toBe('Sprache und Format');
    expect(sprache.value).toBe('de');
    expect([...sprache.options].map((o) => [o.value, o.lang, o.textContent?.trim()])).toEqual([
      ['de', 'de', 'Deutsch'],
      ['en', 'en', 'English'],
    ]);
    expect(format.value).toBe('de-DE');
    expect([...format.options].map((o) => o.textContent?.trim())).toEqual([
      'Deutschland (17.12.2026 · 1.234,50)',
      'UK (17/12/2026 · 1,234.50)',
      'USA (12/17/2026 · 1,234.50)',
    ]);
    expect(TestBed.inject(Seitenaktionen).aktionen().titel).toBe('Sprache und Format');
  });

  it('Sprache: lädt die Texte, speichert, wechselt; Toast in der neuen Sprache, Fokus bleibt', async () => {
    const { harness, element, sprache, http } = await seite();
    sprache.focus();
    waehlen(sprache, 'en');

    const put = await vi.waitFor(() => http.expectOne('/api/nutzer/ich/sprache'));
    expect(laden).toHaveBeenCalledWith('en');
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual({ sprache: 'en', version: 3 });
    harness.detectChanges();
    expect(sprache.getAttribute('aria-disabled')).toBe('true');

    put.flush({ ...MAX, sprache: 'en', version: 4 });
    await vi.waitFor(() => expect(melden).toHaveBeenCalled());
    await harness.fixture.whenStable();

    expect(melden).toHaveBeenCalledWith({
      art: 'erfolg',
      titel: {
        schluessel: 'einstellungen.spracheFormat.spracheGeaendert',
        parameter: { sprache: 'English' },
      },
    });
    expect(TestBed.inject(SpracheZustand).aktuell()).toBe('en');
    // Dasselbe Element, auf Englisch neu beschriftet; das Format bleibt.
    expect(element.querySelector('#einst-sprache')).toBe(sprache);
    expect(document.activeElement).toBe(sprache);
    expect(sprache.value).toBe('en');
    expect(sprache.hasAttribute('aria-disabled')).toBe(false);
    expect(element.querySelector('h1')?.textContent).toBe('Language and format');
    expect(TestBed.inject(FormatZustand).aktuell()).toBe('de-DE');
    expect(TestBed.inject(Seitenaktionen).aktionen().titel).toBe('Language and format');
  });

  it('Sprache: laden die Texte nicht, speichert sie nicht; Fehler-Toast, Auswahl zurück', async () => {
    laden.mockRejectedValue(new Error('offline'));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { sprache, http } = await seite();
    waehlen(sprache, 'en');

    await vi.waitFor(() => expect(melden).toHaveBeenCalled());
    http.expectNone('/api/nutzer/ich/sprache');
    expect(melden).toHaveBeenCalledWith({
      art: 'fehler',
      titel: { schluessel: 'einstellungen.spracheFormat.spracheFehler' },
      text: { schluessel: 'gemeinsam.verbindungPruefen' },
    });
    expect(sprache.value).toBe('de');
    expect(TestBed.inject(SpracheZustand).aktuell()).toBe('de');
  });

  it('Format: speichert sofort, Toast mit dem Land', async () => {
    const { format, http } = await seite();
    waehlen(format, 'en-US');

    const put = http.expectOne('/api/nutzer/ich/format');
    expect(put.request.body).toEqual({ format: 'en-US', version: 3 });
    put.flush({ ...MAX, format: 'en-US', version: 4 });
    await vi.waitFor(() => expect(melden).toHaveBeenCalled());

    expect(melden).toHaveBeenCalledWith({
      art: 'erfolg',
      titel: {
        schluessel: 'einstellungen.spracheFormat.formatGeaendert',
        parameter: {
          format: { typ: 'text', schluessel: 'einstellungen.spracheFormat.formate.enUS' },
        },
      },
    });
    expect(TestBed.inject(FormatZustand).aktuell()).toBe('en-US');
    expect(TestBed.inject(SpracheZustand).aktuell()).toBe('de');
    expect(format.value).toBe('en-US');
  });

  it('Fehler: Wert bleibt beim alten, Fehler-Toast', async () => {
    const { harness, format, http } = await seite();
    waehlen(format, 'en-GB');
    http
      .expectOne('/api/nutzer/ich/format')
      .flush(null, { status: 503, statusText: 'Service Unavailable' });
    await vi.waitFor(() => expect(melden).toHaveBeenCalled());
    harness.detectChanges();

    expect(melden).toHaveBeenCalledWith({
      art: 'fehler',
      titel: { schluessel: 'einstellungen.spracheFormat.formatFehler' },
      text: { schluessel: 'gemeinsam.fehler.erneut.nichtErreichbar' },
    });
    expect(format.value).toBe('de-DE');
    expect(TestBed.inject(FormatZustand).aktuell()).toBe('de-DE');
  });

  it('409: verwirft die Wahl, lädt das Konto neu, Info-Toast', async () => {
    kontoNeuLaden.mockImplementation(() => {
      nutzer.set({ ...MAX, format: 'en-GB', version: 5 });
      return of(undefined);
    });
    const { format, http } = await seite();
    waehlen(format, 'en-US');
    http.expectOne('/api/nutzer/ich/format').flush(KONFLIKT.error, KONFLIKT);
    await vi.waitFor(() => expect(kontoNeuLaden).toHaveBeenCalled());
    await vi.waitFor(() => expect(format.value).toBe('en-GB'));

    expect(melden).toHaveBeenCalledWith({
      art: 'info',
      titel: { schluessel: 'einstellungen.spracheFormat.konflikt' },
    });
  });

  it('409 und das Neuladen scheitert: Fehler-Toast, Wert bleibt', async () => {
    kontoNeuLaden.mockReturnValue(throwError(() => ({ status: 0 })));
    const { format, http } = await seite();
    waehlen(format, 'en-US');
    http.expectOne('/api/nutzer/ich/format').flush(KONFLIKT.error, KONFLIKT);
    await vi.waitFor(() => expect(melden).toHaveBeenCalledTimes(2));
    expect(melden.mock.calls[1][0]).toMatchObject({ art: 'fehler' });
    expect(format.value).toBe('de-DE');
  });

  it('nimmt keine zweite Wahl an, solange eine speichert', async () => {
    const { harness, sprache, format, http } = await seite();
    waehlen(format, 'en-US');
    harness.detectChanges();
    waehlen(sprache, 'en');
    expect(sprache.value).toBe('de');
    http.expectOne('/api/nutzer/ich/format').flush({ ...MAX, format: 'en-US', version: 4 });
    await vi.waitFor(() => expect(melden).toHaveBeenCalled());
    http.expectNone('/api/nutzer/ich/sprache');
  });

  it('fehlt ein Dienst: beide gesperrt mit Hinweis', async () => {
    systemstatus.next({ backend: true, datenbank: true, anmeldeserver: false });
    const { element, sprache, format, http } = await seite();
    expect(sprache.disabled).toBe(true);
    expect(format.disabled).toBe(true);
    expect(element.querySelector('#einst-gesperrt')?.textContent).toBe(
      'Ändern ist gerade nicht möglich.',
    );
    expect(format.getAttribute('aria-describedby')).toBe('einst-gesperrt');
    waehlen(format, 'en-US');
    http.expectNone('/api/nutzer/ich/format');
    expect(format.value).toBe('de-DE');
  });
});
