import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { KontostandFrage } from './kontostand-frage';
import { FRAGE, VERGLEICH } from './vorschau-testdaten';

// Die Karte selbst; wie sie mit der Vorschau zusammenspielt, prüft import-vorschau.spec.ts.

async function erstellen(frage = FRAGE) {
  const fixture = TestBed.createComponent(KontostandFrage);
  fixture.componentRef.setInput('frage', frage);
  fixture.componentRef.setInput('waehrung', 'EUR');
  const geaendert = vi.fn();
  fixture.componentInstance.geaendert.subscribe(geaendert);
  await fixture.whenStable();
  const el: HTMLElement = fixture.nativeElement;
  const eingeben = async (wert: string) => {
    const feld = el.querySelector<HTMLInputElement>('#kontostand-betrag')!;
    feld.value = wert;
    feld.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  };
  return { fixture, el, karte: fixture.componentInstance, geaendert, eingeben };
}

describe('KontostandFrage', () => {
  it('meldet einen Betrag, der sich nicht lesen lässt, nicht und sendet ihn nicht', async () => {
    const { karte, geaendert, eingeben } = await erstellen();
    await eingeben('abc');
    expect(geaendert).not.toHaveBeenCalled();
    expect(karte.entscheidung()).toBeNull();
    await eingeben('1.250,00');
    expect(geaendert).toHaveBeenCalledTimes(1);
    expect(karte.entscheidung()).toEqual({ kontostandAntwort: null, kontostandBetrag: '1250' });
  });

  it('nimmt nur Feldfehler zum Kontostand an', async () => {
    const { karte } = await erstellen();
    const fehler = (feld: string) =>
      new HttpErrorResponse({
        status: 400,
        error: { code: 'VALIDIERUNG', felder: [{ feld, code: 'NotNull', parameter: {} }] },
      });
    expect(karte.antwort(fehler('dateien[0].auswahl'))).toBe(false);
    expect(karte.antwort(fehler('kontostandBetrag'))).toBe(true);
  });

  it('zeigt eine gespeicherte Antwort „Nein“ mit Betrag wieder', async () => {
    const { el, karte } = await erstellen({
      ...VERGLEICH,
      antwort: 'NEIN',
      betrag: '1500',
      beantwortet: true,
    });
    expect(el.querySelector<HTMLInputElement>('input[value="NEIN"]')!.checked).toBe(true);
    expect(el.querySelector<HTMLInputElement>('#kontostand-betrag')!.value).toBe('1.500,00');
    expect(karte.entscheidung()).toEqual({ kontostandAntwort: 'NEIN', kontostandBetrag: '1500' });
  });
});
