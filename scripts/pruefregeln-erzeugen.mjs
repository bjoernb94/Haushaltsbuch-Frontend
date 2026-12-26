#!/usr/bin/env node
// Erzeugt die Prüfregeln je Feld aus der OpenAPI-Beschreibung des Backends (#193, ADR 0025 im Backend).
// Maßgeblich ist x-regeln am Feld (Backend docs/api.md, „Feldregeln“); die Standardangaben von JSON Schema
// (minLength, maximum …) stehen dort zusätzlich und werden nicht gelesen. Enums prüft die SPA nicht: Ein unbekannter
// Wert ist kein Feldfehler (ANFRAGE_UNGUELTIG), und die Formulare bieten nur gültige Werte an.
//
// Aufruf: node scripts/pruefregeln-erzeugen.mjs <openapi.json> <ziel.ts>   (Teil von npm run api:typen)

import { readFileSync, writeFileSync } from 'node:fs';

const KOPF = `// Erzeugt von scripts/pruefregeln-erzeugen.mjs aus der OpenAPI des Backends (npm run api:typen).
// Nicht von Hand ändern. Prüfen: core/pruefung.
`;

/** Name des Schemas hinter einem $ref, auch in oneOf/anyOf/allOf (nullbare Verweise), sonst null. */
function verweis(schema) {
  if (schema.$ref) return schema.$ref.split('/').pop();
  for (const liste of [schema.oneOf, schema.anyOf, schema.allOf]) {
    const treffer = (liste ?? []).map(verweis).filter(Boolean);
    if (treffer.length > 1)
      throw new Error(`Mehrere Verweise in einem Feld: ${treffer.join(', ')}`);
    if (treffer.length === 1) return treffer[0];
  }
  return null;
}

/**
 * Regeln aller Felder eines Anfrage-Schemas, Schlüssel wie der Feldpfad des Backends, Listeneinträge als [] statt
 * Index (preise[].betrag.wert). Verweise auf andere Objekte werden aufgelöst; ihre Felder prüft das Backend nur, wenn
 * das Objekt da ist (@Valid).
 */
function felderVon(schemas, name, praefix, felder, pfadDerSchemas) {
  if (pfadDerSchemas.includes(name))
    throw new Error(`Zyklus in den Schemas: ${[...pfadDerSchemas, name].join(' → ')}`);
  const schema = schemas[name];
  const pflicht = new Set(schema.required ?? []);
  for (const [feld, eigenschaft] of Object.entries(schema.properties ?? {})) {
    const pfad = praefix + feld;
    eintragen(schemas, pfad, eigenschaft, pflicht.has(feld), felder, [...pfadDerSchemas, name]);
  }
}

function eintragen(schemas, pfad, eigenschaft, pflicht, felder, pfadDerSchemas) {
  const regeln = (eigenschaft['x-regeln'] ?? []).map(({ code, parameter }) => ({
    code,
    parameter: parameter ?? {},
  }));
  if (pflicht && !regeln.some(({ code }) => code === 'NotNull' || code === 'NotEmpty')) {
    throw new Error(
      `${pfadDerSchemas.at(-1)}: ${pfad} steht in required, hat aber weder NotNull noch NotEmpty in x-regeln`,
    );
  }
  if (regeln.length > 0) {
    felder[pfad] = {
      regeln,
      ...(eigenschaft['x-bereinigt'] ? { bereinigt: true } : {}),
    };
  }
  const ziel = verweis(eigenschaft);
  if (ziel && schemas[ziel].properties)
    felderVon(schemas, ziel, pfad + '.', felder, pfadDerSchemas);
  if (eigenschaft.items)
    eintragen(schemas, pfad + '[]', eigenschaft.items, false, felder, pfadDerSchemas);
}

/** Prüfregeln aller Anfragen (Schemas der Request-Bodys) als Inhalt der TypeScript-Datei. */
export function pruefregelnErzeugen(openapi) {
  const schemas = openapi.components.schemas;
  const anfragen = new Set();
  for (const pfad of Object.values(openapi.paths)) {
    for (const operation of Object.values(pfad)) {
      for (const [art, inhalt] of Object.entries(operation?.requestBody?.content ?? {})) {
        // Ein Datei-Upload (Kontoauszüge) hat keine Felder mit Regeln, nur den Teil mit der Datei.
        if (art === 'multipart/form-data') continue;
        const name = verweis(inhalt.schema);
        if (!name) throw new Error('Request-Body ohne Verweis auf ein Schema');
        anfragen.add(name);
      }
    }
  }
  const regeln = {};
  const codes = new Set();
  for (const name of [...anfragen].sort()) {
    const felder = {};
    felderVon(schemas, name, '', felder, []);
    regeln[name] = Object.fromEntries(
      Object.entries(felder).sort(([a], [b]) => a.localeCompare(b)),
    );
    Object.values(felder).forEach((feld) => feld.regeln.forEach(({ code }) => codes.add(code)));
  }
  const union = (werte) =>
    [...werte]
      .sort()
      .map((wert) => `  | '${wert}'`)
      .join('\n');
  return `${KOPF}
/** Code einer Feldregel, wie im Feldfehler des Backends. */
export type RegelCode =
${union(codes)};

/** Anfrage (Schema eines Request-Bodys) mit Feldregeln. */
export type Anfrage =
${union(anfragen)};

/** Eine Regel aus x-regeln: Code und Parameter, genau wie im Feldfehler. */
export interface Regel {
  readonly code: RegelCode;
  readonly parameter: Readonly<Record<string, unknown>>;
}

/** Regeln eines Felds; {@code bereinigt}: Text, den das Backend vor der Prüfung bereinigt (x-bereinigt). */
export interface Feldregeln {
  readonly regeln: readonly Regel[];
  readonly bereinigt?: true;
}

/** Feldregeln je Anfrage, Schlüssel ist der Feldpfad mit [] für Listeneinträge (z. B. preise[].gueltigAb). */
export const PRUEFREGELN: Readonly<Record<Anfrage, Readonly<Record<string, Feldregeln>>>> = {
${Object.entries(regeln)
  .map(([name, felder]) => anfrageAlsCode(name, felder))
  .join('')}};
`;
}

/** Eine Anfrage als TypeScript, eine Regel je Zeile, damit der Diff nach einer Änderung im Backend lesbar bleibt. */
function anfrageAlsCode(name, felder) {
  const zeilen = Object.entries(felder).map(([pfad, { regeln, bereinigt }]) => {
    const merkmale = bereinigt ? ' bereinigt: true,' : '';
    const liste = regeln
      .map(
        ({ code, parameter }) =>
          `        { code: '${code}', parameter: ${JSON.stringify(parameter)} },\n`,
      )
      .join('');
    return `    '${pfad}': {${merkmale}\n      regeln: [\n${liste}      ],\n    },\n`;
  });
  return `  ${name}: {\n${zeilen.join('')}  },\n`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [quelle, ziel] = process.argv.slice(2);
  if (!quelle || !ziel) {
    console.error('Aufruf: node scripts/pruefregeln-erzeugen.mjs <openapi.json> <ziel.ts>');
    process.exit(2);
  }
  writeFileSync(ziel, pruefregelnErzeugen(JSON.parse(readFileSync(quelle, 'utf8'))));
  console.log(`Prüfregeln geschrieben: ${ziel}`);
}
