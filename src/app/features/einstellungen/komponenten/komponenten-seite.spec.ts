import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { HaushaltZustand } from '../../../core/haushalt/haushalt-zustand';
import { Benachrichtigungen } from '../../../core/benachrichtigungen/benachrichtigungen';
import { Seitenaktionen } from '../../../shared/seitenaktionen/seitenaktionen';
import { KomponentenSeite } from './komponenten-seite';

const HAUSHALT_URL = '/api/haushalt';
const KOMPONENTEN_URL = '/api/haushalt/komponenten';
const haushalt = (komponenten: string[], version: number) => ({
  waehrung: 'EUR',
  komponenten,
  version,
});

const problem = (status: number, code: string) => ({
  body: { type: 'about:blank', status, code },
  optionen: { status, statusText: 'Fehler' },
});

describe('KomponentenSeite', () => {
  let http: HttpTestingController;
  const komponentenUebernehmen = vi.fn();
  const melden = vi.fn();

  async function seite() {
    komponentenUebernehmen.mockClear();
    melden.mockClear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'einstellungen', children: [] },
          { path: 'einstellungen/komponenten', component: KomponentenSeite },
        ]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: HaushaltZustand, useValue: { uebernehmen: komponentenUebernehmen } },
        { provide: Benachrichtigungen, useValue: { melden } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    const harness = await RouterTestingHarness.create();
    await TestBed.inject(Router).navigateByUrl('/einstellungen/komponenten');
    // Nicht whenStable: Das wartete auf die offene Anfrage, die der Test erst beantwortet.
    harness.detectChanges();
    const element = harness.routeNativeElement!;
    return {
      element,
      stabil: () => harness.fixture.whenStable(),
      /** Neues Laden der Resource beginnt im nächsten Durchlauf, nicht schon beim Klick; whenStable wartete auf die Antwort. */
      anstossen: () => harness.detectChanges(),
      schalter: () => [...element.querySelectorAll<HTMLInputElement>('input[role="switch"]')],
      an: () =>
        [...element.querySelectorAll<HTMLInputElement>('input[role="switch"]')].map(
          (e) => e.checked,
        ),
      gesperrt: () =>
        [...element.querySelectorAll<HTMLInputElement>('input[role="switch"]')].map(
          (e) => e.getAttribute('aria-disabled') === 'true',
        ),
      knopf: (text: string) =>
        [...element.querySelectorAll<HTMLButtonElement>('button')].find(
          (b) => b.textContent?.trim() === text,
        )!,
      meldung: () => element.querySelector('app-hinweis-box [role]'),
      zaehler: () => element.querySelector('h2')?.textContent?.trim(),
    };
  }

  type Seite = Awaited<ReturnType<typeof seite>>;

  async function geladen(komponenten = ['VERTRAGSUEBERSICHT', 'PORTFOLIO'], version = 3) {
    const s = await seite();
    http.expectOne(HAUSHALT_URL).flush(haushalt(komponenten, version));
    await s.stabil();
    // Schon der gelesene Stand geht an Hauptmenü und Startseite.
    expect(komponentenUebernehmen).toHaveBeenCalledExactlyOnceWith(komponenten);
    komponentenUebernehmen.mockClear();
    return s;
  }

  async function umschalten(s: Seite, index: number) {
    s.schalter()[index].click();
    await s.stabil();
  }

  afterEach(() => http.verify());

  it('lädt die Auswahl und zeigt je Komponente einen Schalter mit Zähler, ohne Speichern-Knopf', async () => {
    const s = await seite();
    expect(s.element.querySelector('[role="status"].laedt')?.textContent).toBe('Wird geladen …');
    http.expectOne(HAUSHALT_URL).flush(haushalt(['VERTRAGSUEBERSICHT', 'PORTFOLIO'], 3));
    await s.stabil();

    expect(s.element.querySelector('h1')?.textContent).toBe('Komponenten');
    expect(s.element.querySelector('.titel p')?.textContent).toContain(
      'Jede Änderung gilt sofort.',
    );
    expect(s.zaehler()).toBe('2 von 4 aktiv');
    expect(s.element.querySelector('section')?.getAttribute('aria-labelledby')).toBe(
      s.element.querySelector('h2')?.id,
    );
    expect(s.an()).toEqual([false, true, false, true]);
    expect(s.gesperrt()).toEqual([false, false, false, false]);
    expect(
      [...s.element.querySelectorAll('label .schalterzeile-titel')].map((t) => t.textContent),
    ).toEqual(['Finanzübersicht', 'Verträge', 'Versorgungsverträge', 'Portfolio']);
    // Der Name ist nur der Titel, der Text beschreibt.
    const erster = s.schalter()[0];
    const titel = s.element.querySelector(`#${erster.getAttribute('aria-labelledby')}`);
    expect(titel?.textContent).toBe('Finanzübersicht');
    expect(
      s.element.querySelector(`#${erster.getAttribute('aria-describedby')}`)?.textContent,
    ).toBe('Einnahmen, Ausgaben und Kontostände');
    expect(s.element.querySelectorAll('button')).toHaveLength(0);
    expect(s.element.textContent).not.toContain('Mindestens eine Komponente');
  });

  it('bietet nach einem Ladefehler einen neuen Versuch an', async () => {
    const s = await seite();
    http.expectOne(HAUSHALT_URL).flush(null, { status: 500, statusText: 'Fehler' });
    await s.stabil();
    expect(s.meldung()?.textContent).toContain('konnten nicht geladen werden');

    s.knopf('Erneut versuchen').click();
    s.anstossen();
    http.expectOne(HAUSHALT_URL).flush(haushalt(['PORTFOLIO'], 1));
    await s.stabil();
    expect(s.schalter()).toHaveLength(4);
  });

  it('speichert beim Einschalten sofort in der Reihenfolge der Liste, meldet Erfolg und gibt die Komponenten weiter', async () => {
    const s = await geladen();
    await umschalten(s, 0);
    expect(s.an()).toEqual([true, true, false, true]);
    expect(s.zaehler()).toBe('3 von 4 aktiv');

    const anfrage = http.expectOne({ url: KOMPONENTEN_URL, method: 'PUT' });
    expect(anfrage.request.body).toEqual({
      komponenten: ['FINANZUEBERSICHT', 'VERTRAGSUEBERSICHT', 'PORTFOLIO'],
      version: 3,
    });
    anfrage.flush(haushalt(anfrage.request.body.komponenten, 4));
    await s.stabil();

    expect(melden).toHaveBeenCalledExactlyOnceWith({
      art: 'erfolg',
      titel: {
        schluessel: 'gemeinsam.meldung.komponente.eingeschaltet',
        parameter: { name: { typ: 'text', schluessel: 'gemeinsam.komponente.FINANZUEBERSICHT' } },
      },
      text: { schluessel: 'gemeinsam.meldung.komponente.eingeschaltetText' },
    });
    expect(komponentenUebernehmen).toHaveBeenCalledExactlyOnceWith([
      'FINANZUEBERSICHT',
      'VERTRAGSUEBERSICHT',
      'PORTFOLIO',
    ]);
    expect(s.gesperrt()).toEqual([false, false, false, false]);

    // Die nächste Änderung geht mit der neuen Version.
    await umschalten(s, 3);
    expect(http.expectOne({ url: KOMPONENTEN_URL, method: 'PUT' }).request.body).toEqual({
      komponenten: ['FINANZUEBERSICHT', 'VERTRAGSUEBERSICHT'],
      version: 4,
    });
  });

  it('meldet beim Ausschalten mit dem Namen der Komponente, dass die Daten bleiben', async () => {
    const s = await geladen(['VERTRAGSUEBERSICHT', 'VERSORGUNGSVERTRAEGE']);
    await umschalten(s, 2);
    const anfrage = http.expectOne({ url: KOMPONENTEN_URL, method: 'PUT' });
    expect(anfrage.request.body.komponenten).toEqual(['VERTRAGSUEBERSICHT']);
    anfrage.flush(haushalt(['VERTRAGSUEBERSICHT'], 4));
    await s.stabil();

    expect(melden).toHaveBeenCalledExactlyOnceWith({
      art: 'erfolg',
      titel: {
        schluessel: 'gemeinsam.meldung.komponente.ausgeschaltet',
        parameter: {
          name: { typ: 'text', schluessel: 'gemeinsam.komponente.VERSORGUNGSVERTRAEGE' },
        },
      },
      text: { schluessel: 'gemeinsam.meldung.komponente.ausgeschaltetText' },
    });
  });

  it('nimmt während des Speicherns keine Eingabe an und dimmt nur den geklickten Schalter', async () => {
    const s = await geladen();
    await umschalten(s, 0);
    const anfrage = http.expectOne({ url: KOMPONENTEN_URL, method: 'PUT' });

    expect(s.gesperrt()).toEqual([true, true, true, true]);
    expect(s.schalter().map((e) => e.classList.contains('gedimmt'))).toEqual([
      true,
      false,
      false,
      false,
    ]);
    // Ein zweiter Klick legt nichts um und schickt nichts.
    await umschalten(s, 3);
    expect(s.schalter()[3].checked).toBe(true);
    http.expectNone({ url: KOMPONENTEN_URL, method: 'PUT' });

    anfrage.flush(haushalt(anfrage.request.body.komponenten, 4));
    await s.stabil();
    expect(s.gesperrt()).toEqual([false, false, false, false]);
    expect(s.schalter().some((e) => e.classList.contains('gedimmt'))).toBe(false);
  });

  it('sperrt die letzte eingeschaltete Komponente und nennt den Grund', async () => {
    const s = await geladen(['VERTRAGSUEBERSICHT']);
    expect(s.gesperrt()).toEqual([false, true, false, false]);
    const letzte = s.schalter()[1];
    expect(letzte.disabled).toBe(false);
    expect(letzte.classList.contains('gedimmt')).toBe(true);
    expect(letzte.closest('label')?.classList.contains('gesperrt')).toBe(true);
    const beschreibung = letzte
      .getAttribute('aria-describedby')!
      .split(' ')
      .map((id) => s.element.querySelector(`#${id}`)?.textContent?.trim());
    expect(beschreibung).toEqual([
      'Laufende Verträge, Laufzeiten und Fristen',
      'Mindestens eine Komponente bleibt eingeschaltet.',
    ]);

    await umschalten(s, 1);
    expect(letzte.checked).toBe(true);
    http.expectNone({ url: KOMPONENTEN_URL, method: 'PUT' });
  });

  it('lädt bei 409 den aktuellen Stand und weist darauf hin, bis zur nächsten Änderung', async () => {
    const s = await geladen();
    await umschalten(s, 0);
    const { body, optionen } = problem(409, 'KONFLIKT');
    http.expectOne({ url: KOMPONENTEN_URL, method: 'PUT' }).flush(body, optionen);
    s.anstossen();
    // Die Liste bleibt stehen, bis der neue Stand da ist.
    expect(s.schalter()).toHaveLength(4);
    http
      .expectOne({ url: HAUSHALT_URL, method: 'GET' })
      .flush(haushalt(['FINANZUEBERSICHT', 'PORTFOLIO'], 5));
    await s.stabil();

    expect(s.meldung()?.getAttribute('role')).toBe('status');
    expect(s.meldung()?.textContent).toContain(
      'Dein Haushalt wurde inzwischen an anderer Stelle geändert',
    );
    expect(s.element.querySelector('app-hinweis-box .box')?.classList.contains('info')).toBe(true);
    expect(s.an()).toEqual([true, false, false, true]);
    expect(komponentenUebernehmen).toHaveBeenCalledExactlyOnceWith([
      'FINANZUEBERSICHT',
      'PORTFOLIO',
    ]);
    expect(melden).not.toHaveBeenCalled();

    await umschalten(s, 1);
    expect(s.meldung()).toBeNull();
    expect(http.expectOne({ url: KOMPONENTEN_URL, method: 'PUT' }).request.body.version).toBe(5);
  });

  it('behält nach 409 den bisherigen Stand, wenn das Neuladen scheitert', async () => {
    const s = await geladen();
    await umschalten(s, 0);
    const { body, optionen } = problem(409, 'KONFLIKT');
    http.expectOne({ url: KOMPONENTEN_URL, method: 'PUT' }).flush(body, optionen);
    s.anstossen();
    http
      .expectOne({ url: HAUSHALT_URL, method: 'GET' })
      .flush(null, { status: 503, statusText: 'Fehler' });
    await s.stabil();

    expect(s.meldung()?.textContent).toContain(
      'Dein Haushalt wurde inzwischen an anderer Stelle geändert',
    );
    expect(s.element.textContent).not.toContain('konnten nicht geladen werden');
    expect(s.an()).toEqual([false, true, false, true]);
    expect(komponentenUebernehmen).not.toHaveBeenCalled();
    expect(melden).not.toHaveBeenCalled();
  });

  it.each([
    [problem(400, 'VALIDIERUNG'), 'gemeinsam.fehler.erneut.unerwartet'],
    [problem(500, 'INTERNER_FEHLER'), 'gemeinsam.fehler.erneut.unerwartet'],
    [
      { body: null, optionen: { status: 0, statusText: 'Netzwerk' } },
      'gemeinsam.fehler.erneut.nichtErreichbar',
    ],
  ])(
    'legt den Schalter bei einem Fehler zurück und meldet ihn als Toast (%#)',
    async ({ body, optionen }, text) => {
      const s = await geladen();
      await umschalten(s, 3);
      expect(s.schalter()[3].checked).toBe(false);
      http.expectOne({ url: KOMPONENTEN_URL, method: 'PUT' }).flush(body, optionen);
      await s.stabil();

      expect(s.an()).toEqual([false, true, false, true]);
      expect(s.zaehler()).toBe('2 von 4 aktiv');
      expect(s.gesperrt()).toEqual([false, false, false, false]);
      expect(melden).toHaveBeenCalledExactlyOnceWith({
        art: 'fehler',
        titel: {
          schluessel: 'gemeinsam.meldung.komponente.ausschaltenFehler',
          parameter: { name: { typ: 'text', schluessel: 'gemeinsam.komponente.PORTFOLIO' } },
        },
        text: { schluessel: text },
      });
      expect(s.meldung()).toBeNull();
      expect(komponentenUebernehmen).not.toHaveBeenCalled();
    },
  );

  it('meldet beim gescheiterten Einschalten „eingeschaltet“', async () => {
    const s = await geladen();
    await umschalten(s, 2);
    const { body, optionen } = problem(500, 'INTERNER_FEHLER');
    http.expectOne({ url: KOMPONENTEN_URL, method: 'PUT' }).flush(body, optionen);
    await s.stabil();
    expect(melden).toHaveBeenCalledWith(
      expect.objectContaining({
        titel: {
          schluessel: 'gemeinsam.meldung.komponente.einschaltenFehler',
          parameter: {
            name: { typ: 'text', schluessel: 'gemeinsam.komponente.VERSORGUNGSVERTRAEGE' },
          },
        },
      }),
    );
  });

  it('meldet den Erfolg auch, wenn man die Seite vor der Antwort verlässt', async () => {
    const s = await geladen();
    await umschalten(s, 0);
    await TestBed.inject(Router).navigateByUrl('/einstellungen');
    await s.stabil();

    const anfrage = http.expectOne({ url: KOMPONENTEN_URL, method: 'PUT' });
    expect(anfrage.cancelled).toBe(false);
    anfrage.flush(haushalt(anfrage.request.body.komponenten, 4));
    expect(melden).toHaveBeenCalledWith(
      expect.objectContaining({
        titel: {
          schluessel: 'gemeinsam.meldung.komponente.eingeschaltet',
          parameter: { name: { typ: 'text', schluessel: 'gemeinsam.komponente.FINANZUEBERSICHT' } },
        },
      }),
    );
    expect(komponentenUebernehmen).toHaveBeenCalledOnce();
  });

  it('meldet Titel und Pfad „Einstellungen“', async () => {
    await geladen();
    const aktionen = TestBed.inject(Seitenaktionen).aktionen();
    expect(aktionen.titel).toBe('Komponenten');
    expect(aktionen.pfad).toMatchObject({ ziel: '/einstellungen', text: 'Einstellungen' });
    expect(aktionen.zurueck?.label).toBe('Zurück zu Einstellungen');
  });
});
