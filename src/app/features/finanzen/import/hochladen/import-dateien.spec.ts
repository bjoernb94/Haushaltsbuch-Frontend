import { KontoimportDateiAntwort } from '../../../../core/api/api';
import {
  bereit,
  dazu,
  endung,
  endungen,
  HOECHSTENS_BYTE,
  neuPruefen,
  pruefen,
  sortiert,
  uebersprungen,
  vomBackend,
} from './import-dateien';

const datei = (name: string, groesse = 1000) =>
  new File([new Uint8Array(groesse)], name, { type: 'application/octet-stream' });

const IM_IMPORT: KontoimportDateiAntwort = {
  id: 'd1',
  name: 'Kontoauszug_2026-11.pdf',
  groesse: 184_000,
  format: 'PDF',
  ergebnis: null,
};

describe('import-dateien', () => {
  it('kennt die Endungen der Formate, CAMT.053 als XML', () => {
    expect(endungen(['CSV', 'PDF', 'CAMT_053'])).toEqual(['csv', 'pdf', 'xml']);
    expect(endung('Umsaetze.CSV')).toBe('csv');
    expect(endung('ohne-endung')).toBe('');
  });

  it('überspringt fremdes Format, über 10 MB und leere Dateien (IM-10)', () => {
    expect(pruefen('a.pdf', 1, ['CSV', 'PDF'])).toBeNull();
    expect(pruefen('a.xml', 1, ['CSV', 'PDF'])).toBe('format');
    expect(pruefen('a.docx', 1, ['CSV', 'PDF'])).toBe('format');
    expect(pruefen('a.pdf', HOECHSTENS_BYTE, ['PDF'])).toBeNull();
    expect(pruefen('a.pdf', HOECHSTENS_BYTE + 1, ['PDF'])).toBe('zuGross');
    expect(pruefen('a.pdf', 0, ['PDF'])).toBe('leer');
  });

  it('nimmt dieselbe Datei (Name und Größe) nur einmal, auch wenn sie schon im Import ist', () => {
    const vorher = [vomBackend(IM_IMPORT)];
    const liste = dazu(
      vorher,
      [
        datei('Kontoauszug_2026-11.pdf', 184_000),
        datei('umsaetze.csv', 15),
        datei('umsaetze.csv', 15),
        datei('umsaetze.csv', 16),
      ],
      ['CSV', 'PDF'],
    );
    expect(liste.map((d) => [d.name, d.groesse])).toEqual([
      ['Kontoauszug_2026-11.pdf', 184_000],
      ['umsaetze.csv', 15],
      ['umsaetze.csv', 16],
    ]);
    expect(liste[1].datei).toBeInstanceOf(File);
    expect(liste[1].id).toBeNull();
    expect(liste[1].schluessel).not.toBe(liste[2].schluessel);
  });

  it('übernimmt Dateien des Imports; laut IBAN eines anderen Kontos mit Grund und oben', () => {
    const fremd = vomBackend({
      ...IM_IMPORT,
      id: 'd2',
      name: 'fremd.pdf',
      ergebnis: 'ANDERES_KONTO',
    });
    expect(fremd).toMatchObject({ schluessel: 'd2', id: 'd2', datei: null, grund: 'anderesKonto' });
    const liste = sortiert([vomBackend(IM_IMPORT), ...dazu([], [datei('x.docx')], ['PDF']), fremd]);
    expect(liste.map((d) => d.name)).toEqual(['fremd.pdf', 'Kontoauszug_2026-11.pdf', 'x.docx']);
    expect(bereit(liste).map((d) => d.name)).toEqual(['Kontoauszug_2026-11.pdf']);
    expect(uebersprungen(liste).map((d) => d.name)).toEqual(['x.docx']);
  });

  it('prüft beim Wechsel des Kontos nur die Dateien im Browser neu', () => {
    const liste = [...dazu([], [datei('a.csv')], ['CSV', 'PDF']), vomBackend(IM_IMPORT)];
    expect(neuPruefen(liste, ['PDF']).map((d) => d.grund)).toEqual(['format', null]);
  });
});
