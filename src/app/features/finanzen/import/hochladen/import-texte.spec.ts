import { testText } from '../../../../core/sprache/sprache-testdaten';
import { dazu, vomBackend } from './import-dateien';
import {
  anzahlBereit,
  artenText,
  formateText,
  groesseText,
  Textumgebung,
  uebersprungenText,
  zeilen,
} from './import-texte';

const datei = (name: string, groesse: number) => new File([new Uint8Array(groesse)], name);

describe('import-texte', () => {
  const u: Textumgebung = { text: testText, format: 'de-DE', sprache: 'de' };

  it('zählt Formate und Größen wie im Canvas', () => {
    expect(formateText(['CSV', 'PDF'], 'oder', u)).toBe('CSV oder PDF');
    expect(formateText(['CSV', 'PDF', 'CAMT_053'], 'und', u)).toBe('CSV, PDF und XML');
    expect(groesseText(184 * 1024, u)).toBe('184 KB');
    expect(groesseText(100, u)).toBe('1 KB');
    expect(groesseText(9.4 * 1024 * 1024, u)).toBe('9,4 MB');
  });

  it('fasst die Auswahl zusammen: Anzahl, Arten und Größe, übersprungene mit Namen bis zwei', () => {
    const liste = dazu(
      [],
      [
        datei('a.pdf', 3 * 1024 * 1024),
        datei('b.pdf', 1024 * 1024),
        datei('c.csv', 1024 * 1024),
        datei('Zinsen.docx', 10),
      ],
      ['CSV', 'PDF'],
    );
    expect(anzahlBereit(liste, u)).toBe('3 Dateien bereit');
    expect(artenText(liste, u)).toBe('2 PDF, 1 CSV · 5 MB');
    expect(uebersprungenText(liste, ['CSV', 'PDF'], u)).toBe(
      '1 Datei wird übersprungen: Zinsen.docx. Möglich sind CSV und PDF bis 10 MB.',
    );
    const viele = dazu(liste, [datei('x.txt', 1), datei('y.txt', 1)], ['CSV', 'PDF']);
    expect(uebersprungenText(viele, ['CSV', 'PDF'], u)).toBe(
      '3 Dateien werden übersprungen. Möglich sind CSV und PDF bis 10 MB.',
    );
    expect(anzahlBereit([], u)).toBe('Keine Datei bereit');
    expect(artenText([], u)).toBeNull();
    expect(uebersprungenText(liste.slice(0, 1), ['PDF'], u)).toBeNull();
  });

  it('zeigt je Zeile Art und Größe oder den Grund', () => {
    const liste = [
      vomBackend({
        id: 'd1',
        name: 'fremd.pdf',
        groesse: 10,
        format: 'PDF',
        ergebnis: 'ANDERES_KONTO',
      }),
      ...dazu([], [datei('a.pdf', 184 * 1024), datei('leer.csv', 0)], ['CSV', 'PDF']),
    ];
    expect(zeilen(liste, u).map(({ name, info, grund }) => [name, info, grund])).toEqual([
      ['fremd.pdf', null, 'Gehört laut IBAN zu einem anderen Konto.'],
      ['a.pdf', 'PDF · 184 KB', null],
      ['leer.csv', null, 'Die Datei ist leer, wird übersprungen.'],
    ]);
  });
});
