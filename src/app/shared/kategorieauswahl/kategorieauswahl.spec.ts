import { TestBed } from '@angular/core/testing';
import { Auswahlkategorie, FILTER_OHNE, Kategorieauswahl } from './kategorieauswahl';

const KATEGORIEN: Auswahlkategorie[] = [
  { id: 'z', schluessel: null, name: 'Zoo', art: 'AUSGABE', farbe: 'GELB', ausgeblendet: false },
  { id: 'w', schluessel: 'WOHNEN', name: null, art: 'AUSGABE', farbe: 'BLAU', ausgeblendet: false },
  {
    id: 'g',
    schluessel: 'GEHALT',
    name: null,
    art: 'EINNAHME',
    farbe: 'GRUEN',
    ausgeblendet: false,
  },
  { id: 'k', schluessel: null, name: 'Kino', art: 'AUSGABE', farbe: 'VIOLETT', ausgeblendet: true },
];

describe('Kategorieauswahl', () => {
  async function aufbauen(wert: string | null = null, fehler: string | null = null) {
    const fixture = TestBed.createComponent(Kategorieauswahl);
    fixture.componentRef.setInput('feldId', 'ersatz');
    fixture.componentRef.setInput('beschriftung', 'Ersatzkategorie');
    fixture.componentRef.setInput('kategorien', KATEGORIEN);
    fixture.componentRef.setInput('wert', wert);
    fixture.componentRef.setInput('fehler', fehler);
    const gewaehlt: string[] = [];
    fixture.componentInstance.gewaehlt.subscribe((id) => gewaehlt.push(id));
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const select = element.querySelector('select')!;
    return { element, select, gewaehlt };
  }

  it('gruppiert nach Art, sortiert nach Namen und lässt ausgeblendete weg', async () => {
    const { select, element } = await aufbauen();
    const gruppen = [...select.querySelectorAll('optgroup')].map((g) => ({
      titel: g.label,
      namen: [...g.querySelectorAll('option')].map((o) => o.textContent?.trim()),
    }));
    expect(gruppen).toEqual([
      { titel: 'Ausgaben', namen: ['Wohnen', 'Zoo'] },
      { titel: 'Einnahmen', namen: ['Gehalt'] },
    ]);
    expect(select.value).toBe('');
    expect(element.querySelector('label')?.textContent).toBe('Ersatzkategorie *');
    expect(element.querySelector('.im-feld')).toBeNull();
  });

  it('zeigt eine gewählte ausgeblendete Kategorie mit Hinweis und den Punkt im Feld', async () => {
    const { select, element } = await aufbauen('k');
    expect(select.selectedOptions[0].textContent?.trim()).toBe('Kino (ausgeblendet)');
    expect(element.querySelector('.im-feld')).not.toBeNull();
  });

  it('meldet die Wahl und zeigt Fehler am Feld', async () => {
    const { select, gewaehlt, element } = await aufbauen(null, 'Bitte wählen.');
    select.value = 'w';
    select.dispatchEvent(new Event('change'));
    expect(gewaehlt).toEqual(['w']);
    expect(select.getAttribute('aria-invalid')).toBe('true');
    expect(element.querySelector(`#${select.getAttribute('aria-describedby')}`)?.textContent).toBe(
      'Bitte wählen.',
    );
  });

  it('ist optional mit „Ohne Kategorie“ vorn und der passenden Art zuerst', async () => {
    const fixture = TestBed.createComponent(Kategorieauswahl);
    fixture.componentRef.setInput('feldId', 'b-kategorie');
    fixture.componentRef.setInput('beschriftung', 'Kategorie');
    fixture.componentRef.setInput('kategorien', KATEGORIEN);
    fixture.componentRef.setInput('optional', true);
    fixture.componentRef.setInput('zuerst', 'EINNAHME');
    const gewaehlt: string[] = [];
    fixture.componentInstance.gewaehlt.subscribe((id) => gewaehlt.push(id));
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const select = element.querySelector('select')!;

    expect(element.querySelector('label')?.textContent?.replace(/\s+/g, ' ')).toBe(
      'Kategorie (optional)',
    );
    expect(select.options[0].textContent?.trim()).toBe('Ohne Kategorie');
    expect(select.value).toBe('');
    expect([...select.querySelectorAll('optgroup')].map((g) => g.label)).toEqual([
      'Einnahmen',
      'Ausgaben',
    ]);

    select.value = 'g';
    select.dispatchEvent(new Event('change'));
    select.value = '';
    select.dispatchEvent(new Event('change'));
    expect(gewaehlt).toEqual(['g', '']);
  });

  it('filtert mit „Alle Kategorien“ und „Ohne Kategorie“, Label nur für Screenreader, grün mit Wert', async () => {
    const fixture = TestBed.createComponent(Kategorieauswahl);
    fixture.componentRef.setInput('feldId', 'filter');
    fixture.componentRef.setInput('beschriftung', 'Nach Kategorie filtern');
    fixture.componentRef.setInput('kategorien', KATEGORIEN);
    fixture.componentRef.setInput('filter', true);
    fixture.componentRef.setInput('wert', null);
    const gewaehlt: string[] = [];
    fixture.componentInstance.gewaehlt.subscribe((id) => gewaehlt.push(id));
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const select = element.querySelector('select')!;

    expect(element.querySelector('label')?.classList.contains('sr-only')).toBe(true);
    expect([...select.options].slice(0, 2).map((o) => [o.value, o.textContent?.trim()])).toEqual([
      ['', 'Alle Kategorien'],
      [FILTER_OHNE, 'Ohne Kategorie'],
    ]);
    expect(element.querySelector('.feld')?.classList.contains('an')).toBe(false);

    fixture.componentRef.setInput('wert', FILTER_OHNE);
    await fixture.whenStable();
    expect(select.value).toBe(FILTER_OHNE);
    expect(element.querySelector('.feld')?.classList.contains('an')).toBe(true);

    select.value = 'w';
    select.dispatchEvent(new Event('change'));
    expect(gewaehlt).toEqual(['w']);
  });
});
