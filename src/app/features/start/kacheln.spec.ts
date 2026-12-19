import { KOMPONENTEN, komponenteTitel } from '../../core/komponenten/komponente';
import { testText } from '../../core/sprache/sprache-testdaten';
import { KACHELN } from './kacheln';

describe('KACHELN', () => {
  it('hat je Komponente genau eine Kachel, in der Reihenfolge des Designs', () => {
    expect(KACHELN.map((k) => k.komponente)).toEqual(KOMPONENTEN.map((k) => k.wert));
  });

  it('nennt jede Kachel wie die Komponente im Menü', () => {
    expect(KACHELN.map((k) => k.titel)).toEqual(
      KACHELN.map((k) => testText(komponenteTitel(k.komponente))),
    );
  });

  it('lädt jede Kachel', async () => {
    for (const eintrag of KACHELN) {
      expect(typeof (await eintrag.laden())).toBe('function');
    }
  });
});
