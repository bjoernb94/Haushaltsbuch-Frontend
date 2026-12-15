# Entwicklung

Einrichtung, Arbeitsweise mit Git und die Skripte für den Ablauf eines Tickets. Starten und Befehle stehen im
[README](../README.md).

| Datei                                | Inhalt                                                                                       |
| ------------------------------------ | -------------------------------------------------------------------------------------------- |
| [`architektur.md`](architektur.md)   | Schichten, Datenfluss, Daten laden, Anmeldung und Sitzung, Komponenten, Verweis auf die ADRs |
| [`verhalten.md`](verhalten.md)       | Benachrichtigungen, Fehler, 409, ungespeicherte Eingaben, Formulare, Layout, Bereiche        |
| [`konventionen.md`](konventionen.md) | Regeln für den Code, Design und Maße, Lint, Fachmodul anlegen                                |
| [`tests.md`](tests.md)               | Unit- und E2E-Tests, Barrierefreiheit, Image, CI, API-Typen und Prüfregeln                   |
| [`betrieb.md`](betrieb.md)           | Container-Image, `instanz.json`, Sicherheits-Header                                          |

## Einrichtung

Node.js, npm und `npm ci` wie im [README](../README.md#voraussetzungen). Für einzelne Aufgaben braucht es mehr:

- **E2E-Tests:** einmalig `npx playwright install chromium firefox` ([E2E-Tests](tests.md#e2e-tests)).
- **WebKit und Container-Image:** Podman (`npm run e2e:webkit`, `npm run image`, `npm run image:pruefen`).
- **API-Typen:** das Backend als `../Haushaltsbuch-Backend` daneben ausgecheckt
  ([API-Typen und Prüfregeln](tests.md#api-typen-und-prüfregeln)).
- **Skripte für den Ablauf:** die GitHub CLI `gh`, angemeldet.
- **Login und Registrierung gegen das echte Backend:** Backend und Keycloak laufen
  ([Starten](../README.md#starten)).

### IntelliJ Run Configurations

Gemeinsame Run Configurations liegen in `.run/`, u.&nbsp;a. „Run Frontend“, „Unit-Tests“, „E2E-Tests“, „Lint“,
„Formatieren“ und „Container-Image bauen“.

## Arbeitsweise mit Git

Branches, Labels der Pull Requests, Issue- und PR-Vorlagen gelten für Backend und Frontend gleich und stehen im
Backend unter
[Arbeitsweise mit Git](https://github.com/bjoernb94/Haushaltsbuch-Backend/blob/main/docs/entwicklung.md#arbeitsweise-mit-git),
der Release unter [Veröffentlichen](../README.md#veröffentlichen). Im Frontend gilt zusätzlich:

- Ein Pull Request kommt nach `main`, sobald der [Pflicht-Check „CI ok“](tests.md#pflicht-check-ci-ok) grün ist;
  ein neuer Job der CI gehört in dessen `needs`.
- `npm run ticket:starten` legt den Branch ohne Upstream an (siehe unten).

### Skripte für den Ablauf

Wiederkehrende Schritte eines Tickets liegen als Skripte in `scripts/`; jedes erklärt sich mit `--help`.

- **`npm run ticket:starten -- <typ> [<issue>] <kurzname>`:** holt `main`, legt den Branch
  `<typ>/<issue>-<kurzname>` ohne Upstream an (mit `origin/main` als Upstream ginge `git push` nach `main`) und zeigt
  das Issue mit Kommentaren sowie den Stand aller darin genannten Issues und PRs, auch im Backend. `--zeigen <issue>`
  zeigt nur, ohne Branch.
- **`npm run pruefen`:** alle Prüfungen der CI nacheinander (Lint, Format, Unit-Tests, Build mit Warnungen als
  Fehler, E2E, WebKit, Image und Image-Prüfung), auch nach einem Fehlschlag weiter, am Ende eine Übersicht; die
  Ausgaben liegen in `ausgaben/pruefen/`. E2E und WebKit laufen gegen einen frischen Dev-Server auf :4302
  (`E2E_PORT`), nicht gegen einen schon laufenden auf :4200, der ein veraltetes Bundle liefern oder mitten im Lauf
  wegfallen kann. `--schnell` lässt WebKit und Image aus, `--design <Ordner>` prüft zusätzlich einen geladenen
  Canvas-Stand ([Canvas und Design System prüfen](konventionen.md#canvas-und-design-system-prüfen)).
- **`npm run screenshots -- <Szenario|/pfad> …`:** Bilder für Desktop (1280 × 800) und Handy (393 px) mit
  simuliertem Backend, gegen einen frischen Dev-Server auf :4301 (`playwright.screenshots.config.ts`, nicht Teil der
  CI). Die Zustände (Seite, Backend, Schritte wie „Toast auslösen“) stehen in `e2e-screenshots/szenarien.ts`; ein
  Pfad ohne Szenario läuft angemeldet mit den Beispielverträgen. Das Skript wartet, bis Ein- und Ausblendungen fertig
  sind. `--liste` zeigt die Szenarien, `-o` den Ordner (Standard `ausgaben/screenshots/`).
- **`npm run pr:anlegen -- [-x <stichwort>]… [-n <text>] <datei>`:** pusht den Branch und legt den PR an: Label
  nach Präfix, Milestone aus dem Issue (sonst `-m`), `Closes #<n>`, die Checkliste der Vorlage mit den per `-x`
  abgehakten Punkten und mit `-n` ein Absatz danach. Die Datei enthält den Text für „Worum geht es?“; `--trocken`
  zeigt nur, was entstünde.
- **`npm run ci:fehler -- [<pr>|<branch>]`:** woran die CI gescheitert ist, z.&nbsp;B. bei einem Dependabot-PR: je
  fehlgeschlagenem Job der Schritt und nur die aussagekräftigen Zeilen (fehlgeschlagene Tests mit Meldung, ESLint,
  Prettier, npm- und GitHub-Fehler). `-l <lauf-id>` wertet einen bestimmten Lauf aus; das ganze Log liegt in
  `ausgaben/ci-fehler/`. Dasselbe Skript gibt es im Backend.
