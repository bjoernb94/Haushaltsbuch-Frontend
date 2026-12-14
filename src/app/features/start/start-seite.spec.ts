import { LOCALE_ID, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { Komponente } from '../../core/api/api';
import { AuthService } from '../../core/auth/auth.service';
import { HaushaltZustand } from '../../core/haushalt/haushalt-zustand';
import { HaushaltService } from '../../core/haushalt/haushalt.service';
import { VertragService } from '../vertraege/vertrag.service';
import { Seitenaktionen } from '../../shared/seitenaktionen/seitenaktionen';
import { StartSeite } from './start-seite';

describe('StartSeite', () => {
  const komponenten = signal<Komponente[]>([]);
  const komponentenFehler = signal(false);
  const uebersicht = vi.fn();
  const haushalt = vi.fn();

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 15));
    komponenten.set([]);
    komponentenFehler.set(false);
    uebersicht.mockReset();
    haushalt.mockReset();
    haushalt.mockReturnValue(of({ waehrung: 'EUR', version: 0 }));
    uebersicht.mockReturnValue(
      of({
        laufendeVertraege: 0,
        kostenProMonat: { wert: 0, waehrung: 'EUR' },
        kostenImJahr: { wert: 0, waehrung: 'EUR' },
        kostenImJahrMitPrognose: false,
        einmalkostenImJahr: { wert: 0, waehrung: 'EUR' },
        umgerechnet: false,
        unvollstaendig: false,
        kursVom: null,
        hatAnteile: false,
        jahr: 2026,
        naechsteKuendigungsfristen: [],
      }),
    );
    await TestBed.configureTestingModule({
      imports: [StartSeite],
      providers: [
        provideRouter([]),
        { provide: LOCALE_ID, useValue: 'de-DE' },
        { provide: VertragService, useValue: { uebersicht } },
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

  afterEach(() => vi.useRealTimers());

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

  it('zeigt die Vertragskachel nur gebucht, noch nicht verfügbare Kacheln immer', async () => {
    komponenten.set(['PORTFOLIO']);
    expect(titel(await seite())).toEqual(['Finanzübersicht', 'Versorgungsverträge', 'Portfolio']);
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
      'Vertragsübersicht',
      'Versorgungsverträge',
      'Portfolio',
    ]);
  });

  it('fragt die Vertragsübersicht ohne gebuchte Komponente nicht ab', async () => {
    komponenten.set(['PORTFOLIO']);
    await seite();
    expect(uebersicht).not.toHaveBeenCalled();
  });

  it('fragt die Vertragsübersicht mit gebuchter Komponente ab', async () => {
    komponenten.set(['VERTRAGSUEBERSICHT']);
    await seite();
    expect(uebersicht).toHaveBeenCalledOnce();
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
    expect(element.querySelectorAll('.kopf app-chip').length).toBe(3);
    expect(element.querySelector('.kopf app-chip')?.textContent).toBe('Demnächst verfügbar');
    for (const inhalt of element.querySelectorAll('.inhalt')) {
      expect(inhalt.getAttribute('aria-hidden')).toBe('true');
    }
  });

  it('kennzeichnet die Werte noch nicht verfügbarer Kacheln als Beispiel', async () => {
    komponenten.set([
      'FINANZUEBERSICHT',
      'VERSORGUNGSVERTRAEGE',
      'PORTFOLIO',
      'VERTRAGSUEBERSICHT',
    ]);
    const element = await seite();
    expect(element.querySelectorAll('.beispiel').length).toBe(3);
    expect(element.querySelector('.beispiel')?.textContent).toBe(
      'Beispielwerte, nicht deine Daten',
    );
  });
  describe('Beispielbeträge der Platzhalter-Kacheln', () => {
    const betraege = (element: HTMLElement) =>
      [
        ...element.querySelectorAll(
          'app-finanz-kachel b, app-kachel[komponente="VERSORGUNGSVERTRAEGE"] .kennzahl b, app-kachel[komponente="PORTFOLIO"] .kennzahl b',
        ),
      ].map((b) => b.textContent?.replace(/\u00a0/g, ' '));

    beforeEach(() => komponenten.set(['FINANZUEBERSICHT', 'VERSORGUNGSVERTRAEGE', 'PORTFOLIO']));

    it('stehen in der Währung des Haushalts, mit deren Nachkommastellen', async () => {
      haushalt.mockReturnValue(of({ waehrung: 'ISK', version: 0 }));
      const element = await seite();
      expect(betraege(element)).toEqual(
        expect.arrayContaining([
          '3.850 ISK',
          '+1.236 ISK',
          '+3.450 ISK',
          '−86 ISK',
          '240 ISK',
          '24.580 ISK',
        ]),
      );
      expect(element.textContent?.replace(/\u00a0/g, ' ')).toContain('Stadtwerke · 92 ISK/Monat');
      expect(element.textContent).not.toContain('€');
    });

    it('bleiben ohne Antwort in Euro, ohne Fehler', async () => {
      haushalt.mockReturnValue(throwError(() => new Error('nicht erreichbar')));
      const element = await seite();
      expect(betraege(element)).toEqual(
        expect.arrayContaining([
          '3.850,00 €',
          '+1.235,65 €',
          '−86,40 €',
          '240,00 €',
          '24.580,40 €',
        ]),
      );
      expect(element.querySelector('app-hinweis-box')).toBeNull();
    });
  });
});
