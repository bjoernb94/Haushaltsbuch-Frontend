import {
  Erhoehungsrhythmus,
  Steigerungsart,
  VertragAenderung,
  Verlaengerung,
  Waehrung,
  Zahlungsweg,
  Zahlweise,
} from '../../../core/api/api';
import { Zahleingabe } from '../../../shared/format/zahl-eingabe';
import { VertragEingabe } from '../vertrag.service';

// Werte des Vertragsformulars: Texte wie eingegeben, Beträge und Prozent wie gelesen (Zahleingabe, #319).

/** Eine Zeile der Liste „Preise“ nach dem Betrag ab Vertragsbeginn. */
export interface PreisWerte {
  gueltigAb: string;
  betrag: Zahleingabe;
  /**
   * Vom Backend aus der Preissteigerung angelegt; geht unverändert zurück, ob es bleibt, entscheidet
   * das Backend (ADR 0022).
   */
  automatisch: boolean;
}

/** Die Eingabefelder einer Preiszeile, an denen Fehler stehen können. */
export type PreisEingabeFeld = Exclude<keyof PreisWerte, 'automatisch'>;

/** Eine Zeile der Einmalkosten. */
export interface EinmalkostenWerte {
  bezeichnung: string;
  betrag: Zahleingabe;
  faelligAm: string;
}

/** Werte der Formularfelder: Texte unverändert wie eingegeben, Zahlen wie gelesen. */
export interface VertragWerte {
  anbieter: string;
  bezeichnung: string;
  kategorieId: string;
  vertragsnummer: string;
  /** Gilt für alle Beträge des Vertrags; neu mit der Währung des Haushalts vorbelegt. */
  waehrung: Waehrung | '';
  /** Der erste Preis; er gilt ab {@link beginn}. */
  betrag: Zahleingabe;
  /** Alle späteren Preise, in der Reihenfolge der Antwort bzw. der Eingabe. */
  preise: PreisWerte[];
  /** Leer = 100 %. */
  anteilProzent: Zahleingabe;
  zahlweise: Zahlweise | '';
  beginn: string;
  zahlungsweg: Zahlungsweg | '';
  nichtKuendbar: boolean;
  laufzeitende: string;
  verlaengerung: Verlaengerung | '';
  kuendigungsfristMonate: string;
  gekuendigt: boolean;
  gekuendigtZum: string;
  notiz: string;
  /** In der Reihenfolge der Antwort bzw. der Eingabe. */
  einmalkosten: EinmalkostenWerte[];
  preisgarantieBis: string;
  /** Schalter „Preis steigt regelmäßig“; aus, gehen die Felder darunter nicht mit. */
  steigt: boolean;
  steigerungsart: Steigerungsart;
  /** Prozent oder Betrag, je nach {@link steigerungsart}. */
  steigerungswert: Zahleingabe;
  rhythmus: Erhoehungsrhythmus;
  naechsteErhoehungAm: string;
  erinnerungSonderkuendigung: boolean;
  /** IDs der Unterbrechungen, die beim Sichern entfernt werden (nur beim Bearbeiten). */
  entfernteUnterbrechungen: string[];
}

/**
 * Was das Formular zum Speichern meldet; beim Bearbeiten mit den IDs der Unterbrechungen, die bleiben.
 */
export type VertragSpeichern = Required<VertragEingabe> &
  Partial<Pick<VertragAenderung, 'unterbrechungIds'>>;

/** {@code einmalkosten} steht für Fehler an der ganzen Liste, z. B. zu viele Einträge. */
export type EinzelFeld = Exclude<keyof VertragWerte, 'preise'>;

/** Feld einer Zeile der Preisliste, z. B. {@code preise.0.gueltigAb}. */
export type PreisFeld = `preise.${number}.${PreisEingabeFeld}`;

/** Feld einer Zeile der Einmalkosten, z. B. {@code einmalkosten.0.faelligAm}. */
export type EinmalkostenFeld = `einmalkosten.${number}.${keyof EinmalkostenWerte}`;

export type VertragFeld = EinzelFeld | PreisFeld | EinmalkostenFeld;

export function preisFeld(index: number, feld: PreisEingabeFeld): PreisFeld {
  return `preise.${index}.${feld}`;
}

export function einmalkostenFeld(index: number, feld: keyof EinmalkostenWerte): EinmalkostenFeld {
  return `einmalkosten.${index}.${feld}`;
}
