import { KOMPONENTEN } from '../../core/komponenten/komponente';
import { KACHELN } from './kacheln';

describe('KACHELN', () => {
  it('hat je Komponente genau eine Kachel, in der Reihenfolge des Designs', () => {
    expect(KACHELN.map((k) => k.komponente)).toEqual(KOMPONENTEN.map((k) => k.wert));
  });

  it('lädt jede Kachel', async () => {
    for (const eintrag of KACHELN) {
      expect(typeof (await eintrag.laden())).toBe('function');
    }
  });
});
