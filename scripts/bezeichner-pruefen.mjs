#!/usr/bin/env node
// Prüft Pfade und Bezeichner in Backticks in der Doku (#282): Nach einer Umbenennung soll die Doku nicht still
// veralten. Geprüft werden docs/**/*.md, README.md und CLAUDE.md, ohne Codeblöcke.
//
// - Pfad (enthält „/“ oder endet auf eine Dateiendung): Ein eingecheckter Pfad muss auf ihn enden, auch ohne Endung
//   (core/fehler, shared/kachel/kennzahl). Muster (<modul>, *.ts) und Pakete (@angular/…) prüft es nicht.
// - Bezeichner (camelCase, PascalCase, KONSTANTE oder name()): Er muss als Wort in einer Quelldatei vorkommen.
// Alles andere (Befehle, Werte, Feldnamen in Kleinbuchstaben) prüft es nicht. Beispiele und Begriffe des Backends
// stehen in AUSNAHMEN.
//
// Aufruf: node scripts/bezeichner-pruefen.mjs   (Teil von npm run lint)

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { basename, join, relative, resolve } from 'node:path';

if (process.argv.includes('--help') || process.argv.includes('-h')) {
  console.log(`Aufruf: node scripts/bezeichner-pruefen.mjs

Prüft, dass Pfade und Bezeichner in Backticks in docs/, README.md und CLAUDE.md im Repo
vorkommen, und beendet sich mit 1, wenn nicht. Ausnahmen (Beispiele, Begriffe des Backends)
stehen im Skript. Läuft als Teil von npm run lint.`);
  process.exit(0);
}

const REPO = resolve(import.meta.dirname, '..');
const DOKU_DATEIEN = ['README.md', 'CLAUDE.md'];

/** Begriffe, die es im Repo nicht gibt und nicht geben muss, mit Grund. */
const AUSNAHMEN = new Map([
  // Im Backend
  ['docs/api.md', 'Backend'],
  ['docs/glossar.md', 'Backend'],
  ['docs/openapi.json', 'Backend'],
  // Angular-APIs, die die Doku nennt, weil die SPA sie bewusst nicht nutzt
  ['httpResource', 'Angular, nicht genutzt'],
  ['ErrorHandler', 'Angular, nicht genutzt'],
  ['CurrencyPipe', 'Angular, nicht genutzt'],
  // npm-Paket (package.json), kein Pfad im Repo
  ['big.js', 'npm-Paket'],
  ['DatePipe', 'Angular, nicht genutzt'],
  ['formatCurrency', 'Angular, nicht genutzt'],
  ['registerLocaleData', 'Angular, nicht genutzt'],
  ['project/', 'Ordner im heruntergeladenen Canvas'],
  // Git
  ['feature/', 'Branch-Präfix'],
  ['fix/', 'Branch-Präfix'],
  ['docs/', 'Branch-Präfix, als Ordner vorhanden'],
  ['chore/', 'Branch-Präfix'],
  ['origin/main', 'Git'],
]);

/** Ordner mit Ausgaben der Werkzeuge, nicht eingecheckt: Pfade darin prüft es nicht. */
const AUSGABEN = /^(ausgaben|coverage|junit)\//;

// Dateien des Repos (eingecheckt oder neu, ohne .gitignore), mit allen Ordnern darüber.
const dateien = execFileSync(
  'git',
  ['ls-files', '-z', '--cached', '--others', '--exclude-standard'],
  {
    cwd: REPO,
    encoding: 'utf8',
  },
)
  .split('\0')
  .filter((datei) => datei && existsSync(join(REPO, datei)));
const pfade = new Set(dateien);
for (const datei of dateien) {
  const teile = datei.split('/');
  for (let i = 1; i < teile.length; i++) pfade.add(teile.slice(0, i).join('/'));
}
const QUELLE = /\.(ts|mjs|js|sh|json|scss|html|yml|yaml|conf|template)$|(^|\/)Containerfile$/;
const woerter = new Set();
for (const datei of dateien) {
  if (!QUELLE.test(datei)) continue;
  for (const [wort] of readFileSync(join(REPO, datei), 'utf8').matchAll(/[A-Za-z_$][\w$]*/g))
    woerter.add(wort);
}

/** Text ohne Codeblöcke, Zeilen bleiben erhalten, damit die Zeilennummern stimmen. */
function ohneCodebloecke(text) {
  let imBlock = false;
  return text.split('\n').map((zeile) => {
    if (/^\s*(```|~~~)/.test(zeile)) {
      imBlock = !imBlock;
      return '';
    }
    return imBlock ? '' : zeile;
  });
}

const ENDUNG = /\.(ts|mjs|js|sh|json|scss|html|md|yml|yaml|conf|txt)(#.*)?$/;

/**
 * Fehlertext, wenn der Pfad nicht existiert, sonst null; undefined, wenn er nicht geprüft wird. Ein Pfad zählt, wenn
 * ein eingecheckter Pfad auf ihn endet, auch ohne Dateiendung (core/fehler, shell/sitzung/sitzung-warnung).
 */
function pfadPruefen(text) {
  // Muster (<modul>, *.ts, -seite.ts), Pakete (@angular/…), URLs (auch ohne https://) und Pfade außerhalb des Repos
  if (
    /[<>*…\s{}[\]|]/.test(text) ||
    /^(\/|[.@-]|https?:|[\w-]+(\.[\w-]+)+\/)/.test(text) ||
    AUSGABEN.test(text)
  )
    return undefined;
  const pfad = text.replace(/#.*$/, '').replace(/\/$/, '');
  // Ohne Endung auch .ts, .html, .scss und das SCSS-Partial _<name>.scss (Mixins wie shared/kachel/kennzahl).
  const partial = pfad.replace(/([^/]+)$/, '_$1.scss');
  const varianten = /\.\w+$/.test(basename(pfad))
    ? [pfad]
    : [pfad, `${pfad}.ts`, `${pfad}.html`, `${pfad}.scss`, partial];
  const passt = [...pfade].some((p) => varianten.some((v) => p === v || p.endsWith(`/${v}`)));
  return passt ? null : 'den Pfad gibt es nicht';
}

/** Fehlertext, wenn der Bezeichner nirgends vorkommt, sonst null; undefined, wenn er nicht geprüft wird. */
function bezeichnerPruefen(text) {
  const treffer = /^([A-Za-z_$][\w$]*)(\(\))?$/.exec(text);
  if (!treffer) return undefined;
  const [, name, aufruf] = treffer;
  const istBezeichner =
    aufruf ||
    /[a-z][A-Z]/.test(name) ||
    /^[A-Z][a-z]+[A-Z]/.test(name) ||
    /^[A-Z][A-Z0-9]*_[A-Z0-9_]+$/.test(name);
  if (!istBezeichner) return undefined;
  return woerter.has(name) ? null : 'kommt im Code nicht vor';
}

const doku = dateien
  .filter((d) => (d.startsWith('docs/') && d.endsWith('.md')) || DOKU_DATEIEN.includes(d))
  .map((d) => join(REPO, d));
const fehler = [];
let geprueft = 0;
for (const datei of doku) {
  ohneCodebloecke(readFileSync(datei, 'utf8')).forEach((zeile, i) => {
    for (const [, code] of zeile.matchAll(/`([^`]+)`/g)) {
      const text = code.trim();
      if (AUSNAHMEN.has(text)) continue;
      const grund =
        ENDUNG.test(text) || text.includes('/') ? pfadPruefen(text) : bezeichnerPruefen(text);
      if (grund === undefined) continue;
      geprueft++;
      if (grund) fehler.push(`${relative(process.cwd(), datei)}:${i + 1}: \`${text}\` – ${grund}.`);
    }
  });
}

if (fehler.length) {
  console.error(
    `Veraltete Pfade oder Bezeichner in der Doku (${fehler.length}):\n${fehler.join('\n')}\n\nDoku anpassen oder, für Beispiele und Begriffe des Backends, in AUSNAHMEN in scripts/bezeichner-pruefen.mjs eintragen.`,
  );
  process.exit(1);
}
console.log(`Bezeichner geprüft: ${geprueft} Pfade und Bezeichner in der Doku, alle im Repo.`);
