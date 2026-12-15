#!/usr/bin/env node
// Findet Import-Zyklen zwischen den Dateien unter src/app (#249). Ein Zyklus funktioniert mit inject() oft nur, weil
// DI erst zur Laufzeit auflöst; er macht die Schichten (core → shared → features) aber unklar und bricht, sobald ein
// Modul beim Laden auf ein anderes zugreift.
//
// Gezählt werden relative Importe in .ts-Dateien: import … from, import '…', export … from und import('…').
// Nicht gezählt: import type / export type und Importe, deren Namen alle mit type markiert sind (der Compiler
// entfernt sie), sowie Pakete (@angular/…).
//
// Aufruf: node scripts/zyklen-pruefen.mjs [<Ordner>]   (Standard src/app; Teil von npm run lint)

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

const argumente = process.argv.slice(2);
if (argumente.includes('--help') || argumente.includes('-h')) {
  console.log(`Aufruf: node scripts/zyklen-pruefen.mjs [<Ordner>]

Sucht Import-Zyklen zwischen den .ts-Dateien unter <Ordner> (Standard: src/app) und
beendet sich mit 1, wenn es einen gibt. Reine Typ-Importe (import type) zählen nicht.
Läuft als Teil von npm run lint.`);
  process.exit(0);
}

const wurzel = resolve(argumente[0] ?? 'src/app');

/** Alle .ts-Dateien unter einem Ordner. */
function dateien(ordner) {
  return readdirSync(ordner).flatMap((name) => {
    const pfad = join(ordner, name);
    if (statSync(pfad).isDirectory()) return dateien(pfad);
    return name.endsWith('.ts') ? [pfad] : [];
  });
}

/** Quelltext ohne Kommentare, damit Beispiele in JSDoc nicht als Import zählen. Zeichenketten bleiben, wie sie sind. */
function ohneKommentare(text) {
  return text.replace(/\/\*[\s\S]*?\*\/|(^|[^:'"`\\])\/\/.*$/gm, (_, vor) => vor ?? '');
}

/** Alle Namen in { … } mit type markiert, z. B. import { type A, type B } from '…'. */
function nurTypen(klausel) {
  const namen = /\{([^}]*)\}/.exec(klausel);
  // Ein Standard- oder Namensraum-Import daneben (A, { type B } / * as A) bleibt zur Laufzeit.
  if (!namen || /\w/.test(klausel.replace(namen[0], ''))) return false;
  const teile = namen[1]
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);
  return teile.length > 0 && teile.every((t) => t.startsWith('type '));
}

/** Relative Ziele der Importe einer Datei, die zur Laufzeit bleiben. */
function importe(text) {
  const ziele = [];
  const quelle = ohneKommentare(text);
  const statisch =
    /(?:^|[;\n])\s*(import|export)\s+(type\s+)?([^;'"]*?)\s*from\s*['"]([^'"]+)['"]/g;
  for (const [, , typ, klausel, ziel] of quelle.matchAll(statisch)) {
    if (!typ && !nurTypen(klausel)) ziele.push(ziel);
  }
  for (const [, ziel] of quelle.matchAll(/(?:^|[;\n])\s*import\s*['"]([^'"]+)['"]/g))
    ziele.push(ziel);
  for (const [, ziel] of quelle.matchAll(/\bimport\(\s*['"]([^'"]+)['"]\s*\)/g)) ziele.push(ziel);
  return ziele.filter((ziel) => ziel.startsWith('.'));
}

/** Datei hinter einem relativen Import: <ziel>.ts oder <ziel>/index.ts. */
function aufloesen(von, ziel) {
  const basis = resolve(dirname(von), ziel);
  return [`${basis}.ts`, join(basis, 'index.ts'), basis].find(
    (pfad) => pfad.endsWith('.ts') && existsSync(pfad),
  );
}

const graph = new Map();
for (const datei of dateien(wurzel)) {
  const kanten = importe(readFileSync(datei, 'utf8'))
    .map((ziel) => aufloesen(datei, ziel))
    .filter(Boolean);
  graph.set(datei, [...new Set(kanten)]);
}

// Stark zusammenhängende Komponenten (Tarjan); jede mit mehr als einer Datei oder einem Selbstimport ist ein Zyklus.
let zaehler = 0;
const index = new Map();
const tiefste = new Map();
const stapel = [];
const aufStapel = new Set();
const komponenten = [];

function besuchen(datei) {
  index.set(datei, zaehler);
  tiefste.set(datei, zaehler);
  zaehler++;
  stapel.push(datei);
  aufStapel.add(datei);
  for (const ziel of graph.get(datei) ?? []) {
    if (!index.has(ziel)) {
      besuchen(ziel);
      tiefste.set(datei, Math.min(tiefste.get(datei), tiefste.get(ziel)));
    } else if (aufStapel.has(ziel)) {
      tiefste.set(datei, Math.min(tiefste.get(datei), index.get(ziel)));
    }
  }
  if (tiefste.get(datei) === index.get(datei)) {
    const komponente = [];
    let d;
    do {
      d = stapel.pop();
      aufStapel.delete(d);
      komponente.push(d);
    } while (d !== datei);
    komponenten.push(komponente);
  }
}

for (const datei of graph.keys()) if (!index.has(datei)) besuchen(datei);

/** Ein kürzester Weg im Zyklus von start zurück zu start, nur über Dateien der Komponente. */
function rundweg(start, menge) {
  const vorgaenger = new Map();
  const warteschlange = [start];
  while (warteschlange.length) {
    const d = warteschlange.shift();
    for (const ziel of graph.get(d) ?? []) {
      if (!menge.has(ziel)) continue;
      if (ziel === start) {
        const weg = [d];
        while (weg[0] !== start) weg.unshift(vorgaenger.get(weg[0]));
        return [...weg, start];
      }
      if (!vorgaenger.has(ziel)) {
        vorgaenger.set(ziel, d);
        warteschlange.push(ziel);
      }
    }
  }
  return [start, start];
}

const zyklen = komponenten.filter((k) => k.length > 1 || (graph.get(k[0]) ?? []).includes(k[0]));
const name = (pfad) => relative(wurzel, pfad);

if (zyklen.length === 0) {
  console.log(
    `Keine Import-Zyklen unter ${relative(process.cwd(), wurzel) || '.'} (${graph.size} Dateien).`,
  );
  process.exit(0);
}

console.error(`Import-Zyklen unter ${relative(process.cwd(), wurzel) || '.'}: ${zyklen.length}`);
for (const komponente of zyklen) {
  const sortiert = komponente.map(name).sort();
  const start = komponente.find((d) => name(d) === sortiert[0]);
  const weg = rundweg(start, new Set(komponente));
  console.error(`\n  ${weg.map(name).join('\n    → ')}`);
  if (komponente.length > weg.length - 1) {
    console.error(`  (${komponente.length} Dateien im Zyklus: ${sortiert.join(', ')})`);
  }
}
console.error(
  '\nReine Funktionen in eine eigene Datei ziehen oder nur Typen importieren (import type), siehe docs/entwicklung.md, „Was npm run lint prüft“.',
);
process.exit(1);
