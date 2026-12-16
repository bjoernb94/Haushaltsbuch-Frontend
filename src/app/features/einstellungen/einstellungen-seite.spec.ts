import { Location } from '@angular/common';
import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, UrlTree } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { NEVER, Observable, of, throwError } from 'rxjs';
import { HaushaltAntwort } from '../../core/api/api';
import { HaushaltService } from '../../core/haushalt/haushalt.service';
import { Systemstatus, SystemstatusService } from '../../core/systemstatus/systemstatus.service';
import {
  Wechselkursstand,
  WechselkurseService,
} from '../../core/systemstatus/wechselkurse.service';
import { VersionService } from '../../core/version/version.service';
import { Seitenaktionen } from '../../shared/seitenaktionen/seitenaktionen';
import { EinstellungenSeite } from './einstellungen-seite';

describe('EinstellungenSeite', () => {
  async function seite(
    optionen: {
      status?: Systemstatus;
      stage?: string;
      herkunft?: unknown;
      haushalt?: Observable<HaushaltAntwort>;
      kurse?: Observable<Wechselkursstand>;
      /** Ohne Antwort hält eine Resource eine offene Aufgabe, {@code whenStable()} käme nie zurück. */
      warten?: boolean;
    } = {},
  ) {
    TestBed.configureTestingModule({
      providers: [
        { provide: LOCALE_ID, useValue: 'de-DE' },
        provideRouter([
          { path: 'einstellungen', component: EinstellungenSeite },
          { path: 'einstellungen/profil', children: [] },
          { path: 'vertraege', children: [] },
          { path: 'start', children: [] },
          { path: 'impressum', children: [] },
        ]),
        {
          provide: SystemstatusService,
          useValue: { beobachten: () => (optionen.status ? of(optionen.status) : NEVER) },
        },
        {
          provide: HaushaltService,
          useValue: {
            lesen: () =>
              optionen.haushalt ??
              of({ waehrung: 'USD', komponenten: ['VERTRAGSUEBERSICHT'], version: 2 }),
          },
        },
        {
          provide: WechselkurseService,
          useValue: { lesen: () => optionen.kurse ?? of({ status: 'UNKNOWN' }) },
        },
        {
          provide: VersionService,
          useValue: { frontend: { version: '0.2.0' }, stage: () => optionen.stage },
        },
      ],
    });
    const harness = await RouterTestingHarness.create();
    await TestBed.inject(Router).navigateByUrl('/einstellungen', {
      state: optionen.herkunft === undefined ? {} : { herkunft: optionen.herkunft },
    });
    if (optionen.warten === false) {
      harness.fixture.detectChanges();
    } else {
      await harness.fixture.whenStable();
    }
    return harness.routeNativeElement!;
  }

  const text = (element: Element) => element.textContent?.replace(/\s+/g, ' ').trim();

  const zeilen = (element: HTMLElement, titel: string) =>
    [...element.querySelectorAll('section')]
      .find((s) => s.querySelector('h2')?.textContent === titel)!
      .querySelectorAll('li');

  it('zeigt Überschrift und den Status der drei Dienste', async () => {
    const element = await seite({
      status: { backend: true, datenbank: false, anmeldeserver: true },
      kurse: NEVER,
      warten: false,
    });
    expect(element.querySelector('h1')?.textContent).toBe('Einstellungen');
    expect([...zeilen(element, 'Systemstatus')].map(text)).toEqual([
      'Backend Verfügbar',
      'Datenbank Nicht erreichbar',
      'Anmeldeserver Verfügbar',
      'Wechselkurse (EZB) Wird geprüft …',
    ]);
  });

  describe('Stand der Wechselkurse', () => {
    const kurse = async (stand: Observable<Wechselkursstand>) =>
      [...zeilen(await seite({ kurse: stand }), 'Systemstatus')].at(-1)!;

    it('aktuell mit dem Tag des neuesten Kurses', async () => {
      const zeile = await kurse(
        of({ status: 'UP', letzterErfolg: '2026-12-11T15:05:12Z', neuesterKurs: '2026-12-11' }),
      );
      expect(text(zeile)).toBe('Wechselkurse (EZB) Kurse vom 11.12.2026');
      expect(zeile.querySelector('.zustand.ok svg')).not.toBeNull();
    });

    it('gescheitert mit dem letzten erfolgreichen Abruf in Ortszeit', async () => {
      const zeile = await kurse(
        of({
          status: 'DOWN',
          letzterErfolg: '2026-12-11T15:05:12Z',
          letzterFehler: '2026-12-12T09:00:00Z',
          neuesterKurs: '2026-12-11',
        }),
      );
      const ortszeit = new Intl.DateTimeFormat('de-DE', {
        dateStyle: 'medium',
        timeStyle: 'short',
      })
        .format(new Date('2026-12-11T15:05:12Z'))
        .replaceAll(' ', '\u00a0');
      expect(zeile.querySelector('.zustand.fehlt')?.textContent?.trim()).toBe(
        'Abruf fehlgeschlagen',
      );
      expect(zeile.querySelector('.zusatz')?.textContent).toBe(`Zuletzt geladen am ${ortszeit}`);
    });

    it('gescheitert ohne je geladene Kurse', async () => {
      const zeile = await kurse(of({ status: 'DOWN', letzterFehler: '2026-12-12T09:00:00Z' }));
      expect(text(zeile)).toBe('Wechselkurse (EZB) Abruf fehlgeschlagen Noch keine Kurse geladen');
    });

    it('noch nicht abgerufen: neutral, ohne Symbol', async () => {
      const zeile = await kurse(of({ status: 'UNKNOWN' }));
      expect(text(zeile)).toBe('Wechselkurse (EZB) Noch nicht abgerufen');
      expect(zeile.querySelector('svg')).toBeNull();
      expect(zeile.querySelector('.zustand.ok, .zustand.fehlt')).toBeNull();
    });

    it('ohne Antwort „Unbekannt“ wie die Währung', async () => {
      const zeile = await kurse(throwError(() => new Error('weg')));
      expect(zeile.querySelector('.wert')?.textContent).toBe('Unbekannt');
      expect(zeile.querySelector('svg')).toBeNull();
    });
  });

  it('wartet ohne Antwort auf den Status', async () => {
    const element = await seite();
    expect(zeilen(element, 'Systemstatus')[0].textContent).toContain('Wird geprüft');
  });

  it('zeigt Version und Umgebung, ohne Antwort „Unbekannt“', async () => {
    let element = await seite({ stage: 'DEV' });
    let app = zeilen(element, 'App');
    expect(app[0].querySelector('.version')?.textContent).toBe('v0.2.0');
    expect(app[1].querySelector('.stage')?.textContent).toBe('DEV');
    expect(app[1].querySelector('.stage')?.classList.contains('prod')).toBe(false);

    TestBed.resetTestingModule();
    element = await seite();
    app = zeilen(element, 'App');
    expect(app[1].querySelector('.stage')).toBeNull();
    expect(app[1].textContent).toContain('Unbekannt');
  });

  it('verlinkt Profil, Währung und Komponenten, die im Verlauf hierher zurückkehren', async () => {
    const element = await seite({ herkunft: '/vertraege' });
    expect([...zeilen(element, 'Konto')].map((z) => z.textContent?.trim())).toEqual(['Profil']);
    const haushalt = zeilen(element, 'Haushalt');
    expect([...haushalt].map((z) => z.textContent?.replace(/\s+/g, ' ').trim())).toEqual([
      'Währung USD – US-Dollar',
      'Komponenten',
    ]);
    expect(haushalt[0].querySelector('a')?.getAttribute('href')).toBe('/einstellungen/waehrung');
    expect(haushalt[1].querySelector('a')?.getAttribute('href')).toBe('/einstellungen/komponenten');
    expect([...element.querySelectorAll('section h2')].map((h) => h.textContent)).toEqual([
      'Konto',
      'Haushalt',
      'Systemstatus',
      'App',
      'Rechtliches',
    ]);

    zeilen(element, 'Konto')[0].querySelector('a')!.click();
    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/einstellungen/profil'));
    expect(TestBed.inject(Location).getState()).toMatchObject({ intern: true });
  });

  it('zeigt die Währung beim Laden nicht, ohne Antwort „Unbekannt“; der Link bleibt', async () => {
    let element = await seite({ haushalt: NEVER, warten: false });
    let waehrung = zeilen(element, 'Haushalt')[0];
    expect(waehrung.textContent?.trim()).toBe('Währung');
    expect(waehrung.querySelector('a')).not.toBeNull();

    TestBed.resetTestingModule();
    element = await seite({ haushalt: throwError(() => new Error('weg')) });
    waehrung = zeilen(element, 'Haushalt')[0];
    expect(waehrung.textContent?.replace(/\s+/g, ' ').trim()).toBe('Währung Unbekannt');
    expect(waehrung.querySelector('a')?.getAttribute('href')).toBe('/einstellungen/waehrung');
  });

  it('verlinkt Impressum und Datenschutz mit den Einstellungen als Herkunft', async () => {
    const element = await seite();
    const impressum = element.querySelector<HTMLAnchorElement>('a[href="/impressum"]')!;
    expect(element.querySelector('a[href="/datenschutz"]')).not.toBeNull();

    impressum.click();
    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/impressum'));
    expect(TestBed.inject(Location).getState()).toMatchObject({ herkunft: '/einstellungen' });
  });

  it.each([
    ['/vertraege', '/vertraege', 'Zurück zu Verträge'],
    [undefined, '/start', 'Zurück zu Startseite'],
    ['/einstellungen', '/start', 'Zurück zu Startseite'],
    ['//boese.example', '/start', 'Zurück zu Startseite'],
  ])('führt mit Herkunft %s zurück zu %s', async (herkunft, ziel, label) => {
    const element = await seite({ herkunft });
    expect(element.querySelector('a.zurueck')).toBeNull();
    const aktionen = TestBed.inject(Seitenaktionen).aktionen();
    expect(aktionen.titel).toBe('Einstellungen');
    expect(aktionen.schmal).toBe(true);
    expect(TestBed.inject(Router).serializeUrl(aktionen.zurueck!.ziel as UrlTree)).toBe(ziel);
    expect(aktionen.zurueck?.label).toBe(label);
  });
});
