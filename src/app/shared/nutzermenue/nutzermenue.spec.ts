import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Location } from '@angular/common';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ProfilAntwort } from '../../core/api/api';
import { AuthService } from '../../core/auth/auth.service';
import { HaushaltZustand } from '../../core/haushalt/haushalt-zustand';
import { Benachrichtigungen } from '../../core/benachrichtigungen/benachrichtigungen';
import { SpracheZustand } from '../../core/sprache/sprache-zustand';
import { UngespeicherteEingaben } from '../../core/ungespeichert/ungespeicherte-eingaben';
import { istEinstellungen, Nutzermenue } from './nutzermenue';

const MAX: ProfilAntwort = {
  vorname: 'Max',
  name: 'Muster',
  email: 'max@beispiel.de',
  sprache: 'de',
  format: 'de-DE',
  version: 0,
};

describe('Nutzermenue', () => {
  const nutzer = signal<ProfilAntwort | null>(MAX);
  const ohneHaushalt = signal(false);
  const abmelden = vi.fn(() => of<void>(undefined));
  const benachrichtigungen = { leeren: vi.fn(), melden: vi.fn() };

  beforeEach(async () => {
    nutzer.set(MAX);
    ohneHaushalt.set(false);
    abmelden.mockReset();
    benachrichtigungen.leeren.mockClear();
    benachrichtigungen.melden.mockClear();
    abmelden.mockReturnValue(of(undefined));
    await TestBed.configureTestingModule({
      imports: [Nutzermenue],
      providers: [
        provideRouter([
          { path: 'andere', children: [] },
          { path: 'einstellungen', children: [] },
          { path: 'einstellungen/profil', children: [] },
        ]),
        { provide: AuthService, useValue: { nutzer, abmelden } },
        { provide: HaushaltZustand, useValue: { ohneHaushalt } },
        { provide: Benachrichtigungen, useValue: benachrichtigungen },
      ],
    }).compileComponents();
  });

  async function menue() {
    const fixture = TestBed.createComponent(Nutzermenue);
    // Der Fokus funktioniert nur im Dokument.
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    return {
      fixture,
      element,
      knopf: () => element.querySelector<HTMLButtonElement>('.nutzer-knopf')!,
      panel: () => element.querySelector<HTMLElement>('[role="dialog"]'),
      oeffnen: async () => {
        element.querySelector<HTMLButtonElement>('.nutzer-knopf')!.click();
        await fixture.whenStable();
      },
    };
  }

  it('zeigt Initialen und Vorname, geschlossen ohne Panel', async () => {
    const { knopf, panel } = await menue();
    expect(knopf().querySelector('.initialen')?.textContent).toBe('MM');
    expect(knopf().querySelector('.vorname')?.textContent).toBe('Max');
    // Name aus dem Text (ohne die Initialen, die aria-hidden sind), kein aria-label (WCAG 2.5.3).
    expect(knopf().hasAttribute('aria-label')).toBe(false);
    const name = [...knopf().childNodes]
      .filter((k) => !(k instanceof Element && k.getAttribute('aria-hidden') === 'true'))
      .map((k) => k.textContent)
      .join('');
    expect(name.replace(/\s+/g, ' ').trim()).toBe('Konto von Max Muster');
    expect(knopf().getAttribute('aria-expanded')).toBe('false');
    expect(knopf().getAttribute('aria-controls')).toBe('nutzermenue');
    expect(panel()).toBeNull();
  });

  it.each([
    ['Änne', 'Özdemir', 'ÄÖ'],
    ['anna maria', 'von der Leyen', 'AV'],
    ['  Lea ', ' Roth', 'LR'],
    ['Émilie', 'Blanc', 'ÉB'],
    ['😀nna', '𝒵eta', '😀𝒵'],
  ])('bildet die Initialen aus %s %s', async (vorname, name, erwartet) => {
    nutzer.set({ ...MAX, vorname, name });
    const { knopf } = await menue();
    expect(knopf().querySelector('.initialen')?.textContent).toBe(erwartet);
  });

  it('öffnet das Panel mit Name und E-Mail und fokussiert es', async () => {
    const { knopf, panel, oeffnen } = await menue();
    await oeffnen();
    expect(knopf().getAttribute('aria-expanded')).toBe('true');
    expect(panel()?.id).toBe('nutzermenue');
    expect(panel()?.getAttribute('aria-label')).toBe('Dein Konto');
    expect(panel()?.textContent).toContain('Max Muster');
    expect(panel()?.textContent).toContain('max@beispiel.de');
    expect(document.activeElement).toBe(panel());
  });

  it('teilt die E-Mail vor dem letzten @, ohne Leerzeichen dazwischen', async () => {
    nutzer.set({ ...MAX, email: '"max@muster"@familie-beispiel.de' });
    const { element, oeffnen } = await menue();
    await oeffnen();
    const email = element.querySelector('.email')!;
    expect(email.textContent).toBe('"max@muster"@familie-beispiel.de');
    expect([...email.querySelectorAll('.email-teil')].map((t) => t.textContent)).toEqual([
      '"max@muster"',
      '@familie-beispiel.de',
    ]);
    expect(email.querySelectorAll('wbr')).toHaveLength(1);
  });

  it('Escape schließt und gibt den Fokus zurück', async () => {
    const { fixture, knopf, panel, oeffnen } = await menue();
    await oeffnen();
    panel()!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await fixture.whenStable();
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(knopf());
  });

  it('Klick daneben schließt und gibt den Fokus zurück', async () => {
    const { fixture, element, knopf, panel, oeffnen } = await menue();
    await oeffnen();
    element.querySelector<HTMLButtonElement>('.hintergrund')!.click();
    await fixture.whenStable();
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(knopf());
  });

  it('schließt, wenn der Fokus das Panel verlässt', async () => {
    const { fixture, panel, oeffnen } = await menue();
    await oeffnen();
    const danach = document.createElement('button');
    document.body.appendChild(danach);
    panel()!.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: danach }));
    await fixture.whenStable();
    danach.remove();
    expect(panel()).toBeNull();
  });

  it('bleibt offen bei Fokus im Panel und wenn das Fenster den Fokus verliert', async () => {
    const { fixture, element, panel, oeffnen } = await menue();
    await oeffnen();
    const abmeldenKnopf = element.querySelector('.abmelden');
    panel()!.dispatchEvent(
      new FocusEvent('focusout', { bubbles: true, relatedTarget: abmeldenKnopf }),
    );
    panel()!.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: null }));
    await fixture.whenStable();
    expect(panel()).not.toBeNull();
  });

  it('schließt beim Seitenwechsel', async () => {
    const { fixture, panel, oeffnen } = await menue();
    await oeffnen();
    await TestBed.inject(Router).navigateByUrl('/andere');
    await fixture.whenStable();
    expect(panel()).toBeNull();
  });

  it('meldet ab und geht zum Login', async () => {
    const { element, oeffnen } = await menue();
    const navigiert = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    await oeffnen();
    element.querySelector<HTMLButtonElement>('.abmelden')!.click();
    await vi.waitFor(() => expect(navigiert).toHaveBeenCalledWith('/login'));
    expect(abmelden).toHaveBeenCalledOnce();
  });

  it('zeigt „Abmelden“ aus der Übersetzung und wechselt die Sprache ohne Neuladen, der Fokus bleibt', async () => {
    const { element, fixture, oeffnen } = await menue();
    await oeffnen();
    const knopf = element.querySelector<HTMLButtonElement>('.abmelden')!;
    expect(knopf.textContent.trim()).toBe('Abmelden');

    knopf.focus();
    await TestBed.inject(SpracheZustand).wechseln('en');
    await fixture.whenStable();
    expect(knopf.textContent.trim()).toBe('Sign out');
    expect(document.activeElement).toBe(knopf);

    await TestBed.inject(SpracheZustand).wechseln('de');
    localStorage.clear();
  });

  it('leert die Meldungen, solange die Sitzung besteht, und meldet danach die Abmeldung', async () => {
    const { element, oeffnen } = await menue();
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    abmelden.mockImplementation(() => {
      expect(benachrichtigungen.leeren).toHaveBeenCalledOnce();
      return of(undefined);
    });
    await oeffnen();
    element.querySelector<HTMLButtonElement>('.abmelden')!.click();
    await vi.waitFor(() =>
      expect(benachrichtigungen.melden).toHaveBeenCalledExactlyOnceWith({
        art: 'erfolg',
        titel: { schluessel: 'gemeinsam.meldung.anmeldung.abgemeldet' },
      }),
    );
    expect(abmelden).toHaveBeenCalledOnce();
  });

  it('geht auch zum Login, wenn das Backend beim Abmelden nicht antwortet', async () => {
    abmelden.mockReturnValue(throwError(() => new Error('kein Backend')));
    const { element, oeffnen } = await menue();
    const navigiert = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    await oeffnen();
    element.querySelector<HTMLButtonElement>('.abmelden')!.click();
    await vi.waitFor(() => expect(navigiert).toHaveBeenCalledWith('/login'));
  });

  it('schließt vor der Rückfrage und bleibt bei „Weiter bearbeiten“ angemeldet', async () => {
    const eingaben = TestBed.inject(UngespeicherteEingaben);
    eingaben.melden(true);
    const { fixture, element, knopf, panel, oeffnen } = await menue();
    await oeffnen();
    element.querySelector<HTMLButtonElement>('.abmelden')!.click();
    await fixture.whenStable();
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(knopf());
    expect(eingaben.frageOffen()).toBe(true);
    expect(abmelden).not.toHaveBeenCalled();

    eingaben.antworten(false);
    await fixture.whenStable();
    expect(abmelden).not.toHaveBeenCalled();
    eingaben.melden(false);
  });

  it('meldet nach „Verwerfen“ ab', async () => {
    const eingaben = TestBed.inject(UngespeicherteEingaben);
    eingaben.melden(true);
    const { element, oeffnen } = await menue();
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    await oeffnen();
    element.querySelector<HTMLButtonElement>('.abmelden')!.click();
    eingaben.antworten(true);
    await vi.waitFor(() => expect(abmelden).toHaveBeenCalledOnce());
  });

  it('führt zu den Einstellungen und gibt die aktuelle Seite als Herkunft mit', async () => {
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/andere');
    const { element, fixture, panel, oeffnen } = await menue();
    await oeffnen();
    const link = element.querySelector<HTMLAnchorElement>('a.einstellungen')!;
    expect(link.getAttribute('href')).toBe('/einstellungen');
    expect(link.hasAttribute('aria-current')).toBe(false);

    link.click();
    await fixture.whenStable();

    expect(router.url).toBe('/einstellungen');
    expect(TestBed.inject(Location).getState()).toMatchObject({ herkunft: '/andere' });
    expect(panel()).toBeNull();

    // Auf den Einstellungen selbst bleibt die ursprüngliche Herkunft, der Link ist markiert.
    await oeffnen();
    const erneut = element.querySelector<HTMLAnchorElement>('a.einstellungen')!;
    expect(erneut.getAttribute('aria-current')).toBe('page');
    erneut.click();
    await fixture.whenStable();
    expect(TestBed.inject(Location).getState()).toMatchObject({ herkunft: '/andere' });
  });

  it('zeigt ohne Haushalt keine Einstellungen, nur Abmelden', async () => {
    ohneHaushalt.set(true);
    const { element, oeffnen } = await menue();
    await oeffnen();
    expect(element.querySelector('a.einstellungen')).toBeNull();
    expect(element.querySelector('button.abmelden')).not.toBeNull();
  });

  it('markiert die Einstellungen auch auf ihren Unterseiten, die dort Herkunft sind', async () => {
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/einstellungen/profil');
    const { element, fixture, oeffnen } = await menue();
    await oeffnen();
    const link = element.querySelector<HTMLAnchorElement>('a.einstellungen')!;
    expect(link.getAttribute('aria-current')).toBe('page');

    link.click();
    await fixture.whenStable();
    expect(router.url).toBe('/einstellungen');
    expect(TestBed.inject(Location).getState()).toMatchObject({
      herkunft: '/einstellungen/profil',
    });
  });

  it('erkennt die Einstellungen, auch mit Query', () => {
    expect(istEinstellungen('/einstellungen')).toBe(true);
    expect(istEinstellungen('/einstellungen?x=1')).toBe(true);
    expect(istEinstellungen('/einstellungenx')).toBe(false);
    expect(istEinstellungen('/start')).toBe(false);
  });

  it('zeigt ohne Nutzer nichts', async () => {
    nutzer.set(null);
    const { element } = await menue();
    expect(element.querySelector('button')).toBeNull();
  });
});
