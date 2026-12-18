import { TestBed } from '@angular/core/testing';
import { Benachrichtigungen } from '../../core/benachrichtigungen/benachrichtigungen';
import { FORMAT_SPEICHER, FormatZustand } from '../../core/sprache/format-zustand';
import { SPRACHE_SPEICHER, SpracheZustand } from '../../core/sprache/sprache-zustand';
import { Sprachwahl } from './sprachwahl';

describe('Sprachwahl', () => {
  const melden = vi.fn();

  beforeEach(async () => {
    melden.mockClear();
    await TestBed.configureTestingModule({
      imports: [Sprachwahl],
      providers: [{ provide: Benachrichtigungen, useValue: { melden } }],
    }).compileComponents();
  });

  afterEach(() => {
    localStorage.clear();
    document.documentElement.lang = 'de';
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  async function wahl() {
    const fixture = TestBed.createComponent(Sprachwahl);
    // Der Fokus funktioniert nur im Dokument.
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const knopf = () => element.querySelector<HTMLButtonElement>('.knopf')!;
    const liste = () => element.querySelector<HTMLElement>('ul');
    const eintrag = (name: string) =>
      [...element.querySelectorAll<HTMLButtonElement>('.eintrag')].find(
        (e) => e.textContent?.trim() === name,
      )!;
    return {
      fixture,
      element,
      knopf,
      liste,
      eintrag,
      oeffnen: async () => {
        knopf().click();
        await fixture.whenStable();
      },
    };
  }

  it('zeigt die aktuelle Sprache in ihrer Sprache, geschlossen ohne Liste', async () => {
    const { knopf, liste } = await wahl();
    expect(knopf().textContent?.replace(/\s+/g, ' ').trim()).toBe('Sprache Deutsch');
    expect(knopf().querySelector('[lang="de"]')?.textContent).toBe('Deutsch');
    expect(knopf().getAttribute('aria-expanded')).toBe('false');
    expect(knopf().getAttribute('aria-controls')).toBe('sprachwahl-liste');
    expect(liste()).toBeNull();
  });

  it('listet jede Sprache in ihrer Sprache, die aktuelle mit Haken und aria-current', async () => {
    const { knopf, liste, eintrag, oeffnen } = await wahl();
    await oeffnen();
    expect(knopf().getAttribute('aria-expanded')).toBe('true');
    expect(liste()?.id).toBe('sprachwahl-liste');
    expect(liste()?.getAttribute('aria-label')).toBe('Sprache');
    expect(eintrag('Deutsch').getAttribute('lang')).toBe('de');
    expect(eintrag('Deutsch').getAttribute('aria-current')).toBe('true');
    expect(eintrag('Deutsch').querySelector('svg')).not.toBeNull();
    expect(eintrag('English').getAttribute('lang')).toBe('en');
    expect(eintrag('English').hasAttribute('aria-current')).toBe(false);
    expect(eintrag('English').querySelector('svg')).toBeNull();
    // Der Fokus steht auf der aktuellen Sprache.
    expect(document.activeElement).toBe(eintrag('Deutsch'));
  });

  it('wechselt nach der Wahl, schließt, gibt den Fokus zurück; das Format folgt der Sprache', async () => {
    const format = TestBed.inject(FormatZustand);
    format.uebernehmen('en-US');
    const { fixture, knopf, liste, eintrag, oeffnen } = await wahl();
    await oeffnen();
    eintrag('English').click();
    await fixture.whenStable();

    expect(liste()).toBeNull();
    expect(document.activeElement).toBe(knopf());
    const sprache = TestBed.inject(SpracheZustand);
    await vi.waitFor(() => expect(sprache.aktuell()).toBe('en'));
    await fixture.whenStable();
    expect(knopf().textContent?.replace(/\s+/g, ' ').trim()).toBe('Language English');
    expect(localStorage.getItem(SPRACHE_SPEICHER)).toBe('en');
    expect(localStorage.getItem(FORMAT_SPEICHER)).toBeNull();
    expect(format.aktuell()).toBe('en-GB');
  });

  it('schließt bei der aktuellen Sprache, ohne etwas zu ändern', async () => {
    const format = TestBed.inject(FormatZustand);
    format.uebernehmen('en-US');
    const wechseln = vi.spyOn(TestBed.inject(SpracheZustand), 'wechseln');
    const { fixture, liste, eintrag, oeffnen } = await wahl();
    await oeffnen();
    eintrag('Deutsch').click();
    await fixture.whenStable();
    expect(liste()).toBeNull();
    expect(wechseln).not.toHaveBeenCalled();
    expect(format.aktuell()).toBe('en-US');
  });

  it('schließt mit Esc und mit Klick daneben, der Fokus geht zurück auf den Knopf', async () => {
    const { fixture, element, knopf, liste, oeffnen } = await wahl();
    await oeffnen();
    liste()!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();
    expect(liste()).toBeNull();
    expect(document.activeElement).toBe(knopf());

    await oeffnen();
    element.querySelector<HTMLButtonElement>('.hintergrund')!.click();
    await fixture.whenStable();
    expect(liste()).toBeNull();
    expect(document.activeElement).toBe(knopf());
  });

  it('schließt mit einem zweiten Klick auf den Knopf', async () => {
    const { liste, oeffnen } = await wahl();
    await oeffnen();
    await oeffnen();
    expect(liste()).toBeNull();
  });

  it('schließt, wenn der Fokus Knopf und Liste verlässt, nicht aber innerhalb', async () => {
    const draussen = document.createElement('button');
    document.body.appendChild(draussen);
    const { fixture, knopf, liste, eintrag, oeffnen } = await wahl();
    await oeffnen();

    eintrag('English').focus();
    await fixture.whenStable();
    expect(liste()).not.toBeNull();
    knopf().focus();
    await fixture.whenStable();
    expect(liste()).not.toBeNull();

    draussen.focus();
    await fixture.whenStable();
    expect(liste()).toBeNull();
    expect(document.activeElement).toBe(draussen);
  });

  it('meldet einen gescheiterten Wechsel als Toast und bleibt bei der Sprache', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const sprache = TestBed.inject(SpracheZustand);
    vi.spyOn(sprache, 'wechseln').mockRejectedValue(new Error('offline'));
    const { fixture, eintrag, oeffnen } = await wahl();
    await oeffnen();
    eintrag('English').click();
    await fixture.whenStable();

    await vi.waitFor(() =>
      expect(melden).toHaveBeenCalledWith({
        art: 'fehler',
        titel: 'Die Sprache konnte nicht gewechselt werden.',
        text: 'Bitte prüfe deine Verbindung und versuche es erneut.',
      }),
    );
    expect(sprache.aktuell()).toBe('de');
  });
});
