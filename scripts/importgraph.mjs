// Importgraph der .ts-Dateien unter einem Ordner, gemeinsam für scripts/zyklen-pruefen.mjs (#249) und
// scripts/diagramm-erzeugen.mjs (#282).
//
// Gezählt werden relative Importe: import … from, import '…', export … from (statisch) und import('…') (dynamisch).
// Nicht gezählt: import type / export type und Importe, deren Namen alle mit type markiert sind (der Compiler
// entfernt sie), sowie Pakete (@angular/…).

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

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

/** Relative Importe einer Datei, die zur Laufzeit bleiben: [{ ziel, dynamisch }]. */
function importe(text) {
  const ziele = [];
  const quelle = ohneKommentare(text);
  const statisch =
    /(?:^|[;\n])\s*(import|export)\s+(type\s+)?([^;'"]*?)\s*from\s*['"]([^'"]+)['"]/g;
  for (const [, , typ, klausel, ziel] of quelle.matchAll(statisch)) {
    if (!typ && !nurTypen(klausel)) ziele.push({ ziel, dynamisch: false });
  }
  for (const [, ziel] of quelle.matchAll(/(?:^|[;\n])\s*import\s*['"]([^'"]+)['"]/g))
    ziele.push({ ziel, dynamisch: false });
  for (const [, ziel] of quelle.matchAll(/\bimport\(\s*['"]([^'"]+)['"]\s*\)/g))
    ziele.push({ ziel, dynamisch: true });
  return ziele.filter(({ ziel }) => ziel.startsWith('.'));
}

/** Datei hinter einem relativen Import: <ziel>.ts oder <ziel>/index.ts. */
function aufloesen(von, ziel) {
  const basis = resolve(dirname(von), ziel);
  return [`${basis}.ts`, join(basis, 'index.ts'), basis].find(
    (pfad) => pfad.endsWith('.ts') && existsSync(pfad),
  );
}

/**
 * Importgraph unter einem Ordner: Map von absolutem Dateipfad auf seine Kanten [{ ziel, dynamisch }], je Ziel einmal
 * (statisch, sobald es mindestens einen statischen Import gibt).
 */
export function importgraph(wurzel) {
  const graph = new Map();
  for (const datei of dateien(wurzel)) {
    const kanten = new Map();
    for (const { ziel, dynamisch } of importe(readFileSync(datei, 'utf8'))) {
      const pfad = aufloesen(datei, ziel);
      if (pfad) kanten.set(pfad, (kanten.get(pfad) ?? true) && dynamisch);
    }
    graph.set(
      datei,
      [...kanten].map(([ziel, dynamisch]) => ({ ziel, dynamisch })),
    );
  }
  return graph;
}
