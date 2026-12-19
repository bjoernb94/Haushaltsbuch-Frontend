import { TestBed } from '@angular/core/testing';
import { InfoTitel } from './info-titel';

describe('InfoTitel', () => {
  async function aufbauen(titel: string) {
    const fixture = TestBed.createComponent(InfoTitel);
    fixture.componentRef.setInput('titel', titel);
    fixture.componentRef.setInput('saetze', ['Ein Satz.']);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    return {
      text: element.textContent.trim(),
      ende: element.querySelector('.ende')!.textContent.trim(),
      knopf: element.querySelector('.ende button')!.getAttribute('aria-label'),
    };
  }

  it('hält das ⓘ beim letzten Wort', async () => {
    expect(await aufbauen('Kosten pro Monat')).toEqual({
      text: 'Kosten pro Monat',
      ende: 'Monat',
      knopf: 'Info zu Kosten pro Monat',
    });
  });

  it('kommt mit einem einzelnen Wort aus', async () => {
    expect(await aufbauen('Preise')).toMatchObject({ text: 'Preise', ende: 'Preise' });
  });
});
