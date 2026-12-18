// @ts-check
const eslint = require('@eslint/js');
const { defineConfig, globalIgnores } = require('eslint/config');
const tseslint = require('typescript-eslint');
const angular = require('angular-eslint');
const { readdirSync } = require('node:fs');

// Fachbereiche unter src/app/features.
const FACHBEREICHE = readdirSync(`${__dirname}/src/app/features`, { withFileTypes: true })
  .filter((eintrag) => eintrag.isDirectory())
  .map((eintrag) => eintrag.name);

/** Muster für no-restricted-imports: relativer Pfad, der in einen der Ordner führt. */
const relativIn = (ordner, message) => ({
  regex: `^(\\.\\./)+(${ordner.join('|')})(/|$)`,
  message,
});

// Schichten (docs/architektur.md, #282): Importe laufen nur nach unten. core/ kennt weder shared/ noch Features oder
// die Shell, shared/ keine Features und keine Shell.
const NACH_UNTEN =
  'Importe laufen nur nach unten: core/ kennt weder shared/, shell/ noch features/, shared/ weder shell/ noch features/.';
const SCHICHTEN = [
  {
    dateien: 'src/app/core/**/*.ts',
    muster: [relativIn(['shared', 'shell', 'features'], NACH_UNTEN)],
  },
  { dateien: 'src/app/shared/**/*.ts', muster: [relativIn(['shell', 'features'], NACH_UNTEN)] },
  // Fachbereiche unter src/app/features: keiner importiert statisch aus einem anderen (#255). Gemeinsames gehört nach
  // core/ oder shared/. Dynamische Importe (import('…')) prüft die Regel nicht; so bleibt features/start/kacheln.ts
  // erlaubt, deren Kacheln erst beim Anzeigen laden.
  ...FACHBEREICHE.map((bereich) => ({
    dateien: `src/app/features/${bereich}/**/*.ts`,
    muster: [
      relativIn(
        [`(features/)?(${FACHBEREICHE.filter((b) => b !== bereich).join('|')})`],
        'Kein statischer Import aus einem anderen Fachbereich: Gemeinsames nach core/ oder shared/, Kacheln der Startseite dynamisch in features/start/kacheln.ts.',
      ),
    ],
  })),
  { dateien: 'src/app/**/*.ts', muster: [] },
];

// HttpClient nur in *.service.ts (ADR 0018, #282): Komponenten, Guards und Interceptoren laden über einen Service.
// provideHttpClient in app.config.ts und Specs sind nicht betroffen.
const NUR_IM_SERVICE = {
  name: '@angular/common/http',
  importNames: ['HttpClient'],
  message: 'HttpClient nur in *.service.ts: Aufrufe ans Backend gehören in einen Service.',
};

// Übersetzung nur über core/sprache (TextPipe, SpracheZustand.text()), die nur bekannte Schlüssel annehmen (#317). Die
// Pipe und Direktive von Transloco nähmen jeden String, ein Tippfehler fiele erst im Browser auf.
const NUR_UEBER_SPRACHE = {
  selector: 'ImportDeclaration[source.value=/^(@jsverse\\u002Ftransloco|intl-messageformat)/]',
  message:
    'Übersetzung nur über core/sprache: TextPipe im Template, SpracheZustand.text() im Code (typsichere Schlüssel).',
};

// Format nur über FormatZustand (#318): LOCALE_ID ist fest und kann sich zur Laufzeit nicht ändern; nur app.config.ts
// setzt es (für Angular selbst).
const NUR_UEBER_FORMAT = {
  selector: "ImportSpecifier[imported.name='LOCALE_ID']",
  message:
    'Kein LOCALE_ID: Format über FormatZustand.aktuell() (Zahlen, Beträge, Datum), Namen über SpracheZustand.',
};

// Dezimalwerte nur über core/dezimal (#325): Nur dort steht big.js, nach außen gibt es nur Strings. Rechnen ist Sache
// des Backends (ADR 0010); ein Big in einer Komponente lüde dazu ein.
const NUR_UEBER_DEZIMAL = {
  selector: ":matches(ImportDeclaration, ImportExpression)[source.value='big.js']",
  message:
    'big.js nur in core/dezimal: Dezimalwerte bleiben Strings, Vergleiche und Stellen über core/dezimal (ADR 0010: kein Rechnen).',
};

/**
 * no-restricted-imports je Schicht. Spätere Einträge überschreiben die Optionen früherer, deshalb trägt jeder Eintrag
 * alle Muster seiner Dateien; die allgemeine Schicht src/app steht zuerst, damit die genaueren sie überschreiben.
 */
function importregeln() {
  const regel = (patterns, paths) => ({
    'no-restricted-imports': ['error', { patterns, paths }],
  });
  return [...SCHICHTEN].reverse().flatMap(({ dateien, muster }) => [
    { files: [dateien], rules: regel(muster, []) },
    {
      files: [dateien],
      ignores: ['**/*.service.ts', '**/*.spec.ts', '**/*-testdaten.ts'],
      rules: regel(muster, [NUR_IM_SERVICE]),
    },
  ]);
}

module.exports = defineConfig([
  globalIgnores(['src/app/core/api/api.generated.ts', 'src/app/core/api/pruefregeln.generated.ts']),
  {
    files: ['**/*.ts'],
    extends: [
      eslint.configs.recommended,
      tseslint.configs.recommended,
      tseslint.configs.stylistic,
      angular.configs.tsRecommended,
    ],
    processor: angular.processInlineTemplates,
    rules: {
      '@angular-eslint/directive-selector': [
        'error',
        {
          type: 'attribute',
          prefix: 'app',
          style: 'camelCase',
        },
      ],
      '@angular-eslint/component-selector': [
        'error',
        {
          type: 'element',
          prefix: 'app',
          style: 'kebab-case',
        },
      ],
    },
  },
  {
    // Typbewusst nur diese zwei Regeln (#249), nicht recommendedTypeChecked: Ein vergessenes Promise (z. B.
    // router.navigate() ohne void) verschluckt Fehler still.
    files: ['**/*.ts'],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: __dirname },
    },
    rules: {
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-misused-promises': 'error',
    },
  },
  {
    // Höchstens 400 Zeilen je Datei ohne Leer- und Kommentarzeilen (docs/entwicklung.md, „Was npm run lint prüft“).
    files: ['src/**/*.ts'],
    ignores: ['**/*.spec.ts'],
    rules: {
      'max-lines': ['error', { max: 400, skipBlankLines: true, skipComments: true }],
    },
  },
  ...importregeln(),
  // Übersetzung und Format nur über core/sprache, Dezimalwerte nur über core/dezimal (no-restricted-syntax; spätere
  // Einträge überschreiben frühere, deshalb je Dateigruppe alle Verbote, die dort gelten).
  {
    files: ['src/**/*.ts'],
    ignores: [
      'src/app/core/sprache/**',
      'src/app/app.config.ts',
      'src/app/core/dezimal/dezimal.ts',
    ],
    rules: {
      'no-restricted-syntax': ['error', NUR_UEBER_SPRACHE, NUR_UEBER_FORMAT, NUR_UEBER_DEZIMAL],
    },
  },
  {
    files: ['src/app/core/sprache/**/*.ts'],
    rules: { 'no-restricted-syntax': ['error', NUR_UEBER_FORMAT, NUR_UEBER_DEZIMAL] },
  },
  {
    files: ['src/app/app.config.ts'],
    rules: { 'no-restricted-syntax': ['error', NUR_UEBER_SPRACHE, NUR_UEBER_DEZIMAL] },
  },
  {
    files: ['src/app/core/dezimal/dezimal.ts'],
    rules: { 'no-restricted-syntax': ['error', NUR_UEBER_SPRACHE, NUR_UEBER_FORMAT] },
  },
  {
    files: ['**/*.html'],
    extends: [angular.configs.templateRecommended, angular.configs.templateAccessibility],
    rules: {},
  },
]);
