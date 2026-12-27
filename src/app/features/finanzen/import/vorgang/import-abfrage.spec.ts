import { BehaviorSubject, of, Subscription, throwError } from 'rxjs';
import { Importzustand, KontoimportAntwort } from '../../../../core/api/api';
import { Abfrage, abfragen, FRIST_MS, sichtbarkeit, TAKT_MS } from './import-abfrage';

const IMPORT: KontoimportAntwort = {
  id: 'i1',
  bankkontoId: 'giro',
  zustand: 'LESEN',
  dateien: [],
  dateienGelesen: 0,
  dateienGesamt: 3,
};

describe('abfragen', () => {
  let abo: Subscription | undefined;
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    abo?.unsubscribe();
    vi.useRealTimers();
  });

  function starten(zustaende: Importzustand[], sichtbar = new BehaviorSubject(true)) {
    let n = 0;
    const laden = vi.fn(() => {
      const zustand = zustaende[Math.min(n, zustaende.length - 1)];
      return of({ ...IMPORT, zustand, dateienGelesen: n++ });
    });
    const werte: Abfrage[] = [];
    let fertig = false;
    abo = abfragen(laden, sichtbar).subscribe({
      next: (w) => werte.push(w),
      complete: () => (fertig = true),
    });
    return { laden, werte, sichtbar, fertig: () => fertig };
  }

  it('fragt sofort und dann alle 2 Sekunden ab, bis nicht mehr gelesen wird', () => {
    const { laden, werte, fertig } = starten(['LESEN', 'LESEN', 'PRUEFEN']);
    expect(laden).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(TAKT_MS - 1);
    expect(laden).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    expect(laden).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(TAKT_MS);
    expect(werte.map((w) => w.import?.zustand)).toEqual(['LESEN', 'LESEN', 'PRUEFEN']);
    expect(fertig()).toBe(true);
    vi.advanceTimersByTime(10 * TAKT_MS);
    expect(laden).toHaveBeenCalledTimes(3);
  });

  it('fragt einen Import, der nicht gelesen wird, nur einmal ab', () => {
    const { laden, fertig } = starten(['FEHLGESCHLAGEN']);
    vi.advanceTimersByTime(10 * TAKT_MS);
    expect(laden).toHaveBeenCalledTimes(1);
    expect(fertig()).toBe(true);
  });

  it('fragt im Hintergrund-Tab nicht ab und sofort, wenn die Seite wieder sichtbar ist', () => {
    const { laden, sichtbar } = starten(['LESEN']);
    sichtbar.next(false);
    vi.advanceTimersByTime(10 * TAKT_MS);
    expect(laden).toHaveBeenCalledTimes(1);
    sichtbar.next(true);
    expect(laden).toHaveBeenCalledTimes(2);
  });

  it('hört nach 10 Minuten auf, der letzte Fortschritt bleibt', () => {
    const { laden, werte, fertig } = starten(['LESEN']);
    vi.advanceTimersByTime(FRIST_MS);
    const aufrufe = laden.mock.calls.length;
    expect(werte.at(-1)).toEqual({
      import: expect.objectContaining({ zustand: 'LESEN' }),
      dauert: true,
    });
    expect(werte.at(-1)!.import!.dateienGelesen).toBe(aufrufe - 1);
    expect(fertig()).toBe(true);
    vi.advanceTimersByTime(10 * TAKT_MS);
    expect(laden).toHaveBeenCalledTimes(aufrufe);
  });

  it('endet mit dem Fehler einer Abfrage', () => {
    const fehler = vi.fn();
    abo = abfragen(() => throwError(() => new Error('weg')), of(true)).subscribe({ error: fehler });
    expect(fehler).toHaveBeenCalled();
  });
});

describe('sichtbarkeit', () => {
  it('meldet den Stand sofort und jede Änderung einmal', () => {
    let zustand: DocumentVisibilityState = 'visible';
    vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => zustand);
    const werte: boolean[] = [];
    const abo = sichtbarkeit(document).subscribe((w) => werte.push(w));
    zustand = 'hidden';
    document.dispatchEvent(new Event('visibilitychange'));
    document.dispatchEvent(new Event('visibilitychange'));
    zustand = 'visible';
    document.dispatchEvent(new Event('visibilitychange'));
    abo.unsubscribe();
    expect(werte).toEqual([true, false, true]);
  });
});
