import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Sitzung, SitzungZustand } from '../../core/sitzung/sitzung';
import { SitzungWarnung } from './sitzung-warnung';

describe('SitzungWarnung', () => {
  let fixture: ComponentFixture<SitzungWarnung>;
  let element: HTMLElement;
  const zustand = signal<SitzungZustand>('aktiv');
  const restSekunden = signal(0);
  const verlaengert = signal(false);
  const sitzung = {
    zustand,
    restSekunden,
    verlaengert,
    bleiben: vi.fn(),
    abmelden: vi.fn(() => Promise.resolve()),
  };

  beforeEach(async () => {
    // Gibt es in jsdom nicht.
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
    };
    HTMLDialogElement.prototype.close = function () {
      this.open = false;
    };
    zustand.set('aktiv');
    restSekunden.set(0);
    verlaengert.set(false);
    sitzung.bleiben.mockReset();
    sitzung.abmelden.mockClear();
    await TestBed.configureTestingModule({
      imports: [SitzungWarnung],
      providers: [{ provide: Sitzung, useValue: sitzung }],
    }).compileComponents();
    fixture = TestBed.createComponent(SitzungWarnung);
    element = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  const dialog = () => element.querySelector('dialog')!;
  const knopf = (text: string) =>
    [...element.querySelectorAll('button')].find((b) => b.textContent?.trim() === text)!;

  async function warnen(sekunden: number) {
    restSekunden.set(sekunden);
    zustand.set('warnung');
    await fixture.whenStable();
  }

  it('ist ohne Warnung geschlossen und leer', () => {
    expect(dialog().open).toBe(false);
    expect(element.querySelector('h2')).toBeNull();
  });

  it('öffnet sich mit Countdown und dem Fokus auf „Angemeldet bleiben“', async () => {
    await warnen(120);

    expect(dialog().open).toBe(true);
    expect(element.querySelector('h2')?.textContent).toBe('Du wirst gleich abgemeldet');
    expect(element.querySelector('strong')?.textContent).toBe('2:00 Minuten');
    expect(document.activeElement).toBe(knopf('Angemeldet bleiben'));

    restSekunden.set(65);
    await fixture.whenStable();
    expect(element.querySelector('strong')?.textContent).toBe('1:05 Minuten');
    expect(dialog().open).toBe(true);
  });

  it('schließt, sobald die Sitzung verlängert ist', async () => {
    await warnen(100);
    zustand.set('aktiv');
    await fixture.whenStable();
    expect(dialog().open).toBe(false);
  });

  it('„Angemeldet bleiben“ verlängert und zeigt, dass es läuft', async () => {
    await warnen(100);
    knopf('Angemeldet bleiben').click();
    expect(sitzung.bleiben).toHaveBeenCalledOnce();

    verlaengert.set(true);
    await fixture.whenStable();
    // Lädt: Der Text nennt den Vorgang, der Knopf behält den Fokus (Design System: Knopf).
    expect(knopf('Wird verlängert …').getAttribute('aria-busy')).toBe('true');
  });

  it('Esc bleibt angemeldet, statt nur zu schließen', async () => {
    await warnen(100);
    const esc = new Event('cancel', { cancelable: true });
    dialog().dispatchEvent(esc);

    expect(esc.defaultPrevented).toBe(true);
    expect(sitzung.bleiben).toHaveBeenCalledOnce();
  });

  it('Abmelden meldet über die Sitzung ab', async () => {
    await warnen(100);
    knopf('Abmelden').click();
    expect(sitzung.abmelden).toHaveBeenCalledOnce();
  });
});
