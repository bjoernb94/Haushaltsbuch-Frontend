import { TestBed } from '@angular/core/testing';
import { TextFunktion } from '../../../core/sprache/schluessel';
import { SpracheZustand } from '../../../core/sprache/sprache-zustand';
import { importDateien, importLoeschText, importTitel, importUmfang } from './import-texte';
import { IMPORTE, LOESCHVORSCHAU } from './import-testdaten';

/** Zwischen Betrag und Währung steht ein geschütztes Leerzeichen. */
const lesbar = (wert: string) => wert.replaceAll('\u00a0', ' ');

describe('Importe: Texte', () => {
  let text: TextFunktion;

  beforeEach(() => {
    const sprache = TestBed.inject(SpracheZustand);
    text = (schluessel, platzhalter) => sprache.text(schluessel, platzhalter);
  });

  it('zeigt je Import Datum, Datei oder Anzahl der Dateien, Buchungen und Zeitraum (IL-1)', () => {
    const [neuester, , , , zwei, , , viele] = IMPORTE;
    expect(importTitel(neuester, 'de-DE', text)).toBe('Import vom 20.12.2026');
    expect(importDateien(neuester, 'de-DE', text)).toBe('umsaetze_dezember.csv');
    expect(importDateien(zwei, 'de-DE', text)).toBe('2 Dateien');
    expect(importUmfang(neuester, 'de-DE', text)).toBe('7 Buchungen · 12/2026');
    expect(importUmfang(zwei, 'de-DE', text)).toBe('51 Buchungen · 07/2026 – 08/2026');
    expect(importUmfang(viele, 'de-DE', text)).toBe('1.065 Buchungen · 11/2022 – 04/2026');
    expect(importUmfang({ ...neuester, buchungen: 1, dateien: 1 }, 'de-DE', text)).toBe(
      '1 Buchung · 12/2026',
    );
  });

  it('fragt beim neuesten Import mit dem Kontostand vorher und nachher', () => {
    expect(lesbar(importLoeschText(LOESCHVORSCHAU, false, 'de-DE', text))).toBe(
      '5 Buchungen werden gelöscht, 2 von Hand erfasste bleiben. Dein Kontostand ändert sich dadurch von ' +
        '2.480,50 € auf 3.780,65 €. Du kannst die Auszüge später neu importieren.',
    );
  });

  it('warnt mit der Anzahl der Buchungen, deren von Hand gesetzte Kategorie verloren geht (AN-18)', () => {
    const satz = (kategorienVonHand: number) =>
      importLoeschText({ ...LOESCHVORSCHAU, kategorienVonHand }, false, 'de-DE', text).replace(
        /^.*?€\. /,
        '',
      );
    expect(satz(1)).toBe(
      'Bei 1 Buchung geht dabei die Kategorie verloren, die du von Hand gesetzt hast. ' +
        'Du kannst die Auszüge später neu importieren, diese Kategorien aber nicht.',
    );
    expect(satz(1200)).toMatch(/^Bei 1\.200 Buchungen geht/);
  });

  it('sagt bei einem älteren Import, dass der Kontostand gleich bleibt, auch bei anderer Schreibweise', () => {
    const aelter = {
      ...LOESCHVORSCHAU,
      wiederhergestellteBuchungen: 0,
      kontostandNachher: { wert: '2480.5', waehrung: 'EUR' },
    } as const;
    expect(importLoeschText(aelter, false, 'de-DE', text)).toBe(
      '5 Buchungen werden gelöscht. Dein Kontostand bleibt gleich. Du kannst die Auszüge später neu importieren.',
    );
  });

  it('sagt beim einzigen Import, dass kein Auszug bleibt, statt den Kontostand zu nennen', () => {
    const einziger = {
      ...LOESCHVORSCHAU,
      geloeschteBuchungen: 1,
      wiederhergestellteBuchungen: 1,
      kontostandNachher: null,
      einzigerImport: true,
    };
    expect(importLoeschText(einziger, false, 'de-DE', text)).toBe(
      '1 Buchung wird gelöscht, 1 von Hand erfasste bleibt. Danach gibt es für dieses Konto keinen Auszug mehr. ' +
        'Du kannst die Auszüge später neu importieren.',
    );
  });

  it('nennt bei einem gemeinsamen Konto alle im Haushalt, ohne gelöschte Buchungen keine Zahl', () => {
    expect(importLoeschText(LOESCHVORSCHAU, true, 'de-DE', text)).toMatch(
      /^5 Buchungen werden für alle in deinem Haushalt gelöscht, 2 von Hand/,
    );
    expect(
      importLoeschText({ ...LOESCHVORSCHAU, geloeschteBuchungen: 0 }, true, 'de-DE', text),
    ).toMatch(/^Es werden keine Buchungen gelöscht, 2 von Hand erfasste bleiben\./);
  });

  it('sagt ohne Kontostand danach, dass das Konto keinen mehr hat', () => {
    expect(
      importLoeschText({ ...LOESCHVORSCHAU, kontostandNachher: null }, false, 'de-DE', text),
    ).toContain('Danach hat das Konto keinen Kontostand mehr.');
  });
});
