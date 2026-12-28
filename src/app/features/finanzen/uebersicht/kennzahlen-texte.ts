import { Auslassungsgrund, FinanzuebersichtAntwort } from '../../../core/api/api';
import { Format } from '../../../core/sprache/formate';
import { Schluessel, TextFunktion } from '../../../core/sprache/schluessel';
import { datumText } from '../../../shared/format/datum.pipe';
import { monatZiffernText } from '../../../shared/format/monat';

// Sätze der Info-Knöpfe an den Kennzahlen der Finanzübersicht (FÜ-3, FÜ-13), nur die zutreffenden. Summen, Monat,
// ausgelassene Konten und ihre Gründe kommen fertig vom Backend (ADR 0010); hier wird nur ausgewählt und formatiert.

/** Was die Texte zum Formatieren brauchen; {@code waehrung} ist die des Haushalts. */
export interface KennzahlenUmgebung {
  text: TextFunktion;
  format: Format;
  sprache: string;
  waehrung: string;
}

/** Je Kennzahl die Sätze ihres Info-Knopfs; ohne Sätze kein Knopf. */
export interface KennzahlenInfo {
  gesamtsaldo: string[];
  girokonten: string[];
  erspartes: string[];
  veraenderung: string[];
}

const GRUND_TEXT: Readonly<Record<Auslassungsgrund, Schluessel>> = {
  FESTGELD: 'finanzen.kennzahlen.info.ausgelassen.FESTGELD',
  OHNE_KONTOAUSZUG: 'finanzen.kennzahlen.info.ausgelassen.OHNE_KONTOAUSZUG',
  ALTER_AUSZUG: 'finanzen.kennzahlen.info.ausgelassen.ALTER_AUSZUG',
  MONAT_NICHT_ABGEDECKT: 'finanzen.kennzahlen.info.ausgelassen.MONAT_NICHT_ABGEDECKT',
};

/** „Veränderung 11/2026“, ohne abgedeckten Monat „Veränderung im Monat“. */
export function veraenderungTitel(
  u: FinanzuebersichtAntwort,
  { text, format }: KennzahlenUmgebung,
) {
  return u.veraenderungMonat
    ? text('finanzen.kennzahlen.veraenderungMonat', {
        monat: monatZiffernText(u.veraenderungMonat, format),
      })
    : text('finanzen.kennzahlen.veraenderung');
}

/**
 * Kurs und fehlender Kurs gelten für alle Summen der Antwort (ADR 0033 im Backend), deshalb an jeder Kennzahl, wie bei
 * den Verträgen. Welches Konto ohne Kurs fehlt, sagt seine Zeile („gerade kein Kurs“).
 */
function umrechnung(u: FinanzuebersichtAntwort, { text, format, waehrung }: KennzahlenUmgebung) {
  const saetze: string[] = [];
  if (u.umgerechnet && u.kursVom) {
    saetze.push(
      text('gemeinsam.umrechnung.kurs', { kurs: datumText(u.kursVom, format), waehrung }),
    );
  }
  if (u.unvollstaendig) {
    saetze.push(text('gemeinsam.umrechnung.unvollstaendig'));
  }
  return saetze;
}

/** Je Grund ein Satz mit den Namen der Konten, in der Reihenfolge der Gründe. */
function ausgelassen(
  u: FinanzuebersichtAntwort,
  veraenderungMonat: string,
  umgebung: KennzahlenUmgebung,
): string[] {
  const { text, format, sprache } = umgebung;
  const monat = monatZiffernText(veraenderungMonat, format);
  return (Object.keys(GRUND_TEXT) as Auslassungsgrund[]).flatMap((grund) => {
    const namen = u.ausgelasseneKonten
      .filter((konto) => konto.grund === grund)
      .map(({ name }) => text('finanzen.kennzahlen.info.kontoname', { name }));
    if (!namen.length) {
      return [];
    }
    const liste = new Intl.ListFormat(sprache, { type: 'conjunction' }).format(namen);
    return [text(GRUND_TEXT[grund], { anzahl: namen.length, namen: liste, monat })];
  });
}

export function kennzahlenInfo(
  u: FinanzuebersichtAntwort,
  umgebung: KennzahlenUmgebung,
): KennzahlenInfo {
  const { text, format } = umgebung;
  const kurs = umrechnung(u, umgebung);
  const gesamtsaldo = u.gesamtsaldo
    ? [
        ...(u.aeltesterStand
          ? [
              text('finanzen.kennzahlen.info.staende', {
                datum: datumText(u.aeltesterStand.stand, format),
                name: u.aeltesterStand.name,
              }),
            ]
          : []),
        ...(u.kontenOhneBuchungen ? [text('finanzen.kennzahlen.info.kontenOhneBuchungen')] : []),
        ...kurs,
      ]
    : [text('finanzen.kennzahlen.info.ohneBuchungen')];
  const veraenderung = u.veraenderungMonat
    ? [
        text(
          u.ausgelasseneKonten.length
            ? 'finanzen.kennzahlen.info.veraenderungUebrige'
            : 'finanzen.kennzahlen.info.veraenderungAlle',
        ),
        ...ausgelassen(u, u.veraenderungMonat, umgebung),
        text('finanzen.kennzahlen.info.umbuchungen'),
        ...kurs,
      ]
    : [text('finanzen.kennzahlen.info.ohneMonat')];
  return {
    gesamtsaldo,
    girokonten: kurs,
    erspartes: [text('finanzen.kennzahlen.info.erspartes'), ...kurs],
    veraenderung,
  };
}
