import { VertragAntwort, Waehrung } from '../../../core/api/api';
import { EinmalkostenEingabe, PreisEingabe, PreissteigerungEingabe } from '../vertrag.service';
import { verbleibendeUnterbrechungen } from './unterbrechungen';
import {
  betragEingabe,
  betragLesen,
  EinmalkostenWerte,
  prozentLesen,
  VertragSpeichern,
  VertragWerte,
} from './vertrag-werte';

// Von der Antwort des Backends zu den Formularwerten (Bearbeiten) und von den Werten zur Anfrage.

function textOderNull(eingabe: string): string | null {
  return eingabe.trim() || null;
}

/**
 * Vorbelegung zum Bearbeiten. Das Backend sortiert die Preise nach Datum, der erste gilt ab Vertragsbeginn;
 * er steht unter „Betrag“, die übrigen in der Liste.
 */
export function werteAus(v: VertragAntwort): VertragWerte {
  const [erster, ...spaetere] = v.preise;
  const betrag = (wert: number) => betragEingabe(wert, v.waehrung);
  return {
    anbieter: v.anbieter,
    bezeichnung: v.bezeichnung ?? '',
    kategorieId: v.kategorie.id,
    vertragsnummer: v.vertragsnummer ?? '',
    waehrung: v.waehrung,
    betrag: betrag(erster?.betrag ?? v.betrag),
    preise: spaetere.map((preis) => ({
      gueltigAb: preis.gueltigAb,
      betrag: betrag(preis.betrag),
      automatisch: preis.automatisch,
    })),
    anteilProzent: v.anteilProzent?.toString().replace('.', ',') ?? '',
    zahlweise: v.zahlweise,
    beginn: v.beginn,
    zahlungsweg: v.zahlungsweg ?? '',
    nichtKuendbar: !v.kuendbar,
    laufzeitende: v.laufzeitende ?? '',
    verlaengerung: v.verlaengerung ?? '',
    kuendigungsfristMonate: v.kuendigungsfristMonate?.toString() ?? '',
    gekuendigt: !!v.gekuendigtZum,
    gekuendigtZum: v.gekuendigtZum ?? '',
    notiz: v.notiz ?? '',
    einmalkosten: v.einmalkosten.map((zeile) => ({
      bezeichnung: zeile.bezeichnung,
      betrag: betrag(zeile.betrag),
      faelligAm: zeile.faelligAm,
    })),
    preisgarantieBis: v.preisgarantieBis ?? '',
    ...steigerungWerte(v.preissteigerung, v.waehrung),
    erinnerungSonderkuendigung: v.erinnerungSonderkuendigung,
    entfernteUnterbrechungen: [],
  };
}

type SteigerungWerte = Pick<
  VertragWerte,
  'steigt' | 'steigerungsart' | 'steigerungswert' | 'rhythmus' | 'naechsteErhoehungAm'
>;

/** Ohne Regel wie im Design: Prozent, jährlich. */
export const OHNE_STEIGERUNG: SteigerungWerte = {
  steigt: false,
  steigerungsart: 'PROZENT',
  steigerungswert: '',
  rhythmus: 'JAEHRLICH',
  naechsteErhoehungAm: '',
};

function steigerungWerte(
  regel: VertragAntwort['preissteigerung'],
  waehrung: Waehrung,
): SteigerungWerte {
  if (!regel) {
    return OHNE_STEIGERUNG;
  }
  return {
    steigt: true,
    steigerungsart: regel.art,
    steigerungswert:
      regel.art === 'PROZENT'
        ? (regel.prozent?.toString().replace('.', ',') ?? '')
        : regel.betrag
          ? betragEingabe(regel.betrag, waehrung)
          : '',
    rhythmus: regel.rhythmus,
    naechsteErhoehungAm: regel.naechsteAm,
  };
}

function preisEingabe(gueltigAb: string, betrag: string, automatisch = false): PreisEingabe {
  return {
    gueltigAb: gueltigAb || null,
    betrag: betragLesen(betrag),
    // Nur gesetzt, wenn die Antwort es so lieferte; fehlt es, zählt es als eingetragen.
    ...(automatisch && { automatisch }),
  };
}

function einmalkostenEingabe(zeile: EinmalkostenWerte): EinmalkostenEingabe {
  return {
    bezeichnung: textOderNull(zeile.bezeichnung),
    betrag: betragLesen(zeile.betrag),
    faelligAm: zeile.faelligAm || null,
  };
}

/** Zur Art nur der passende Wert, der andere {@code null} (sonst {@code PassenderWert}). */
function steigerungEingabe(w: VertragWerte): PreissteigerungEingabe | null {
  if (!w.steigt) {
    return null;
  }
  return {
    art: w.steigerungsart,
    prozent: w.steigerungsart === 'PROZENT' ? prozentLesen(w.steigerungswert) : null,
    betrag: w.steigerungsart === 'BETRAG' ? betragLesen(w.steigerungswert) : null,
    rhythmus: w.rhythmus,
    naechsteAm: w.naechsteErhoehungAm || null,
  };
}

/**
 * Anfrage aus den Formularwerten. Leere Felder gehen als {@code null}, denn {@code ""} wäre bei Enums
 * und Datum {@code ANFRAGE_UNGUELTIG} ohne Bezug zum Feld. Beträge sind Zahlen in {@code waehrung}.
 * Der Betrag ist der erste Preis und gilt ab Vertragsbeginn, die Liste folgt ({@code preise[i]} der
 * Feldfehler).
 */
export function anfrageAus(
  w: VertragWerte,
  gespeichert: VertragAntwort | null = null,
): VertragSpeichern {
  return {
    ...(gespeichert && {
      unterbrechungIds: verbleibendeUnterbrechungen(gespeichert, w.entfernteUnterbrechungen).map(
        ({ id }) => id,
      ),
    }),
    anbieter: textOderNull(w.anbieter),
    bezeichnung: textOderNull(w.bezeichnung),
    kategorieId: textOderNull(w.kategorieId),
    vertragsnummer: textOderNull(w.vertragsnummer),
    waehrung: w.waehrung || null,
    preise: [
      preisEingabe(w.beginn, w.betrag),
      ...w.preise.map((preis) => preisEingabe(preis.gueltigAb, preis.betrag, preis.automatisch)),
    ],
    zahlweise: w.zahlweise || null,
    beginn: w.beginn || null,
    zahlungsweg: w.zahlungsweg || null,
    kuendbar: !w.nichtKuendbar,
    laufzeitende: w.laufzeitende || null,
    verlaengerung: w.nichtKuendbar ? null : w.verlaengerung || null,
    kuendigungsfristMonate:
      w.nichtKuendbar || !w.kuendigungsfristMonate ? null : Number(w.kuendigungsfristMonate),
    gekuendigtZum: w.gekuendigt ? w.gekuendigtZum || null : null,
    notiz: textOderNull(w.notiz),
    anteilProzent: prozentLesen(w.anteilProzent),
    einmalkosten: w.einmalkosten.map(einmalkostenEingabe),
    preissteigerung: steigerungEingabe(w),
    preisgarantieBis: w.preisgarantieBis || null,
    erinnerungSonderkuendigung: w.erinnerungSonderkuendigung,
  };
}
