import { Feldfehler, VertragAntwort } from '../../../core/api/api';
import { anfragePruefen, nachkommastellenPruefen } from '../../../core/pruefung/pruefung';
import { anfrageAus } from './vertrag-anfrage';
import { UNLESBAR } from './vertrag-fehlertexte';
import { betragLesen, prozentLesen, VertragSpeichern, VertragWerte } from './vertrag-werte';

function unlesbar(
  feld: string,
  eingabe: string,
  lesen: (eingabe: string) => number | null,
): Feldfehler[] {
  return eingabe.trim() && lesen(eingabe) === null ? [{ feld, code: UNLESBAR, parameter: {} }] : [];
}

/**
 * Feldfehler vor dem Absenden, Pfade wie im Backend: die Feldregeln der Anfrage (ADR 0025 im Backend) und was
 * sonst still fehlte: Eingaben, die sich nicht lesen lassen (Anteil, Erhöhung), und der Wert zu einem Schalter,
 * den es nur im Formular gibt („Gekündigt“, „Preis steigt regelmäßig“). Ein Betrag, der sich nicht lesen lässt,
 * fehlt in der Anfrage und verletzt so schon {@code NotNull}. Regeln über mehrere Felder prüft nur das Backend.
 */
export function vertragPruefen(
  w: VertragWerte,
  gespeichert: VertragAntwort | null = null,
): Feldfehler[] {
  const steigerung = w.steigerungsart === 'BETRAG' ? 'betrag' : 'prozent';
  const fehlt = (feld: string, eingabe: string, an: boolean): Feldfehler[] =>
    an && !eingabe.trim() ? [{ feld, code: 'NotNull', parameter: {} }] : [];
  const anfrage = anfrageAus(w, gespeichert);
  const fehler = [
    ...fehlt('gekuendigtZum', w.gekuendigtZum, w.gekuendigt),
    ...fehlt(`preissteigerung.${steigerung}`, w.steigerungswert, w.steigt),
    ...anfragePruefen(gespeichert ? 'VertragAenderung' : 'VertragAnfrage', anfrage),
    ...unlesbar('anteilProzent', w.anteilProzent, prozentLesen),
    ...(w.steigt
      ? unlesbar(
          `preissteigerung.${steigerung}`,
          w.steigerungswert,
          steigerung === 'betrag' ? betragLesen : prozentLesen,
        )
      : []),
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
function betraege(a: VertragSpeichern): [string, number | null][] {
  return [
    ...a.preise.map((preis, i): [string, number | null] => [`preise[${i}].betrag`, preis.betrag]),
    ...a.einmalkosten.map((zeile, i): [string, number | null] => [
      `einmalkosten[${i}].betrag`,
      zeile.betrag,
    ]),
    ['preissteigerung.betrag', a.preissteigerung?.betrag ?? null],
  ];
}
