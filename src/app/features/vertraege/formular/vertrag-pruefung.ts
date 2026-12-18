import { Feldfehler, VertragAntwort } from '../../../core/api/api';
import { Dezimal } from '../../../core/dezimal/dezimal';
import { anfragePruefen, nachkommastellenPruefen } from '../../../core/pruefung/pruefung';
import { lesefehlerPruefen } from '../../../shared/formular/zahl-fehler';
import { anfrageAus } from './vertrag-anfrage';
import { VertragSpeichern, VertragWerte } from './vertrag-werte';

/**
 * Zahlenfelder, die sich nicht lesen ließen, mit dem Pfad wie im Backend ({@code preise[0]} ist der Betrag ab
 * Beginn). Die Erhöhung nur, wenn sie gilt.
 */
function lesefehler(w: VertragWerte, steigerung: 'betrag' | 'prozent'): Feldfehler[] {
  return [
    ...lesefehlerPruefen('preise[0].betrag', w.betrag),
    ...w.preise.flatMap((preis, i) => lesefehlerPruefen(`preise[${i + 1}].betrag`, preis.betrag)),
    ...w.einmalkosten.flatMap((zeile, i) =>
      lesefehlerPruefen(`einmalkosten[${i}].betrag`, zeile.betrag),
    ),
    ...lesefehlerPruefen('anteilProzent', w.anteilProzent),
    ...(w.steigt ? lesefehlerPruefen(`preissteigerung.${steigerung}`, w.steigerungswert) : []),
  ];
}

/**
 * Feldfehler vor dem Absenden, Pfade wie im Backend: zuerst Zahlen, die sich nicht lesen ließen (sie fehlen in der
 * Anfrage, {@code NotNull} sagte nicht, was falsch ist), dann die Feldregeln der Anfrage (ADR 0025 im Backend) mit
 * den gelesenen Werten und der Wert zu einem Schalter, den es nur im Formular gibt („Gekündigt“, „Preis steigt
 * regelmäßig“). Je Feld zählt der erste Fehler. Regeln über mehrere Felder prüft nur das Backend.
 */
export function vertragPruefen(
  w: VertragWerte,
  gespeichert: VertragAntwort | null = null,
): Feldfehler[] {
  const steigerung = w.steigerungsart === 'BETRAG' ? 'betrag' : 'prozent';
  const fehlt = (feld: string, leer: boolean, an: boolean): Feldfehler[] =>
    an && leer ? [{ feld, code: 'NotNull', parameter: {} }] : [];
  const anfrage = anfrageAus(w, gespeichert);
  const fehler = [
    ...lesefehler(w, steigerung),
    ...fehlt('gekuendigtZum', !w.gekuendigtZum.trim(), w.gekuendigt),
    ...fehlt(`preissteigerung.${steigerung}`, w.steigerungswert === null, w.steigt),
    ...anfragePruefen(gespeichert ? 'VertragAenderung' : 'VertragAnfrage', anfrage),
  ];
  // Nur, wo das Feld nicht schon einen Fehler hat (z. B. Digits bei mehr als 2 Stellen).
  const belegt = new Set(fehler.map(({ feld }) => feld));
  return [
    ...fehler,
    ...betraege(anfrage)
      .filter(([feld]) => !belegt.has(feld))
      .flatMap(([feld, wert]) => nachkommastellenPruefen(feld, wert, anfrage.waehrung)),
  ];
}

/**
 * Alle Beträge der Anfrage mit ihrem Pfad wie im Backend: Preise, Einmalkosten und der Betrag der Preissteigerung.
 * Die Regel {@code Nachkommastellen} gilt für das ganze Objekt; das Formular prüft sie mit der gewählten Währung
 * immer, auch nach einem Wechsel beim Bearbeiten (dann rundete das Backend still).
 */
function betraege(a: VertragSpeichern): [string, Dezimal | null][] {
  return [
    ...a.preise.map((preis, i): [string, Dezimal | null] => [`preise[${i}].betrag`, preis.betrag]),
    ...a.einmalkosten.map((zeile, i): [string, Dezimal | null] => [
      `einmalkosten[${i}].betrag`,
      zeile.betrag,
    ]),
    ['preissteigerung.betrag', a.preissteigerung?.betrag ?? null],
  ];
}
