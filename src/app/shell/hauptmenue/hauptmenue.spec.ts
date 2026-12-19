import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Komponente } from '../../core/api/api';
import { HaushaltZustand } from '../../core/haushalt/haushalt-zustand';
import { KOMPONENTE_ICON } from '../../core/komponenten/komponente';
import { Schluessel } from '../../core/sprache/schluessel';
import { Bereich, Hauptmenue, HAUPTMENUE_BEREICHE } from './hauptmenue';

/** Sechs Bereiche, damit „Mehr“ erscheint: Heute gibt es nur vier Komponenten. */
const SECHS: readonly Bereich[] = [
  ['VERTRAGSUEBERSICHT', '/vertraege', 'seite.vertraege'],
  ['FINANZUEBERSICHT', '/finanzen', 'gemeinsam.komponente.FINANZUEBERSICHT'],
  ['PORTFOLIO', '/portfolio', 'gemeinsam.komponente.PORTFOLIO'],
  ['VERSORGUNGSVERTRAEGE', '/versorgung', 'gemeinsam.komponente.VERSORGUNGSVERTRAEGE'],
  ['VERTRAGSUEBERSICHT', '/steuern', 'seite.waehrung'],
  ['VERTRAGSUEBERSICHT', '/haushalt', 'einstellungen.haushalt'],
].map(([komponente, pfad, label]) => ({
  komponente: komponente as Komponente,
  pfad,
  label: label as Schluessel,
  icon: KOMPONENTE_ICON.VERTRAGSUEBERSICHT,
}));

describe('Hauptmenue', () => {
  const komponenten = signal<Komponente[]>(['VERTRAGSUEBERSICHT']);
  const komponentenFehler = signal(false);

  async function menue(bereiche?: readonly Bereich[]) {
    komponenten.set(['VERTRAGSUEBERSICHT']);
    komponentenFehler.set(false);
    TestBed.configureTestingModule({
      providers: [
        provideRouter(
          ['start', 'menue', 'steuern', 'haushalt', 'vertraege'].map((path) => ({
            path,
            children: [],
          })),
        ),
        { provide: HaushaltZustand, useValue: { komponenten, komponentenFehler } },
        ...(bereiche ? [{ provide: HAUPTMENUE_BEREICHE, useValue: bereiche }] : []),
      ],
    });
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/menue');
    // Einmal gerendert und im DOM, damit Fokus und Navigation dieselbe Instanz treffen.
    const fixture = TestBed.createComponent(Hauptmenue);
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
    const element = () => fixture.nativeElement as HTMLElement;
    const nav = () => element().querySelector('nav[aria-label="Hauptmenü"]')!;
    return {
      element,
      stabil: () => fixture.whenStable(),
      mehr: () => nav().querySelector<HTMLButtonElement>('button.mehr'),
      blatt: () => element().querySelector<HTMLElement>('[role="dialog"]'),
      /** Texte der Einträge in der Tab-Leiste, die nicht ins Blatt gehören. */
      inDerLeiste: () =>
        [...nav().querySelectorAll('.navliste > .naveintrag:not(.ueberzaehlig):not(.mehr)')].map(
          (e) => name(e),
        ),
      navigieren: async (url: string) => {
        await router.navigateByUrl(url);
        await fixture.whenStable();
      },
    };
  }

  /** Name eines Eintrags: der lange, ohne Kurzform und Status. */
  const name = (e: Element) => {
    const text = e.querySelector('.navtext')!.cloneNode(true) as Element;
    text.querySelectorAll('.kurz, .status').forEach((t) => t.remove());
    return text.textContent?.trim();
  };

  // jsdom kennt keine Media Queries: „Mehr“ und das Blatt sichtbar wie bis 900 px, sonst nimmt jsdom
  // ihnen den Fokus nicht ab.
  const handy = document.createElement('style');
  handy.textContent = '.mehr, .mehr-blatt { display: flex !important; }';
  beforeAll(() => document.head.appendChild(handy));
  afterAll(() => handy.remove());
  afterEach(() => document.body.querySelectorAll('[ng-version]').forEach((e) => e.remove()));

  it('zeigt mit Übersicht und vier Komponenten kein „Mehr“', async () => {
    const m = await menue();
    expect(m.mehr()).toBeNull();
    expect(m.element().querySelectorAll('.ueberzaehlig')).toHaveLength(0);
  });

  it('zeigt bei mehr als fünf Einträgen vier in der Leiste und „Mehr“, in fester Reihenfolge', async () => {
    const m = await menue(SECHS);
    expect(m.inDerLeiste()).toEqual(['Übersicht', 'Verträge', 'Finanzübersicht', 'Portfolio']);
    const ueberzaehlig = [...m.element().querySelectorAll('nav .ueberzaehlig')].map((e) =>
      e.textContent?.trim(),
    );
    expect(ueberzaehlig).toHaveLength(3);
    // Gedimmte bleiben an ihrem Platz, auch wenn verfügbare dadurch ins Blatt rücken.
    expect(m.element().querySelector('nav .naveintrag.inaktiv:not(.ueberzaehlig)')).not.toBeNull();

    const mehr = m.mehr()!;
    expect(mehr.textContent?.trim()).toBe('Mehr');
    expect(mehr.getAttribute('aria-expanded')).toBe('false');
    expect(mehr.getAttribute('aria-controls')).toBe('hauptmenue-mehr');
    expect(m.blatt()).toBeNull();
  });

  it('zeigt noch nicht verfügbare Bereiche als „Demnächst verfügbar“, auch wenn sie ausgeschaltet sind', async () => {
    const m = await menue();
    komponenten.set(['FINANZUEBERSICHT']);
    await m.stabil();
    const status = Object.fromEntries(
      [...m.element().querySelectorAll('nav .navliste > .naveintrag.inaktiv')].map((e) => [
        name(e),
        e.querySelector('.status')?.textContent,
      ]),
    );
    expect(status).toEqual({
      Finanzübersicht: 'Demnächst verfügbar',
      Verträge: 'Ausgeschaltet',
      Versorgungsverträge: 'Demnächst verfügbar',
      Portfolio: 'Demnächst verfügbar',
    });
  });

  it('öffnet das Blatt mit dem Rest, gedimmte mit Status, und gibt ihm den Fokus', async () => {
    const m = await menue(SECHS);
    m.mehr()!.click();
    await m.stabil();

    const blatt = m.blatt()!;
    expect(blatt.id).toBe('hauptmenue-mehr');
    expect(blatt.getAttribute('aria-label')).toBe('Weitere Bereiche');
    expect(m.mehr()!.getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(blatt);
    const eintraege = [...blatt.querySelectorAll('.naveintrag')];
    expect(eintraege.map(name)).toEqual(['Versorgungsverträge', 'Währung', 'Haushalt']);
    expect(eintraege[0].classList.contains('inaktiv')).toBe(true);
    expect(eintraege[0].querySelector('.status')?.textContent).toBe('Demnächst verfügbar');
    expect(blatt.querySelectorAll('a')).toHaveLength(2);
  });

  it('schließt mit Esc und über den Hintergrund, der Fokus geht zurück auf „Mehr“', async () => {
    const m = await menue(SECHS);
    m.mehr()!.click();
    await m.stabil();
    m.blatt()!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await m.stabil();
    expect(m.blatt()).toBeNull();
    expect(document.activeElement).toBe(m.mehr());
    expect(m.mehr()!.getAttribute('aria-expanded')).toBe('false');

    m.mehr()!.click();
    await m.stabil();
    m.element().querySelector<HTMLButtonElement>('.mehr-hintergrund')!.click();
    await m.stabil();
    expect(m.blatt()).toBeNull();
    expect(document.activeElement).toBe(m.mehr());
  });

  it('schließt, wenn der Fokus das Blatt verlässt', async () => {
    const m = await menue(SECHS);
    m.mehr()!.click();
    await m.stabil();
    const draussen = m.element().querySelector<HTMLAnchorElement>('nav a')!;
    m.blatt()!.dispatchEvent(
      new FocusEvent('focusout', { relatedTarget: draussen, bubbles: true }),
    );
    await m.stabil();
    expect(m.blatt()).toBeNull();
  });

  it('schließt beim Navigieren und markiert „Mehr“ als aktuell, wenn die Seite im Blatt liegt', async () => {
    const m = await menue(SECHS);
    expect(m.mehr()!.getAttribute('aria-current')).toBeNull();
    m.mehr()!.click();
    await m.stabil();
    m.blatt()!.querySelector<HTMLAnchorElement>('a[href="/steuern"]')!.click();
    await m.stabil();

    expect(TestBed.inject(Router).url).toBe('/steuern');
    expect(m.blatt()).toBeNull();
    expect(m.mehr()!.getAttribute('aria-current')).toBe('page');

    await m.navigieren('/vertraege');
    expect(m.mehr()!.getAttribute('aria-current')).toBeNull();
  });

  it('ohne geladene Komponenten weder Bereiche noch „Mehr“', async () => {
    const m = await menue(SECHS);
    komponentenFehler.set(true);
    await m.stabil();
    expect(m.mehr()).toBeNull();
  });
});
