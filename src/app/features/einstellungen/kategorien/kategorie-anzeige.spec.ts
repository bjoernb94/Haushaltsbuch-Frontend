import { testText } from '../../../core/sprache/sprache-testdaten';
import { aufzaehlung, nutzungTexte, Umgebung, unterzeile } from './kategorie-anzeige';
import { TEST_KATALOG, testKategorie } from './kategorien-testdaten';

describe('kategorie-anzeige', () => {
  const u: Umgebung = { text: testText, format: 'de-DE', sprache: 'de' };
  const nutzung = { buchungen: 1234, vertraege: 1, regeln: 2 };

  it('nennt nur die Nutzung gebuchter Komponenten', () => {
    expect(nutzungTexte(nutzung, 'beide', u)).toEqual(['1.234 Buchungen', '1 Vertrag', '2 Regeln']);
    expect(nutzungTexte(nutzung, 'vertraege', u)).toEqual(['1 Vertrag']);
    expect(nutzungTexte(nutzung, 'finanzen', u)).toEqual(['1.234 Buchungen', '2 Regeln']);
    expect(nutzungTexte({ buchungen: 0, vertraege: 3, regeln: 0 }, 'beide', u, true)).toEqual([
      '3 Verträgen',
    ]);
  });

  it('zählt in der Sprache auf', () => {
    expect(aufzaehlung(['36 Buchungen', '3 Verträge', '2 Regeln'], 'de')).toBe(
      '36 Buchungen, 3 Verträge und 2 Regeln',
    );
  });

  it('zeigt unter dem Namen die Verwendung oder ob es eine Standardkategorie ist', () => {
    expect(unterzeile(TEST_KATALOG[0], 'beide', testText)).toBe('Für Buchungen und Verträge');
    expect(unterzeile(TEST_KATALOG[1], 'beide', testText)).toBe('Für Buchungen');
    expect(
      unterzeile(testKategorie({ fuerBuchungen: false, fuerVertraege: true }), 'beide', testText),
    ).toBe('Für Verträge');
    expect(unterzeile(TEST_KATALOG[0], 'vertraege', testText)).toBe('Standardkategorie');
    expect(unterzeile(TEST_KATALOG[2], 'finanzen', testText)).toBe('Eigene Kategorie');
  });
});
