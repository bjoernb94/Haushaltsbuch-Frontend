import { NonNullableFormBuilder } from '@angular/forms';
import {
  Erhoehungsrhythmus,
  Steigerungsart,
  Verlaengerung,
  Waehrung,
  Zahlungsweg,
  Zahlweise,
} from '../../../core/api/api';
import { Zahleingabe } from '../../../shared/format/zahl-eingabe';
import { EinmalkostenZeile } from './vertrag-einmalkosten-zeilen/vertrag-einmalkosten-zeilen';
import { PreisZeile } from './vertrag-preisliste/vertrag-preisliste';
import { VertragFeld } from './vertrag-werte';

/** Die Felder des Vertragsformulars, leer; {@code getRawValue()} ergibt {@code VertragWerte}. */
export function vertragGruppe(fb: NonNullableFormBuilder) {
  return fb.group({
    anbieter: [''],
    bezeichnung: [''],
    kategorieId: [''],
    vertragsnummer: [''],
    waehrung: fb.control<Waehrung | ''>(''),
    betrag: fb.control<Zahleingabe>(null),
    preise: fb.array<PreisZeile>([]),
    anteilProzent: fb.control<Zahleingabe>(null),
    zahlweise: fb.control<Zahlweise | ''>(''),
    beginn: [''],
    zahlungsweg: fb.control<Zahlungsweg | ''>(''),
    nichtKuendbar: [false],
    laufzeitende: [''],
    verlaengerung: fb.control<Verlaengerung | ''>(''),
    kuendigungsfristMonate: [''],
    gekuendigt: [false],
    gekuendigtZum: [''],
    notiz: [''],
    einmalkosten: fb.array<EinmalkostenZeile>([]),
    preisgarantieBis: [''],
    steigt: [false],
    steigerungsart: fb.control<Steigerungsart>('PROZENT'),
    steigerungswert: fb.control<Zahleingabe>(null),
    rhythmus: fb.control<Erhoehungsrhythmus>('JAEHRLICH'),
    naechsteErhoehungAm: [''],
    erinnerungSonderkuendigung: [true],
    entfernteUnterbrechungen: fb.control<string[]>([]),
  });
}

export function preisZeile(fb: NonNullableFormBuilder): PreisZeile {
  return fb.group({
    gueltigAb: [''],
    betrag: fb.control<Zahleingabe>(null),
    automatisch: [false],
  });
}

export function einmalkostenZeile(fb: NonNullableFormBuilder): EinmalkostenZeile {
  return fb.group({
    bezeichnung: [''],
    betrag: fb.control<Zahleingabe>(null),
    faelligAm: [''],
  });
}

type Liste = 'preise' | 'einmalkosten';

/**
 * Nach dem Entfernen der Zeile {@code index}: Felder dieser Zeile fallen weg, die der Zeilen danach rücken
 * eine Zeile nach oben, die der anderen Liste bleiben (für {@code Formularfehler.umbenennen}).
 */
export function zeileEntfernt(liste: Liste, index: number) {
  return (feld: VertragFeld): VertragFeld | null => {
    const zeile = /^(\w+)\.(\d+)\.(\w+)$/.exec(feld);
    if (!zeile || zeile[1] !== liste) {
      return feld;
    }
    const i = Number(zeile[2]);
    return i === index ? null : (`${liste}.${i > index ? i - 1 : i}.${zeile[3]}` as VertragFeld);
  };
}
