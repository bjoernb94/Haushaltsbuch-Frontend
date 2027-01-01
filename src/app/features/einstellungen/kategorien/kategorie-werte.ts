import {
  KategorieAenderung,
  KategorieAnfrage,
  KategorieAntwort,
  Kategorieart,
  Kategoriefarbe,
  Komponente,
} from '../../../core/api/api';
import { KATEGORIEFARBEN } from '../../../core/kategorien/kategorie-texte';
import { textBereinigen } from '../../../core/pruefung/pruefung';

/**
 * Welche der beiden Komponenten gebucht sind, die den Katalog nutzen: Davon hängen Filter, Anzahlen und die Felder Art
 * und „Verwenden für“ ab. Sind nur Verträge gebucht, gibt es nur Ausgaben für Verträge.
 */
export type Gebucht = 'beide' | 'vertraege' | 'finanzen';

export function gebuchtAus(komponenten: readonly Komponente[]): Gebucht | null {
  const vertraege = komponenten.includes('VERTRAGSUEBERSICHT');
  const finanzen = komponenten.includes('FINANZUEBERSICHT');
  return vertraege && finanzen ? 'beide' : vertraege ? 'vertraege' : finanzen ? 'finanzen' : null;
}

/** Filter der Liste (AN-3); ist nur eine Komponente gebucht, gibt es nur „Alle“ und „Ausgeblendet“. */
export type Filter = 'alle' | 'buchungen' | 'vertraege' | 'ausgeblendet';

export function filterFuer(gebucht: Gebucht): readonly Filter[] {
  return gebucht === 'beide'
    ? ['alle', 'buchungen', 'vertraege', 'ausgeblendet']
    : ['alle', 'ausgeblendet'];
}

/** Nur die Kategorien, die zu den gebuchten Komponenten passen. */
export function passend(kategorie: KategorieAntwort, gebucht: Gebucht): boolean {
  return gebucht === 'beide'
    ? true
    : gebucht === 'vertraege'
      ? kategorie.fuerVertraege
      : kategorie.fuerBuchungen;
}

export function imFilter(kategorie: KategorieAntwort, filter: Filter): boolean {
  if (filter === 'ausgeblendet') {
    return kategorie.ausgeblendet;
  }
  if (kategorie.ausgeblendet) {
    return false;
  }
  return (
    filter === 'alle' ||
    (filter === 'buchungen' ? kategorie.fuerBuchungen : kategorie.fuerVertraege)
  );
}

/** Was im Formular steht. Der Name ist der angezeigte, bei einer Standardkategorie also der übersetzte. */
export interface KategorieWerte {
  name: string;
  art: Kategorieart;
  fuerBuchungen: boolean;
  fuerVertraege: boolean;
  farbe: Kategoriefarbe;
  /** Nur beim Bearbeiten wählbar; neue Kategorien sind sichtbar. */
  ausgeblendet: boolean;
}

/** Vorschlag beim Anlegen: die erste Farbe der Palette, die in der Art noch frei ist, sonst Grau (AN-20). */
export function farbvorschlag(
  katalog: readonly KategorieAntwort[],
  art: Kategorieart,
): Kategoriefarbe {
  const belegt = new Set(katalog.filter((k) => k.art === art).map((k) => k.farbe));
  return KATEGORIEFARBEN.find((farbe) => !belegt.has(farbe)) ?? 'GRAU';
}

/** Neu: Ausgabe; die Verwendung ist die gebuchte, mit beiden zunächst Buchungen. */
export function leereWerte(katalog: readonly KategorieAntwort[], gebucht: Gebucht): KategorieWerte {
  return {
    name: '',
    art: 'AUSGABE',
    fuerBuchungen: gebucht !== 'vertraege',
    fuerVertraege: gebucht === 'vertraege',
    farbe: farbvorschlag(katalog, 'AUSGABE'),
    ausgeblendet: false,
  };
}

export function werteAus(kategorie: KategorieAntwort, angezeigterName: string): KategorieWerte {
  return {
    name: angezeigterName,
    art: kategorie.art,
    fuerBuchungen: kategorie.fuerBuchungen,
    fuerVertraege: kategorie.fuerVertraege,
    farbe: kategorie.farbe,
    ausgeblendet: kategorie.ausgeblendet,
  };
}

/** KT-7: Wer eine Kategorie ausblendet, auf die Regeln zielen (nur mit der Finanzübersicht), bestätigt das erst. */
export function ausblendenFragen(
  kategorie: KategorieAntwort,
  werte: KategorieWerte,
  gebucht: Gebucht,
): boolean {
  return (
    werte.ausgeblendet &&
    !kategorie.ausgeblendet &&
    kategorie.nutzung.regeln > 0 &&
    gebucht !== 'vertraege'
  );
}

/** Verträge nur bei Ausgaben: Wer die Art wechselt, verliert sie. */
export function artGewechselt(werte: KategorieWerte): KategorieWerte {
  return werte.art === 'AUSGABE' ? werte : { ...werte, fuerVertraege: false };
}

export function anlegenAnfrage(werte: KategorieWerte): KategorieAnfrage {
  return {
    // Leer schickt es wie das Backend null, damit die Prüfung „Bitte gib einen Namen ein.“ meldet.
    name: textBereinigen(werte.name) as string,
    art: werte.art,
    fuerBuchungen: werte.fuerBuchungen,
    fuerVertraege: werte.fuerVertraege,
    farbe: werte.farbe,
  };
}

/**
 * Ändern: Schlüssel und Name gehen zurück, wie sie kamen. Nur wer den Namen einer Standardkategorie ändert, ersetzt
 * ihren Schlüssel; sonst ersetzte schon eine neue Farbe in der deutschen Oberfläche den englischen Namen (KT-2).
 */
export function aenderungAnfrage(
  kategorie: KategorieAntwort,
  werte: KategorieWerte,
  angezeigterName: string,
): KategorieAenderung {
  const name = textBereinigen(werte.name);
  const standard = !!kategorie.schluessel && name === angezeigterName;
  return {
    version: kategorie.version,
    schluessel: standard ? kategorie.schluessel : null,
    name: standard ? null : name,
    art: werte.art,
    fuerBuchungen: werte.fuerBuchungen,
    fuerVertraege: werte.fuerVertraege,
    farbe: werte.farbe,
    ausgeblendet: werte.ausgeblendet,
  };
}

/** Ausblenden oder Einblenden mit den gespeicherten Angaben, ohne was im Formular steht. */
export function sichtbarkeitAnfrage(
  kategorie: KategorieAntwort,
  ausgeblendet: boolean,
): KategorieAenderung {
  const { version, schluessel, name, art, fuerBuchungen, fuerVertraege, farbe } = kategorie;
  return { version, schluessel, name, art, fuerBuchungen, fuerVertraege, farbe, ausgeblendet };
}

/** Buchungen oder Regeln nutzen sie, auch solche, die der Nutzer nicht sieht (die kennt er nur als „weitere“). */
function fuerBuchungenGebraucht({ nutzung }: KategorieAntwort): boolean {
  return nutzung.buchungen > 0 || nutzung.regeln > 0 || nutzung.weitereNichtSichtbare;
}

/** Benutzt: Löschen braucht eine Ersatzkategorie (KT-9), auch wenn nur Unsichtbares sie nutzt (HK-5). */
export function benutzt(kategorie: KategorieAntwort): boolean {
  return fuerBuchungenGebraucht(kategorie) || kategorie.nutzung.vertraege > 0;
}

/** „Buchungen“ bleibt an, solange Buchungen oder Regeln die Kategorie nutzen (KT-5). */
export function buchungenGesperrt(kategorie: KategorieAntwort): boolean {
  return kategorie.fuerBuchungen && fuerBuchungenGebraucht(kategorie);
}

/** „Verträge“ bleibt an und die Art Ausgabe, solange Verträge die Kategorie nutzen (KT-5). */
export function vertraegeGesperrt(kategorie: KategorieAntwort): boolean {
  return kategorie.fuerVertraege && kategorie.nutzung.vertraege > 0;
}

/**
 * Passende Ersatzkategorien: nicht sie selbst, nicht ausgeblendet, dieselbe Art und jede Verwendung, die gebraucht
 * wird. Verstöße meldet das Backend als {@code ErsatzPasstNicht}, wenn sich der Katalog inzwischen geändert hat.
 */
export function ersatzKandidaten(
  kategorie: KategorieAntwort,
  katalog: readonly KategorieAntwort[],
): KategorieAntwort[] {
  const vertraege = kategorie.nutzung.vertraege > 0;
  const buchungen = fuerBuchungenGebraucht(kategorie);
  return katalog.filter(
    (k) =>
      k.id !== kategorie.id &&
      !k.ausgeblendet &&
      k.art === kategorie.art &&
      (!vertraege || k.fuerVertraege) &&
      (!buchungen || k.fuerBuchungen),
  );
}

/** Der Vergleich beim Namen: ohne Groß- und Kleinschreibung, wie im Backend. */
export function nameVergleich(name: string): string {
  return name.trim().toLocaleLowerCase();
}
