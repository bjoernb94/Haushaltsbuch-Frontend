import { testText } from '../sprache/sprache-testdaten';
import {
  KATEGORIEFARBEN,
  kategoriefarbeToken,
  kategorieName,
  kategorieNameParameter,
  nachName,
} from './kategorie-texte';

describe('kategorie-texte', () => {
  it('hat für jede Farbe der Palette ein Token', () => {
    expect(KATEGORIEFARBEN).toHaveLength(12);
    expect(kategoriefarbeToken('TUERKIS')).toBe('var(--app-kategorie-tuerkis)');
  });

  it('nennt Standardkategorien übersetzt, eigene mit ihrem Namen', () => {
    expect(kategorieName({ schluessel: 'STREAMING_ABOS', name: null }, testText)).toBe(
      'Streaming & Abos',
    );
    expect(kategorieName({ schluessel: null, name: 'Haustiere' }, testText)).toBe('Haustiere');
    expect(kategorieName({ schluessel: null, name: null }, testText)).toBe('');
  });

  it('gibt Meldungen den Namen als Parameter, Standardnamen als Schlüssel', () => {
    expect(kategorieNameParameter({ schluessel: 'WOHNEN', name: null })).toEqual({
      typ: 'text',
      schluessel: 'gemeinsam.kategorie.WOHNEN',
    });
    expect(kategorieNameParameter({ schluessel: null, name: 'Kino' })).toBe('Kino');
  });

  it('sortiert nach angezeigtem Namen in der Sprache', () => {
    const sortiert = nachName(
      [
        { schluessel: null, name: 'Zoo' },
        { schluessel: 'WOHNEN', name: null },
        { schluessel: null, name: 'Ärzte' },
      ],
      testText,
      'de',
    );
    expect(sortiert.map((k) => k.name ?? k.schluessel)).toEqual(['Ärzte', 'WOHNEN', 'Zoo']);
  });
});
