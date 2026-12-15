# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Angular SPA of a household-budget app ("Haushaltsbuch"). Backend: `../Haushaltsbuch-Backend` (Spring Boot,
Keycloak, has its own CLAUDE.md). UI text, identifiers, comments, the README and `docs/` are in German; keep it
that way. Running the image and `instanz.json`: `docs/betrieb.md`; behaviour, tests and conventions in German:
`docs/entwicklung.md`.

## Commands

```bash
npm start              # dev server on :4200, proxies the same paths as nginx to :8080 (proxy.conf.json)
npm run build          # production build (budgets: initial 500 kB warning)
npm run build:pruefen  # production build as in CI and npm run pruefen: any WARNING (e.g. a budget) fails it
npm run lint           # import cycles under src/app (scripts/zyklen-pruefen.mjs), every GitHub Action pinned by commit SHA
                       # with a version comment (scripts/actions-pruefen.mjs), then ESLint incl. angular-eslint
                       # template + accessibility rules, max-lines and no-floating/misused-promises (typed)
npm run format:check   # Prettier; npm run format to fix (ng add/generate may reformat angular.json)
npm run test:ci        # Vitest unit tests once, with coverage and JUnit as in CI (npm test = watch)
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
always does this, on :4302).

## Git workflow

- Never commit to `main` directly. Every change goes on its own branch and reaches `main` via pull request
  (CI must be green; the only required check is "CI ok" in `build.yml`, so a new job goes into its `needs`). Branch names: `feature/<kurzname>`, `fix/<kurzname>`, `docs/<kurzname>`, `chore/<kurzname>`,
  prefixed with the issue number if there is one (e.g. `feature/12-haushalt`). Link the issue in the PR with
  `Closes #<n>`.
- Before starting work, create the branch from an up-to-date `main` if you are still on `main`.
- PR descriptions follow `.github/pull_request_template.md`.
- GitHub Actions only as `uses: <owner>/<repo>@<sha> # v1.2.3` (Dependabot bumps both). The job `image` and the
  release scan the image with Trivy (`.github/actions/image-scannen`, HIGH/CRITICAL with a fix fail); an exception
  goes in `.trivyignore` with a reason, issue, date and `exp:`. The `Containerfile` runs `apk upgrade` on purpose.
- Releases come only from a tag `v<version>` on `main` that matches `package.json` (`.github/workflows/release.yml`,
  README section "Veröffentlichen"); it requires an open milestone named exactly like the tag without open issues
  and closes it at the end. Release notes are grouped by PR labels, so label PRs by branch prefix: `feature/` →
  `enhancement`, `fix/` → `bug`, `docs/` → `documentation`, `chore/` → `technisch`.

## Architecture

- Standalone components, signals, `OnPush`, zoneless (ADR 0017); `strict` and `strictTemplates` are on.
- `core/` services without UI, `features/` lazy-loaded pages (one folder per backend module, plus `anmeldung/` for
  login/registration, `start/` and `einstellungen/`), `shared/` components used by several areas, `shell/` layout of
  the logged-in area (lazy, so login and registration do not load it), header and footer in `shared/kopfzeile` and
  `shared/fusszeile` (also used by imprint and privacy policy). All shell pages, `/start` included, look the same:
  from 901 px `shell/hauptmenue` is a sticky sidebar with logo, every area (switched off and not yet available ones
  dimmed, without a link), "Einstellungen" at the bottom and the copyright; next to it a sticky, translucent header
  (blur on its own layer so menus are not trapped) with the page title (the page's `h1`), optionally a path
  ("Einstellungen ›") and the main action as a small primary button, flush with the content, which has the same
  margin left and right (at most 1152 px, centred next to the sidebar, at least 24 px:
  `raender.neben-seitenleiste`); bell (`shared/glocke`, see notifications) and user menu (`shared/nutzermenue`,
  one instance) sit at the right edge, 24 px in. `kopfAusrichten()` measures where the page part ends; a divider
  only when the main action sits right next to the bell. The shell footer shows only the legal links, centred under
  the sidebar. Imprint and privacy policy use the header variant `einfach` (logo at the left edge instead of title).
  Pages report title, path and main action via `seitenaktionenMelden()` (`shared/seitenaktionen`) and keep their own
  `h1` with class `nur-mobil`. Up to 900 px every page has a sticky, translucent header without logo and title, with
  "Zurück", "+" (main action), bell and user menu (raised above the tab bar while the menu is open); the shell adds
  the tab bar (more than five entries: four plus "Mehr" opening a bottom sheet with the rest, fixed order;
  `HAUPTMENUE_BEREICHE` token so tests can provide more) and hides its footer. A page reporting `eigeneLeiste` (new contract: Abbrechen | Sichern) gets neither
  header nor tab bar up to 900 px.
- API types come from the backend's OpenAPI description: `core/api/api.generated.ts` (checked in, never edit by
  hand), named aliases in `core/api/api.ts`. After an API change in the backend, run `npm run api:typen` and commit
  the result. HTTP stays `HttpClient` with interceptors, no generated client.
- Field rules (ADR 0025 in the backend) come from `x-regeln` in the OpenAPI as well: `core/api/pruefregeln.generated.ts`
  (never edit by hand; generator `scripts/pruefregeln-erzeugen.mjs`, part of `api:typen`), keyed by field path with
  `[]` for list entries. `core/pruefung` checks a request with them (`anfragePruefen()`) and returns `Feldfehler`
  like the backend's `VALIDIERUNG`; fields marked `x-bereinigt` are cleaned first like the backend (`strip()`, empty →
  `null`). A new rule `code` in the backend is a type error until `core/pruefung` knows it. Rules across
  several fields and enums are checked only by the backend.
- Form errors: one building block for all forms, `Formularfehler` (`shared/formular/formularfehler.ts`). A changed
  field is checked when it loses focus, a field with an error on every change, all fields on submit; only then the
  error box („Bitte prüfe die markierten Felder.“) appears and focus goes to the first invalid field. The contract
  preview's 400 `felder` go in via `vorschau(felder, fokus)` (no error box; new ones wait while the focused field
  has been changed since it was last left; paths mapped back to form rows by `vorschauFelder()`). Backend
  `felder` map to fields by path (with index), win over the own error and vanish when the field changes. Texts per
  `code` with `parameter` in `core/fehler/feldfehler-texte.ts`; a form overrides only where needed. An error
  without a field never goes into the form: `antwort()` returns `false` and the page shows an error toast. Docs:
  `docs/entwicklung.md` „Formularfehler“. All forms use it (contract, resumption, login, registration). A code
  without `felder` that belongs to a field (e.g. `EMAIL_BEREITS_VERGEBEN`) goes in as `antwort(error, felder)`;
  login keeps its own box for codes without a field (wrong credentials, locked or incomplete account).
- Auth (see backend CLAUDE.md): the SPA posts email/password to `POST /api/anmeldung` and only ever holds the
  session cookie; `AuthService` asks `GET /api/nutzer/ich` once (401 = logged out, other errors = logged out
  but not cached). `authInterceptor` hands the session headers of every `/api/**` response to `core/sitzung` and
  treats 401 like the session running out, unless the request sets the `OHNE_ANMELDE_UMLEITUNG` context token or
  the user is already on `/login` (keeps the `returnUrl`). Never redirect to Keycloak.
- Session expiry (`core/sitzung`, ADR 0029 in the backend): every `/api/**` response carries `Sitzung-Rest`
  (inactivity) and `Sitzung-Max-Rest` (SSO Session Max) in seconds; there is no query endpoint because every
  request extends the session, so never poll `/api/**` without user action (`/actuator/**` extends nothing). The
  clock runs in the shell on timestamps: clicks and keys call `POST /api/sitzung/verlaengern` throttled (last call
  over 5 min ago or less left); 2 min before expiry the warning dialog (`shell/sitzung`, countdown, „Angemeldet
  bleiben“ also on Esc), only while extending helps (`Sitzung-Rest` < `Sitzung-Max-Rest`), otherwise two
  `warnung` toasts 10 and 2 min before the fixed end. At 0 the SPA logs out; without unsaved input to
  `/login?returnUrl=…&grund=sitzung` (info box, no toast), with unsaved input the page stays and a dialog with
  fixed email and password logs in again (no time limit, page behind blurred and inert, input kept in memory).
  Tabs sync via `BroadcastChannel`. `fehlerMelden()` ignores `NICHT_ANGEMELDET`.
- Booked components: `HaushaltZustand` (`core/haushalt/haushalt-zustand.ts`) holds them; `AuthService` (only user,
  login/logout, registration, password policy, session) loads them with the user from the household
  (`GET /api/haushalt`, ADR 0034) and resets them with it; `HaushaltZustand` does not know `AuthService`,
  `HaushaltService` stays the stateless HTTP access. The
  navigation links booked, available areas only; switched off and not yet available ones (`verfuegbar` in
  `core/komponenten`) stay without a link; not yet available ones always show „Demnächst verfügbar“ and their
  placeholder tile on the start page, booked or not (only available ones count as „Ausgeschaltet“); `bereichGuard` sends everything else to `/start`. A failed load keeps the
  user logged in, the shell then shows a hint with "Erneut versuchen" (and no areas in the navigation). 404
  `KEIN_HAUSHALT` on `GET /api/haushalt` is not an error but `ohneHaushalt` (ADR 0032, 0034): registration has two
  steps, `/registrierung` (account only) and `/haushalt-einrichten` (currency and components, `POST /api/haushalt`,
  login frame, no shell, no session clock); `haushaltGuard` (shell) and `abgemeldetGuard` send to step 2,
  `ohneHaushaltGuard` sends step 2 to `/start` once a household exists; the user menu hides "Einstellungen" without one.
  403 `KEIN_ZUGRIFF` reloads them in `authInterceptor` and goes to `/start` (once, shared by parallel 403s).
  Step 2 posts via `HaushaltZustand.einrichten()`, which takes the components from the answer (409 `KONFLIKT`: loads). `/einstellungen/komponenten` loads the
  household itself via `HaushaltService` (with its `version`, shared with the currency); every switch saves at once via
  `PUT /api/haushalt/komponenten` (no save button, not an unsaved form), feedback as a toast with the short name
  (`kurz`). While a `PUT` runs no switch takes input (`aria-disabled`, only the clicked one dimmed); on an error the
  switch flips back; the last switched-on one is locked with a hint. 409 `KONFLIKT`: reload, info box above the list
  (the one exception to the 409 rule in Conventions). Every response (load, save, reload after 409) goes to
  `HaushaltZustand.uebernehmen()` so navigation and start page follow without a request; leaving the page does not cancel the
  `PUT`.
- System status: `systemstatusBeobachten()` (injection context) polls `/actuator/health/systemstatus` every
  30 s. No answer within 5 s (e.g. while the DB check waits for the pool) → all three services count as
  unreachable (reveals nothing about the setup); a 503 still carries the component status. The last known
  status survives page changes. Login and registration lock while anything is down; in the shell only the
  settings page (`/einstellungen`) shows it, imprint and privacy policy in their footer without a session. The
  shell footer still polls (without showing it) because version loading depends on it.
- Version and stage: login and registration (imprint and privacy policy without a session) show the frontend version
  from `package.json` (never missing) and the backend's stage from `/actuator/info` (public, see backend
  `docs/api.md`) in their footer, the shell only on the settings page; outside `PROD` a stripe sits above every
  page, its height in `--app-streifen-hoehe`; it stays on top while scrolling (sticky), and the sticky header,
  sidebar and own bars sit below it, so nothing moves when it would scroll away. `core/version` loads the info once
  the system status reaches the backend and retries until it gets an answer; without one only the badge and stripe
  are missing. Commit and build time (frontend via `--define` in the image build, backend from the info) are for the
  imprint only.
- Imprint and privacy policy (`/impressum`, `/datenschutz`, `features/rechtliches`): reachable with and without
  a session, no guard; they check the session themselves (user menu, target of "Zurück"). The links
  (`shared/rechtliche-links`) pass the current page as `herkunft` in the navigation state (`shared/herkunft`),
  kept when switching between the two. The settings link in the user menu does the same. Operator details come
  from `instanz.json`, mounted into the image (`core/instanz`), never from code; missing or incomplete → a hint
  instead of the details. License (fixed) and source links are shown regardless: they point to the two repos
  (`/tree/<commit>` when the commit is known), `quellcode` in `instanz.json` replaces them. Placeholder data
  in `beispiel/instanz.json` is served by the dev server only (development build assets) and used by the E2E
  mock, the image check and `docs/betrieb.md`.
- Notifications (`core/benachrichtigungen`): feedback after actions goes to `Benachrichtigungen.melden()` (art,
  title, optional text, link, `dauerhaft`), never into the page; the page does not scroll or move focus to it.
  Same rule in the design system ("Toast oder Box?" in its README): an artboard that shows such feedback as a box
  is wrong; fix the artboard, not the code.
  Toasts (`shared/benachrichtigungen`, once in `App` so the live region exists before the first message; `fehler` as
  `alert`, else `status`) sit top right under the bell, up to 900 px full width under the header, without header
  (login, registration) further up; always the same gap below whatever carries `data-kopf` (measured every frame
  while toasts show). Success 5 s, info 6 s, warning 8 s with a time bar, errors and `dauerhaft` stay; hover or
  focus pause. At most 3; expired ones go unread into the centre behind the bell (`shared/glocke`), closed ones
  read; at most 50 entries. Before login only toasts (8 s, no centre); they vanish on login. The centre lives in
  `sessionStorage`, bound to the user's email (another user discards it); logout calls `leeren()` before the session
  ends, a 401 hides it until the same user logs in again. What stays on the page: field errors, the error box above
  a form, load errors with "Erneut versuchen", the 409 hint on the components page.
- Unsaved input: a form reports changes to `core/ungespeichert`. Leaving asks via the dialog in the shell:
  `ungespeichertGuard` (`canDeactivate`) on routes with a form, `bestaetigen()` for anything else that leaves or
  closes one (logout must ask before the session ends). Redirects that must happen (403, 401 without unsaved input) and a
  successful save call `vergessen()` first. Tab close and reload only get the browser's own dialog.
- Settings subpages (`/einstellungen/profil`, `/einstellungen/waehrung`, `/einstellungen/komponenten`, routes in
  `einstellungen.routes.ts`)
  are not part of the settings for `herkunft`: their "Zurück" (from 901 px the path "Einstellungen ›") always
  leads to `/einstellungen` via `zurueckZuEinstellungen()`, going back in history (`shared/zurueck-link`) when
  the settings opened them (state `intern`), so the settings keep their own origin.
- Contracts: details (`/vertraege/:id`, tab in `?tab=`) and editing (`/vertraege/:id/bearbeiten`) are child
  routes of the list page, which loads the data and hands it down; desktop: panel next to the list and a modal
  sheet (native `dialog`), up to 900 px full screen. Closing goes back in history when the page opened the entry
  itself (state `intern`), otherwise it replaces it, so the back button closes and shared links work. Navigations
  inside the page pass `scroll: 'manual'`. Esc, a click outside and the back button all close via the route, so
  `ungespeichertGuard` asks.
- Password rules come from the backend (`GET /api/nutzer/passwortrichtlinie`, Keycloak policy as `code` and
  `parameter`, ADR 0026); `features/anmeldung/registrierung/passwort-regeln.ts` has only texts, the order of the
  list (as in the design, rules it cannot check and unknown codes last) and the checks (Unicode classes like
  Keycloak). Registration cannot be submitted while they load or failed to load (hint with "Erneut versuchen";
  while a service is down it shows them as loading and reloads once it is back). Keycloak's rejection comes as a
  field error at `passwort` with the rule's code.
- Styling: design colours as CSS custom properties `--app-*` in `src/styles.scss`; no UI library (ADR 0016), custom
  markup per design, icons as inline SVG, font Manrope from `@fontsource-variable/manrope` (no requests to third
  parties). Form fields and buttons as mixins in `shared/formular/_formular.scss`; every `<select>` sits in
  `app-auswahl` (`shared/formular/auswahl.ts`: symbol „aufklappen“ instead of the browser's arrow, mixin `auswahl`);
  from 901 px, where supported, its open menu is a customizable select (`appearance: base-select`) styled like the
  menu building block, once globally (`auswahl-menue` in `styles.scss`), else and up to 900 px the system's picker.
  Font sizes, radii and spacing (gap, padding, margin) only via the SCSS variables in `src/styles/_masse.scss`
  (`@use 'masse' as *;`, include path `src/styles`), named like the design system (`$abstand-4`, `$radius-feld`, `$schrift-text`); exceptions (1px, line
  heights, layout sizes) stay fixed values with a comment.
- The design in the Claude Design canvas "Haushaltsbuch" (https://claude.ai/artifact/1MUUwCGUPdDSQ15Ab5QzWb; pages
  Anmeldung, Allgemein, Verträge with desktop and 390 px artboards, Grundlagen with the shared building blocks) is
  authoritative (ADR 0020): pages and behaviour are designed there first, the code follows. App and canvas are
  always kept the same: if the code has to differ (texts, conditions, layout), update the artboard in the same
  change; a note on the issue alone is not enough. Logo, app icons and UI symbols live in the design
  system's assets (symbols: 24 grid, stroke 2, below 16 px 2.5). Colour tokens `--app-*` are exactly the colours
  of the design system "Haushaltsbuch" (https://claude.ai/artifact/1mDWVeKNzU1Mp3Co6TFD7H) with the same names; a
  new colour or building block goes there first. `--app-trenner` frames an area, `--app-trenner-innen` separates
  inside it.
- Canvas and design system use colours only as `var(--app-…, <token value>)` (the canvas provides the design
  system's tokens as CSS variables; the colour picker writes them so; SVG colours via `style`, not attributes) and
  sizes only from the scales. After every change to the canvas or the design system, download the changed state
  (Artifact `read` with `paths`/`out_dir`, keeping `project/`) and run `npm run design:pruefen -- <dir>`; it also
  checks that `styles.scss` and `_masse.scss` match the tokens. The CI cannot load the canvas.

## Conventions

Details in `docs/entwicklung.md`, section "Konventionen". ADRs are in the backend under `docs/entscheidungen`.

- No business calculations in the SPA (ADR 0010): only format; status, costs, dates and sorting come from the
  backend. Form checks are for usability only; the backend's field errors decide.
- Error texts by `code` (ADR 0007), never show `detail`: `core/fehler` only reads `code` and `felder` from the
  problem response, the texts live in the page that shows the error. Everything a page does not handle itself
  (`default`) goes through `core/fehler`: `fehlerGrund()` (`fehler-text.ts`, pure, no DI) tells "not reachable"
  (status 0, 502–504, `KEYCLOAK_NICHT_ERREICHBAR`) from "unexpected" (500, `ANFRAGE_UNGUELTIG`,
  `METHODE_NICHT_ERLAUBT`, `CSRF_TOKEN_UNGUELTIG`, unknown). After an action `fehlerMelden()`
  (`allgemeiner-fehler.ts`) shows an error toast (page title +
  `fehlerText()`); load errors put the page's sentence before `fehlerGrund()` in the hint box. No automatic retry
  on `CSRF_TOKEN_UNGUELTIG` (only happens when cookies are deleted, then the session is gone as well).
- Money (ADR 0030 in the backend): never assume EUR. Amounts inside a contract are plain numbers in the contract's
  `waehrung` (format with `geldText()` / `betrag: waehrung`); outside a contract (overview sums, upcoming
  cancellations) a `Betrag` with its currency. Sums over several objects are in the household currency, converted
  by the backend (ADR 0033); the SPA only shows the hints for `umgerechnet`, `unvollstaendig` and `kursVom`
  (`infoUmrechnung()`) at every figure, since the flags cover all sums of a response. Amounts of a single object are
  never converted. Decimal places per currency come from `Intl` (`core/waehrung`, ISK
  none); forms check the backend rule `Nachkommastellen` themselves (`nachkommastellenPruefen()`), with the selected
  currency. Currency names (`EUR – Euro`) live in `core/waehrung`; the household currency comes from
  `GET /api/haushalt` (`core/haushalt`), loaded by the page that needs it.
- Format money and dates via `shared/format` (browser `Intl`), not Angular's `CurrencyPipe`, `DatePipe` or
  `formatCurrency`: Those keep about 19 kB in the initial bundle and need `registerLocaleData`, which is not set up.
- Business dates are ISO without time and the backend decides what "today" is. Only exception: display without
  business meaning, e.g. the month in the greeting, may come from the browser.
- A feature is one folder per backend module with service and pages, inside grouped by UI area (`liste/`,
  `details/`, `formular/`), no file over 400 lines without blank and comment lines (specs exempt; `npm run lint`
  checks it); checklist in `docs/entwicklung.md` "Fachbereich anlegen".
  Services hold no business data (ADR 0018): pages load it when opened and reload after changes, so nothing is
  left for the next user after logout. Exempt: session data in `AuthService` and `HaushaltZustand`, the system status and the
  notification centre (`sessionStorage` of the tab, cleared on logout).
- No static import from one feature into another (`no-restricted-imports` per `features/*` in `eslint.config.js`,
  specs included): shared code goes to `core/` or `shared/`. The start page knows the features only through
  `features/start/kacheln.ts`: per component a tile loaded with `import()` (own folder `features/<modul>/kachel/`,
  frame `shared/kachel`), rendered via `NgComponentOutlet`; while the chunk loads the frame shows „Wird geladen …“,
  a failed load the hint box with "Erneut versuchen". Placeholder tiles of not yet available areas live in
  `features/start/` until their feature exists.
- No import cycles under `src/app` (`scripts/zyklen-pruefen.mjs` in `npm run lint`; `import type` does not count):
  move pure functions without DI into their own file, as `core/fehler/fehler-text.ts`. Promises nobody awaits are
  marked with `void` (`no-floating-promises`, typed via `projectService`, so every linted `.ts` must be in a
  tsconfig). Test data shared by several specs goes in `*-testdaten.ts` (spec tsconfig only, not in the app build).
- Every page with data has loading, error (with "Erneut versuchen") and empty states. Pages load with `rxResource`
  over the services (not `httpResource`, not their own signal pair with `subscribe()`), `forkJoin` for several
  calls; `geladen()` and `ladefehler()` (`shared/zustaende/ladezustand.ts`) turn it into the template's signals
  (last loaded state kept while reloading; reason via `fehlerGrund()`). "Erneut versuchen" calls `reload()`, which
  does nothing while loading: where a newer state may arrive meanwhile (contract list) a counter signal as `params`
  restarts the load. Forms copy the loaded state into their controls in an `effect`; a save answer goes in via
  `set()`. Writes stay `subscribe()`. In specs a loading resource is a pending task: without an answer use
  `detectChanges()` instead of `whenStable()`; `reload()` starts on the next change detection. Docs:
  `docs/entwicklung.md` „Daten laden“.
- 409 `KONFLIKT` (stale `version`): the page discards the input, reloads and shows an info toast „… wurde
  inzwischen geändert. Bitte prüfen und erneut …“. The household `version` is shared by currency
  (`/einstellungen/waehrung`, saved with „Speichern“) and components, so their texts name the household.

## Tests

- Unit tests mock `AuthService`/`HaushaltZustand`/`SystemstatusService` via `useValue`; HTTP via `provideHttpClientTesting`.
- E2E: extend `backendSimulieren()` for new endpoints instead of needing a running backend. Every simulated JSON
  response names its type: `antwort<Typ>(route, …)` and `problem(route, status, code)` from `e2e/antwort.ts` (`code`
  is `Fehlercode`, derived from the OpenAPI), so `npm run e2e:typen` fails when the API changes.
- E2E on phones (`mobile-chrome`, `mobile-safari`) runs only tests tagged `@mobil`; tag every test that checks a
  width up to 900 px. Mobile WebKit has no `mouse.wheel`; scroll via `window.scrollBy`.
- Accessibility: `e2e/barrierefreiheit.spec.ts` runs axe (WCAG 2.2 AA, tag `@a11y`, `chromium` only) on every
  scenario in `e2e-screenshots/szenarien.ts`, desktop and 390 px; a new page or state gets an entry there. Fix
  violations (contrast: design system first); an exception only per selector with a reason (`e2e/barrierefreiheit.ts`).
- CSP and nginx rules (ADR 0019) only apply in the image; `e2e-image/` covers them. Check there when changing
  `docker/nginx` or anything the CSP could block.
- In Playwright, `getByLabel('Passwort')` also matches the rules list ("Anforderungen an das Passwort"); use
  `{ exact: true }`.
