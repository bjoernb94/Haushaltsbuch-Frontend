import { TestBed } from '@angular/core/testing';
import { Kategoriefarbe } from '../../core/api/api';
import { Farbwahl } from './farbwahl';

describe('Farbwahl', () => {
  async function aufbauen(wert: Kategoriefarbe = 'BLAU') {
    const fixture = TestBed.createComponent(Farbwahl);
    fixture.componentRef.setInput('wert', wert);
    fixture.componentRef.setInput('gruppe', 'farbe');
    const gewaehlt: Kategoriefarbe[] = [];
    fixture.componentInstance.gewaehlt.subscribe((f) => gewaehlt.push(f));
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    return { fixture, element, gewaehlt };
  }

  it('zeigt die zwölf Farben der Palette als Radio-Knöpfe, die gewählte in der Legende', async () => {
    const { element } = await aufbauen();
    const knoepfe = [...element.querySelectorAll<HTMLInputElement>('input[type=radio]')];
    expect(knoepfe).toHaveLength(12);
    expect(knoepfe[0].getAttribute('aria-label')).toBe('Grün');
    expect(knoepfe.filter((k) => k.checked).map((k) => k.value)).toEqual(['BLAU']);
    expect(element.querySelector('legend')?.textContent).toContain('Farbe');
    expect(element.querySelector('legend')?.textContent).toContain('Blau');
  });

  it('meldet die gewählte Farbe', async () => {
    const { element, gewaehlt } = await aufbauen();
    element.querySelector<HTMLInputElement>('input[value=GRAU]')!.click();
    expect(gewaehlt).toEqual(['GRAU']);
  });
});
