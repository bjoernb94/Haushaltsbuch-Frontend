#!/usr/bin/env node
// Erzeugt das Diagramm der Ordner-Abhängigkeiten in docs/architektur.md aus dem Importgraphen (#282), wie
// ModularityTests im Backend: Ohne --schreiben prüft es nur, ob das Diagramm zwischen den Markern aktuell ist.
//
// Knoten sind app (app.*.ts), core/, shared/, shell/ und jeder Ordner unter features/. Eine Kante heißt: Mindestens
// eine Datei importiert aus dem anderen Ordner. Durchgezogen, wenn ein Import statisch ist, gestrichelt, wenn alle
// dynamisch sind (import(), eigener Chunk). Specs und *-testdaten.ts zählen nicht.
//
// Aufruf: node scripts/diagramm-erzeugen.mjs [--schreiben]   (ohne Option Teil von npm run lint)

import { readFileSync, writeFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';

import { importgraph } from './importgraph.mjs';

const argumente = process.argv.slice(2);
if (argumente.includes('--help') || argumente.includes('-h')) {
  console.log(`Aufruf: node scripts/diagramm-erzeugen.mjs [--schreiben]

Erzeugt aus den Importen unter src/app ein Mermaid-Diagramm der Ordner (app, core, shared,
shell, features/<bereich>) und vergleicht es mit dem Block zwischen den Markern in
docs/architektur.md; beendet sich mit 1, wenn es abweicht. Mit --schreiben ersetzt es den
Block (npm run doku:diagramm). Ohne Option Teil von npm run lint.`);
  process.exit(0);
}

const WURZEL = resolve('src/app');
const DOKU = resolve('docs/architektur.md');
const ANFANG =
  '<!-- abhaengigkeiten:anfang (erzeugt von npm run doku:diagramm, nicht von Hand ändern) -->';
const ENDE = '<!-- abhaengigkeiten:ende -->';

/** Ordner einer Datei unter src/app als Knoten-Name. */
function ordner(datei) {
  const teile = relative(WURZEL, datei).split('/');
  if (teile.length === 1) return 'app';
  if (teile[0] === 'features') return `features/${teile[1]}`;
  return teile[0];
}

const ausgelassen = (datei) => /\.spec\.ts$|-testdaten\.ts$/.test(datei);

// Kante "von→nach": true, solange alle Importe dynamisch sind.
const kanten = new Map();
for (const [datei, importe] of importgraph(WURZEL)) {
  if (ausgelassen(datei)) continue;
  const von = ordner(datei);
  for (const { ziel, dynamisch } of importe) {
    const nach = ordner(ziel);
    if (nach === von || ausgelassen(ziel)) continue;
    const schluessel = `${von}→${nach}`;
    kanten.set(schluessel, (kanten.get(schluessel) ?? true) && dynamisch);
  }
}

// Reihenfolge von oben nach unten wie im Überblick; Features alphabetisch.
const RANG = { app: 0, shell: 1, core: 4, shared: 3 };
const rang = (knoten) => RANG[knoten] ?? 2;
const vergleich = (a, b) => rang(a) - rang(b) || a.localeCompare(b);
const id = (knoten) => knoten.replace(/\W/g, '_');
const beschriftung = (knoten) => (knoten === 'app' ? 'app.*.ts' : `${knoten}/`);

const knoten = [...new Set([...kanten.keys()].flatMap((k) => k.split('→')))].sort(vergleich);
const zeilen = [
  '```mermaid',
  'flowchart TD',
  ...knoten.map((k) => `  ${id(k)}["${beschriftung(k)}"]`),
  ...[...kanten]
    .map(([k, dynamisch]) => [...k.split('→'), dynamisch])
    .sort(([a1, b1], [a2, b2]) => vergleich(a1, a2) || vergleich(b1, b2))
    .map(([von, nach, dynamisch]) => `  ${id(von)} ${dynamisch ? '-.->' : '-->'} ${id(nach)}`),
  '```',
];
const block = `${ANFANG}\n\n${zeilen.join('\n')}\n\n${ENDE}`;

const doku = readFileSync(DOKU, 'utf8');
const anfang = doku.indexOf(ANFANG);
const ende = doku.indexOf(ENDE);
if (anfang < 0 || ende < anfang) {
  console.error(`${relative(process.cwd(), DOKU)}: Marker ${ANFANG} … ${ENDE} fehlen.`);
  process.exit(1);
}
const vorher = doku.slice(anfang, ende + ENDE.length);

if (argumente.includes('--schreiben')) {
  writeFileSync(DOKU, doku.replace(vorher, block));
  console.log(
    `Diagramm der Ordner-Abhängigkeiten in ${relative(process.cwd(), DOKU)} geschrieben.`,
  );
} else if (vorher !== block) {
  console.error(
    `Das Diagramm der Ordner-Abhängigkeiten in ${relative(process.cwd(), DOKU)} ist nicht aktuell; npm run doku:diagramm erzeugt es neu.\n\nErwartet:\n${zeilen.join('\n')}`,
  );
  process.exit(1);
} else {
  console.log(
    `Diagramm der Ordner-Abhängigkeiten aktuell (${knoten.length} Ordner, ${kanten.size} Kanten).`,
  );
}
