import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Observable, of, Subject, throwError } from 'rxjs';
import {
  KontoimportLoeschvorschauAntwort,
  UebernommenerImportAntwort,
} from '../../../core/api/api';
import { Benachrichtigungen } from '../../../core/benachrichtigungen/benachrichtigungen';
import { KontoimportService } from '../import/kontoimport.service';
import { IMPORTE, LOESCHVORSCHAU } from './import-testdaten';
import { KontoImporte } from './konto-importe';

const melden = vi.fn();

beforeEach(() => {
  melden.mockClear();
  // Gibt es in jsdom nicht; wie im Browser meldet das Schließen `close` erst in einer eigenen Task.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    if (this.open) {
      this.open = false;
      setTimeout(() => this.dispatchEvent(new Event('close')));
    }
  };
});

async function erstellen(
  importe: UebernommenerImportAntwort[],
  service: Partial<KontoimportService> = {},
  gemeinsam = false,
) {
  const loeschvorschau = vi.fn<(id: string) => Observable<KontoimportLoeschvorschauAntwort>>(() =>
    of(LOESCHVORSCHAU),
  );
  const verwerfen = vi.fn<(id: string) => Observable<void>>(() => of(undefined));
  TestBed.configureTestingModule({
    providers: [
      { provide: KontoimportService, useValue: { loeschvorschau, verwerfen, ...service } },
      { provide: Benachrichtigungen, useValue: { melden } },
    ],
  });
  const fixture = TestBed.createComponent(KontoImporte);
  fixture.componentRef.setInput('importe', importe);
  fixture.componentRef.setInput('gemeinsam', gemeinsam);
  const geloescht = vi.fn();
  fixture.componentInstance.geloescht.subscribe(geloescht);
  await fixture.whenStable();
  const el: HTMLElement = fixture.nativeElement;
  // Je Zeile Titel, Dateien und Umfang.
  const zeilen = () =>
    [...el.querySelectorAll('.zeile-text')].map((z) =>
      [...z.children].map((teil) => teil.textContent?.trim()).join(' | '),
    );
  const knopf = (label: string) => el.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`)!;
  const dialog = () => el.querySelector('dialog')!;
  const imDialog = (text: string) =>
    [...dialog().querySelectorAll('button')].find((b) => b.textContent?.trim() === text)!;
  const fragen = async (label = 'Import vom 20.12.2026 (umsaetze_dezember.csv) löschen') => {
    knopf(label).click();
    await fixture.whenStable();
  };
  return {
    fixture,
    el,
    zeilen,
    knopf,
    dialog,
    imDialog,
    fragen,
    loeschvorschau,
    verwerfen,
    geloescht,
  };
}

describe('KontoImporte', () => {
  it('fehlt ohne Importe ganz', async () => {
    const { el } = await erstellen([]);
    expect(el.querySelector('section')).toBeNull();
  });

  it('zeigt bis fünf Importe alle, ohne „Ältere Importe anzeigen“ (IL-1)', async () => {
    const { el, zeilen } = await erstellen(IMPORTE.slice(0, 5));
    expect(el.querySelector('h2')?.textContent?.trim()).toBe('Importe');
    expect(zeilen()).toHaveLength(5);
    expect(zeilen()[0]).toBe(
      'Import vom 20.12.2026 | umsaetze_dezember.csv | 7 Buchungen · 12/2026',
    );
    expect(el.textContent).not.toContain('Ältere Importe anzeigen');
  });

  it('zeigt ab sechs die fünf neuesten, die übrigen auf Wunsch mit dem Fokus auf dem ersten neuen (IL-2)', async () => {
    const { fixture, el, zeilen } = await erstellen(IMPORTE);
    expect(zeilen()).toHaveLength(5);
    const mehr = [...el.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'Ältere Importe anzeigen',
    )!;
    mehr.click();
    await fixture.whenStable();
    expect(zeilen()).toHaveLength(8);
    expect(zeilen()[7]).toBe(
      'Import vom 04.05.2026 | 42 Dateien | 1.065 Buchungen · 11/2022 – 04/2026',
    );
    expect(document.activeElement?.getAttribute('aria-label')).toBe(
      'Import vom 02.07.2026 (Kontoauszug_2026-06.pdf) löschen',
    );
    // Mit Datei oder Anzahl der Dateien, damit sich Importe vom selben Tag unterscheiden.
    expect(
      el.querySelector('[aria-label="Import vom 04.05.2026 (42 Dateien) löschen"]'),
    ).not.toBeNull();
    expect(el.textContent).not.toContain('Ältere Importe anzeigen');
  });

  it('holt die Rückfrage vom Backend, löscht nach „Import löschen“ und meldet es (IL-3)', async () => {
    const { fixture, el, dialog, imDialog, fragen, loeschvorschau, verwerfen, geloescht } =
      await erstellen(IMPORTE.slice(0, 2));
    await fragen();
    expect(loeschvorschau).toHaveBeenCalledWith('import-1');
    expect(dialog().open).toBe(true);
    expect(dialog().textContent).toContain('Import vom 20.12.2026 löschen?');
    expect(dialog().textContent).toContain(
      '5 Buchungen werden gelöscht, 2 von Hand erfasste bleiben.',
    );

    imDialog('Import löschen').click();
    await fixture.whenStable();
    expect(verwerfen).toHaveBeenCalledWith('import-1');
    expect(dialog().open).toBe(false);
    expect(melden).toHaveBeenCalledWith({
      art: 'erfolg',
      titel: {
        schluessel: 'gemeinsam.meldung.kontoimport.geloescht',
        parameter: { datum: { typ: 'datum', wert: '2026-12-20' } },
      },
    });
    expect(geloescht).toHaveBeenCalledWith('import-1');
    expect(document.activeElement).toBe(el.querySelector('h2'));
  });

  it('nennt bei einem gemeinsamen Konto alle im Haushalt', async () => {
    const { dialog, fragen } = await erstellen(IMPORTE.slice(0, 1), {}, true);
    await fragen();
    expect(dialog().textContent).toContain('für alle in deinem Haushalt gelöscht');
  });

  it('ändert bei „Abbrechen“ nichts', async () => {
    const { fixture, dialog, imDialog, fragen, verwerfen, geloescht } = await erstellen(
      IMPORTE.slice(0, 1),
    );
    await fragen();
    imDialog('Abbrechen').click();
    await new Promise((fertig) => setTimeout(fertig));
    await fixture.whenStable();
    expect(dialog().open).toBe(false);
    expect(verwerfen).not.toHaveBeenCalled();
    expect(geloescht).not.toHaveBeenCalled();
  });

  it('löscht bei einem Doppelklick in der Rückfrage nur einmal', async () => {
    const verwerfen = vi.fn(() => new Subject<void>());
    const { imDialog, fragen } = await erstellen(IMPORTE.slice(0, 1), { verwerfen });
    await fragen();
    imDialog('Import löschen').click();
    imDialog('Import löschen').click();
    expect(verwerfen).toHaveBeenCalledTimes(1);
  });

  it('lässt die Rückfrage offen, solange gelöscht wird, und nach einem Fehler mit Toast', async () => {
    const antwort = new Subject<void>();
    const { fixture, dialog, imDialog, fragen, geloescht } = await erstellen(IMPORTE.slice(0, 1), {
      verwerfen: () => antwort,
    });
    await fragen();
    imDialog('Import löschen').click();
    fixture.detectChanges();
    expect(dialog().open).toBe(true);
    expect(imDialog('Wird gelöscht …')).toBeTruthy();

    antwort.error(new HttpErrorResponse({ status: 0 }));
    await fixture.whenStable();
    expect(dialog().open).toBe(true);
    expect(melden).toHaveBeenCalledWith({
      art: 'fehler',
      titel: {
        schluessel: 'gemeinsam.meldung.kontoimport.loeschenFehler',
        parameter: { datum: { typ: 'datum', wert: '2026-12-20' } },
      },
      text: { schluessel: 'gemeinsam.fehler.erneut.nichtErreichbar' },
    });
    expect(geloescht).not.toHaveBeenCalled();
  });

  it('meldet einen Fehler der Rückfrage als Toast und fragt nicht', async () => {
    const { dialog, fragen } = await erstellen(IMPORTE.slice(0, 1), {
      loeschvorschau: () => throwError(() => new HttpErrorResponse({ status: 0 })),
    });
    await fragen();
    expect(dialog().open).toBe(false);
    expect(melden).toHaveBeenCalledWith(
      expect.objectContaining({
        art: 'fehler',
        titel: expect.objectContaining({
          schluessel: 'gemeinsam.meldung.kontoimport.loeschenFehler',
        }),
      }),
    );
  });

  it('meldet einen inzwischen gelöschten Import (404) als Info, schließt und nimmt ihn heraus', async () => {
    const fort = new HttpErrorResponse({ status: 404, error: { code: 'NICHT_GEFUNDEN' } });
    const { fixture, dialog, imDialog, fragen, geloescht } = await erstellen(IMPORTE.slice(0, 1), {
      verwerfen: () => throwError(() => fort),
    });
    await fragen();
    imDialog('Import löschen').click();
    await fixture.whenStable();
    expect(dialog().open).toBe(false);
    expect(melden).toHaveBeenCalledWith({
      art: 'info',
      titel: {
        schluessel: 'gemeinsam.meldung.kontoimport.nichtGefunden',
        parameter: { datum: { typ: 'datum', wert: '2026-12-20' } },
      },
    });
    expect(geloescht).toHaveBeenCalledWith('import-1');
  });

  it('holt die Rückfrage nur einmal, solange sie lädt', async () => {
    const vorschau = new Subject<KontoimportLoeschvorschauAntwort>();
    const loeschvorschau = vi.fn(() => vorschau);
    const { fixture, knopf } = await erstellen(IMPORTE.slice(0, 2), { loeschvorschau });
    knopf('Import vom 20.12.2026 (umsaetze_dezember.csv) löschen').click();
    fixture.detectChanges();
    expect(
      knopf('Import vom 20.12.2026 (umsaetze_dezember.csv) löschen').getAttribute('aria-busy'),
    ).toBe('true');
    knopf('Import vom 02.12.2026 (Kontoauszug_2026-11.pdf) löschen').click();
    expect(loeschvorschau).toHaveBeenCalledTimes(1);
  });
});
