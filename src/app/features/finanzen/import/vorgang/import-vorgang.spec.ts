import { HttpErrorResponse } from '@angular/common/http';
import { Location } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { NEVER, Observable, of, Subject, throwError } from 'rxjs';
import { KontoimportAntwort } from '../../../../core/api/api';
import { Benachrichtigungen } from '../../../../core/benachrichtigungen/benachrichtigungen';
import { Seitenaktionen } from '../../../../shared/seitenaktionen/seitenaktionen';
import { BankkontoService } from '../../bankkonto.service';
import { KONTO_DETAILS } from '../../konto-formular/konto-testdaten';
import { FRIST_MS, TAKT_MS } from './import-abfrage';
import { ImportVorgang } from './import-vorgang';
import { KontoimportService } from '../kontoimport.service';
import { VORSCHAU } from '../pruefen/vorschau-testdaten';

const melden = vi.fn();
beforeEach(() => {
  melden.mockClear();
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});
afterEach(() => vi.useRealTimers());

const KONTO = { ...KONTO_DETAILS, id: 'giro', name: 'Haushaltskonto' };

const LESEN: KontoimportAntwort = {
  id: 'i1',
  bankkontoId: 'giro',
  zustand: 'LESEN',
  dateien: [],
  dateienGelesen: 12,
  dateienGesamt: 50,
};

const problem = (status: number, code: string) =>
  throwError(() => new HttpErrorResponse({ status, error: { code } }));

async function erstellen({
  antworten = [LESEN],
  importe = {},
  state = null,
  konto = () => of(KONTO),
  uhr = false,
}: {
  /** Antworten der Abrufe nacheinander, die letzte wiederholt. */
  antworten?: (KontoimportAntwort | (() => Observable<KontoimportAntwort>))[];
  importe?: Partial<Record<keyof KontoimportService, (...a: never[]) => Observable<unknown>>>;
  state?: unknown;
  konto?: () => Observable<unknown>;
  /** Mit falscher Uhr: {@code stabil()} statt {@code whenStable()}, Zeit mit {@code vi.advanceTimersByTimeAsync}. */
  uhr?: boolean;
} = {}) {
  if (uhr) {
    vi.useFakeTimers();
  }
  let n = 0;
  const abrufen = vi.fn(() => {
    const a = antworten[Math.min(n++, antworten.length - 1)];
    return typeof a === 'function' ? a() : of(a);
  });
  const standard = {
    abrufen,
    lesen: vi.fn(() => of({ ...LESEN })),
    verwerfen: vi.fn(() => of(undefined)),
    vorschau: vi.fn(() => of(VORSCHAU)),
  };
  // Ersetzte Methoden ohne vi.fn() prüft kein Test über mock.
  const service = { ...standard, ...importe } as typeof standard;
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: BankkontoService, useValue: { abrufen: vi.fn(konto) } },
      { provide: KontoimportService, useValue: service },
      { provide: Benachrichtigungen, useValue: { melden } },
    ],
  });
  vi.spyOn(TestBed.inject(Location), 'getState').mockReturnValue(state);
  const navigieren = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  const fixture = TestBed.createComponent(ImportVorgang);
  fixture.componentRef.setInput('id', 'i1');
  const stabil = async (ms = 0) => {
    await vi.advanceTimersByTimeAsync(ms);
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();
  };
  if (uhr) {
    await stabil();
  } else {
    await fixture.whenStable();
  }
  const el: HTMLElement = fixture.nativeElement;
  const text = (e: Element | null) => e?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const knopf = (name: string) =>
    [...el.querySelectorAll('button')].find((b) => text(b) === name) as HTMLButtonElement;
  const klicken = async (name: string) => {
    knopf(name).click();
    await fixture.whenStable();
  };
  return { fixture, el, text, knopf, klicken, stabil, service, navigieren };
}

describe('ImportVorgang', () => {
  it('zeigt Konto und Fortschritt, solange gelesen wird (LE-1)', async () => {
    const { el, text } = await erstellen();
    expect(text(el.querySelector('h2'))).toBe('Haushaltskonto · ING');
    const balken = el.querySelector('[role="progressbar"]')!;
    expect(balken.getAttribute('aria-valuenow')).toBe('12');
    expect(balken.getAttribute('aria-valuemax')).toBe('50');
    expect(balken.getAttribute('aria-valuetext')).toBe('12 von 50 Dateien');
    expect(el.querySelector<HTMLElement>('.balken-fuellung')!.style.width).toBe('24%');
    expect(text(el.querySelector('.stand'))).toBe('12 von 50 Dateien');
    expect(text(el.querySelector('.hinweis'))).toContain('Du kannst diese Seite verlassen.');
    const aktionen = TestBed.inject(Seitenaktionen).aktionen();
    expect(aktionen?.titel).toBe('Kontoauszüge werden gelesen');
    expect(aktionen?.pfad?.text).toBe('Haushaltskonto');
  });

  it('zählt eine einzelne Datei in der Einzahl', async () => {
    const { el, text } = await erstellen({
      antworten: [{ ...LESEN, dateienGelesen: 0, dateienGesamt: 1 }],
    });
    expect(text(el.querySelector('.stand'))).toBe('0 von 1 Datei');
  });

  it('fragt weiter ab und zeigt danach die Vorschau', async () => {
    const { el, stabil, service } = await erstellen({
      antworten: [LESEN, { ...LESEN, zustand: 'PRUEFEN', dateienGelesen: 50 }],
      uhr: true,
    });
    expect(service.abrufen).toHaveBeenCalledTimes(1);
    await stabil(TAKT_MS);
    expect(service.abrufen).toHaveBeenCalledTimes(2);
    expect(el.querySelector('[role="progressbar"]')).toBeNull();
    expect(el.querySelector('app-import-vorschau .kennzahlen')).not.toBeNull();
    const aktionen = TestBed.inject(Seitenaktionen).aktionen();
    expect(aktionen?.titel).toBe('Import prüfen');
    expect(aktionen?.titelZusatz).toBe('Schritt 2 von 2');
    expect(aktionen?.eigeneLeiste).toBe(true);
    await stabil(10 * TAKT_MS);
    expect(service.abrufen).toHaveBeenCalledTimes(2);
  });

  it('hört nach 10 Minuten auf; „Erneut versuchen“ fragt wieder ab', async () => {
    const { el, text, knopf, stabil, service } = await erstellen({ uhr: true });
    await stabil(FRIST_MS);
    const aufrufe = service.abrufen.mock.calls.length;
    expect(text(el.querySelector('app-hinweis-box'))).toContain(
      'Das Lesen dauert länger als erwartet.',
    );
    expect(text(el.querySelector('.konto'))).toBe('Haushaltskonto · ING');
    await stabil(10 * TAKT_MS);
    expect(service.abrufen).toHaveBeenCalledTimes(aufrufe);
    knopf('Erneut versuchen').click();
    await stabil();
    expect(service.abrufen).toHaveBeenCalledTimes(aufrufe + 1);
    expect(el.querySelector('[role="progressbar"]')).not.toBeNull();
  });

  it('liest nach einem Fehlschlag erneut (FEHLGESCHLAGEN)', async () => {
    const { el, text, klicken, service } = await erstellen({
      antworten: [{ ...LESEN, zustand: 'FEHLGESCHLAGEN' }, LESEN],
    });
    expect(text(el.querySelector('app-hinweis-box'))).toContain(
      'Deine Kontoauszüge konnten nicht gelesen werden. Importiert wurde nichts.',
    );
    expect(TestBed.inject(Seitenaktionen).aktionen()?.titel).toBe('Kontoauszüge importieren');
    await klicken('Erneut versuchen');
    expect(service.lesen).toHaveBeenCalledWith('i1');
    expect(el.querySelector('[role="progressbar"]')).not.toBeNull();
  });

  it('meldet, wenn das Lesen nicht neu startet', async () => {
    const { klicken } = await erstellen({
      antworten: [{ ...LESEN, zustand: 'FEHLGESCHLAGEN' }],
      importe: { lesen: () => problem(500, 'INTERNER_FEHLER') },
    });
    await klicken('Erneut versuchen');
    expect(melden).toHaveBeenCalledWith(
      expect.objectContaining({ titel: { schluessel: 'finanzen.import.lesen.fehler' } }),
    );
  });

  it('führt zu Schritt 1, wenn eine Datei zu einem anderen Konto gehört (LE-4)', async () => {
    const { navigieren } = await erstellen({ antworten: [{ ...LESEN, zustand: 'HOCHLADEN' }] });
    expect(navigieren).toHaveBeenCalledWith(['/finanzen/importieren'], {
      queryParams: { konto: 'giro' },
      replaceUrl: true,
    });
  });

  it('fragt vor „Import abbrechen“ nach und kehrt zum Konto zurück (LE-3)', async () => {
    const { el, klicken, service, navigieren } = await erstellen();
    await klicken('Import abbrechen');
    expect(el.querySelector('dialog')!.open).toBe(true);
    await klicken('Abbrechen');
    expect(service.verwerfen).not.toHaveBeenCalled();
    await klicken('Import abbrechen');
    await klicken('Verwerfen');
    expect(service.verwerfen).toHaveBeenCalledWith('i1');
    expect(navigieren).toHaveBeenCalledWith(['/finanzen', 'konten', 'giro']);
  });

  it('kehrt zur Finanzübersicht zurück, wenn der Import dort begann', async () => {
    const { klicken, navigieren } = await erstellen({ state: { importAusUebersicht: true } });
    expect(TestBed.inject(Seitenaktionen).aktionen()?.pfad?.text).toBe('Finanzübersicht');
    await klicken('Import abbrechen');
    await klicken('Verwerfen');
    expect(navigieren).toHaveBeenCalledWith(['/finanzen']);
  });

  it('verwirft bei einem Doppelklick nur einmal', async () => {
    const verwerfen = vi.fn(() => NEVER);
    const { el, klicken } = await erstellen({ importe: { verwerfen } });
    await klicken('Import abbrechen');
    const knopf = [...el.querySelectorAll<HTMLButtonElement>('dialog button')].find(
      (b) => b.textContent?.trim() === 'Verwerfen',
    )!;
    knopf.click();
    knopf.click();
    expect(verwerfen).toHaveBeenCalledTimes(1);
  });

  it('bleibt, wenn das Verwerfen scheitert, und meldet es', async () => {
    const { el, klicken, navigieren } = await erstellen({
      importe: { verwerfen: () => problem(500, 'INTERNER_FEHLER') },
    });
    await klicken('Import abbrechen');
    await klicken('Verwerfen');
    expect(melden).toHaveBeenCalledWith(
      expect.objectContaining({ titel: { schluessel: 'finanzen.import.meldung.verwerfenFehler' } }),
    );
    expect(navigieren).not.toHaveBeenCalled();
    expect(el.querySelector('dialog')!.open).toBe(false);
  });

  it('zeigt einen Ladefehler mit „Erneut versuchen“', async () => {
    const { el, text, klicken, service } = await erstellen({
      antworten: [() => problem(500, 'INTERNER_FEHLER'), LESEN],
    });
    expect(text(el.querySelector('app-hinweis-box'))).toContain(
      'Deine Vorschau konnte nicht geladen werden.',
    );
    await klicken('Erneut versuchen');
    expect(service.abrufen).toHaveBeenCalledTimes(2);
    expect(el.querySelector('[role="progressbar"]')).not.toBeNull();
  });

  it('meldet einen Import, den es nicht mehr gibt, und kehrt zurück', async () => {
    const { navigieren } = await erstellen({
      antworten: [() => problem(404, 'NICHT_GEFUNDEN')],
      state: { importAusUebersicht: true },
    });
    expect(melden).toHaveBeenCalledWith({
      art: 'info',
      titel: { schluessel: 'finanzen.import.meldung.nichtGefunden' },
    });
    expect(navigieren).toHaveBeenCalledWith(['/finanzen'], { replaceUrl: true });
  });
  it('führt einen übernommenen Import ins Konto', async () => {
    const { navigieren } = await erstellen({ antworten: [{ ...LESEN, zustand: 'UEBERNOMMEN' }] });
    expect(navigieren).toHaveBeenCalledWith(['/finanzen', 'konten', 'giro'], { replaceUrl: true });
  });

  it('zeigt einen Ladefehler, wenn das Konto fehlt, und lädt nur das Konto neu', async () => {
    let versuch = 0;
    const { el, text, klicken, service } = await erstellen({
      konto: () => (versuch++ === 0 ? problem(500, 'INTERNER_FEHLER') : of(KONTO)),
    });
    expect(text(el.querySelector('app-hinweis-box'))).toContain(
      'Deine Vorschau konnte nicht geladen werden.',
    );
    await klicken('Erneut versuchen');
    expect(service.abrufen).toHaveBeenCalledTimes(1);
    expect(text(el.querySelector('h2'))).toBe('Haushaltskonto · ING');
  });

  it('lädt neu, wenn das Lesen inzwischen anderswo begonnen hat', async () => {
    const { el, klicken, service } = await erstellen({
      antworten: [{ ...LESEN, zustand: 'FEHLGESCHLAGEN' }, LESEN],
      importe: { lesen: () => problem(409, 'IMPORT_NICHT_AENDERBAR') },
    });
    await klicken('Erneut versuchen');
    expect(melden).not.toHaveBeenCalled();
    expect(service.abrufen).toHaveBeenCalledTimes(2);
    expect(el.querySelector('[role="progressbar"]')).not.toBeNull();
  });

  it('kehrt auch zurück, wenn der Import beim Verwerfen schon weg ist', async () => {
    const { klicken, navigieren } = await erstellen({
      importe: { verwerfen: () => problem(404, 'NICHT_GEFUNDEN') },
    });
    await klicken('Import abbrechen');
    await klicken('Verwerfen');
    expect(melden).not.toHaveBeenCalled();
    expect(navigieren).toHaveBeenCalledWith(['/finanzen', 'konten', 'giro']);
  });

  it('zeigt einen leeren Balken für einen Import ohne Dateien', async () => {
    const { el } = await erstellen({
      antworten: [{ ...LESEN, dateienGelesen: 0, dateienGesamt: 0 }],
    });
    expect(el.querySelector<HTMLElement>('.balken-fuellung')!.style.width).toBe('0%');
  });
  it('liest bei einem Doppelklick auf „Erneut versuchen“ nur einmal neu', async () => {
    const antwort = new Subject<KontoimportAntwort>();
    const lesen = vi.fn(() => antwort);
    const { knopf, fixture } = await erstellen({
      antworten: [{ ...LESEN, zustand: 'FEHLGESCHLAGEN' }, LESEN],
      importe: { lesen },
    });
    knopf('Erneut versuchen').click();
    knopf('Erneut versuchen').click();
    expect(lesen).toHaveBeenCalledTimes(1);
    antwort.next({ ...LESEN });
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('[role="progressbar"]')).not.toBeNull();
  });
  it('zeigt nach 10 Minuten im Hintergrund-Tab die Frist, ohne je abgefragt zu haben', async () => {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    const { el, text, stabil, service } = await erstellen({ uhr: true });
    expect(text(el.querySelector('.laedt'))).toBe('Wird geladen …');
    await stabil(FRIST_MS);
    expect(service.abrufen).not.toHaveBeenCalled();
    expect(text(el.querySelector('app-hinweis-box'))).toContain(
      'Das Lesen dauert länger als erwartet.',
    );
    expect(el.querySelector('.konto')).toBeNull();
  });
});
