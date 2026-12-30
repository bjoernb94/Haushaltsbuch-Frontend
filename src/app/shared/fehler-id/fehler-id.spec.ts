import { TestBed } from '@angular/core/testing';
import { FehlerId } from './fehler-id';

const ID = '4bf92f3577b34da6a3ce929d0e0e4736';

describe('FehlerId', () => {
  afterEach(() => {
    vi.useRealTimers();
    // Die eigene Eigenschaft weg, dann gilt wieder die des Browsers.
    Reflect.deleteProperty(navigator, 'clipboard');
  });

  async function aufbauen(writeText?: (text: string) => Promise<void>) {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: writeText ? { writeText } : undefined,
    });
    const fixture = TestBed.createComponent(FehlerId);
    fixture.componentRef.setInput('id', ID);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    return {
      fixture,
      element,
      knopf: () => element.querySelector<HTMLButtonElement>('button.kopieren'),
      ansage: () => element.querySelector('[aria-live="polite"]')?.textContent?.trim(),
    };
  }

  it('zeigt die ID ganz unter der Beschriftung', async () => {
    const { element, knopf } = await aufbauen(() => Promise.resolve());
    expect(element.querySelector('.kopf')?.textContent).toContain('Fehler-ID');
    expect(element.querySelector('.id')?.textContent).toBe(ID);
    expect(knopf()?.getAttribute('aria-label')).toBe('Fehler-ID kopieren');
    expect(knopf()?.textContent?.trim()).toBe('Kopieren');
  });

  it('kopiert die ID, sagt es an und zeigt 2 s lang „Kopiert“', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    const { fixture, knopf, ansage } = await aufbauen(writeText);
    vi.useFakeTimers();
    knopf()!.click();
    await vi.waitFor(() => expect(writeText).toHaveBeenCalledWith(ID));
    await Promise.resolve();
    fixture.detectChanges();
    expect(knopf()?.textContent?.trim()).toBe('Kopiert');
    expect(ansage()).toBe('Fehler-ID kopiert');

    vi.advanceTimersByTime(2000);
    fixture.detectChanges();
    expect(knopf()?.textContent?.trim()).toBe('Kopieren');
    expect(ansage()).toBe('');
  });

  it('bleibt bei „Kopieren“, wenn der Browser das Kopieren verweigert', async () => {
    const { fixture, knopf } = await aufbauen(() => Promise.reject(new Error('nein')));
    knopf()!.click();
    await fixture.whenStable();
    expect(knopf()?.textContent?.trim()).toBe('Kopieren');
  });

  it('hat ohne Zwischenablage keinen Knopf, die ID bleibt', async () => {
    const { element, knopf } = await aufbauen();
    expect(knopf()).toBeNull();
    expect(element.querySelector('.id')?.textContent).toBe(ID);
  });
});
