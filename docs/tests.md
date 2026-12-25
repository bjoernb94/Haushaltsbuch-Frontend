# Tests

Unit- und E2E-Tests, Barrierefreiheit, Abdeckung und Prüfung des Images. Die Befehle stehen im
[README](../README.md#build-und-tests), alle Prüfungen der CI auf einmal startet `npm run pruefen`
([Skripte](entwicklung.md#skripte-für-den-ablauf)); wie die CI sie ausführt, steht unter
[CI und Actions](entwicklung.md#ci-und-actions).

## Unit-Tests

Vitest über den Test-Builder von Angular: `npm test` im Watch-Modus, `npm run test:ci` einmalig mit Abdeckung
(`coverage/`) und JUnit (`junit/`). Specs mocken `AuthService`, `HaushaltZustand` und `SystemstatusService` per
`useValue`, HTTP über `provideHttpClientTesting`. Einen eigenen Unit-Test bekommt nur, was eigene Logik hat (etwa
Tastaturbedienung, Dialoge, Guards); reine Darstellung ist über die Eltern abgedeckt.

Jeder Unit-Test bekommt die Provider aus `src/testumgebung.ts` (`providersFile` in `angular.json`): die Übersetzung
mit Deutsch als Sprache, damit Templates mit `TextPipe` ohne eigenen Provider laufen. Ein Test, der die Sprache
wechselt, setzt sie danach zurück und leert den `localStorage`.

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
brauchen weder Backend noch Keycloak. Neue Endpunkte kommen dorthin, je Fachmodul in eine eigene Datei wie
`e2e/vertraege-mock.ts`. Playwright startet den Dev-Server selbst oder nutzt einen bereits laufenden auf Port 4200
(veraltetes Bundle: [Fehlerbilder](betrieb.md#fehlerbilder)); `E2E_PORT=<Port>` startet einen frischen auf einem
anderen Port. Die Browser installiert einmalig `npx playwright install chromium firefox`.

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
die übrigen gehen von der Desktop-Ansicht aus. Ein neuer Test, der die schmale Ansicht prüft
([Layout und Navigation](oberflaeche.md#layout-und-navigation)), bekommt den Tag;
erst Desktop, dann Handy in einem Test bleibt ohne. Abweichungen einzelner Browser nur per `test.skip` mit Grund.
Mobile WebKit kennt kein `mouse.wheel`, dort per `window.scrollBy` scrollen. `getByLabel('Passwort')` trifft auch die
Liste „Anforderungen an das Passwort“; deshalb mit `{ exact: true }`.
Ob ein Feld mit `kuerzen.zeilen()` gekürzt ist, prüft `hoehen()` aus `e2e/kuerzung.ts`, nicht `scrollHeight`: WebKit
ab 27.2 verwirft mit dem standardisierten `line-clamp` den abgeschnittenen Text, `scrollHeight` ist dann gleich
`clientHeight`.

### WebKit

WebKit unterstützt Playwright nur unter Ubuntu und Debian. `npm run e2e:webkit` startet die Tests deshalb per Podman
im offiziellen Playwright-Image in der Version aus `package-lock.json`, mit dem Netz des Hosts, nutzt also einen
laufenden Dev-Server. Argumente gehen an Playwright, z.&nbsp;B. `--project=webkit`. Ohne `CI` oder `E2E_WEBKIT`
fehlen die WebKit-Projekte, damit `npm run e2e` auch ohne installiertes WebKit läuft. `node_modules` und
`.angular/cache` liegen dabei in eigenen Podman-Volumes (`haushaltsbuch-webkit-node-modules`,
`haushaltsbuch-webkit-angular-cache`), denn das `node_modules` des Hosts hat die nativen Pakete seines Systems; unter
macOS fehlen dem Container sonst die für Linux. Der erste Lauf und jeder nach einer Änderung an `package-lock.json`
führt im Container `npm ci` aus und dauert länger. Unter macOS ist das Netz des Hosts das der Podman-VM, der
Dev-Server startet dort also immer im Container. Passen die Volumes nicht mehr (etwa nach einem Wechsel der
Node.js-Version), sie mit `podman volume rm` löschen; der nächste Lauf legt sie neu an.

### Barrierefreiheit

`e2e/barrierefreiheit.spec.ts` prüft jeden Zustand aus `e2e-screenshots/szenarien.ts` mit axe
(`@axe-core/playwright`) gegen WCAG 2.2 AA, am Desktop (1280 px) und bei 390 px (#114). Ein neues Szenario bekommt
die Prüfung also ohne weiteren Code; ein Zustand, den kein Szenario zeigt (Fehler, Dialog, Tab), wird als Szenario
ergänzt. Einzelne Tests können `barrierefrei(page)` aus `e2e/barrierefreiheit.ts` auch selbst aufrufen. Die Prüfung
trägt den Tag `@a11y` und läuft nur im Projekt `chromium`, da axe in allen Browsern dasselbe meldet.

Ein Verstoß wird behoben, nicht ausgenommen. Fehlt Kontrast, ändert sich zuerst die Farbe im Design System, dann
`styles.scss` und die betroffenen Artboards (ADR 0020). Eine Ausnahme gilt nur für einen Selektor, nie für eine ganze
Regel, und steht mit Begründung in `barrierefrei(page, ausnahmen)`, im Feld `ausnahmen` eines Szenarios bzw. in
`IMMER` in `e2e/barrierefreiheit.ts`. Überall gilt nur der Beispielinhalt der Platzhalter-Kacheln
(`.demnaechst .inhalt`): erfundene Zahlen, `aria-hidden` und als „Beispiel“ markiert, also reine Dekoration
(WCAG 1.4.3). Im Szenario `konto-ruecklagen` scrollt die offene Info ans Seitenende, ein Stift steht dann halb unter
der klebenden Kopfzeile; axe misst nur den sichtbaren Rest, der Stift selbst ist 44&nbsp;×&nbsp;44&nbsp;px.

## Prüfung des Images

CSP und Regeln von nginx (ADR 0019) gelten nur im Image. `npm run image:pruefen` (`e2e-image/`) startet das mit
`npm run image` gebaute Image und prüft es; was dort geprüft wird, steht unter
[Sicherheits-Header](betrieb.md#sicherheits-header). Wer `docker/nginx` ändert oder etwas, das die CSP blockieren
könnte, prüft dort. Lokal nutzt die Prüfung die installierten Browser, in der CI das Playwright-Image
(`PLAYWRIGHT_IMAGE`).
