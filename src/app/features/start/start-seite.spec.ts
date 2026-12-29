import {
  HttpInterceptorFn,
  HttpResponse,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { FinanzuebersichtAntwort, Komponente, VertragsuebersichtAntwort } from '../../core/api/api';
import { AuthService } from '../../core/auth/auth.service';
import { HaushaltZustand } from '../../core/haushalt/haushalt-zustand';
import { HaushaltService } from '../../core/haushalt/haushalt.service';
import { Seitenaktionen } from '../../shared/seitenaktionen/seitenaktionen';
import { KACHELN } from './kacheln';
import { StartSeite } from './start-seite';

const EUR0 = { wert: '0', waehrung: 'EUR' } as const;
const UEBERSICHT: VertragsuebersichtAntwort = {
  laufendeVertraege: 0,
  kostenProMonat: EUR0,
  kostenImJahr: EUR0,
  kostenImJahrMitPrognose: false,
  einmalkostenImJahr: EUR0,
  umgerechnet: false,
  unvollstaendig: false,
  kursVom: null,
  hatAnteile: false,
  hatNichtBegonnene: false,
  jahr: 2026,
  naechsteKuendigungsfristen: [],
};
/** Ohne Konten, wie das Backend: Die Finanzkachel zeigt dann ihren Leerzustand. */
const FINANZEN: FinanzuebersichtAntwort = {
  gesamtsaldo: null,
  girokonten: null,
  erspartes: null,
  veraenderung: null,
  veraenderungMonat: null,
  ausgelasseneKonten: [],
  aeltesterStand: null,
  kontenOhneBuchungen: false,
  umgerechnet: false,
  unvollstaendig: false,
  kursVom: null,
  startseite: [],
};

describe('StartSeite', () => {
  const komponenten = signal<Komponente[]>([]);
  const komponentenFehler = signal(false);
  const haushalt = vi.fn();

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 15));
    komponenten.set([]);
    komponentenFehler.set(false);
    uebersichtAbfragen = 0;
    haushalt.mockReset();
    haushalt.mockReturnValue(of({ waehrung: 'EUR', version: 0 }));
    await TestBed.configureTestingModule({
      imports: [StartSeite],
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([uebersichtBeantworten])),
        { provide: HaushaltService, useValue: { lesen: haushalt } },
        {
          provide: AuthService,
          useValue: {
            nutzer: signal({ vorname: 'Max', name: 'Muster', email: 'max@beispiel.de' }),
          },
        },
        { provide: HaushaltZustand, useValue: { komponenten, komponentenFehler } },
      ],
    }).compileComponents();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  /**
   * Abfragen der Vertragsübersicht; Vertrags- und Finanzkachel laden ihre Übersicht selbst, die Antworten spielen hier
   * keine Rolle. Sie kommen sofort: Eine offene Abfrage hielte als Aufgabe der Resource {@code whenStable()} auf.
   */
  let uebersichtAbfragen = 0;
  const uebersichtBeantworten: HttpInterceptorFn = (anfrage, weiter) => {
    if (anfrage.url === '/api/finanzen/uebersicht') {
      return of(new HttpResponse({ status: 200, body: FINANZEN }));
    }
    if (anfrage.url !== '/api/vertraege/uebersicht') {
      return weiter(anfrage);
    }
    uebersichtAbfragen++;
    return of(new HttpResponse({ status: 200, body: UEBERSICHT }));
  };

  async function seite() {
    const fixture = TestBed.createComponent(StartSeite);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  const titel = (element: HTMLElement) =>
    [...element.querySelectorAll('.raster h2')].map((h2) => h2.textContent);

  it('begrüßt mit Vornamen und aktuellem Monat, Titel „Übersicht“', async () => {
    const element = await seite();
    expect(element.querySelector('h1')?.textContent).toBe('Übersicht');
    expect(TestBed.inject(Seitenaktionen).aktionen().titel).toBe('Übersicht');
    expect(element.querySelector('.kopf h2')?.textContent).toBe('Willkommen, Max!');
    expect(element.querySelector('.kopf p')?.textContent).toBe('Dein Überblick für November 2026.');
  });

  it('zeigt verfügbare Kacheln nur gebucht, noch nicht verfügbare immer', async () => {
    komponenten.set(['PORTFOLIO']);
    expect(titel(await seite())).toEqual(['Versorgungsverträge', 'Portfolio']);
  });

  it('zeigt ohne geladene Komponenten keine Kachel', async () => {
    komponenten.set([]);
    komponentenFehler.set(true);
    expect(titel(await seite())).toEqual([]);
  });

  it('zeigt alle Kacheln in der Reihenfolge des Designs', async () => {
    komponenten.set([
      'PORTFOLIO',
      'VERSORGUNGSVERTRAEGE',
      'VERTRAGSUEBERSICHT',
      'FINANZUEBERSICHT',
    ]);
    expect(titel(await seite())).toEqual([
      'Finanzübersicht',
      'Verträge',
      'Versorgungsverträge',
      'Portfolio',
    ]);
  });

  it('fragt die Vertragsübersicht ohne gebuchte Komponente nicht ab', async () => {
    komponenten.set(['PORTFOLIO']);
    await seite();
    expect(uebersichtAbfragen).toBe(0);
  });

  it('fragt die Vertragsübersicht mit gebuchter Komponente ab', async () => {
    komponenten.set(['VERTRAGSUEBERSICHT']);
    await seite();
    expect(uebersichtAbfragen).toBe(1);
  });

  it('verlinkt die verfügbare Vertragskachel', async () => {
    komponenten.set(['VERTRAGSUEBERSICHT']);
    const element = await seite();
    expect(element.querySelector('a')?.getAttribute('href')).toBe('/vertraege');
    const kachel = element.querySelector('app-vertrag-kachel')!;
    expect(kachel.querySelector('.kopf app-chip')).toBeNull();
    expect(kachel.querySelector('.inhalt')?.hasAttribute('aria-hidden')).toBe(false);
  });

  it('zeigt noch nicht verfügbare Kacheln ohne Link und verbirgt ihren Aufbau', async () => {
    komponenten.set(['PORTFOLIO']);
    const element = await seite();
    expect(element.querySelector('a')).toBeNull();
    expect(element.querySelectorAll('.kopf app-chip').length).toBe(2);
    expect(element.querySelector('.kopf app-chip')?.textContent).toBe('Demnächst verfügbar');
    for (const inhalt of element.querySelectorAll('.inhalt')) {
      expect(inhalt.getAttribute('aria-hidden')).toBe('true');
    }
  });

  it('kennzeichnet nur die Werte der Platzhalter als Beispiel', async () => {
    komponenten.set([
      'FINANZUEBERSICHT',
      'VERSORGUNGSVERTRAEGE',
      'PORTFOLIO',
      'VERTRAGSUEBERSICHT',
    ]);
    const element = await seite();
    expect(element.querySelectorAll('.beispiel').length).toBe(2);
    expect(element.querySelector('app-finanz-kachel .beispiel')).toBeNull();
    expect(element.querySelector('.beispiel')?.textContent).toBe(
      'Beispielwerte, nicht deine Daten',
    );
  });

  describe('Laden einer Kachel', () => {
    const vertrag = KACHELN.find((k) => k.komponente === 'VERTRAGSUEBERSICHT')!;

    beforeEach(() => komponenten.set(['VERTRAGSUEBERSICHT']));

    it('zeigt den Rahmen mit „Wird geladen …“, bis der Code da ist', () => {
      vi.spyOn(vertrag, 'laden').mockReturnValue(new Promise(() => undefined));
      const fixture = TestBed.createComponent(StartSeite);
      fixture.detectChanges();
      const element = fixture.nativeElement as HTMLElement;
      expect(titel(element)).toEqual(['Verträge', 'Versorgungsverträge', 'Portfolio']);
      expect(element.querySelector('app-vertrag-kachel')).toBeNull();
      expect(element.querySelector('.laedt')?.textContent).toBe('Wird geladen …');
    });

    it('zeigt einen Ladefehler mit „Erneut versuchen“ und lädt dann erneut', async () => {
      const laden = vi.spyOn(vertrag, 'laden').mockRejectedValueOnce(new TypeError('Chunk fehlt'));
      const fixture = TestBed.createComponent(StartSeite);
      await fixture.whenStable();
      const element = fixture.nativeElement as HTMLElement;
      expect(element.querySelector('app-hinweis-box')?.textContent).toContain(
        'Die Verträge konnten nicht geladen werden. Es ist ein unerwarteter Fehler aufgetreten.',
      );

      [...element.querySelectorAll('button')]
        .find((knopf) => knopf.textContent?.includes('Erneut versuchen'))!
        .click();
      await fixture.whenStable();
      expect(laden).toHaveBeenCalledTimes(2);
      expect(element.querySelector('app-hinweis-box')).toBeNull();
      expect(element.querySelector('app-vertrag-kachel')).not.toBeNull();
    });
  });

  describe('Beispielbeträge der Platzhalter-Kacheln', () => {
    const betraege = (element: HTMLElement) =>
      [
        ...element.querySelectorAll(
          'app-versorgung-kachel .kennzahl b, app-portfolio-kachel .kennzahl b',
        ),
      ].map((b) => b.textContent?.replace(/\u00a0/g, ' '));

    beforeEach(() => komponenten.set(['FINANZUEBERSICHT', 'VERSORGUNGSVERTRAEGE', 'PORTFOLIO']));

    it('stehen in der Währung des Haushalts, mit deren Nachkommastellen', async () => {
      haushalt.mockReturnValue(of({ waehrung: 'ISK', version: 0 }));
      const element = await seite();
      expect(betraege(element)).toEqual(expect.arrayContaining(['240 ISK', '24.580 ISK']));
      expect(element.textContent?.replace(/\u00a0/g, ' ')).toContain('Stadtwerke · 92 ISK/Monat');
      expect(element.textContent).not.toContain('€');
    });

    it('bleiben ohne Antwort in Euro, ohne Fehler', async () => {
      haushalt.mockReturnValue(throwError(() => new Error('nicht erreichbar')));
      const element = await seite();
      expect(betraege(element)).toEqual(expect.arrayContaining(['240,00 €', '24.580,40 €']));
      expect(element.querySelector('app-hinweis-box')).toBeNull();
    });
  });
});
