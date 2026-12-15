#!/usr/bin/env node
// Prüft relative Links in den Markdown-Dateien des Repos (#258): Die Zieldatei muss es geben, ein Anker (#…) muss
// zu einer Überschrift der Zieldatei passen, so wie GitHub ihn bildet. Links nach außen (http, mailto) prüft es
// nicht, die CI soll ohne Netz auskommen.
//
// Aufruf: node scripts/links-pruefen.mjs [<Datei oder Ordner> …]   (Standard: das Repo; Teil von npm run lint)

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

const argumente = process.argv.slice(2);
if (argumente.includes('--help') || argumente.includes('-h')) {
  console.log(`Aufruf: node scripts/links-pruefen.mjs [<Datei oder Ordner> …]

Prüft in allen .md-Dateien (Standard: das ganze Repo ohne node_modules, dist, ausgaben und
versteckte Ordner außer .github), dass jeder relative Link auf eine vorhandene Datei zeigt und ein
Anker (#…) auf eine Überschrift darin, und beendet sich mit 1, wenn nicht. Links nach außen
werden nicht geprüft. Läuft als Teil von npm run lint.`);
  process.exit(0);
}

const AUSGELASSEN = new Set([
  'node_modules',
  'dist',
  'ausgaben',
  'coverage',
  'junit',
  'test-results',
]);

/** Alle Markdown-Dateien unter einem Ordner. */
function dateien(pfad) {
  if (!statSync(pfad).isDirectory()) return pfad.endsWith('.md') ? [pfad] : [];
  return readdirSync(pfad).flatMap((name) => {
    if (AUSGELASSEN.has(name) || (name.startsWith('.') && name !== '.github')) return [];
    return dateien(join(pfad, name));
  });
}

/** Text ohne Codeblöcke (``` … ```), Zeilen bleiben erhalten, damit die Zeilennummern stimmen. */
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

/**
 * Anker einer Überschrift wie bei GitHub: klein, ohne Satzzeichen, Leerzeichen zu „-“. HTML in Überschriften
 * gibt es im Repo nicht, es wird darum nicht entfernt (seine Zeichen fallen mit den Satzzeichen weg).
 */
function anker(ueberschrift) {
  return ueberschrift
    .trim()
    .toLowerCase()
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/ /g, '-');
}

const ankerCache = new Map();

/** Alle Anker einer Markdown-Datei; doppelte Überschriften bekommen -1, -2 … wie bei GitHub. */
function ankerVon(datei) {
  if (!ankerCache.has(datei)) {
    const gezaehlt = new Map();
    const alle = new Set();
    for (const zeile of ohneCodebloecke(readFileSync(datei, 'utf8'))) {
      const treffer = /^#{1,6}\s+(.+?)\s*#*\s*$/.exec(zeile);
      if (!treffer) continue;
      const basis = anker(treffer[1]);
      const n = gezaehlt.get(basis) ?? 0;
      gezaehlt.set(basis, n + 1);
      alle.add(n === 0 ? basis : `${basis}-${n}`);
    }
    ankerCache.set(datei, alle);
  }
  return ankerCache.get(datei);
}

const LINK = /!?\[(?:[^\]`]|`[^`]*`)*\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g;

const wurzeln = (argumente.length ? argumente : ['.']).map((a) => resolve(a));
const fehler = [];
let geprueft = 0;

for (const wurzel of wurzeln) {
  if (!existsSync(wurzel)) {
    console.error(`${wurzel} gibt es nicht.`);
    process.exit(2);
  }
  for (const datei of dateien(wurzel)) {
    ohneCodebloecke(readFileSync(datei, 'utf8')).forEach((zeile, i) => {
      // Inline-Code enthält Beispiele wie [text](url), keine Links.
      const ohneCode = zeile.replace(/`[^`]*`/g, (code) => (code.includes('](') ? '' : code));
      for (const [, ziel] of ohneCode.matchAll(LINK)) {
        if (/^[a-z][a-z0-9+.-]*:/i.test(ziel)) continue;
        geprueft++;
        const ort = `${relative(process.cwd(), datei)}:${i + 1}`;
        const [pfadTeil, ankerTeil] = ziel.split('#', 2);
        const zielDatei = pfadTeil ? resolve(dirname(datei), decodeURI(pfadTeil)) : datei;
        if (!existsSync(zielDatei)) {
          fehler.push(`${ort}: ${ziel} – die Datei gibt es nicht.`);
          continue;
        }
        if (ankerTeil === undefined || !zielDatei.endsWith('.md')) continue;
        if (!ankerVon(zielDatei).has(decodeURIComponent(ankerTeil).toLowerCase())) {
          fehler.push(`${ort}: ${ziel} – keine Überschrift mit dem Anker #${ankerTeil}.`);
        }
      }
    });
  }
}

if (fehler.length) {
  console.error(`Links ohne Ziel (${fehler.length}):\n${fehler.join('\n')}`);
  process.exit(1);
}
console.log(`Links geprüft: ${geprueft} relative Links in Markdown-Dateien, alle mit Ziel.`);
