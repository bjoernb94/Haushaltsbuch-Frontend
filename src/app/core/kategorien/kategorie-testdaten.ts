import { KategorieAntwort } from '../api/api';

/** Eine Kategorie für Tests: unbenutzte Ausgabe für Buchungen, überschreibbar. */
export function testKategorie(
  angaben: Partial<Omit<KategorieAntwort, 'nutzung'>> & {
    nutzung?: Partial<KategorieAntwort['nutzung']>;
  } = {},
): KategorieAntwort {
  const { nutzung, ...rest } = angaben;
  return {
    id: 'k1',
    version: 0,
    schluessel: null,
    name: 'Haustiere',
    art: 'AUSGABE',
    fuerBuchungen: true,
    fuerVertraege: false,
    farbe: 'GELB',
    ausgeblendet: false,
    ...rest,
    nutzung: { buchungen: 0, vertraege: 0, regeln: 0, weitereNichtSichtbare: false, ...nutzung },
  };
}
