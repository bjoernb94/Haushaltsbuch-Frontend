import { HttpErrorResponse } from '@angular/common/http';
import { Benachrichtigungen } from '../../../core/benachrichtigungen/benachrichtigungen';
import { importFehlerMelden, istGelesen } from './import-meldungen';

const fehler = (status: number, code?: string) =>
  new HttpErrorResponse({ status, error: code ? { code } : null });

describe('import-meldungen', () => {
  const melden = vi.fn();
  const benachrichtigungen = { melden } as unknown as Benachrichtigungen;
  beforeEach(() => melden.mockClear());

  it('meldet Änderungen anderswo als Info und lässt neu laden', () => {
    for (const [code, schluessel] of [
      ['IMPORT_OFFEN', 'finanzen.import.meldung.offen'],
      ['IMPORT_NICHT_AENDERBAR', 'finanzen.import.meldung.nichtAenderbar'],
      ['NICHT_GEFUNDEN', 'finanzen.import.meldung.nichtGefunden'],
    ]) {
      expect(importFehlerMelden(benachrichtigungen, fehler(409, code))).toBe(true);
      expect(melden).toHaveBeenLastCalledWith({ art: 'info', titel: { schluessel } });
    }
  });

  it('meldet über 100 MB, über 500 MB im Haushalt und ohne Server dauerhaft, ohne neu zu laden', () => {
    for (const [code, schluessel] of [
      ['IMPORT_ZU_GROSS', 'finanzen.import.meldung.zuGross'],
      ['DATEIEN_IM_HAUSHALT_ZU_GROSS', 'finanzen.import.meldung.haushaltZuGross'],
    ]) {
      expect(importFehlerMelden(benachrichtigungen, fehler(413, code))).toBe(false);
      expect(melden).toHaveBeenLastCalledWith(
        expect.objectContaining({ art: 'fehler', text: { schluessel }, dauerhaft: true }),
      );
    }
    expect(importFehlerMelden(benachrichtigungen, fehler(0))).toBe(false);
    expect(melden).toHaveBeenLastCalledWith(
      expect.objectContaining({ text: { schluessel: 'finanzen.import.meldung.nichtErreichbar' } }),
    );
  });

  it('meldet nichts, wenn die Sitzung fort ist', () => {
    expect(importFehlerMelden(benachrichtigungen, fehler(401, 'NICHT_ANGEMELDET'))).toBe(false);
    expect(melden).not.toHaveBeenCalled();
  });

  it('kennt die Zustände, in denen nicht mehr hochgeladen wird', () => {
    expect(
      ['HOCHLADEN', 'LESEN', 'PRUEFEN', 'FEHLGESCHLAGEN', 'UEBERNOMMEN'].map((z) =>
        istGelesen(z as Parameters<typeof istGelesen>[0]),
      ),
    ).toEqual([false, true, true, true, false]);
  });
});
