import { Dateiformat, KontoimportDateiAntwort } from '../../../../core/api/api';

/** Höchstens 10 MB je Datei (IM-10), wie im Backend in MiB. Die Prüfung hier dient nur der Bedienung. */
export const HOECHSTENS_BYTE = 10 * 1024 * 1024;

/** Warum eine Datei nicht mitgeht: Format, Größe, leer (alle drei übersprungen) oder laut IBAN ein anderes Konto. */
export type Grund = 'format' | 'zuGross' | 'leer' | 'anderesKonto';

/** Eine Datei der Auswahl: noch im Browser ({@code datei}) oder schon im Import ({@code id}). */
export interface ImportDatei {
  /** Eindeutig in der Liste: die ID im Import, sonst eine laufende Nummer. */
  schluessel: string;
  name: string;
  groesse: number;
  /** Noch nicht hochgeladen; {@code null}, sobald sie im Import ist. */
  datei: File | null;
  /** ID im Import; {@code null}, solange sie nicht hochgeladen ist. */
  id: string | null;
  grund: Grund | null;
}

/** Endung der Dateien je Format; CAMT.053 ist XML. Der Name bestimmt im Backend nicht das Format, nur hier die Auswahl. */
const ENDUNG: Readonly<Record<Dateiformat, string>> = { CSV: 'csv', PDF: 'pdf', CAMT_053: 'xml' };

/** Ohne gewähltes Konto alle Formate, die es gibt. */
export const ALLE_FORMATE: readonly Dateiformat[] = ['CSV', 'PDF', 'CAMT_053'];

export function endungen(formate: readonly Dateiformat[]): string[] {
  return [...new Set(formate.map((format) => ENDUNG[format]))];
}

/** „csv“ aus „Umsaetze.CSV“; ohne Endung leer. */
export function endung(name: string): string {
  return /\.([a-z0-9]+)$/i.exec(name)?.[1].toLowerCase() ?? '';
}

/** Übersprungen wegen Format, Größe oder weil sie leer ist; sonst {@code null}. */
export function pruefen(
  name: string,
  groesse: number,
  formate: readonly Dateiformat[],
): Grund | null {
  if (!endungen(formate).includes(endung(name))) {
    return 'format';
  }
  if (groesse > HOECHSTENS_BYTE) {
    return 'zuGross';
  }
  return groesse === 0 ? 'leer' : null;
}

let nummer = 0;

/** Hängt neue Dateien an; dieselbe Datei (Name und Größe) nur einmal, auch wenn sie schon im Import ist. */
export function dazu(
  liste: readonly ImportDatei[],
  neu: readonly File[],
  formate: readonly Dateiformat[],
): ImportDatei[] {
  const ergebnis = [...liste];
  for (const datei of neu) {
    if (!ergebnis.some((d) => d.name === datei.name && d.groesse === datei.size)) {
      ergebnis.push({
        schluessel: `neu-${++nummer}`,
        name: datei.name,
        groesse: datei.size,
        datei,
        id: null,
        grund: pruefen(datei.name, datei.size, formate),
      });
    }
  }
  return ergebnis;
}

/** Eine Datei, die schon im Import ist; laut IBAN eines anderen Kontos (LE-4) mit Grund. */
export function vomBackend({ id, name, groesse, ergebnis }: KontoimportDateiAntwort): ImportDatei {
  return {
    schluessel: id,
    name,
    groesse,
    datei: null,
    id,
    grund: ergebnis === 'ANDERES_KONTO' ? 'anderesKonto' : null,
  };
}

/** Nach dem Wechsel des Kontos gilt das Format von dessen Bank. */
export function neuPruefen(
  liste: readonly ImportDatei[],
  formate: readonly Dateiformat[],
): ImportDatei[] {
  return liste.map((d) => (d.datei ? { ...d, grund: pruefen(d.name, d.groesse, formate) } : d));
}

/** Dateien eines anderen Kontos oben, sonst findet man sie unter 50 nicht; sonst in der Reihenfolge der Auswahl. */
export function sortiert(liste: readonly ImportDatei[]): ImportDatei[] {
  const fremd = liste.filter((d) => d.grund === 'anderesKonto');
  return [...fremd, ...liste.filter((d) => d.grund !== 'anderesKonto')];
}

/** Die Dateien, die mitgehen: ohne Grund. */
export function bereit(liste: readonly ImportDatei[]): ImportDatei[] {
  return liste.filter((d) => d.grund === null);
}

/** Übersprungen (Format, Größe, leer); Dateien eines anderen Kontos zählen nicht dazu, sie muss man entfernen. */
export function uebersprungen(liste: readonly ImportDatei[]): ImportDatei[] {
  return liste.filter((d) => d.grund !== null && d.grund !== 'anderesKonto');
}
