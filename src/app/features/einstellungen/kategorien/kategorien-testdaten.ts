import { KategorieAntwort } from '../../../core/api/api';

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

/** Ein kleiner Katalog: zwei Standard-Ausgaben, eine eigene, eine ausgeblendete, eine Einnahme. */
export const TEST_KATALOG: readonly KategorieAntwort[] = [
  testKategorie({
    id: 'wohnen',
    schluessel: 'WOHNEN',
    name: null,
    fuerVertraege: true,
    farbe: 'BLAU',
    nutzung: { buchungen: 48, vertraege: 3, regeln: 1 },
  }),
  testKategorie({
    id: 'lebensmittel',
    schluessel: 'LEBENSMITTEL',
    name: null,
    farbe: 'GRUEN',
    nutzung: { buchungen: 212, regeln: 2 },
  }),
  testKategorie({ id: 'haustiere', name: 'Haustiere' }),
  testKategorie({
    id: 'kino',
    name: 'Kino',
    farbe: 'VIOLETT',
    ausgeblendet: true,
    nutzung: { buchungen: 9, regeln: 1 },
  }),
  testKategorie({
    id: 'gehalt',
    schluessel: 'GEHALT',
    name: null,
    art: 'EINNAHME',
    farbe: 'GRUEN',
    nutzung: { buchungen: 36 },
  }),
];
