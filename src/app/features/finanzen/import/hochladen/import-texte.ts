import { Dateiformat } from '../../../../core/api/api';
import { Schluessel, TextFunktion } from '../../../../core/sprache/schluessel';
import { anzahlText } from '../../../../shared/format/anzahl';
import { dateigroesse } from '../../../../shared/format/dateigroesse';
import { UploadZeile } from '../../../../shared/upload-feld/upload-feld';
import { bereit, endung, endungen, Grund, ImportDatei, uebersprungen } from './import-dateien';

/** Was die Texte brauchen: Übersetzung, Format für Zahlen und Sprache für Aufzählungen. */
export interface Textumgebung {
  text: TextFunktion;
  format: string;
  sprache: string;
}

const GRUND: Readonly<Record<Grund, Schluessel>> = {
  format: 'finanzen.import.grund.format',
  zuGross: 'finanzen.import.grund.zuGross',
  leer: 'finanzen.import.grund.leer',
  anderesKonto: 'finanzen.import.grund.anderesKonto',
};

/** Bis so viele übersprungene Dateien stehen mit Namen im Satz. */
const MIT_NAMEN = 2;

/** „CSV oder PDF“ bzw. „CSV und PDF“ in der Sprache, groß wie die Endungen. */
export function formateText(
  formate: readonly Dateiformat[],
  art: 'oder' | 'und',
  { sprache }: Textumgebung,
): string {
  const namen = endungen(formate).map((e) => e.toUpperCase());
  return new Intl.ListFormat(sprache, {
    type: art === 'oder' ? 'disjunction' : 'conjunction',
  }).format(namen);
}

export function groesseText(byte: number, u: Textumgebung): string {
  const { zahl, einheit } = dateigroesse(byte, u.format);
  return u.text(einheit === 'mb' ? 'gemeinsam.upload.mb' : 'gemeinsam.upload.kb', { zahl });
}

/** Die Zeilen der Liste: Art und Größe oder der Grund. */
export function zeilen(liste: readonly ImportDatei[], u: Textumgebung): UploadZeile[] {
  return liste.map((d) => ({
    id: d.schluessel,
    name: d.name,
    info: d.grund
      ? null
      : u.text('finanzen.import.info', {
          art: endung(d.name).toUpperCase(),
          groesse: groesseText(d.groesse, u),
        }),
    grund: d.grund ? u.text(GRUND[d.grund]) : null,
  }));
}

/** „50 Dateien bereit“. */
export function anzahlBereit(liste: readonly ImportDatei[], u: Textumgebung): string {
  const anzahl = bereit(liste).length;
  return u.text('finanzen.import.bereit', { anzahl, zahl: anzahlText(anzahl, u.format) });
}

/** „48 PDF, 2 CSV · 9,4 MB“; ohne Datei, die mitgeht, {@code null}. */
export function artenText(liste: readonly ImportDatei[], u: Textumgebung): string | null {
  const gute = bereit(liste);
  if (!gute.length) {
    return null;
  }
  const arten = ['pdf', 'csv', 'xml']
    .map((art) => ({ art, anzahl: gute.filter((d) => endung(d.name) === art).length }))
    .filter(({ anzahl }) => anzahl > 0)
    .map(({ art, anzahl }) => `${anzahlText(anzahl, u.format)} ${art.toUpperCase()}`);
  return u.text('finanzen.import.arten', {
    arten: new Intl.ListFormat(u.sprache, { type: 'unit', style: 'short' }).format(arten),
    groesse: groesseText(
      gute.reduce((summe, d) => summe + d.groesse, 0),
      u,
    ),
  });
}

/** Der Satz zu den übersprungenen Dateien, bis zwei mit Namen; ohne {@code null}. */
export function uebersprungenText(
  liste: readonly ImportDatei[],
  formate: readonly Dateiformat[],
  u: Textumgebung,
): string | null {
  const weg = uebersprungen(liste);
  if (!weg.length) {
    return null;
  }
  const platzhalter = {
    anzahl: weg.length,
    zahl: anzahlText(weg.length, u.format),
    formate: formateText(formate, 'und', u),
  };
  return weg.length <= MIT_NAMEN
    ? u.text('finanzen.import.uebersprungenNamen', {
        ...platzhalter,
        namen: new Intl.ListFormat(u.sprache, { type: 'unit', style: 'short' }).format(
          weg.map((d) => d.name),
        ),
      })
    : u.text('finanzen.import.uebersprungen', platzhalter);
}
