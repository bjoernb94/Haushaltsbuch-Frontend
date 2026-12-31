# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Angular SPA of a household-budget app ("Haushaltsbuch"). Backend: `../Haushaltsbuch-Backend` (Spring Boot,
Keycloak, has its own CLAUDE.md). Identifiers, comments, translation keys, the README and `docs/` are in German;
keep it that way. The UI is German (source language) and English. This file only holds commands, hard rules and
pointers; how things work is described once, in `docs/`. Read the matching file before changing an area:

- `docs/architektur.md`: overview diagram (layers, lazy boundaries, allowed imports), state (no store library,
  exceptions to ADR 0018), API binding with `api:typen` and field rules, loading with `rxResource`, login and
  registration, session clock, system status, version and stage, password rules, booked components, start tiles,
  translation (Transloco, keys, ICU, loading other languages), app startup (`app.config.ts`: global error
  listeners, router options), link to the ADR index in the backend.
- `docs/oberflaeche.md`: rules and reasons only, no values from the canvas: toasts and notification centre, general
  errors, 409, unsaved input, form errors, layout and navigation (narrow/wide, sidebar, header, tab bar, page actions,
  dialogs), imprint and privacy policy, contracts, settings.
- `docs/entwicklung.md`: setup, conventions (code rules, money, design first, tokens and scales, what lint checks),
  names and language (incl. UI language and source texts, format), checklist for a new Fachmodul, dependency
  and Angular updates, git workflow, workflow scripts, CI jobs and actions pinned by SHA.
- `docs/tests.md`: unit tests, E2E mock, `@mobil`, WebKit, axe, coverage, image check.
- `docs/betrieb.md`: image, Trivy, `instanz.json`, headers, "Fehlerbilder" (troubleshooting by symptom).

When behaviour or a rule changes, update the one place in `docs/` that describes it (and this file only if a
command or hard rule changes). `npm run lint` checks every relative link and anchor in the Markdown files.

## Commands

```bash
npm start              # dev server on :4200, proxies the same paths as nginx to :8080 (proxy.conf.json)
npm run build          # production build (budgets: initial 500 kB warning)
npm run build:pruefen  # production build as in CI and npm run pruefen: any WARNING (e.g. a budget) fails it
npm run lint           # import cycles, dependency diagram, GitHub Actions pinned by SHA, Markdown links (incl. to
                       # the backend repo if checked out), names in backticks in docs, known --app-* variables,
                       # translations (same keys and placeholders in every language), then ESLint (angular-eslint
                       # template + a11y rules, layer imports, max-lines, typed no-floating/misused-promises)
npm run doku:diagramm  # regenerate the folder dependency diagram in docs/architektur.md (lint fails if stale)
npm run format:check   # Prettier; npm run format to fix (ng add/generate may reformat angular.json)
npm run test:ci        # Vitest unit tests once, with coverage thresholds and JUnit as in CI (npm test = watch)
npm run e2e            # Playwright (Chromium, Firefox, Mobile Chrome), backend simulated in the browser (e2e/backend-mock.ts)
npm run e2e:typen      # tsc over e2e*/ and playwright*.config.ts (Playwright itself does not type-check)
npm run e2e:webkit     # Desktop and Mobile Safari in the Playwright image via Podman (WebKit needs Ubuntu/Debian)
npm run image:pruefen  # start the built image (npm run image) and check CSP, headers and nginx routes
npm run api:typen      # regenerate core/api/api.generated.ts and pruefregeln.generated.ts from ../Haushaltsbuch-Backend/docs/openapi.json
npm run design:pruefen -- <dir>  # check a downloaded canvas or design system (<dir>/project/…) against the tokens
```

Workflow scripts (`scripts/`, `--help` on each); use them instead of the individual steps:

```bash
npm run ticket:starten -- <typ> [<issue>] <kurzname>  # branch from fresh main (no upstream), show issue, comments, referenced issues
npm run ticket:starten -- --zeigen <issue>            # only show the issue with comments and the state of referenced issues/PRs
npm run pruefen [-- --schnell] [-- --design <dir>]    # all CI checks incl. WebKit and image, summary table, logs in ausgaben/pruefen
npm run screenshots -- <szenario|/pfad> …             # desktop 1280 + 393 px on a fresh server :4301; scenarios in e2e-screenshots/szenarien.ts
npm run pr:anlegen -- [-x <stichwort>]… [-n <text>] <datei>  # push, PR with label by prefix, milestone from issue, Closes #n, checklist
npm run ci:fehler -- [<pr>|<branch>] [-l <lauf-id>]  # why CI failed: failed steps and only the relevant log lines per job
```

Playwright reuses a dev server already running on :4200. If that server predates moved/renamed files it may
serve a stale bundle; restart it, or set `E2E_PORT=<other>` for a fresh `ng serve` on that port (`npm run pruefen`
always does this, on :4302). More symptoms and fixes: `docs/betrieb.md#fehlerbilder`.

## Git workflow

Shared with the backend and described there once (`../Haushaltsbuch-Backend/docs/entwicklung.md`, README
"Veröffentlichen"); `docs/entwicklung.md` here only lists what differs.

- Never commit to `main` directly: own branch `feature/`, `fix/`, `docs/`, `chore/` + `<kurzname>` (issue number
  first if there is one), PR with `Closes #<n>`, labelled by prefix (`enhancement`, `bug`, `documentation`,
  `technisch`). The only required check is "CI ok" in `build.yml`, so a new job goes into its `needs` (exception:
  the warning-only job "API-Typen gegen das Backend").
- GitHub Actions only as `uses: <owner>/<repo>@<sha> # v1.2.3`. Trivy exceptions go in `.trivyignore` with reason,
  issue, date and `exp:`. The `Containerfile` runs `apk upgrade` on purpose.
- Releases come only from a tag `v<version>` on `main` matching `package.json` (bump with `npm version`, flag
  `--no-git-tag-version`), with an open milestone of the same name without open issues; backend first.

## Hard rules

Each rule is described, with its reason, in the linked file.

- **Design first** (ADR 0020, `entwicklung.md#design-zuerst`): the canvas "Haushaltsbuch"
  (https://claude.ai/artifact/1MUUwCGUPdDSQ15Ab5QzWb) is authoritative. If the code has to differ, update the
  artboard in the same change. New colours or building blocks go into the design system
  (https://claude.ai/artifact/1mDWVeKNzU1Mp3Co6TFD7H) first. After every change to canvas or design system,
  download it (Artifact `read` with `paths`/`out_dir`, keeping `project/`) and run `npm run design:pruefen -- <dir>`.
- **Styling** (`entwicklung.md#konventionen`): no UI library; colours only as `--app-*` tokens (canvas: `var(--app-…, <value>)`,
  SVG colours via `style`); font sizes, radii, spacing and opacity only from `src/styles/_masse.scss` (exceptions with a
  comment); every `<select>` inside `app-auswahl`; icons as inline SVG.
- **Texts only as keys** (ADR 0039, `architektur.md#übersetzung`): new or changed UI text goes into
  `core/sprache/texte/de.json` and `en.json` and is used via `| text` or `SpracheZustand.text()`, never written into
  template or code; privacy policy as one template per language; keys by meaning, shared ones under `gemeinsam.*`, named ICU
  placeholders only, no HTML, numbers and dates pre-formatted via `shared/format`. Transloco only inside
  `core/sprache`.
- **No business calculations in the SPA** (ADR 0010): status, costs, dates, sorting and "today" come from the
  backend; form checks are for usability only.
- **Money** (ADR 0030/0033, `entwicklung.md#geld`): never assume EUR; sums are converted by the backend, the SPA
  only shows the hints. Format money and dates via `shared/format` with `FormatZustand` (names follow the language, digits the format), never
  `LOCALE_ID` (lint) or Angular's `CurrencyPipe`/`DatePipe`. Decimal values (amounts, percent) stay decimal strings
  (`Dezimal`), never `number`; compare and count digits only via `core/dezimal`, the only place allowed to import
  `big.js` (lint). `<` on two strings compiles but compares text.
- **Errors** (ADR 0007, `oberflaeche.md`): texts by `code`, never show `detail`; unhandled cases go through
  `core/fehler` (`fehlerMelden()` toast after actions, `fehlerGrund()` in load-error boxes). Feedback after actions
  is a toast via `Benachrichtigungen.melden()` with key and raw parameters, never finished text
  (`oberflaeche.md#texte-der-meldungen`), never a box in the page (an artboard showing a box is wrong).
- **Forms** use `Formularfehler` and `anfragePruefen()`; report changes to `core/ungespeichert`, routes with a form
  get `ungespeichertGuard`; 409 `KONFLIKT` discards input, reloads and shows an info toast (`oberflaeche.md`).
- **Loading** with `rxResource` over the services plus `geladen()`/`ladefehler()`; every page with data has loading,
  error ("Erneut versuchen") and empty states (`architektur.md#daten-laden`).
- **Services hold no user or household data** (ADR 0018); the exceptions are listed only in
  `architektur.md#zustand`.
- **Session** (ADR 0029): never call `/api/**` without user action (every request extends the session); never
  redirect to Keycloak. Only exception: the import page polls its import while it is read (ADR 0048,
  `architektur.md#ablauf-der-sitzung`).
- **API types** only from `core/api/api.ts`; never edit `*.generated.ts`, run `npm run api:typen` after a backend API
  change and commit the result. HTTP stays `HttpClient` with interceptors.
- **Structure** (`entwicklung.md#konventionen`): no static import from one feature into another (start tiles only via
  `import()` in `features/start/kacheln.ts`); imports only downwards (`core/` → nothing above, `shared/` → no
  `shell/`/`features/`) and `HttpClient` only in `*.service.ts`, both checked by lint; no import cycles; max. 400
  lines per file without blanks/comments (specs exempt); unawaited promises marked with `void`; shared spec data in `*-testdaten.ts`.

## Tests

- Unit tests mock `AuthService`/`HaushaltZustand`/`SystemstatusService` via `useValue`, HTTP via
  `provideHttpClientTesting`. A loading resource is a pending task: without an answer use `detectChanges()` instead
  of `whenStable()`.
- E2E: extend `backendSimulieren()` for new endpoints; every simulated JSON response names its type
  (`antwort<Typ>()`, `problem(route, status, code)` from `e2e/antwort.ts`).
- Tag every E2E test that checks a width up to 900 px with `@mobil`. Mobile WebKit has no `mouse.wheel`; scroll via
  `window.scrollBy`. `getByLabel('Passwort')` also matches the rules list; use `{ exact: true }`.
- A new page or state gets an entry in `e2e-screenshots/szenarien.ts` (axe runs on all of them). Fix violations
  (contrast: design system first); exceptions only per selector with a reason.
- CSP and nginx rules only apply in the image: check with `npm run image:pruefen` when changing `docker/nginx` or
  anything the CSP could block.
