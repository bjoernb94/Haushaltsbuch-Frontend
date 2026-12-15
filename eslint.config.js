// @ts-check
const eslint = require('@eslint/js');
const { defineConfig, globalIgnores } = require('eslint/config');
const tseslint = require('typescript-eslint');
const angular = require('angular-eslint');
const { readdirSync } = require('node:fs');

// Fachbereiche unter src/app/features: keiner importiert statisch aus einem anderen (#255). Gemeinsames gehört nach
// core/ oder shared/. Dynamische Importe (import('…')) prüft die Regel nicht; so bleibt features/start/kacheln.ts
// erlaubt, deren Kacheln erst beim Anzeigen laden.
const FACHBEREICHE = readdirSync(`${__dirname}/src/app/features`, { withFileTypes: true })
  .filter((eintrag) => eintrag.isDirectory())
  .map((eintrag) => eintrag.name);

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
    // Höchstens 400 Zeilen je Datei ohne Leer- und Kommentarzeilen (docs/konventionen.md, „Was npm run lint prüft“).
    files: ['src/**/*.ts'],
    ignores: ['**/*.spec.ts'],
    rules: {
      'max-lines': ['error', { max: 400, skipBlankLines: true, skipComments: true }],
    },
  },
  ...FACHBEREICHE.map((bereich) => ({
    files: [`src/app/features/${bereich}/**/*.ts`],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              // Relativer Pfad, der aus dem eigenen Ordner in einen anderen Fachbereich führt.
              regex: `^(\\.\\./)+(features/)?(${FACHBEREICHE.filter((b) => b !== bereich).join('|')})(/|$)`,
              message:
                'Kein statischer Import aus einem anderen Fachbereich: Gemeinsames nach core/ oder shared/, Kacheln der Startseite dynamisch in features/start/kacheln.ts.',
            },
          ],
        },
      ],
    },
  })),
  {
    files: ['**/*.html'],
    extends: [angular.configs.templateRecommended, angular.configs.templateAccessibility],
    rules: {},
  },
]);
