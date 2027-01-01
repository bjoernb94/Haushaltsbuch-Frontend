import { KategorieAntwort } from '../../../core/api/api';
import { testKategorie } from '../../../core/kategorien/kategorie-testdaten';

export { testKategorie };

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
