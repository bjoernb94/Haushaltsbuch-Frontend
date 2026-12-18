#!/usr/bin/env node
// Prüft die Übersetzungen in src/app/core/sprache/texte (#317): Zu jeder Sprache aus sprachen.ts gibt es eine Datei,
// jede hat genau die Schlüssel von de.json, und jede Nachricht ist gültiges ICU mit denselben Platzhaltern wie in
// de.json. Tippfehler im Code fängt schon der Typ Schluessel ab; hier geht es um die Dateien selbst.
//
// Regeln (ADR 0039): nur benannte Platzhalter ({name}, plural, select), kein HTML in Texten und keine Formate im
// ICU ({n, number}, {d, date}): Zahlen, Beträge und Datum kommen fertig formatiert aus shared/format.
//
// Aufruf: node scripts/texte-pruefen.mjs [<ordner>]   (Teil von npm run lint)

import { parse, TYPE } from '@formatjs/icu-messageformat-parser';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

if (process.argv.includes('--help') || process.argv.includes('-h')) {
  console.log(`Aufruf: node scripts/texte-pruefen.mjs [<ordner>]

Prüft die Übersetzungen (Standard: src/app/core/sprache): je Sprache aus sprachen.ts eine Datei
texte/<sprache>.json, überall dieselben Schlüssel wie in de.json, gültiges ICU, dieselben Platzhalter,
kein HTML, keine Formate (number, date, time) im Text. Beendet sich mit 1 bei einem Fehler.
Läuft als Teil von npm run lint.`);
  process.exit(0);
}

const repo = new URL('..', import.meta.url).pathname;
const ordner = process.argv[2] ?? join(repo, 'src/app/core/sprache');
const texteOrdner = join(ordner, 'texte');
const QUELLE = 'de';

const fehler = [];
const melden = (datei, text) =>
  fehler.push(`${datei.startsWith(repo) ? relative(repo, datei) : datei}: ${text}`);

/** Sprachen aus `SPRACHEN = ['de', 'en'] as const` in sprachen.ts. */
function sprachen() {
  const datei = join(ordner, 'sprachen.ts');
  const treffer = /SPRACHEN\s*=\s*\[([^\]]*)\]/.exec(readFileSync(datei, 'utf8'));
  if (!treffer) {
    melden(datei, 'SPRACHEN = [...] nicht gefunden');
    return [];
  }
  return [...treffer[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
}

/** Verschachteltes Objekt zu Schlüssel mit Punkt → Text; alles außer Objekten und Texten ist ein Fehler. */
function flach(wert, datei, pfad = '', ergebnis = new Map()) {
  for (const [name, kind] of Object.entries(wert)) {
    const schluessel = pfad ? `${pfad}.${name}` : name;
    if (typeof kind === 'string') {
      ergebnis.set(schluessel, kind);
    } else if (kind !== null && typeof kind === 'object' && !Array.isArray(kind)) {
      flach(kind, datei, schluessel, ergebnis);
    } else {
      melden(datei, `${schluessel}: nur Texte und Objekte erlaubt`);
    }
  }
  return ergebnis;
}

/** Platzhalter einer Nachricht samt Art (argument, plural, select), auch in den Zweigen von plural und select. */
function platzhalter(elemente, ergebnis, probleme) {
  for (const element of elemente) {
    switch (element.type) {
      case TYPE.argument:
        ergebnis.add(`{${element.value}}`);
        break;
      case TYPE.plural:
      case TYPE.select:
        ergebnis.add(`{${element.value}, ${element.type === TYPE.plural ? 'plural' : 'select'}}`);
        for (const zweig of Object.values(element.options))
          platzhalter(zweig.value, ergebnis, probleme);
        break;
      case TYPE.number:
      case TYPE.date:
      case TYPE.time:
        probleme.push(
          `{${element.value}, …}: keine Formate im Text, fertig formatiert aus shared/format übergeben`,
        );
        break;
      case TYPE.tag:
        probleme.push(`<${element.value}>: kein HTML in Texten`);
        break;
    }
  }
  return ergebnis;
}

/** Datei lesen und je Schlüssel die Platzhalter ermitteln; ungültiges ICU ist ein Fehler. */
function lesen(datei) {
  let json;
  try {
    json = JSON.parse(readFileSync(datei, 'utf8'));
  } catch (e) {
    melden(datei, `kein gültiges JSON (${e.message})`);
    return new Map();
  }
  const ergebnis = new Map();
  for (const [schluessel, text] of flach(json, datei)) {
    try {
      const probleme = [];
      const namen = platzhalter(parse(text), new Set(), probleme);
      probleme.forEach((p) => melden(datei, `${schluessel}: ${p}`));
      ergebnis.set(schluessel, namen);
    } catch (e) {
      melden(datei, `${schluessel}: kein gültiges ICU (${e.message})`);
      ergebnis.set(schluessel, new Set());
    }
  }
  return ergebnis;
}

const liste = (menge) => [...menge].sort().join(', ') || '(keine)';

const alle = sprachen();
if (!alle.includes(QUELLE))
  melden(join(ordner, 'sprachen.ts'), `Quellsprache ${QUELLE} fehlt in SPRACHEN`);

const vorhanden = existsSync(texteOrdner)
  ? readdirSync(texteOrdner)
      .filter((name) => name.endsWith('.json'))
      .map((name) => name.slice(0, -5))
  : [];
for (const name of vorhanden.filter((n) => !alle.includes(n))) {
  melden(join(texteOrdner, `${name}.json`), 'Sprache fehlt in SPRACHEN (sprachen.ts)');
}

const quelle = vorhanden.includes(QUELLE) ? lesen(join(texteOrdner, `${QUELLE}.json`)) : new Map();
for (const sprache of alle) {
  const datei = join(texteOrdner, `${sprache}.json`);
  if (!vorhanden.includes(sprache)) {
    melden(datei, 'Datei fehlt');
    continue;
  }
  if (sprache === QUELLE) continue;
  const texte = lesen(datei);
  for (const [schluessel, namen] of quelle) {
    if (!texte.has(schluessel)) {
      melden(datei, `${schluessel}: fehlt`);
    } else if (liste(texte.get(schluessel)) !== liste(namen)) {
      melden(
        datei,
        `${schluessel}: Platzhalter ${liste(texte.get(schluessel))}, in ${QUELLE}.json ${liste(namen)}`,
      );
    }
  }
  for (const schluessel of texte.keys()) {
    if (!quelle.has(schluessel)) melden(datei, `${schluessel}: nicht in ${QUELLE}.json`);
  }
}

if (fehler.length > 0) {
  console.error(
    `Übersetzungen: ${fehler.length} Fehler\n${fehler.map((f) => `  ${f}`).join('\n')}`,
  );
  process.exit(1);
}
console.log(`Übersetzungen: ${alle.length} Sprachen, ${quelle.size} Schlüssel, alles vollständig.`);
