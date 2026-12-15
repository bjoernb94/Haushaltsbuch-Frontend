# Haushaltsbuch-Frontend

Haushaltsbuch ist eine selbst gehostete Webanwendung, in der ein Haushalt seine Finanzen gemeinsam verwaltet:
Ein- und Ausgaben, Verträge, Strom, Gas und Wasser sowie Geldanlagen. Fertig ist bisher der Bereich
Verträge; die anderen Bereiche sind geplant. Gedacht ist sie vorerst für das Heimnetz, der Betrieb im
Internet folgt mit v1.0.0.

Dieses Repo enthält die Oberfläche: eine Angular-SPA ohne UI-Bibliothek, ausgeliefert als Container-Image
mit nginx. Sie spricht nur mit dem
[Haushaltsbuch-Backend](https://github.com/bjoernb94/Haushaltsbuch-Backend) (Spring Boot, PostgreSQL,
Keycloak), das auch die Anmeldung übernimmt und alles Fachliche berechnet; die SPA formatiert nur. Die
Seiten folgen dem Design-Canvas „Haushaltsbuch“. Wer die Anwendung betreiben möchte, findet im Backend unter
[Betrieb per Compose](https://github.com/bjoernb94/Haushaltsbuch-Backend/blob/main/docs/betrieb.md#betrieb-per-compose),
wie sie mit allen Diensten aus den veröffentlichten Images startet.

## Voraussetzungen

- Node.js in der Version aus `.nvmrc` (z.&nbsp;B. `nvm use`) und npm (Version siehe `packageManager` in
  `package.json`)
- Für den echten Betrieb: das Backend auf `localhost:8080`, mit Keycloak

```bash
npm ci
```

## Starten

```bash
npm start
```

Die App läuft unter http://localhost:4200. Der Dev-Server leitet `/api`, `/actuator/health/systemstatus`,
`/actuator/health/wechselkurse` und `/actuator/info` an `http://localhost:8080` weiter (`proxy.conf.json`); so laufen Session- und
CSRF-Cookie über denselben Origin. Es sind dieselben Pfade wie bei nginx im Image (siehe
[Betrieb](docs/betrieb.md#container)), damit lokal nichts funktioniert, was im Image scheitert.

Für Login und Registrierung müssen Backend und Keycloak laufen: `./mvnw spring-boot:run` und
Keycloak z.&nbsp;B. per `docker compose up -d keycloak` (Einrichtung siehe README des Backends).
Ist Keycloak nicht erreichbar, zeigt die Login-Seite „Anmeldeserver nicht erreichbar“ und sperrt
das Formular.

Nach dem Verschieben oder Umbenennen von Dateien den Dev-Server neu starten, sonst liefert er
unter Umständen noch das alte Bundle aus.

## Build und Tests

```bash
npm run build          # Production-Build nach dist/
npm run build:pruefen  # Production-Build wie in der CI: scheitert auch bei Warnungen (z. B. Budgets)
npm run lint           # Import-Zyklen, Actions per SHA, dann ESLint inkl. Template-Regeln, Dateigröße und Promises
npm run format:check   # Prettier (npm run format formatiert)
npm test               # Unit-Tests (Vitest), im Watch-Modus
npm run test:ci        # Unit-Tests einmalig, mit Abdeckung (coverage/) und JUnit (junit/)
npm run e2e            # E2E-Tests (Playwright) in Chromium, Firefox und Mobile Chrome
npm run e2e:typen      # Typprüfung der E2E-Tests und Playwright-Konfigurationen (Playwright selbst prüft nicht)
npm run e2e:webkit     # E2E-Tests in Desktop und Mobile Safari, im Playwright-Image (Podman)
npm run image:pruefen  # gebautes Container-Image starten und prüfen (Podman)
npm run api:typen      # API-Typen und Prüfregeln aus der OpenAPI-Beschreibung des Backends erzeugen
npm run design:pruefen -- <Ordner>  # geladenen Canvas oder Design System gegen die Tokens prüfen
npm run pruefen        # alle Prüfungen der CI nacheinander, mit Übersicht (--schnell ohne WebKit und Image)
npm run screenshots -- <Szenario|/pfad>  # Screenshots für Desktop und Handy (--liste zeigt die Szenarien)
```

Für den Ablauf eines Tickets gibt es außerdem `npm run ticket:starten`, `npm run pr:anlegen` und
`npm run ci:fehler` ([`docs/entwicklung.md`](docs/entwicklung.md#skripte-für-den-ablauf)).

Tests, CI und API-Typen beschreibt [`docs/tests.md`](docs/tests.md).

## Veröffentlichen

Ein Release entsteht aus einem Tag auf `main`, nicht von Hand. Der Workflow `.github/workflows/release.yml`
prüft, dass der Tag zur Version in der `package.json` passt, führt die CI aus (`build.yml`), baut das Image,
prüft es mit `npm run image:pruefen` (wie in der CI im Playwright-Image, ohne Systempakete per apt), scannt es
mit Trivy (siehe [Tests und CI](docs/tests.md#schwachstellen-im-image)) und veröffentlicht genau dieses Image als
`ghcr.io/bjoernb94/haushaltsbuch-frontend`. Danach legt er das GitHub Release mit generierten Notes an
(gruppiert nach den Labels der Pull Requests, siehe `.github/release.yml`).

Zu jeder Version gehört ein Milestone mit genau ihrem Namen, auch für Bugfix-Releases (z.&nbsp;B. `v0.2.1`).
Der Workflow bricht ab, wenn es ihn nicht gibt, er schon geschlossen ist oder noch Issues darin offen sind,
und nennt die offenen Issues. Nach einem erfolgreichen Release schließt er ihn.

1. Version per Pull Request anheben: `npm version 0.2.0 --no-git-tag-version` ändert `package.json` und
   `package-lock.json`.
2. Nach dem Merge auf `main` taggen: `git tag v0.2.0 && git push origin v0.2.0`.

Frontend und Backend zählen gleich hoch; das Backend wird zuerst veröffentlicht. Solange die Hauptversion 0
ist, ist jedes Release eine Vorabversion (Pre-release) und das Image bekommt nur die Tags `0.2.0` und `0.2`;
ab 1.0 kommt `latest` dazu. Das Image ist öffentlich und lässt sich ohne Anmeldung herunterladen
(`podman pull ghcr.io/bjoernb94/haushaltsbuch-frontend:0.2`). Es gibt nur ein Image für amd64.

## Dokumentation

| Datei                                                                                              | Inhalt                                                                                |
| -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| [`docs/architektur.md`](docs/architektur.md)                                                       | Schichten, Datenfluss, Daten laden, Anmeldung und Sitzung, Komponenten, ADR-Übersicht |
| [`docs/verhalten.md`](docs/verhalten.md)                                                           | Benachrichtigungen, Fehler, 409, Formulare, Layout und Navigation, Bereiche           |
| [`docs/konventionen.md`](docs/konventionen.md)                                                     | Regeln für den Code, Design und Maße, Lint, Fachbereich anlegen                       |
| [`docs/tests.md`](docs/tests.md)                                                                   | Unit- und E2E-Tests, Barrierefreiheit, Image, CI, API-Typen und Prüfregeln            |
| [`docs/entwicklung.md`](docs/entwicklung.md)                                                       | Einrichtung, Git, Skripte für den Ablauf, IntelliJ                                    |
| [`docs/betrieb.md`](docs/betrieb.md)                                                               | Container-Image, `instanz.json`, Sicherheits-Header                                   |
| [`CLAUDE.md`](CLAUDE.md)                                                                           | Einstieg für Claude Code (englisch): Befehle, harte Regeln, Verweise                  |
| [Entscheidungen](https://github.com/bjoernb94/Haushaltsbuch-Backend/tree/main/docs/entscheidungen) | Architekturentscheidungen (ADRs) für Backend und Frontend, im Backend                 |
| [`docs/api.md`](https://github.com/bjoernb94/Haushaltsbuch-Backend/blob/main/docs/api.md)          | API, Fehlercodes und Datenformate, im Backend                                         |

Die Dokumentation liegt nur in den Repos, ein Wiki gibt es nicht: So wird sie im selben Pull Request wie der
Code geändert und geprüft und passt zu jedem Release-Tag
([ADR 0021](https://github.com/bjoernb94/Haushaltsbuch-Backend/blob/main/docs/entscheidungen/0021-doku-im-repo.md)).

## Projektstruktur

```
src/app/
  core/        Dienste ohne eigene Oberfläche (API-Typen, Anmeldung, Sitzung, Haushalt, Fehler …)
  features/    Seiten, lazy geladen: je Backend-Modul ein Ordner, dazu anmeldung/, start/, einstellungen/,
               rechtliches/
  shared/      Bausteine für mehrere Bereiche
  shell/       Rahmen der angemeldeten Bereiche: Hauptmenü, Kopfzeile, Dialoge der Sitzung
src/styles.scss, src/styles/   Farb-Tokens, Skalen und Mixins
e2e/, e2e-image/, e2e-screenshots/   E2E-Tests mit simuliertem Backend, Prüfung des Images, Screenshots
scripts/     Prüfungen und Skripte für den Ablauf
docker/      nginx-Konfiguration des Images
```

Die Ordner im Einzelnen und wie sie zusammenspielen: [`docs/architektur.md`](docs/architektur.md#schichten).

## Lizenz

Copyright © 2026 Björn Bochmann. Veröffentlicht unter der
[GNU Affero General Public License v3.0](LICENSE) oder einer späteren Version (`AGPL-3.0-or-later`).
Wer das Frontend verändert und anderen über ein Netzwerk bereitstellt, muss ihnen den geänderten
Quellcode zugänglich machen (Abschnitt 13 der Lizenz).
