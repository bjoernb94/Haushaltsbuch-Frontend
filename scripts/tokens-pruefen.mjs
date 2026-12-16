#!/usr/bin/env node
// Prüft, dass der Code nur CSS-Variablen --app-… nutzt, die es gibt (#290). Eine Farbe heißt wie ihr Token im
// Design System; wird ein Token umbenannt, bliebe ein alter Name sonst unbemerkt: var() mit unbekanntem Namen ist
// für den Browser kein Fehler, die Eigenschaft fällt nur still weg.
//
// Bekannt ist ein Name, der in src/ deklariert (--app-x: … in SCSS) oder im Code gesetzt wird ('--app-x' in .ts,
// z. B. per style.setProperty). Ob die Farben zum Design System passen, prüft npm run design:pruefen.
//
// Aufruf: node scripts/tokens-pruefen.mjs   (Teil von npm run lint)

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

if (process.argv.includes('--help') || process.argv.includes('-h')) {
  console.log(`Aufruf: node scripts/tokens-pruefen.mjs

Sucht in src/ (SCSS, CSS, HTML, TS) jedes var(--app-…) und beendet sich mit 1, wenn der Name
weder in src/ deklariert (--app-x: …) noch im TypeScript gesetzt wird ('--app-x').
Läuft als Teil von npm run lint.`);
  process.exit(0);
}

const repo = new URL('..', import.meta.url).pathname;
const src = join(repo, 'src');

/** Alle Quelldateien unter einem Ordner. */
function dateien(ordner) {
  return readdirSync(ordner).flatMap((name) => {
    const pfad = join(ordner, name);
    if (statSync(pfad).isDirectory()) return dateien(pfad);
    return /\.(scss|css|html|ts)$/.test(name) ? [pfad] : [];
  });
}

const texte = dateien(src).map((pfad) => [pfad, readFileSync(pfad, 'utf8')]);

const bekannt = new Set();
for (const [pfad, text] of texte) {
  for (const m of text.matchAll(/(--app-[a-z0-9-]+)\s*:/g)) bekannt.add(m[1]);
  if (pfad.endsWith('.ts')) {
    for (const m of text.matchAll(/['"`](--app-[a-z0-9-]+)['"`]/g)) bekannt.add(m[1]);
  }
}

const fehler = [];
for (const [pfad, text] of texte) {
  for (const m of text.matchAll(/var\(\s*(--app-[a-z0-9-]+)/g)) {
    if (!bekannt.has(m[1])) {
      const zeile = text.slice(0, m.index).split('\n').length;
      fehler.push(
        `${relative(repo, pfad)}:${zeile}  ${m[1]} gibt es nicht (Tokens in src/styles.scss)`,
      );
    }
  }
}

if (fehler.length > 0) {
  console.log(fehler.join('\n'));
  console.log(`\n${fehler.length} unbekannte CSS-Variablen.`);
  process.exit(1);
}
console.log(`${texte.length} Dateien geprüft, alle CSS-Variablen --app-… gibt es.`);
