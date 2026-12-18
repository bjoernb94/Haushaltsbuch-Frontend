import { TestBed } from '@angular/core/testing';
import { FORMAT_SPEICHER, FormatZustand } from './format-zustand';
import { SpracheZustand } from './sprache-zustand';

describe('FormatZustand', () => {
  afterEach(() => localStorage.clear());

  it('folgt ohne gemerktes Format der Sprache', async () => {
    const format = TestBed.inject(FormatZustand);
    expect(format.aktuell()).toBe('de-DE');

    await TestBed.inject(SpracheZustand).wechseln('en');
    expect(format.aktuell()).toBe('en-GB');
  });

  it('startet mit dem gemerkten Format, unabhängig von der Sprache', async () => {
    localStorage.setItem(FORMAT_SPEICHER, 'en-US');
    const format = TestBed.inject(FormatZustand);
    expect(format.aktuell()).toBe('en-US');

    await TestBed.inject(SpracheZustand).wechseln('en');
    expect(format.aktuell()).toBe('en-US');
  });

  it('übersieht einen unbekannten gemerkten Wert', () => {
    localStorage.setItem(FORMAT_SPEICHER, 'fr-FR');
    expect(TestBed.inject(FormatZustand).aktuell()).toBe('de-DE');
  });

  it('übernimmt ein Format und merkt es sich', () => {
    const format = TestBed.inject(FormatZustand);
    format.uebernehmen('en-GB');
    expect(format.aktuell()).toBe('en-GB');
    expect(localStorage.getItem(FORMAT_SPEICHER)).toBe('en-GB');
  });

  it('vergisst das Format, danach folgt es wieder der Sprache', () => {
    const format = TestBed.inject(FormatZustand);
    format.uebernehmen('en-US');
    format.vergessen();
    expect(format.aktuell()).toBe('de-DE');
    expect(localStorage.getItem(FORMAT_SPEICHER)).toBeNull();
  });

  it('folgt einem Wechsel in einem anderen Tab', () => {
    const format = TestBed.inject(FormatZustand);
    const anderesTab = (wert: string | null) => {
      if (wert) {
        localStorage.setItem(FORMAT_SPEICHER, wert);
      } else {
        localStorage.removeItem(FORMAT_SPEICHER);
      }
      window.dispatchEvent(new StorageEvent('storage', { key: FORMAT_SPEICHER, newValue: wert }));
    };

    anderesTab('en-US');
    expect(format.aktuell()).toBe('en-US');

    anderesTab(null);
    expect(format.aktuell()).toBe('de-DE');
  });

  it('gilt ohne Speicher nur in diesem Tab', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('gesperrt');
    });
    const format = TestBed.inject(FormatZustand);
    format.uebernehmen('en-US');
    expect(format.aktuell()).toBe('en-US');
    vi.restoreAllMocks();
  });
});
