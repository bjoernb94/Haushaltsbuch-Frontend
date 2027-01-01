import { KategorieAntwort, Kategorieart, Kategoriefarbe, KategorieSchluessel } from '../api/api';
import { NachrichtParameter } from '../benachrichtigungen/nachricht';
import { Schluessel, TextFunktion } from '../sprache/schluessel';

/** Die Arten in der Reihenfolge des Backends, so stehen auch die Gruppen in Liste und Auswahl. */
export const KATEGORIEARTEN: readonly Kategorieart[] = ['AUSGABE', 'EINNAHME', 'UMBUCHUNG'];

/**
 * Die Palette in der Reihenfolge der Farbwahl im Design System (nicht der des Schemas): danach auch der Vorschlag
 * beim Anlegen (AN-20).
 */
export const KATEGORIEFARBEN: readonly Kategoriefarbe[] = [
  'GRUEN',
  'OLIV',
  'TUERKIS',
  'BLAU',
  'INDIGO',
  'VIOLETT',
  'PFLAUME',
  'PINK',
  'ORANGE',
  'BRAUN',
  'GELB',
  'GRAU',
];

const TOKEN: Readonly<Record<Kategoriefarbe, string>> = {
  GRUEN: 'var(--app-kategorie-gruen)',
  OLIV: 'var(--app-kategorie-oliv)',
  TUERKIS: 'var(--app-kategorie-tuerkis)',
  BLAU: 'var(--app-kategorie-blau)',
  INDIGO: 'var(--app-kategorie-indigo)',
  VIOLETT: 'var(--app-kategorie-violett)',
  PFLAUME: 'var(--app-kategorie-pflaume)',
  PINK: 'var(--app-kategorie-pink)',
  ORANGE: 'var(--app-kategorie-orange)',
  BRAUN: 'var(--app-kategorie-braun)',
  GELB: 'var(--app-kategorie-gelb)',
  GRAU: 'var(--app-kategorie-grau)',
};

/** Das Token der Farbe, z. B. für {@code background} eines Punkts. */
export function kategoriefarbeToken(farbe: Kategoriefarbe): string {
  return TOKEN[farbe];
}

/** Schlüssel des Namens einer Standardkategorie. */
export function standardnameSchluessel(schluessel: KategorieSchluessel): Schluessel {
  return `gemeinsam.kategorie.${schluessel}`;
}

/** Eine Kategorie, wie sie Antworten nennen: mit Schlüssel (Standard) oder eigenem Namen. */
export type Benannt = Pick<KategorieAntwort, 'schluessel' | 'name'>;

/**
 * Der angezeigte Name: Eine Standardkategorie erscheint übersetzt, bis jemand sie umbenennt (KT-2), eine eigene mit
 * ihrem Namen.
 */
export function kategorieName({ schluessel, name }: Benannt, text: TextFunktion): string {
  return schluessel ? text(standardnameSchluessel(schluessel)) : (name ?? '');
}

/** Der Name als Parameter einer Meldung: bei Standardkategorien der Schlüssel, damit er die Sprache mitwechselt. */
export function kategorieNameParameter({ schluessel, name }: Benannt): NachrichtParameter {
  return schluessel
    ? { typ: 'text', schluessel: standardnameSchluessel(schluessel) }
    : (name ?? '');
}

/** Sortiert nach dem angezeigten Namen in der Sprache (die Reihenfolge des Backends gilt für die Schlüssel). */
export function nachName<T extends Benannt>(
  kategorien: readonly T[],
  text: TextFunktion,
  sprache: string,
): T[] {
  const vergleich = new Intl.Collator(sprache, { sensitivity: 'base' });
  return kategorien
    .map((kategorie) => ({ kategorie, name: kategorieName(kategorie, text) }))
    .sort((a, b) => vergleich.compare(a.name, b.name))
    .map(({ kategorie }) => kategorie);
}
