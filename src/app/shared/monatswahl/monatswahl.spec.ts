import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SpracheZustand } from '../../core/sprache/sprache-zustand';
import { Monatswahl } from './monatswahl';

@Component({
  imports: [Monatswahl],
  template: `
    <app-monatswahl
      [monat]="monat()"
      ersterMonat="2022-11"
      letzterMonat="2026-12"
      laufenderMonat="2026-12"
      [monateMitBuchungen]="mitBuchungen()"
      (gewaehlt)="gewaehlt.push($event); monat.set($event)"
    />
    <button type="button" class="daneben">Daneben</button>
  `,
})
class Rahmen {
  readonly monat = signal('2024-03');
  readonly mitBuchungen = signal(['2024-01', '2024-02', '2024-03', '2026-12']);
  readonly gewaehlt: string[] = [];
}

describe('Monatswahl', () => {
  // Der Wechsel der Sprache merkt sich die Sprache im Browser.
  afterEach(() => localStorage.clear());

  async function aufbauen(monat = '2024-03') {
    const fixture = TestBed.createComponent(Rahmen);
    fixture.componentInstance.monat.set(monat);
    // Fokus gibt es nur im Dokument.
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const knopf = (label: string) =>
      element.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
    const klicken = async (ziel: HTMLElement | null) => {
      ziel!.click();
      await fixture.whenStable();
    };
    return {
      fixture,
      element,
      knopf,
      klicken,
      titel: () => element.querySelector<HTMLButtonElement>('.titel')!,
      ebene: () => element.querySelector<HTMLElement>('[role="dialog"]'),
      monate: () => [...element.querySelectorAll<HTMLButtonElement>('.monat')],
      jahr: () => element.querySelector('.jahr b')?.textContent?.trim(),
      gewaehlt: () => fixture.componentInstance.gewaehlt,
    };
  }

  it('nennt die Pfeile mit ihrem Ziel und meldet den Monat davor und danach', async () => {
    const { knopf, klicken, titel, gewaehlt } = await aufbauen();
    expect(titel().querySelector('.name > span:not(.platz)')?.textContent?.trim()).toBe(
      'März 2024',
    );
    expect(titel().getAttribute('aria-label')).toBe('März 2024, Monat wählen');
    expect(titel().getAttribute('aria-haspopup')).toBe('dialog');
    expect(titel().getAttribute('aria-expanded')).toBe('false');

    await klicken(knopf('Voriger Monat: Februar 2024'));
    await klicken(knopf('Nächster Monat: März 2024'));
    await klicken(knopf('Nächster Monat: April 2024'));
    expect(gewaehlt()).toEqual(['2024-02', '2024-03', '2024-04']);
  });

  it('sperrt die Pfeile an den Grenzen', async () => {
    const erster = await aufbauen('2022-11');
    expect(erster.knopf('Voriger Monat: Oktober 2022')?.disabled).toBe(true);
    expect(erster.knopf('Nächster Monat: Dezember 2022')?.disabled).toBe(false);

    const letzter = await aufbauen('2026-12');
    expect(letzter.knopf('Nächster Monat: Januar 2027')?.disabled).toBe(true);
    expect(letzter.knopf('Voriger Monat: November 2026')?.disabled).toBe(false);
  });

  it('hat neben den Pfeilen kein „Zum aktuellen Monat“, nur in der Ebene', async () => {
    const { element } = await aufbauen('2024-03');
    expect(element.querySelector('.ebene')).toBeNull();
    expect(element.textContent).not.toContain('Zum aktuellen Monat');
  });

  it('hält den Namen so breit wie den längsten Monat des Jahres, die Pfeile springen nicht', async () => {
    const { element, titel } = await aufbauen('2024-03');
    const name = titel().querySelector('.name')!;
    expect(name.querySelector(':scope > span:not(.platz)')?.textContent?.trim()).toBe('März 2024');
    const platz = [...name.querySelectorAll('.platz')];
    expect(platz).toHaveLength(12);
    expect(platz.map((p) => p.textContent?.trim())).toContain('September 2024');
    expect(platz.every((p) => p.getAttribute('aria-hidden') === 'true')).toBe(true);
    // Der zugängliche Name bleibt der des gewählten Monats.
    expect(titel().getAttribute('aria-label')).toBe('März 2024, Monat wählen');
    expect(element).toBeTruthy();
  });

  it('öffnet die Ebene mit dem Jahr des Monats und dem Fokus auf dem gewählten', async () => {
    const { klicken, titel, ebene, monate, jahr } = await aufbauen();
    await klicken(titel());
    expect(titel().getAttribute('aria-expanded')).toBe('true');
    expect(titel().getAttribute('aria-controls')).toBe(ebene()?.id);
    expect(ebene()?.getAttribute('aria-label')).toBe('Monat wählen');
    expect(jahr()).toBe('2024');
    expect(
      monate().map((m) => m.querySelector('[aria-hidden="true"]')?.textContent?.trim()),
    ).toEqual(['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez']);
    const maerz = monate()[2];
    expect(maerz.getAttribute('aria-current')).toBe('true');
    expect(monate().filter((m) => m.hasAttribute('aria-current'))).toHaveLength(1);
    expect(document.activeElement).toBe(maerz);
  });

  it('nennt die Monate mit Zusatz für „ohne Buchungen“ und den laufenden', async () => {
    const { klicken, titel, monate, knopf } = await aufbauen();
    await klicken(titel());
    expect(monate()[2].querySelector('.sr-only')?.textContent).toBe('März 2024');
    expect(monate()[7].querySelector('.sr-only')?.textContent).toBe('August 2024, ohne Buchungen');
    expect(monate()[2].querySelector('.punkt.ohne')).toBeNull();
    expect(monate()[7].querySelector('.punkt.ohne')).not.toBeNull();

    await klicken(knopf('Nächstes Jahr: 2025'));
    await klicken(knopf('Nächstes Jahr: 2026'));
    expect(monate()[11].querySelector('.sr-only')?.textContent).toBe(
      'Dezember 2026, aktueller Monat',
    );
    expect(monate()[11].classList).toContain('laufend');
    expect(monate()[10].querySelector('.sr-only')?.textContent).toBe(
      'November 2026, ohne Buchungen',
    );
  });

  it('nennt den laufenden Monat ohne Buchungen und zeigt im Fuß dann kein „Zum aktuellen Monat“', async () => {
    const { fixture, element, klicken, titel, monate } = await aufbauen('2026-12');
    fixture.componentInstance.mitBuchungen.set([]);
    await klicken(titel());
    expect(monate()[11].querySelector('.sr-only')?.textContent).toBe(
      'Dezember 2026, aktueller Monat, ohne Buchungen',
    );
    expect(element.querySelector('.fuss')?.textContent?.trim()).toBe('mit Buchungen');
    expect(element.querySelector('.heute-ebene')).toBeNull();
  });

  it('sperrt Jahrespfeile und Monate außerhalb der Grenzen', async () => {
    const { klicken, titel, monate, knopf, jahr } = await aufbauen('2023-05');
    await klicken(titel());
    const zurueck = knopf('Voriges Jahr: 2022');
    await klicken(zurueck);
    expect(jahr()).toBe('2022');
    expect(knopf('Voriges Jahr: 2021')?.disabled).toBe(true);
    expect(
      monate()
        .slice(0, 10)
        .every((m) => m.disabled),
    ).toBe(true);
    expect(monate()[10].disabled).toBe(false);
    // Ohne Zusatz „ohne Buchungen“: gesperrte Monate sind nicht wählbar.
    expect(monate()[0].querySelector('.sr-only')?.textContent).toBe('Januar 2022');
    // Der eben bediente Pfeil ist gesperrt, der Fokus steht auf dem anderen.
    expect(document.activeElement).toBe(knopf('Nächstes Jahr: 2023'));

    for (const j of [2023, 2024, 2025, 2026]) {
      await klicken(knopf(`Nächstes Jahr: ${j}`));
    }
    expect(jahr()).toBe('2026');
    expect(knopf('Nächstes Jahr: 2027')?.disabled).toBe(true);
    expect(monate().every((m) => !m.disabled)).toBe(true);
  });

  it('meldet die Wahl, schließt und gibt den Fokus an den Monatsnamen', async () => {
    const { klicken, titel, ebene, monate, gewaehlt } = await aufbauen();
    await klicken(titel());
    await klicken(monate()[7]);
    expect(gewaehlt()).toEqual(['2024-08']);
    expect(ebene()).toBeNull();
    expect(titel().getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(titel());
    expect(titel().querySelector('.name > span:not(.platz)')?.textContent?.trim()).toBe(
      'August 2024',
    );
  });

  it('schließt mit Escape und gibt den Fokus an den Monatsnamen', async () => {
    const { fixture, klicken, titel, ebene, gewaehlt } = await aufbauen();
    await klicken(titel());
    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    await fixture.whenStable();
    expect(ebene()).toBeNull();
    expect(document.activeElement).toBe(titel());
    expect(gewaehlt()).toEqual([]);
  });

  it('schließt mit einem Klick daneben und beim Verlassen per Tab', async () => {
    const { fixture, element, klicken, titel, ebene, knopf } = await aufbauen();
    await klicken(titel());
    await klicken(knopf('Monatswahl schließen'));
    expect(ebene()).toBeNull();
    expect(document.activeElement).toBe(titel());

    await klicken(titel());
    element.querySelector<HTMLButtonElement>('.daneben')!.focus();
    await fixture.whenStable();
    expect(ebene()).toBeNull();
  });

  it('schließt mit „Schließen“ im Kopf und „Zum aktuellen Monat“ im Fuß', async () => {
    const { klicken, titel, ebene, knopf, element, gewaehlt } = await aufbauen();
    await klicken(titel());
    await klicken(knopf('Schließen'));
    expect(ebene()).toBeNull();

    await klicken(titel());
    await klicken(element.querySelector('.heute-ebene'));
    expect(ebene()).toBeNull();
    expect(gewaehlt()).toEqual(['2026-12']);
    expect(document.activeElement).toBe(titel());
  });

  it('nennt Monate und Knöpfe in der Sprache', async () => {
    await TestBed.inject(SpracheZustand).wechseln('en');
    const { klicken, titel, monate, knopf } = await aufbauen();
    expect(titel().getAttribute('aria-label')).toBe('March 2024, choose month');
    expect(knopf('Previous month: February 2024')).not.toBeNull();
    await klicken(titel());
    expect(monate()[2].querySelector('[aria-hidden="true"]')?.textContent?.trim()).toBe('Mar');
    expect(monate()[7].querySelector('.sr-only')?.textContent).toBe('August 2024, no transactions');
  });
});
