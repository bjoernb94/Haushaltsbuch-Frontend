import { Location } from '@angular/common';
import { signal, Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { HaushaltZustand } from '../../core/haushalt/haushalt-zustand';
import { Instanzangaben, Instanzstand, InstanzService } from '../../core/instanz/instanz.service';
import { SpracheZustand } from '../../core/sprache/sprache-zustand';
import { SystemstatusService } from '../../core/systemstatus/systemstatus.service';
import { Stand, VersionService } from '../../core/version/version.service';
import { zeitpunktText } from '../../shared/format/zeitpunkt';
import { DatenschutzSeite } from './datenschutz-seite';
import { ImpressumSeite } from './impressum-seite';

const ANGABEN: Instanzangaben = {
  betreiber: {
    name: 'Max Muster',
    anschrift: ['Musterweg 1', '12345 Musterstadt'],
    email: 'betrieb@beispiel.de',
  },
  logAufbewahrungTage: 14,
  stand: '2026-11-08',
  texte: {
    de: { rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO', speicherort: 'Server in Deutschland' },
    en: { rechtsgrundlage: 'Art. 6(1)(b) GDPR', speicherort: 'Server in Germany' },
  },
};

describe('Impressum und Datenschutz', () => {
  const angemeldet = signal(false);
  const stand = signal<Instanzstand>({ zustand: 'da', angaben: ANGABEN, quellcode: {} });
  const backend = signal<Stand | undefined>(undefined);
  const instanzLaden = vi.fn();
  const sitzungPruefen = vi.fn(() => of(false));

  beforeEach(async () => {
    angemeldet.set(false);
    stand.set({ zustand: 'da', angaben: ANGABEN, quellcode: {} });
    backend.set(undefined);
    vi.clearAllMocks();
    await TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            angemeldet,
            sitzungBekannt: signal(true),
            sitzungPruefen,
            nutzer: signal(null),
          },
        },
        { provide: HaushaltZustand, useValue: { ohneHaushalt: signal(false) } },
        { provide: InstanzService, useValue: { stand, laden: instanzLaden } },
        {
          provide: SystemstatusService,
          useValue: {
            beobachten: () => of({ backend: true, datenbank: true, anmeldeserver: true }),
          },
        },
        {
          provide: VersionService,
          useValue: {
            frontend: { version: '0.1.0', commit: 'abc1234', buildZeit: '2026-11-08T15:26:00Z' },
            backend,
            stage: signal(undefined),
          },
        },
      ],
    }).compileComponents();
  });

  afterEach(() => localStorage.clear());

  async function seite<T>(typ: Type<T>) {
    const fixture = TestBed.createComponent(typ);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  const zurueck = (element: HTMLElement) => element.querySelector<HTMLAnchorElement>('a.zurueck')!;

  describe('Rahmen', () => {
    it('prüft die Session und lädt die Angaben', async () => {
      await seite(ImpressumSeite);
      expect(sitzungPruefen).toHaveBeenCalledOnce();
      expect(instanzLaden).toHaveBeenCalledOnce();
    });

    it('führt ohne Herkunft zum Login, mit Session zur Startseite', async () => {
      const element = await seite(ImpressumSeite);
      expect(zurueck(element).getAttribute('href')).toBe('/login');
      expect(zurueck(element).getAttribute('aria-label')).toBe('Zurück zu Anmeldung');
    });

    it('führt mit Session ohne Herkunft zur Startseite', async () => {
      angemeldet.set(true);
      const element = await seite(DatenschutzSeite);
      expect(zurueck(element).getAttribute('href')).toBe('/start');
      expect(zurueck(element).getAttribute('aria-label')).toBe('Zurück zu Startseite');
    });

    it('führt zur Herkunft aus dem Navigations-State, samt Query', async () => {
      vi.spyOn(TestBed.inject(Location), 'getState').mockReturnValue({
        herkunft: '/vertraege/neu?x=1',
      });
      const element = await seite(ImpressumSeite);
      expect(zurueck(element).getAttribute('href')).toBe('/vertraege/neu?x=1');
      expect(zurueck(element).getAttribute('aria-label')).toBe('Zurück zu Neuer Vertrag');
    });

    it('hat denselben Footer wie die Shell: Status, Links und Copyright, ohne Version', async () => {
      const footer = (await seite(ImpressumSeite)).querySelector('app-fusszeile footer')!;
      expect(footer.querySelector('app-systemstatus-leiste')?.textContent).toContain('Datenbank');
      expect(footer.querySelector('nav')?.textContent).toContain('Datenschutz');
      // Die Version steht einmal, im Impressum unter „Über das Projekt“.
      expect(footer.querySelector('app-version-anzeige')).toBeNull();
      expect(footer.textContent).not.toContain('v0.1.0');
      expect(footer.textContent).toContain('© Björn Bochmann');
      expect(TestBed.inject(Router)).toBeTruthy();
    });
  });

  describe('Auf Englisch', () => {
    beforeEach(() => TestBed.inject(SpracheZustand).wechseln('en'));

    const text = (element: HTMLElement) => element.textContent!.replace(/\s+/g, ' ');

    it('zeigt die Datenschutzerklärung mit den englischen Angaben und dem Vorrang der deutschen', async () => {
      const element = await seite(DatenschutzSeite);
      expect(element.querySelector('h1')?.textContent).toBe('Privacy policy');
      expect(text(element)).toContain('If the versions differ, the German version applies.');
      expect(text(element)).toContain('Legal basis: Art. 6(1)(b) GDPR.');
      expect(text(element)).toContain('operator’s server: Server in Germany.');
      expect(text(element)).toContain('after 14 days');
      expect(text(element)).not.toContain('DSGVO');
      expect(zurueck(element).getAttribute('aria-label')).toBe('Back to Sign in');
    });

    it('zeigt das Impressum mit dem Vorrang der deutschen Fassung', async () => {
      const element = await seite(ImpressumSeite);
      expect(element.querySelector('h1')?.textContent).toBe('Legal notice');
      expect(text(element)).toContain('If the versions differ, the German version applies.');
      expect(element.querySelectorAll('dd.technisch')[1].textContent).toBe('unknown');
    });

    it('hat dieselben Abschnitte wie die deutsche Fassung', async () => {
      const gliederung = (element: HTMLElement) =>
        [...element.querySelectorAll('section')].map((s) => [
          s.querySelector('h2')!.textContent!.slice(0, 2),
          s.querySelectorAll('p, li').length,
        ]);
      const englisch = gliederung(await seite(DatenschutzSeite));
      await TestBed.inject(SpracheZustand).wechseln('de');
      const deutsch = await seite(DatenschutzSeite);
      expect(englisch).toHaveLength(8);
      expect(gliederung(deutsch)).toEqual(englisch);
      expect(text(deutsch)).not.toContain('Übersetzung');
    });
  });

  describe('Impressum', () => {
    it('zeigt Betreiber, Anschrift, E-Mail und Stand', async () => {
      const element = await seite(ImpressumSeite);
      expect(element.querySelector('h1')?.textContent).toBe('Impressum');
      expect(element.querySelector('.stand')?.textContent?.trim()).toBe('Stand: 08.11.2026');
      expect(element.textContent).toContain('Max Muster');
      const anschrift = element.querySelector('section p')!;
      expect(anschrift.querySelectorAll('br')).toHaveLength(2);
      expect(anschrift.textContent!.replace(/\s+/g, ' ').trim()).toBe(
        'Max Muster Musterweg 1 12345 Musterstadt',
      );
      expect(element.querySelector('a[href="mailto:betrieb@beispiel.de"]')).not.toBeNull();
    });

    it('fährt die Sprungmarke zum Kontakt an, sobald die Angaben geladen sind', async () => {
      const scrollen = vi.fn();
      Element.prototype.scrollIntoView = scrollen;
      window.matchMedia = vi.fn().mockReturnValue({ matches: true });
      stand.set({ zustand: 'laedt' });
      await TestBed.inject(Router).navigateByUrl('/#kontakt');

      const fixture = TestBed.createComponent(ImpressumSeite);
      await fixture.whenStable();
      expect(scrollen).not.toHaveBeenCalled();

      stand.set({ zustand: 'da', angaben: ANGABEN, quellcode: {} });
      await fixture.whenStable();
      expect(scrollen).toHaveBeenCalledTimes(1);
      expect(scrollen.mock.contexts[0]).toBe(fixture.nativeElement.querySelector('#kontakt'));
      expect(fixture.nativeElement.querySelector('#kontakt h2')?.textContent).toBe('Kontakt');
    });

    it('nennt beide Versionen getrennt, fehlendes als nicht bekannt', async () => {
      const element = await seite(ImpressumSeite);
      const werte = [...element.querySelectorAll('dd.technisch')].map((dd) => dd.textContent);
      // Die Uhrzeit hängt von der Zeitzone ab (lokal Europe/Berlin, in der CI UTC).
      expect(werte[0]).toBe(
        `v0.1.0 · Commit abc1234 · Build ${zeitpunktText('2026-11-08T15:26:00Z', 'de-DE')}`,
      );
      expect(werte[1]).toBe('nicht bekannt');
    });

    it('nennt vom Backend, was es liefert', async () => {
      backend.set({ version: undefined, commit: '48eaea5', buildZeit: undefined });
      const element = await seite(ImpressumSeite);
      expect(element.querySelectorAll('dd.technisch')[1].textContent).toBe(
        'Version nicht bekannt · Commit 48eaea5',
      );
    });

    const links = (element: HTMLElement) =>
      [...element.querySelectorAll<HTMLAnchorElement>('dd a')].map((a) => [
        a.textContent!.trim(),
        a.getAttribute('href'),
      ]);

    it('nennt die Lizenz und verlinkt den Quellcode auf den Stand des jeweiligen Commits', async () => {
      backend.set({ commit: '48eaea5' });
      expect(links(await seite(ImpressumSeite))).toEqual([
        [
          'GNU Affero General Public License v3.0 oder später',
          'https://www.gnu.org/licenses/agpl-3.0.html',
        ],
        [
          'github.com/bjoernb94/Haushaltsbuch-Frontend',
          'https://github.com/bjoernb94/Haushaltsbuch-Frontend/tree/abc1234',
        ],
        [
          'github.com/bjoernb94/Haushaltsbuch-Backend',
          'https://github.com/bjoernb94/Haushaltsbuch-Backend/tree/48eaea5',
        ],
      ]);
    });

    it('verlinkt ohne bekannten oder mit ungültigem Commit das Repo', async () => {
      backend.set({ commit: '../main' });
      expect(links(await seite(ImpressumSeite))[2]).toEqual([
        'github.com/bjoernb94/Haushaltsbuch-Backend',
        'https://github.com/bjoernb94/Haushaltsbuch-Backend',
      ]);
    });

    it('nimmt eigene Links des Betreibers unverändert', async () => {
      backend.set({ commit: '48eaea5' });
      stand.set({
        zustand: 'da',
        angaben: ANGABEN,
        quellcode: { backend: 'https://example.org/fork/backend' },
      });
      expect(links(await seite(ImpressumSeite)).slice(1)).toEqual([
        [
          'github.com/bjoernb94/Haushaltsbuch-Frontend',
          'https://github.com/bjoernb94/Haushaltsbuch-Frontend/tree/abc1234',
        ],
        ['example.org/fork/backend', 'https://example.org/fork/backend'],
      ]);
    });

    it('meldet fehlende Angaben, Versionen, Lizenz und Quellcode bleiben', async () => {
      stand.set({ zustand: 'fehlt', quellcode: { frontend: 'https://example.org/fork' } });
      const element = await seite(ImpressumSeite);
      expect(element.querySelector('[role="alert"]')?.textContent).toContain(
        'keine Angaben zum Betreiber hinterlegt',
      );
      expect(element.querySelector('.stand')).toBeNull();
      expect(element.textContent).toContain('Version Frontend');
      expect(links(element).map(([text]) => text)).toEqual([
        'GNU Affero General Public License v3.0 oder später',
        'example.org/fork',
        'github.com/bjoernb94/Haushaltsbuch-Backend',
      ]);
    });

    it('zeigt den Quellcode nicht, solange die Angaben laden', async () => {
      stand.set({ zustand: 'laedt' });
      const element = await seite(ImpressumSeite);
      expect(element.textContent).toContain('Lizenz');
      expect(element.textContent).not.toContain('Quellcode');
    });

    it('bietet nach einem Fehler einen neuen Versuch an', async () => {
      stand.set({ zustand: 'fehler' });
      const element = await seite(ImpressumSeite);
      instanzLaden.mockClear();
      element.querySelector<HTMLButtonElement>('app-hinweis-box button')!.click();
      expect(instanzLaden).toHaveBeenCalledOnce();
    });

    it('zeigt den Ladezustand', async () => {
      stand.set({ zustand: 'laedt' });
      const element = await seite(ImpressumSeite);
      expect(element.querySelector('[role="status"].laedt')?.textContent).toBe('Wird geladen …');
    });
  });

  describe('Datenschutz', () => {
    it('nennt Sprache und Format, beide Cookies und den Speicher des Browsers', async () => {
      const text = (await seite(DatenschutzSeite)).textContent!;
      for (const angabe of [
        'Sprache und Format:',
        'XSRF-TOKEN',
        'localStorage',
        'sessionStorage',
      ]) {
        expect(text).toContain(angabe);
      }
    });

    it('setzt die Angaben des Betreibers ein', async () => {
      const element = await seite(DatenschutzSeite);
      expect(element.querySelector('h1')?.textContent).toBe('Datenschutzerklärung');
      expect(element.textContent).toContain('Musterweg 1, 12345 Musterstadt');
      expect(element.textContent).toContain('Rechtsgrundlage: Art. 6 Abs. 1 lit. b DSGVO.');
      expect(element.textContent).toContain('Server des Betreibers: Server in Deutschland.');
      expect(element.textContent).toContain('nach 14 Tagen');
    });

    it('nennt das Löschen unter Einstellungen › Profil und den Export per E-Mail', async () => {
      const text = (await seite(DatenschutzSeite)).textContent!.replace(/\s+/g, ' ');
      expect(text).toContain('Unter Einstellungen › Profil kannst du dein Konto jederzeit löschen');
      expect(text).toContain('Profil kannst du auch einen Export deiner Daten anfordern');
      expect(text).toContain('über den Mailanbieter des Betreibers verschickt');
      expect(text).not.toContain('Vollversion');
    });

    it('nennt Bankkonten, Kontoauszüge, ihre Löschung und die Sicherungen', async () => {
      const text = (await seite(DatenschutzSeite)).textContent!.replace(/\s+/g, ' ');
      for (const angabe of [
        'Bankkonten: IBAN',
        'Angaben über andere Personen',
        'Kontoauszüge: die Dateien, die du hochlädst',
        'Ein privates Bankkonto sieht nur sein Inhaber.',
        'sobald du den Import übernimmst oder verwirfst, spätestens 7 Tage',
        'gemeinsame Bankkonten) für sie erhalten',
        'Sicherungen des Betreibers können gelöschte Daten',
      ]) {
        expect(text).toContain(angabe);
      }
      expect(text).not.toContain('alle deine Daten sofort gelöscht');
    });

    it('schreibt einen Tag im Singular', async () => {
      stand.set({
        zustand: 'da',
        angaben: { ...ANGABEN, logAufbewahrungTage: 1 },
        quellcode: {},
      });
      expect((await seite(DatenschutzSeite)).textContent).toContain('nach einem Tag');
    });

    it('zeigt ohne Angaben nur den Hinweis', async () => {
      stand.set({ zustand: 'fehlt', quellcode: {} });
      const element = await seite(DatenschutzSeite);
      expect(element.querySelectorAll('section')).toHaveLength(0);
      expect(element.querySelector('[role="alert"]')).not.toBeNull();
    });
  });
});
