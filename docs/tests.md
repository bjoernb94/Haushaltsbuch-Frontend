# Tests und CI

Unit- und E2E-Tests, Barrierefreiheit, Prüfung des Images, die CI und das Erzeugen der API-Typen. Die Befehle stehen
im [README](../README.md#build-und-tests), alle Prüfungen der CI auf einmal startet `npm run pruefen`
([Skripte](entwicklung.md#skripte-für-den-ablauf)).

## Unit-Tests

Vitest über den Test-Builder von Angular: `npm test` im Watch-Modus, `npm run test:ci` einmalig mit Abdeckung
(`coverage/`) und JUnit (`junit/`). Specs mocken `AuthService`, `HaushaltZustand` und `SystemstatusService` per
`useValue`, HTTP über `provideHttpClientTesting`. Einen eigenen Unit-Test bekommt nur, was eigene Logik hat (etwa
Tastaturbedienung, Dialoge, Guards); reine Darstellung ist über die Eltern abgedeckt.

Eine Resource, die lädt, zählt als offene Aufgabe (`PendingTasks`): `fixture.whenStable()` wartet, bis die Antwort
da ist. Bleibt sie im Test aus (`NEVER`, offener `Subject`, unbeantwortete Anfrage am `HttpTestingController`), die
Seite mit `fixture.detectChanges()` statt `whenStable()` zeichnen (die Specs haben dafür einen Schalter `warten`, auf
`false` gesetzt, bzw. `anstossen()`). `reload()` und neue `params` laden erst im nächsten Durchlauf: Nach dem Klick
auf „Erneut versuchen“ erst `detectChanges()`, dann die Anfrage mit `expectOne()` erwarten.

Was in Frames (`requestAnimationFrame`) oder nach Zeit geschieht, läuft mit `vi.useFakeTimers()` (bildet auch
`requestAnimationFrame` nach) und wird mit `vi.advanceTimersByTimeAsync()` weitergeschaltet; das Rendern danach
(zoneless über `setTimeout` bzw. `requestAnimationFrame`) läuft dann gleich mit. Nicht mit `vi.waitFor` real auf
Frames warten: Auf einem ausgelasteten Kern reicht dessen Timeout von 1 s nicht (#209).

### Abdeckung

`npm run test:ci` scheitert, wenn die Abdeckung insgesamt unter die Mindestwerte fällt (`coverageThresholds` in der
Konfiguration `ci` des Test-Builders in `angular.json`, für Anweisungen, Zweige, Funktionen und Zeilen; nicht je
Datei). Sie liegen je 1 Prozentpunkt unter dem gemessenen Stand, abgerundet (#109). Steigt die Abdeckung deutlich,
die Werte nach derselben Regel nachziehen; gesenkt werden sie nur mit Begründung im PR. Keine Datei soll mehr als 2
ungetestete Zweige haben: eine Lücke bekommt einen Test, oder der unnötige Zweig fällt weg. Ein Zweig, der nur den Typ
eingrenzt oder vor einem Zustand schützt, den die Oberfläche nicht erreicht (z.&nbsp;B. `close` eines Dialogs nach
dem Zerstören), darf ungetestet bleiben.

## E2E-Tests

Die E2E-Tests (Playwright) simulieren das Backend im Browser (`e2e/backend-mock.ts`, `backendSimulieren()`) und
brauchen weder Backend noch Keycloak. Neue Endpunkte kommen dorthin, je Fachbereich in eine eigene Datei wie
`e2e/vertraege-mock.ts`. Playwright startet den Dev-Server selbst oder nutzt einen bereits laufenden auf Port 4200;
liefert der nach verschobenen Dateien ein veraltetes Bundle, ihn neu starten oder mit `E2E_PORT=<Port>` einen
frischen nutzen. Die Browser installiert einmalig `npx playwright install chromium firefox`.

Jede simulierte Antwort nennt ihren Typ, im Mock wie in den Specs und `e2e-screenshots/szenarien.ts` (#253):
`antwort<HaushaltAntwort>(route, …)` aus `e2e/antwort.ts` (ohne Typ ist `json` `never`), Fehler über
`problem(route, status, code, detail?, felder?)` bzw. `problemAntwort()`, `code` vom Typ `Fehlercode` (alle Codes der
OpenAPI, abgeleitet in `core/api/api.ts`). Typen aus `core/api/api.ts`, fehlt ein Alias, kommt er dorthin;
`/actuator/**` und `instanz.json` stehen nicht in der OpenAPI und nutzen die Typen der SPA (`SystemstatusAntwort`,
`WechselkurseAntwort`, `InfoAntwort`, `Instanzangaben`). Liest der Mock Felder einer Anfrage, bekommt
`postDataJSON()` den Anfrage-Typ. So scheitert `npm run e2e:typen`, wenn sich die API ändert, statt dass die Tests mit
dem alten Format grün bleiben. `route.fulfill()` direkt nur ohne JSON (Status ohne Inhalt, 502 von nginx).
`e2e-image/backend-attrappe.mjs` bleibt untypisiert: Sie prüft nur Routing und Header des Images.

Im Mock trägt jede Antwort unter `/api` die Header der Sitzung
(`backendSimulieren(page, { sitzung: { rest, maxRest } })`); die Tests steuern die Zeit mit `page.clock`, die für den
ganzen Browser-Kontext gilt.

Die Tests laufen am Desktop in Chromium, Firefox und WebKit (Safari), auf dem Handy in Mobile Chrome (Pixel 7) und
Mobile Safari (iPhone 15). Auf dem Handy nur die Tests mit Tag `@mobil` (`test('…', { tag: '@mobil' }, …)`), denn
die übrigen gehen von der Desktop-Ansicht aus. Ein neuer Test, der eine Breite bis 900 px prüft, bekommt den Tag;
erst Desktop, dann Handy in einem Test bleibt ohne. Abweichungen einzelner Browser nur per `test.skip` mit Grund.
Mobile WebKit kennt kein `mouse.wheel`, dort per `window.scrollBy` scrollen. `getByLabel('Passwort')` trifft auch die
Liste „Anforderungen an das Passwort“; deshalb mit `{ exact: true }`.

### WebKit

WebKit unterstützt Playwright nur unter Ubuntu und Debian. `npm run e2e:webkit` startet die Tests deshalb per Podman
im offiziellen Playwright-Image in der Version aus `package-lock.json`, mit dem Netz des Hosts, nutzt also einen
laufenden Dev-Server. Argumente gehen an Playwright, z.&nbsp;B. `--project=webkit`. Ohne `CI` oder `E2E_WEBKIT`
fehlen die WebKit-Projekte, damit `npm run e2e` auch ohne installiertes WebKit läuft. `node_modules` und
`.angular/cache` liegen dabei in eigenen Podman-Volumes (`haushaltsbuch-webkit-node-modules`,
`haushaltsbuch-webkit-angular-cache`), denn das `node_modules` des Hosts hat die nativen Pakete seines Systems; unter
macOS fehlen dem Container sonst die für Linux. Der erste Lauf und jeder nach einer Änderung an `package-lock.json`
führt im Container `npm ci` aus und dauert länger. Unter macOS ist das Netz des Hosts das der Podman-VM, der
Dev-Server startet dort also immer im Container. Bei Problemen hilft `podman volume rm` der beiden Volumes.

### Barrierefreiheit

`e2e/barrierefreiheit.spec.ts` prüft jeden Zustand aus `e2e-screenshots/szenarien.ts` mit axe
(`@axe-core/playwright`) gegen WCAG 2.2 AA, am Desktop (1280 px) und bei 390 px (#114). Ein neues Szenario bekommt
die Prüfung also ohne weiteren Code; ein Zustand, den kein Szenario zeigt (Fehler, Dialog, Tab), wird als Szenario
ergänzt. Einzelne Tests können `barrierefrei(page)` aus `e2e/barrierefreiheit.ts` auch selbst aufrufen. Die Prüfung
trägt den Tag `@a11y` und läuft nur im Projekt `chromium`, da axe in allen Browsern dasselbe meldet.

Ein Verstoß wird behoben, nicht ausgenommen. Fehlt Kontrast, ändert sich zuerst die Farbe im Design System, dann
`styles.scss` und die betroffenen Artboards (ADR 0020). Eine Ausnahme gilt nur für einen Selektor, nie für eine ganze
Regel, und steht mit Begründung in `barrierefrei(page, ausnahmen)` bzw. in `IMMER` in `e2e/barrierefreiheit.ts`.
Heute ist das nur der Beispielinhalt der Platzhalter-Kacheln (`.demnaechst .inhalt`): erfundene Zahlen,
`aria-hidden` und als „Beispiel“ markiert, also reine Dekoration (WCAG 1.4.3).

## Container-Image

CSP und Regeln von nginx (ADR 0019) gelten nur im Image. `npm run image:pruefen` (`e2e-image/`) startet das mit
`npm run image` gebaute Image und prüft es; was dort geprüft wird, steht unter
[Sicherheits-Header](betrieb.md#sicherheits-header). Wer `docker/nginx` ändert oder etwas, das die CSP blockieren
könnte, prüft dort. Lokal nutzt die Prüfung die installierten Browser, in der CI das Playwright-Image
(`PLAYWRIGHT_IMAGE`).

## CI

Die CI (`.github/workflows/build.yml`) führt Lint, Formatprüfung, Production-Build, `npm audit` für die
Laufzeit-Abhängigkeiten, Unit- und E2E-Tests aus und baut, prüft und scannt das Image.

- **Build:** als `npm run build:pruefen` (`scripts/build-pruefen.sh`); er scheitert auch bei Warnungen, z.&nbsp;B.
  einem Budget über der Warngrenze in `angular.json`. `ng build` selbst scheitert nur über `maximumError`.
- **E2E:** fünf Jobs, Chromium mit Mobile Chrome, Firefox in zwei Teilen und WebKit mit Mobile Safari in zwei Teilen.
  Sie laufen im offiziellen Playwright-Image, in dem Browser und Systempakete schon installiert sind; seine Version
  liest die CI aus `package-lock.json`, sie folgt also jedem Update von Playwright. Das Image lädt nur der Job
  `playwright` von `mcr.microsoft.com` (die Registry hängt manchmal minutenlang, deshalb mit Zeitlimit und bis zu
  drei Versuchen) und legt es in den Actions-Cache, einmal pro Playwright-Version; alle anderen Jobs holen es von dort
  (`.github/actions/playwright-image`). Die E2E-Jobs starten es deshalb per `docker run` statt als `container:` des
  Jobs, denn der startet vor dem ersten Schritt.
- **Image:** Der Job baut das Container-Image, startet und prüft es. Er läuft wegen Podman direkt auf dem Runner, die
  Prüfung startet Playwright aber im selben Image (`PLAYWRIGHT_IMAGE` für `npm run image:pruefen`). Der
  Release-Workflow prüft sein eigenes Image genauso, installiert also auch keine Systempakete per apt.
- **Ergebnisse:** im PR als eigene Checks („Ergebnisse Unit-Tests“, „Ergebnisse E2E …“ je Teil, „Ergebnisse
  Container-Image“) und im Summary des jeweiligen Jobs, auch bei grünem Build. Die Abdeckung der Unit-Tests steht im
  Check und im Job-Summary; den HTML-Bericht lädt die CI immer als Artefakt `abdeckung` hoch. Alle Tests schreiben
  JUnit nach `junit/`. Die Playwright-Berichte lädt die CI nur bei Fehlern hoch.

Warum ein Lauf gescheitert ist, zeigt `npm run ci:fehler` ([Skripte](entwicklung.md#skripte-für-den-ablauf)).

### Pflicht-Check „CI ok“

Pflicht für den Merge nach `main` ist nur der Check „CI ok“ (Ruleset „Main Protection“). Der Job wartet auf alle
anderen, läuft auch, wenn einer scheitert, und scheitert, sobald einer nicht erfolgreich war; übersprungen sein darf
nur das Image, wenn der Release-Workflow `build.yml` mit `ohne_image` aufruft. So muss das Ruleset nicht nachziehen,
wenn Jobs dazukommen oder die E2E-Tests anders aufgeteilt werden; ein neuer Job gehört aber in `needs` von „CI ok“.

### Schwachstellen im Image

Bekannte Schwachstellen im Image findet Trivy (`.github/actions/image-scannen`, im Job `image` jedes PRs, auch der
Dependabot-PRs für nginx und node, und im Release vor dem Push). Es scannt das Laufzeit-Image als Archiv
(`podman save`) und scheitert bei `HIGH` oder `CRITICAL`, aber nur, wenn es einen Fix gibt (`--ignore-unfixed`); ein
Fund ohne Ausweg blockierte sonst jeden PR. Das Ergebnis steht als Tabelle im Job-Summary. `npm audit` prüft nur die
npm-Pakete, im Image landen davon aber nur die gebauten Dateien.

Ein Fund wird behoben, nicht weggeklickt: meist reicht ein neuer Build (das `Containerfile` führt `apk upgrade` aus,
siehe [Betrieb](betrieb.md#container)) oder das nächste Basis-Image von Dependabot (Docker wöchentlich, montags).
Betrifft ein Fund das Image nachweislich nicht, kommt seine CVE-ID in `.trivyignore`, darüber ein Kommentar mit
Begründung, Issue und Datum und dahinter ein Ablaufdatum (`exp:JJJJ-MM-TT`), damit er wieder auffällt. Lokal läuft
der Scan nicht in `npm run pruefen`; bei Bedarf nach `npm run image`:

```bash
podman save --output /tmp/image.tar haushaltsbuch-frontend:latest
podman run --rm -v /tmp/image.tar:/image.tar:ro -v ./.trivyignore:/.trivyignore:ro docker.io/aquasec/trivy \
  image --input /image.tar --severity HIGH,CRITICAL --ignore-unfixed --ignorefile /.trivyignore
```

### Actions per Commit-SHA

Alle Actions in den Workflows sind per Commit-SHA eingebunden, mit der Version als Kommentar
(`actions/checkout@<sha> # v7.0.1`). Ein Tag wie `@v7` kann der Betreiber einer Action jederzeit auf anderen Code
umbiegen, ein Commit nicht; Dependabot hebt SHA und Kommentar zusammen an. `npm run lint` prüft das
(`scripts/actions-pruefen.mjs`); den SHA zu einem Tag liefert `gh api repos/<owner>/<repo>/commits/<tag> --jq .sha`.

## API-Typen und Prüfregeln

Die Typen der API stehen in `src/app/core/api/api.generated.ts`, die Feldregeln in
`src/app/core/api/pruefregeln.generated.ts`; beide nie von Hand ändern. `npm run api:typen` erzeugt sie aus
`../Haushaltsbuch-Backend/docs/openapi.json`, das Backend muss also daneben ausgecheckt sein. Nach einer
API-Änderung im Backend das Skript ausführen und das Ergebnis mit einchecken. Die CI prüft nur, dass der
eingecheckte Stand kompiliert, nicht, ob er zur Beschreibung im Backend passt. Sprechende Namen für die Typen stehen
in `core/api/api.ts`.

Die Prüfregeln erzeugt `scripts/pruefregeln-erzeugen.mjs` aus `x-regeln` (ADR 0025). Die Standardangaben von JSON
Schema (`minLength`, `maximum` …) liest der Generator nicht, maßgeblich ist `x-regeln`. Steht ein Feld in `required`
ohne `NotNull` oder `NotEmpty`, bricht er ab. Wie die SPA die Regeln anwendet:
[Prüfregeln](architektur.md#prüfregeln).
