import {
  Erhoehungsrhythmus,
  Steigerungsart,
  VertragAenderung,
  Verlaengerung,
  Waehrung,
  Zahlungsweg,
  Zahlweise,
} from '../../../core/api/api';
import { waehrungStellen } from '../../../core/waehrung/waehrung';
import { VertragEingabe } from '../vertrag.service';

// Werte des Vertragsformulars, wie eingegeben, und wie Beträge und Prozent gelesen und angezeigt werden.

/** Eine Zeile der Liste „Preise“ nach dem Betrag ab Vertragsbeginn. */
export interface PreisWerte {
  gueltigAb: string;
  betrag: string;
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
  betrag: string;
  faelligAm: string;
}

/** Werte der Formularfelder, unverändert wie eingegeben. */
export interface VertragWerte {
  anbieter: string;
  bezeichnung: string;
  kategorieId: string;
  vertragsnummer: string;
  /** Gilt für alle Beträge des Vertrags; neu mit der Währung des Haushalts vorbelegt. */
  waehrung: Waehrung | '';
  /** Der erste Preis; er gilt ab {@link beginn}. */
  betrag: string;
  /** Alle späteren Preise, in der Reihenfolge der Antwort bzw. der Eingabe. */
  preise: PreisWerte[];
  /** Leer = 100 %. */
  anteilProzent: string;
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
  steigerungswert: string;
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

// Ohne Tausenderpunkte oder mit korrekt gesetzten. „12.50“ passt absichtlich nicht: Das ist weder
// deutsch noch eindeutig und darf nicht still zu 1250 werden.
const BETRAG_MUSTER = /^-?(\d+|\d{1,3}(\.\d{3})+)(,\d+)?$/;

// Mehr Stellen kann eine JSON-Zahl aus dem Browser nicht genau wiedergeben.
const BETRAG_MAX_STELLEN = 15;

/** Liest einen Betrag mit Komma, {@code null} wenn das nicht eindeutig geht. Nicht gerundet. */
export function betragLesen(eingabe: string): number | null {
  const text = eingabe.trim();
  if (!BETRAG_MUSTER.test(text) || text.replace(/\D/g, '').length > BETRAG_MAX_STELLEN) {
    return null;
  }
  return Number(text.replaceAll('.', '').replace(',', '.'));
}

// Mit Komma wie im Design; was sich nicht lesen lässt, darf nicht still zu 100 % werden.
const PROZENT_MUSTER = /^\d+(,\d+)?$/;

/**
 * Liest Prozent mit Komma (Anteil, Erhöhung), {@code null} wenn das nicht geht. Grenzen prüft das
 * Backend.
 */
export function prozentLesen(eingabe: string): number | null {
  const text = eingabe.trim();
  return PROZENT_MUSTER.test(text) ? Number(text.replace(',', '.')) : null;
}

/** Platzhalter der Betragsfelder mit den Nachkommastellen der Währung: „0,00“, ohne (ISK) „0“. */
export function betragPlatzhalter(waehrung: string): string {
  return waehrung && waehrungStellen(waehrung) === 0 ? '0' : '0,00';
}

/** Wie das Backend ihn speichert, mit Komma und den Stellen der Währung (EUR „12,50“, ISK „12500“). */
export function betragEingabe(wert: number, waehrung: string): string {
  return wert.toFixed(waehrungStellen(waehrung)).replace('.', ',');
}
