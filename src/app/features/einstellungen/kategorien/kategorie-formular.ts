import { Feldfehler, KategorieAntwort, KategorieSchluessel } from '../../../core/api/api';
import { kategorieName } from '../../../core/kategorien/kategorie-texte';
import { anfragePruefen, textBereinigen } from '../../../core/pruefung/pruefung';
import { TextFunktion } from '../../../core/sprache/schluessel';
import {
  aenderungAnfrage,
  anlegenAnfrage,
  Gebucht,
  KategorieWerte,
  nameVergleich,
} from './kategorie-werte';

/** Felder des Formulars; „Verwenden für“ ist eins, die Regel gilt für beide Schalter. */
export type KategorieFeld = 'name' | 'art' | 'verwendung' | 'farbe';

export const KATEGORIE_FELDER: readonly KategorieFeld[] = ['name', 'art', 'verwendung', 'farbe'];

/** Das Feld zum Pfad eines Feldfehlers; {@code schluessel} gehört zum Namen (SchluesselOderName, SchluesselPasstNicht). */
export function kategorieFeld(pfad: string): KategorieFeld | undefined {
  switch (pfad) {
    case 'name':
    case 'schluessel':
      return 'name';
    case 'art':
      return 'art';
    case 'fuerBuchungen':
    case 'fuerVertraege':
      return 'verwendung';
    case 'farbe':
      return 'farbe';
    default:
      return undefined;
  }
}

export function kategorieFeldId(feld: KategorieFeld): string {
  return feld === 'verwendung' ? 'kategorie-fuer-buchungen' : `kategorie-${feld}`;
}

/** Eigene Texte des Formulars; sonst der allgemeine je {@code code}. */
export function kategorieFehlerText(
  feld: KategorieFeld,
  { code }: Feldfehler,
  text: TextFunktion,
): string | null {
  switch (code) {
    case 'NotNull':
      return feld === 'name' ? text('einstellungen.kategorien.fehler.nameFehlt') : null;
    case 'NameVergeben':
      return text('einstellungen.kategorien.fehler.nameVergeben');
    case 'MindestensEineVerwendung':
      return text('einstellungen.kategorien.fehler.mindestensEineVerwendung');
    case 'VerwendungGebraucht':
      return text('einstellungen.kategorien.fehler.verwendungGebraucht');
    case 'VertraegeNurBeiAusgabe':
      return text('einstellungen.kategorien.fehler.vertraegeNurBeiAusgabe');
    default:
      return null;
  }
}

/** Die Namen der Standardkategorien je Sprache, für den Vergleich mit neuen Namen. */
export type Standardnamen = readonly Readonly<Record<KategorieSchluessel, string>>[];

/**
 * Was das Formular prüft: die Feldregeln der Anfrage, dazu was das Backend nicht kann oder erst nach dem Senden
 * meldet. Die übersetzten Namen der Standardkategorien kennt nur die SPA: Ein neuer Name darf keinem davon gleichen,
 * in keiner Sprache, sonst stünde er in einer Oberfläche doppelt da. Mit beiden Komponenten mindestens eine Verwendung.
 */
export function kategoriePruefen(eingabe: {
  werte: KategorieWerte;
  kategorie: KategorieAntwort | null;
  katalog: readonly KategorieAntwort[];
  gebucht: Gebucht;
  standardnamen: Standardnamen;
  text: TextFunktion;
}): Feldfehler[] {
  const { werte, kategorie, katalog, gebucht, standardnamen, text } = eingabe;
  const fehler: Feldfehler[] = kategorie
    ? anfragePruefen(
        'KategorieAenderung',
        aenderungAnfrage(kategorie, werte, kategorieName(kategorie, text)),
      )
    : anfragePruefen('KategorieAnfrage', anlegenAnfrage(werte));
  const name = textBereinigen(werte.name);
  if (!name) {
    // Beim Ändern darf der Name null sein (Standardkategorie), leer aber nie.
    if (!fehler.some((f) => f.feld === 'name')) {
      fehler.push({ feld: 'name', code: 'NotNull', parameter: {} });
    }
  } else if (vergeben(name, kategorie, katalog, standardnamen, text)) {
    fehler.push({ feld: 'name', code: 'NameVergeben', parameter: {} });
  }
  if (gebucht === 'beide' && !werte.fuerBuchungen && !werte.fuerVertraege) {
    fehler.push({ feld: 'fuerBuchungen', code: 'MindestensEineVerwendung', parameter: {} });
  }
  return fehler;
}

function vergeben(
  name: string,
  kategorie: KategorieAntwort | null,
  katalog: readonly KategorieAntwort[],
  standardnamen: Standardnamen,
  text: TextFunktion,
): boolean {
  const gesucht = nameVergleich(name);
  return katalog
    .filter((k) => k.id !== kategorie?.id)
    .some((k) => {
      const schluessel = k.schluessel;
      const namen = schluessel
        ? [
            kategorieName(k, text),
            // Fehlt einer Sprache ein Name, zählt sie für diese Kategorie nicht.
            ...standardnamen
              .map((n): string | undefined => n[schluessel])
              .filter((n) => n !== undefined),
          ]
        : [k.name ?? ''];
      return namen.some((n) => nameVergleich(n) === gesucht);
    });
}
