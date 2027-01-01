import { KategorieAntwort } from '../../core/api/api';

/** Was die Kategorieauswahl von einer Kategorie braucht. */
export type Auswahlkategorie = Pick<
  KategorieAntwort,
  'id' | 'schluessel' | 'name' | 'art' | 'farbe' | 'ausgeblendet'
>;
