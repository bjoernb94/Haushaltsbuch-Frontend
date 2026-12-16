import { TestBed } from '@angular/core/testing';
import { Chip, ChipTon } from './chip';

describe('Chip', () => {
  it('trägt seinen Ton als Attribut für die Farbe', async () => {
    for (const ton of ['warnung', 'info', 'erfolg', 'neutral'] satisfies ChipTon[]) {
      const fixture = TestBed.createComponent(Chip);
      fixture.componentRef.setInput('ton', ton);
      await fixture.whenStable();
      expect((fixture.nativeElement as HTMLElement).getAttribute('data-ton')).toBe(ton);
    }
  });
});

describe('Chip mit Symbol', () => {
  it('zeigt das Warnsymbol nur, wenn es gesetzt ist, und versteckt es vor Screenreadern', async () => {
    const fixture = TestBed.createComponent(Chip);
    fixture.componentRef.setInput('ton', 'warnung');
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('svg')).toBeNull();

    fixture.componentRef.setInput('symbol', 'warnung');
    await fixture.whenStable();
    expect(element.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
  });
});
