import { farbvorschlag } from '../../../core/kategorien/kategorie-namen';
import {
  aenderungAnfrage,
  anlegenAnfrage,
  artGewechselt,
  ausblendenFragen,
  benutzt,
  buchungenGesperrt,
  ersatzKandidaten,
  filterFuer,
  gebuchtAus,
  imFilter,
  leereWerte,
  passend,
  sichtbarkeitAnfrage,
  vertraegeGesperrt,
  werteAus,
} from './kategorie-werte';
import { TEST_KATALOG, testKategorie } from './kategorien-testdaten';

describe('kategorie-werte', () => {
  it('leitet die gebuchten Komponenten ab', () => {
    expect(gebuchtAus(['VERTRAGSUEBERSICHT', 'FINANZUEBERSICHT'])).toBe('beide');
    expect(gebuchtAus(['VERTRAGSUEBERSICHT'])).toBe('vertraege');
    expect(gebuchtAus(['FINANZUEBERSICHT', 'PORTFOLIO'])).toBe('finanzen');
    expect(gebuchtAus(['PORTFOLIO'])).toBeNull();
  });

  it('bietet Filter nach Verwendung nur mit beiden Komponenten', () => {
    expect(filterFuer('beide')).toEqual(['alle', 'buchungen', 'vertraege', 'ausgeblendet']);
    expect(filterFuer('vertraege')).toEqual(['alle', 'ausgeblendet']);
  });

  it('zeigt nur, was zu den gebuchten Komponenten passt, und filtert', () => {
    const nurVertraege = testKategorie({ fuerBuchungen: false, fuerVertraege: true });
    expect(passend(nurVertraege, 'finanzen')).toBe(false);
    expect(passend(nurVertraege, 'vertraege')).toBe(true);
    expect(passend(nurVertraege, 'beide')).toBe(true);

    const kino = TEST_KATALOG[3];
    expect(imFilter(kino, 'alle')).toBe(false);
    expect(imFilter(kino, 'ausgeblendet')).toBe(true);
    expect(imFilter(nurVertraege, 'buchungen')).toBe(false);
    expect(imFilter(nurVertraege, 'vertraege')).toBe(true);
  });

  it('schlägt die erste freie Farbe der Art vor, sonst Grau', () => {
    expect(farbvorschlag(TEST_KATALOG, 'AUSGABE')).toBe('OLIV');
    expect(farbvorschlag(TEST_KATALOG, 'UMBUCHUNG')).toBe('GRUEN');
    const voll = [
      'GRUEN',
      'OLIV',
      'TUERKIS',
      'BLAU',
      'INDIGO',
      'VIOLETT',
      'PFLAUME',
      'PINK',
      'ORANGE',
      'BRAUN',
      'GELB',
      'GRAU',
    ].map((farbe, i) => testKategorie({ id: `k${i}`, farbe: farbe as never }));
    expect(farbvorschlag(voll, 'AUSGABE')).toBe('GRAU');
  });

  it('belegt neu je nach gebuchten Komponenten vor', () => {
    expect(leereWerte([], 'beide')).toEqual({
      name: '',
      art: 'AUSGABE',
      fuerBuchungen: true,
      fuerVertraege: false,
      farbe: 'GRUEN',
      ausgeblendet: false,
    });
    expect(leereWerte([], 'vertraege')).toMatchObject({
      fuerBuchungen: false,
      fuerVertraege: true,
    });
  });

  it('nimmt Verträge weg, wenn die Art keine Ausgabe mehr ist', () => {
    const werte = werteAus(TEST_KATALOG[0], 'Wohnen');
    expect(artGewechselt({ ...werte, art: 'EINNAHME' }).fuerVertraege).toBe(false);
    expect(artGewechselt(werte).fuerVertraege).toBe(true);
  });

  it('schickt beim Anlegen den bereinigten Namen, leer als null', () => {
    const werte = leereWerte([], 'beide');
    expect(anlegenAnfrage({ ...werte, name: '  Haustiere ' }).name).toBe('Haustiere');
    expect(anlegenAnfrage(werte).name).toBeNull();
  });

  describe('Ändern', () => {
    const wohnen = TEST_KATALOG[0];

    it('behält bei unverändertem Standardnamen den Schlüssel und schickt keinen Namen (KT-2)', () => {
      const anfrage = aenderungAnfrage(
        wohnen,
        { ...werteAus(wohnen, 'Wohnen'), farbe: 'BRAUN' },
        'Wohnen',
      );
      expect(anfrage).toMatchObject({
        schluessel: 'WOHNEN',
        name: null,
        farbe: 'BRAUN',
        version: 0,
      });
    });

    it('ersetzt den Schlüssel durch einen geänderten Namen', () => {
      const anfrage = aenderungAnfrage(
        wohnen,
        { ...werteAus(wohnen, 'Wohnen'), name: 'Miete' },
        'Wohnen',
      );
      expect(anfrage).toMatchObject({ schluessel: null, name: 'Miete' });
    });

    it('schickt die Sichtbarkeit aus dem Formular', () => {
      const anfrage = aenderungAnfrage(
        wohnen,
        { ...werteAus(wohnen, 'Wohnen'), ausgeblendet: true },
        'Wohnen',
      );
      expect(anfrage.ausgeblendet).toBe(true);
    });

    it('fragt nur nach, wenn Regeln auf eine Kategorie zielen, die jetzt ausgeblendet wird (KT-7)', () => {
      const aus = { ...werteAus(wohnen, 'Wohnen'), ausgeblendet: true };
      expect(ausblendenFragen(wohnen, aus, 'beide')).toBe(true);
      expect(ausblendenFragen(wohnen, aus, 'vertraege')).toBe(false);
      expect(ausblendenFragen(wohnen, werteAus(wohnen, 'Wohnen'), 'beide')).toBe(false);
      expect(ausblendenFragen({ ...wohnen, ausgeblendet: true }, aus, 'beide')).toBe(false);
      expect(ausblendenFragen(TEST_KATALOG[2], { ...aus }, 'beide')).toBe(
        TEST_KATALOG[2].nutzung.regeln > 0,
      );
    });

    it('blendet mit den gespeicherten Angaben aus', () => {
      expect(sichtbarkeitAnfrage(wohnen, true)).toEqual({
        version: 0,
        schluessel: 'WOHNEN',
        name: null,
        art: 'AUSGABE',
        fuerBuchungen: true,
        fuerVertraege: true,
        farbe: 'BLAU',
        ausgeblendet: true,
      });
    });
  });

  it('sperrt Verwendungen, die noch gebraucht werden (KT-5)', () => {
    expect(buchungenGesperrt(TEST_KATALOG[0])).toBe(true);
    expect(vertraegeGesperrt(TEST_KATALOG[0])).toBe(true);
    expect(buchungenGesperrt(TEST_KATALOG[2])).toBe(false);
    const unsichtbar = testKategorie({ nutzung: { weitereNichtSichtbare: true } });
    expect(buchungenGesperrt(unsichtbar)).toBe(true);
    expect(benutzt(unsichtbar)).toBe(true);
    expect(benutzt(TEST_KATALOG[2])).toBe(false);
  });

  it('bietet als Ersatz nur passende, sichtbare Kategorien derselben Art', () => {
    const ids = (kategorie = TEST_KATALOG[0]) =>
      ersatzKandidaten(kategorie, TEST_KATALOG).map((k) => k.id);
    // Wohnen braucht Verträge: Lebensmittel und Haustiere sind nur für Buchungen.
    expect(ids()).toEqual([]);
    expect(ids(TEST_KATALOG[1])).toEqual(['wohnen', 'haustiere']);
    expect(ids(TEST_KATALOG[4])).toEqual([]);
  });
});
