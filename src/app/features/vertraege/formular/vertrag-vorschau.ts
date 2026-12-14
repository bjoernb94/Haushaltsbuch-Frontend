import { Feldfehler, VertragAntwort, VertragVorschauAnfrage } from '../../../core/api/api';
import { nachkommastellenPruefen } from '../../../core/pruefung/pruefung';
import { PreisEingabe, PreissteigerungEingabe } from '../vertrag.service';
import { verbleibendeUnterbrechungen } from './unterbrechungen';
import { anfrageAus } from './vertrag-anfrage';
import { VertragWerte } from './vertrag-werte';

// Wie das Backend (1 bis 100, höchstens eine Nachkommastelle); nur damit die Vorschau nicht scheitert.
const ANTEIL_VORSCHAU = /^\d{1,3}(,\d)?$/;

function anteilFuerVorschau(eingabe: string, anteil: number | null): number | null {
  return ANTEIL_VORSCHAU.test(eingabe.trim()) && anteil !== null && anteil >= 1 && anteil <= 100
    ? anteil
    : null;
}

// Wie das Backend (größer 0, höchstens 100, zwei Nachkommastellen); nur damit die Vorschau nicht scheitert.
const ERHOEHUNG_VORSCHAU = /^\d{1,3}(,\d{1,2})?$/;

/** Ein Wert, den das Backend sicher ablehnt, fehlt; die Vorschau übergeht die Regel dann. */
function steigerungFuerVorschau(
  w: VertragWerte,
  regel: PreissteigerungEingabe | null,
): PreissteigerungEingabe | null {
  if (!regel) {
    return null;
  }
  const prozent =
    regel.prozent != null &&
    ERHOEHUNG_VORSCHAU.test(w.steigerungswert.trim()) &&
    regel.prozent > 0 &&
    regel.prozent <= 100
      ? regel.prozent
      : null;
  const betrag = regel.betrag != null && passt(regel.betrag, w.waehrung) ? regel.betrag : null;
  return { ...regel, prozent, betrag };
}

/** Größer 0 und mit nicht mehr Nachkommastellen, als die Währung hat; sonst meldet das Formular den Betrag. */
function passt(betrag: number, waehrung: string): boolean {
  return betrag > 0 && !nachkommastellenPruefen('', betrag, waehrung).length;
}

/**
 * Die Anfrage der Vorschau und, je Liste, die Position jeder gesendeten Zeile in der Anfrage zum Speichern
 * ({@code preise[0]} ist der Betrag ab Beginn); damit gehören die Feldfehler der Vorschau zu den Zeilen im Formular.
 */
export interface VorschauAuswahl {
  anfrage: VertragVorschauAnfrage;
  preise: number[];
  einmalkosten: number[];
}

/**
 * Das ganze Formular für die Vorschau. Was schon an einem einzelnen Feld scheitert und das Formular selbst
 * meldet, fehlt, damit die übrigen Werte beim Tippen bleiben: Preise und Einmalkosten ohne Betrag oder mit
 * Betrag nicht größer 0 oder mit mehr Nachkommastellen, als die Währung hat, ein Anteil nicht wie „33,3“, ein Prozent nicht wie „2,75“ oder über 100. Fehlt der
 * erste Preis, fehlen alle: Sonst wäre ein späterer der früheste und verstieße gegen
 * {@code ErsterPreisAbBeginn}. Regeln über mehrere Felder (z. B. ein Preis vor dem Beginn) prüft die Vorschau
 * und meldet sie als Feldfehler ({@link vorschauFelder}); unvollständige Zeilen (auch ohne Datum) ignoriert sie.
 * Sie rechnet in der gewählten Währung und rundet auf deren Nachkommastellen.
 */
export function vorschauAuswahl(
  w: VertragWerte,
  gespeichert: VertragAntwort | null = null,
): VorschauAuswahl {
  const a = anfrageAus(w, gespeichert);
  const brauchbar = ({ betrag }: PreisEingabe) => betrag !== null && passt(betrag, w.waehrung);
  const preise = brauchbar(a.preise[0]) ? positionen(a.preise, brauchbar) : [];
  const einmalkosten = positionen(
    a.einmalkosten,
    ({ betrag }) => betrag === null || passt(betrag, w.waehrung),
  );
  return {
    anfrage: {
      waehrung: a.waehrung,
      kuendbar: !w.nichtKuendbar,
      preise: preise.map((i) => a.preise[i]),
      anteilProzent: anteilFuerVorschau(w.anteilProzent, a.anteilProzent),
      einmalkosten: einmalkosten.map((i) => a.einmalkosten[i]),
      preissteigerung: steigerungFuerVorschau(w, a.preissteigerung),
      preisgarantieBis: a.preisgarantieBis,
      zahlweise: a.zahlweise,
      beginn: a.beginn,
      laufzeitende: a.laufzeitende,
      verlaengerung: a.verlaengerung,
      kuendigungsfristMonate: a.kuendigungsfristMonate,
      gekuendigtZum: a.gekuendigtZum,
      // Unverändert aus der Antwort, damit gelöschte Stufen in der Vorschau nicht wieder entstehen.
      preissteigerungBetrachtetBis: gespeichert?.preissteigerungBetrachtetBis ?? null,
      // Status und Kündigung zählen ab dem aktuellen Beginn, also nach der letzten verbleibenden.
      unterbrechungen: verbleibendeUnterbrechungen(gespeichert, w.entfernteUnterbrechungen).map(
        ({ von, bis, art }) => ({ von, bis, art }),
      ),
    },
    preise,
    einmalkosten,
  };
}

function positionen<T>(liste: readonly T[], behalten: (eintrag: T) => boolean): number[] {
  return liste.flatMap((eintrag, i) => (behalten(eintrag) ? [i] : []));
}

/** Die Anfrage der Vorschau, siehe {@link vorschauAuswahl}. */
export function vorschauAus(
  w: VertragWerte,
  gespeichert: VertragAntwort | null = null,
): VertragVorschauAnfrage {
  return vorschauAuswahl(w, gespeichert).anfrage;
}

const VORSCHAU_ZEILE = /^(preise|einmalkosten)\[(\d+)\]/;

/**
 * Feldfehler der Vorschau mit den Pfaden der Anfrage zum Speichern: {@code preise[1]} der Vorschau ist z. B.
 * {@code preise[3]}, wenn davor zwei Zeilen fehlten. Eine Zeile, die es nicht gab, verliert ihr Feld.
 */
export function vorschauFelder(
  felder: readonly Feldfehler[],
  auswahl: Pick<VorschauAuswahl, 'preise' | 'einmalkosten'>,
): Feldfehler[] {
  return felder.map((fehler) => {
    const zeile = fehler.feld ? VORSCHAU_ZEILE.exec(fehler.feld) : null;
    if (!zeile || !fehler.feld) {
      return fehler;
    }
    const liste = zeile[1] as 'preise' | 'einmalkosten';
    const position = auswahl[liste][Number(zeile[2])];
    return {
      ...fehler,
      feld:
        position === undefined
          ? null
          : `${liste}[${position}]${fehler.feld.slice(zeile[0].length)}`,
    };
  });
}
