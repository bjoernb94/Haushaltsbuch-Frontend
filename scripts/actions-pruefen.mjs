#!/usr/bin/env node
// Prüft, dass jede GitHub Action unter .github per Commit-SHA eingebunden ist (#251). Ein Tag wie @v7 kann der
// Betreiber der Action jederzeit auf anderen Code umbiegen, ein Commit-SHA nicht. Der Kommentar mit der Version
// dahinter zeigt, welcher Stand das ist; Dependabot hebt SHA und Kommentar zusammen an.
//
// Erlaubt: uses: <owner>/<repo>[/<pfad>]@<40 Hex-Zeichen> # v<Version>
//          uses: ./<pfad>                           (Workflow oder Action aus diesem Repo)
//          uses: docker://<image>@sha256:<64 Hex-Zeichen>
//
// Aufruf: node scripts/actions-pruefen.mjs [<Ordner>]   (Standard .github; Teil von npm run lint)

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const argumente = process.argv.slice(2);
if (argumente.includes('--help') || argumente.includes('-h')) {
  console.log(`Aufruf: node scripts/actions-pruefen.mjs [<Ordner>]

Prüft in allen .yml/.yaml unter <Ordner> (Standard: .github), dass jedes uses: eine Action
per Commit-SHA mit Versionskommentar einbindet (@<sha> # v1.2.3), und beendet sich mit 1,
wenn nicht. Lokale Pfade (./…) sind erlaubt. Läuft als Teil von npm run lint.`);
  process.exit(0);
}

const wurzel = resolve(argumente[0] ?? '.github');
if (!existsSync(wurzel)) {
  console.error(`Ordner ${wurzel} gibt es nicht.`);
  process.exit(2);
}

/** Alle YAML-Dateien unter einem Ordner. */
function dateien(ordner) {
  return readdirSync(ordner).flatMap((name) => {
    const pfad = join(ordner, name);
    if (statSync(pfad).isDirectory()) return dateien(pfad);
    return /\.ya?ml$/.test(name) ? [pfad] : [];
  });
}

const USES = /^\s*(?:-\s+)?uses:\s*(['"]?)([^\s'"#]+)\1\s*(#.*)?$/;
const PER_SHA = /^[\w.-]+\/[\w./-]+@[0-9a-f]{40}$/;
const VERSION = /^#\s*v?\d+(\.\d+)*\S*\s*$/;
const DOCKER = /^docker:\/\/\S+@sha256:[0-9a-f]{64}$/;

const fehler = [];
for (const datei of dateien(wurzel)) {
  readFileSync(datei, 'utf8')
    .split('\n')
    .forEach((zeile, i) => {
      const treffer = USES.exec(zeile);
      if (!treffer) return;
      const [, , ziel, kommentar] = treffer;
      const ort = `${relative(process.cwd(), datei)}:${i + 1}`;
      if (ziel.startsWith('./') || DOCKER.test(ziel)) return;
      if (!PER_SHA.test(ziel)) {
        fehler.push(`${ort}: ${ziel} ist nicht per Commit-SHA eingebunden (@<sha> # v1.2.3).`);
      } else if (!kommentar || !VERSION.test(kommentar)) {
        fehler.push(`${ort}: ${ziel} fehlt der Versionskommentar (# v1.2.3).`);
      }
    });
}

if (fehler.length) {
  console.error(`Actions ohne festen Commit-SHA unter ${relative(process.cwd(), wurzel) || '.'}:`);
  for (const f of fehler) console.error(`  ${f}`);
  console.error(
    'Den SHA zu einem Tag liefert: gh api repos/<owner>/<repo>/commits/<tag> --jq .sha',
  );
  process.exit(1);
}
console.log(
  `Alle Actions unter ${relative(process.cwd(), wurzel) || '.'} per Commit-SHA eingebunden.`,
);
