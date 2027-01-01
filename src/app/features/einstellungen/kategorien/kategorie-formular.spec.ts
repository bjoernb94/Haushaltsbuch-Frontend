import { Standardnamen } from '../../../core/kategorien/kategorie-namen';
import { testText } from '../../../core/sprache/sprache-testdaten';
import {
  kategorieFehlerText,
  kategorieFeld,
  kategorieFeldId,
  kategoriePruefen,
} from './kategorie-formular';
import { leereWerte, werteAus } from './kategorie-werte';
import { TEST_KATALOG } from './kategorien-testdaten';

const ENGLISCH = {
  WOHNEN: 'Housing',
  LEBENSMITTEL: 'Groceries',
} as unknown as Standardnamen[number];

describe('kategorie-formular', () => {
  const pruefen = (
    angaben: Partial<Parameters<typeof kategoriePruefen>[0]> & {
      werte: Parameters<typeof kategoriePruefen>[0]['werte'];
    },
  ) =>
    kategoriePruefen({
      kategorie: null,
      katalog: TEST_KATALOG,
      gebucht: 'beide',
      standardnamen: [ENGLISCH],
      text: testText,
      ...angaben,
    }).map((f) => `${f.feld}:${f.code}`);

  it('ordnet Pfade den Feldern zu', () => {
    expect(kategorieFeld('schluessel')).toBe('name');
    expect(kategorieFeld('fuerVertraege')).toBe('verwendung');
    expect(kategorieFeld('art')).toBe('art');
    expect(kategorieFeld('farbe')).toBe('farbe');
    expect(kategorieFeld('ersatzId')).toBeUndefined();
    expect(kategorieFeldId('verwendung')).toBe('kategorie-fuer-buchungen');
  });

  it('verlangt einen Namen', () => {
    expect(pruefen({ werte: leereWerte(TEST_KATALOG, 'beide') })).toEqual(['name:NotNull']);
  });

  it('erkennt vergebene Namen ohne Groß- und Kleinschreibung, auch ausgeblendete und übersetzte', () => {
    const werte = leereWerte(TEST_KATALOG, 'beide');
    expect(pruefen({ werte: { ...werte, name: 'wohnen' } })).toEqual(['name:NameVergeben']);
    expect(pruefen({ werte: { ...werte, name: ' KINO ' } })).toEqual(['name:NameVergeben']);
    // Der Standardname in einer anderen Sprache ist auch vergeben.
    expect(pruefen({ werte: { ...werte, name: 'Groceries' } })).toEqual(['name:NameVergeben']);
    expect(pruefen({ werte: { ...werte, name: 'Garten' } })).toEqual([]);
  });

  it('verlangt auch beim Bearbeiten einen Namen, wo das Backend null erlaubt (Standardkategorie)', () => {
    const wohnen = TEST_KATALOG[0];
    expect(
      pruefen({ kategorie: wohnen, werte: { ...werteAus(wohnen, 'Wohnen'), name: ' ' } }),
    ).toEqual(['name:NotNull']);
  });

  it('übergeht Kategorien ohne Namen im Vergleich', () => {
    const ohne = { ...TEST_KATALOG[2], id: 'ohne', name: null };
    expect(
      pruefen({ katalog: [ohne], werte: { ...leereWerte([], 'beide'), name: 'Garten' } }),
    ).toEqual([]);
  });

  it('nimmt beim Bearbeiten die Kategorie selbst aus', () => {
    const wohnen = TEST_KATALOG[0];
    expect(pruefen({ kategorie: wohnen, werte: werteAus(wohnen, 'Housing') })).toEqual([]);
  });

  it('verlangt mit beiden Komponenten eine Verwendung', () => {
    const werte = { ...leereWerte(TEST_KATALOG, 'beide'), name: 'Garten', fuerBuchungen: false };
    expect(pruefen({ werte })).toEqual(['fuerBuchungen:MindestensEineVerwendung']);
  });

  it('hat eigene Texte für die Regeln der Kategorien', () => {
    const text = (feld: Parameters<typeof kategorieFehlerText>[0], code: string) =>
      kategorieFehlerText(feld, { feld, code, parameter: {} }, testText);
    expect(text('name', 'NotNull')).toBe('Bitte gib einen Namen ein.');
    expect(text('art', 'NotNull')).toBeNull();
    expect(text('name', 'NameVergeben')).toContain('gibt es schon');
    expect(text('verwendung', 'VerwendungGebraucht')).toBe('Diese Verwendung wird noch gebraucht.');
    expect(text('art', 'VertraegeNurBeiAusgabe')).toBe('Verträge gibt es nur bei Ausgaben.');
    expect(text('verwendung', 'MindestensEineVerwendung')).toBe(
      'Bitte wähle mindestens eine Verwendung.',
    );
    expect(text('name', 'Size')).toBeNull();
  });
});
