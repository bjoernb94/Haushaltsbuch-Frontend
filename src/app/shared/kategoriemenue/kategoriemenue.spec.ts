import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { KategorieAntwort } from '../../core/api/api';
import { Benachrichtigungen } from '../../core/benachrichtigungen/benachrichtigungen';
import { testKategorie } from '../../core/kategorien/kategorie-testdaten';
import { KategorieService } from '../../core/kategorien/kategorie.service';
import { Kategoriemenue } from './kategoriemenue';

const KATALOG: KategorieAntwort[] = [
  testKategorie({ id: 'z', name: 'Zoo' }),
  testKategorie({ id: 'w', schluessel: 'WOHNEN', name: null, farbe: 'BRAUN' }),
  testKategorie({ id: 'g', schluessel: 'GEHALT', name: null, art: 'EINNAHME', farbe: 'GRUEN' }),
  testKategorie({ id: 'k', name: 'Kino', ausgeblendet: true }),
  testKategorie({ id: 'v', name: 'Nur Vertrag', fuerBuchungen: false, fuerVertraege: true }),
];
const NEU = testKategorie({ id: 'neu', name: 'Weihnachten' });

describe('Kategoriemenue', () => {
  const anlegen = vi.fn();

  // jsdom kennt showModal nicht.
  beforeAll(() => {
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
      this.open = true;
    };
    HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
      this.open = false;
    };
  });

  async function aufbauen(art: 'AUSGABE' | 'EINNAHME' | null = 'AUSGABE') {
    anlegen.mockReset();
    anlegen.mockReturnValue(of(NEU));
    TestBed.configureTestingModule({
      providers: [
        { provide: Benachrichtigungen, useValue: { melden: vi.fn() } },
        { provide: KategorieService, useValue: { anlegen } },
      ],
    });
    const fixture = TestBed.createComponent(Kategoriemenue);
    fixture.componentRef.setInput('kategorien', KATALOG);
    fixture.componentRef.setInput('anzahl', 2);
    fixture.componentRef.setInput('art', art);
    const ereignisse: string[] = [];
    fixture.componentInstance.gewaehlt.subscribe((id) => ereignisse.push(`gewaehlt:${id}`));
    fixture.componentInstance.angelegt.subscribe((k) => ereignisse.push(`angelegt:${k.id}`));
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const knopf = element.querySelector<HTMLButtonElement>('button.knopf-menue')!;
    const eintraege = () => [...element.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')];
    const eintrag = (text: string) => eintraege().find((e) => e.textContent?.trim() === text)!;
    const oeffnen = async () => {
      knopf.click();
      await fixture.whenStable();
    };
    const taste = async (key: string) => {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      (document.activeElement ?? element).dispatchEvent(event);
      await fixture.whenStable();
      return event;
    };
    return { fixture, element, knopf, eintraege, eintrag, oeffnen, taste, ereignisse };
  }

  afterEach(() => document.body.replaceChildren());

  it('zeigt die Kategorien für Buchungen nach Art, die Richtung zuerst, ohne ausgeblendete', async () => {
    const { element, knopf, eintraege, oeffnen } = await aufbauen('EINNAHME');
    expect(knopf.getAttribute('aria-expanded')).toBe('false');
    await oeffnen();
    expect(knopf.getAttribute('aria-expanded')).toBe('true');
    const gruppen = [...element.querySelectorAll('[role="group"]')].map((g) =>
      g.getAttribute('aria-label'),
    );
    expect(gruppen).toEqual(['Einnahmen', 'Ausgaben', 'Weitere']);
    expect(eintraege().map((e) => e.textContent?.trim())).toEqual([
      'Gehalt',
      'Wohnen',
      'Zoo',
      'Ohne Kategorie lassen',
      'Neue Kategorie anlegen …',
    ]);
    expect(element.querySelector('[role="menu"]')?.getAttribute('aria-label')).toBe(
      '2 Buchungen zuordnen',
    );
    expect(document.activeElement).toBe(eintraege()[0]);
  });

  it('ordnet mit einem Klick zu, „Ohne Kategorie lassen“ mit null; der Fokus geht zurück', async () => {
    const { fixture, knopf, eintrag, oeffnen, ereignisse, eintraege } = await aufbauen();
    await oeffnen();
    eintrag('Wohnen').click();
    await oeffnen();
    eintrag('Ohne Kategorie lassen').click();
    await fixture.whenStable();
    expect(ereignisse).toEqual(['gewaehlt:w', 'gewaehlt:null']);
    expect(eintraege()).toEqual([]);
    expect(document.activeElement).toBe(knopf);
  });

  it('bietet ohne gemeinsame Richtung kein Anlegen', async () => {
    const { eintraege, oeffnen } = await aufbauen(null);
    await oeffnen();
    expect(eintraege().map((e) => e.textContent?.trim())).not.toContain('Neue Kategorie anlegen …');
  });

  it('bewegt den Fokus mit Pfeilen, Pos1 und Ende; Esc schließt, ohne die Auswahl zu beenden', async () => {
    const { knopf, eintraege, oeffnen, taste } = await aufbauen();
    await oeffnen();
    await taste('ArrowUp');
    expect(document.activeElement).toBe(eintraege().at(-1));
    await taste('ArrowDown');
    expect(document.activeElement).toBe(eintraege()[0]);
    await taste('End');
    expect(document.activeElement).toBe(eintraege().at(-1));
    await taste('Home');
    expect(document.activeElement).toBe(eintraege()[0]);
    // Andere Tasten ändern nichts.
    expect((await taste('a')).defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(eintraege()[0]);
    const weiter = vi.fn();
    document.body.addEventListener('keydown', weiter);
    const esc = await taste('Escape');
    expect(esc.defaultPrevented).toBe(true);
    expect(weiter).not.toHaveBeenCalled();
    expect(eintraege()).toEqual([]);
    expect(document.activeElement).toBe(knopf);
  });

  it('schließt, wenn es gesperrt wird', async () => {
    const { fixture, knopf, eintraege, oeffnen } = await aufbauen();
    await oeffnen();
    fixture.componentRef.setInput('gesperrt', true);
    await fixture.whenStable();
    expect(eintraege()).toEqual([]);
    expect(knopf.disabled).toBe(true);
  });

  it('legt im Dialog eine Kategorie an, meldet sie und ordnet sie zu', async () => {
    const { fixture, element, eintrag, oeffnen, ereignisse } = await aufbauen();
    await oeffnen();
    eintrag('Neue Kategorie anlegen …').click();
    await fixture.whenStable();
    const dialog = element.querySelector('dialog')!;
    expect(dialog.open).toBe(true);
    expect(dialog.querySelector('p')?.textContent?.trim()).toBe('Für 2 Buchungen, als Ausgabe.');
    const name = dialog.querySelector<HTMLInputElement>('input[type="text"], input:not([type])')!;
    name.value = 'Weihnachten';
    name.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    [...dialog.querySelectorAll<HTMLButtonElement>('button')]
      .find((b) => b.textContent?.trim() === 'Anlegen')!
      .click();
    await fixture.whenStable();
    expect(anlegen).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Weihnachten', art: 'AUSGABE', fuerBuchungen: true }),
    );
    expect(ereignisse).toEqual(['angelegt:neu', 'gewaehlt:neu']);
    expect(dialog.open).toBe(false);
  });

  it('schließt über den Knopf und mit Tab, dann ohne den Fokus zu setzen', async () => {
    const { knopf, eintraege, oeffnen, taste } = await aufbauen();
    await oeffnen();
    await oeffnen();
    expect(eintraege()).toEqual([]);
    expect(document.activeElement).toBe(knopf);
    await oeffnen();
    const erster = eintraege()[0];
    expect(document.activeElement).toBe(erster);
    await taste('Tab');
    expect(eintraege()).toEqual([]);
    expect(document.activeElement).not.toBe(knopf);
  });

  it('bricht den Dialog ab, Esc darin beendet nicht die Auswahl', async () => {
    const { fixture, element, knopf, eintrag, oeffnen, ereignisse } = await aufbauen();
    await oeffnen();
    eintrag('Neue Kategorie anlegen …').click();
    await fixture.whenStable();
    const dialog = element.querySelector('dialog')!;
    const weiter = vi.fn();
    document.body.addEventListener('keydown', weiter);
    dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(weiter).not.toHaveBeenCalled();
    dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true }));
    expect(weiter).toHaveBeenCalledOnce();
    dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
    await fixture.whenStable();
    expect(dialog.open).toBe(false);
    expect(document.activeElement).toBe(knopf);
    expect(ereignisse).toEqual([]);
  });
});
