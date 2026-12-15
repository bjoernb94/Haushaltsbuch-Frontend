#!/usr/bin/env node
// Findet Import-Zyklen zwischen den Dateien unter src/app (#249). Ein Zyklus funktioniert mit inject() oft nur, weil
// DI erst zur Laufzeit auflöst; er macht die Schichten (core → shared → features) aber unklar und bricht, sobald ein
// Modul beim Laden auf ein anderes zugreift.
//
// Welche Importe zählen, steht in scripts/importgraph.mjs.
//
// Aufruf: node scripts/zyklen-pruefen.mjs [<Ordner>]   (Standard src/app; Teil von npm run lint)

import { relative, resolve } from 'node:path';

import { importgraph } from './importgraph.mjs';

const argumente = process.argv.slice(2);
if (argumente.includes('--help') || argumente.includes('-h')) {
  console.log(`Aufruf: node scripts/zyklen-pruefen.mjs [<Ordner>]

Sucht Import-Zyklen zwischen den .ts-Dateien unter <Ordner> (Standard: src/app) und
beendet sich mit 1, wenn es einen gibt. Reine Typ-Importe (import type) zählen nicht.
Läuft als Teil von npm run lint.`);
  process.exit(0);
}

const wurzel = resolve(argumente[0] ?? 'src/app');

// Statische und dynamische Importe zählen beide: Auch ein Zyklus über import() macht die Schichten unklar.
const graph = new Map(
  [...importgraph(wurzel)].map(([datei, kanten]) => [datei, kanten.map(({ ziel }) => ziel)]),
);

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
