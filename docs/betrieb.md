# Betrieb

Container-Image und seine Schwachstellen, Angaben des Betreibers (`instanz.json`), Sicherheits-Header und am Ende
[Fehlerbilder](#fehlerbilder) als Einstieg nach Symptom. Wie die ganze Anwendung per Compose startet, steht in
[`docs/betrieb.md`](https://github.com/bjoernb94/Haushaltsbuch-Backend/blob/main/docs/betrieb.md) im Backend.

## Container

```bash
npm run image
```

Das Image (`Containerfile`) baut die App und liefert sie mit nginx ohne Root-Rechte auf Port 8080
aus. nginx leitet `/api`, `/actuator/health/systemstatus`, `/actuator/health/wechselkurse` und `/actuator/info` an `BACKEND_URL` weiter
(Standard `http://backend:8080`), damit die Cookies beim selben Origin bleiben (ADR 0019). Dabei gibt es `Host` mit
Port weiter und reicht `X-Forwarded-Proto`, `-Host` und `-Port` eines Reverse Proxys davor (Caddy im Betriebspaket,
TLS endet dort) unverändert durch. Fehlt einer, setzt nginx ihn selbst: Protokoll und Host der Anfrage, den Port aus
dem Host oder 443 bzw. 80. Nicht den Port im Container (8080), denn das Backend baut daraus absolute URLs wie den
`Location`-Header. Den Headern glaubt nur das Backend, und nur aus dem internen Netz. Eine Anfrage darf bis
11&nbsp;MB groß sein (`client_max_body_size`, wie `max-request-size` im Backend): Kontoauszüge gehen einzeln, je
höchstens 10&nbsp;MB; `npm run image:pruefen` prüft das mit 10 und 12&nbsp;MB. Darüber antwortet nginx selbst mit 413,
ohne Problem-JSON. `npm run image` gibt
Commit und Build-Zeit als `--build-arg` (`COMMIT`, `BUILD_ZEIT`) mit; sie stehen später im
Impressum. Ohne diese Angaben fehlen sie dort, die Version aus der `package.json` steht immer.

Basis ist `nginx-unprivileged` auf Alpine. Der Build aktualisiert dessen Pakete (`apk upgrade`), denn Upstream
baut das Image nur ab und zu neu, und Fixes für Schwachstellen in Alpine kämen sonst erst Wochen später an. Das
kostet rund 15 MB, und ein späterer Build desselben Commits kann neuere Pakete enthalten. Jedes Image scannt
die CI vor dem Merge und vor dem Veröffentlichen mit Trivy (siehe
[Schwachstellen im Image](#schwachstellen-im-image)). Schon veröffentlichte Tags werden nicht nachträglich gescannt
oder neu gebaut; einen Fund behebt das nächste Release.

### Schwachstellen im Image

Bekannte Schwachstellen im Image findet Trivy (`.github/actions/image-scannen`, im Job `image` jedes PRs, auch der
Dependabot-PRs für nginx und node, und im Release vor dem Push). Es scannt das Laufzeit-Image als Archiv
(`podman save`) und scheitert bei `HIGH` oder `CRITICAL`, aber nur, wenn es einen Fix gibt (`--ignore-unfixed`); ein
Fund ohne Ausweg blockierte sonst jeden PR. Das Ergebnis steht als Tabelle im Job-Summary. `npm audit` prüft nur die
npm-Pakete, im Image landen davon aber nur die gebauten Dateien.

Ein Fund wird behoben, nicht weggeklickt: meist reicht ein neuer Build (`apk upgrade`, siehe oben) oder das nächste
Basis-Image von Dependabot ([Abhängigkeiten aktualisieren](entwicklung.md#abhängigkeiten-aktualisieren)). Betrifft
ein Fund das Image nachweislich nicht, kommt seine CVE-ID in `.trivyignore`, darüber ein Kommentar mit Begründung,
Issue und Datum und dahinter ein Ablaufdatum (`exp:JJJJ-MM-TT`), damit er wieder auffällt. Lokal läuft der Scan nicht
in `npm run pruefen`; bei Bedarf nach `npm run image`:

```bash
podman save --output /tmp/image.tar haushaltsbuch-frontend:latest
podman run --rm -v /tmp/image.tar:/image.tar:ro -v ./.trivyignore:/.trivyignore:ro docker.io/aquasec/trivy \
  image --input /image.tar --severity HIGH,CRITICAL --ignore-unfixed --ignorefile /.trivyignore
```

## Angaben des Betreibers

Impressum und Datenschutzerklärung brauchen die Angaben des Betreibers. Sie stehen nicht im Image,
sondern in einer Datei `instanz.json`, die beim Start eingehängt wird, z.&nbsp;B.
`-v ./instanz.json:/usr/share/nginx/html/instanz.json:ro`. Fehlt die Datei oder ist sie
unvollständig, zeigen beide Seiten einen Hinweis statt der Angaben:

```json
{
  "betreiber": {
    "name": "Erika Beispiel",
    "anschrift": ["Beispielstraße 1", "12345 Beispielstadt"],
    "email": "betrieb@example.org"
  },
  "logAufbewahrungTage": 14,
  "stand": "2026-11-08",
  "texte": {
    "de": {
      "rechtsgrundlage": "Art. 6 Abs. 1 lit. b DSGVO",
      "speicherort": "Beispiel-Rechenzentrum (Platzhalter)"
    },
    "en": {
      "rechtsgrundlage": "Art. 6(1)(b) GDPR",
      "speicherort": "Example data centre (placeholder)"
    }
  }
}
```

`texte` enthält je Sprache der Oberfläche, was die Datenschutzerklärung in dieser Sprache zeigt. Alle Sprachen sind
Pflicht: Fehlt ein Wert, gilt die Datei als unvollständig, auch in den übrigen Sprachen. Die anderen Angaben gelten
für alle Sprachen. Bis v0.3.0 standen `rechtsgrundlage` und `speicherort` ohne `texte` direkt in der Datei; wer von
dort aktualisiert, stellt sie vor dem Update um.

Das sind Platzhalter aus `beispiel/instanz.json`. Der Dev-Server (`npm start`) liefert sie als
`/instanz.json` aus, E2E-Tests und Image-Prüfung nutzen sie ebenfalls; im Produktions-Build und im
Image stehen sie nicht. Für eine echte Instanz eine eigene Datei mit den Angaben des Betreibers
einhängen, nie die Beispieldatei.

Lizenz und Quellcode stehen immer im Impressum, auch ohne `instanz.json`. Die Lizenz ist fest, die
Links zum Quellcode zeigen auf die Repos von Frontend und Backend, mit bekanntem Commit genau auf
diesen Stand. Wer eine geänderte Version betreibt, muss den Nutzern ihren Quellcode anbieten
(Abschnitt 13 der AGPL) und ersetzt die Links mit `quellcode` (je optional, nur http(s); gilt auch,
wenn die Betreiberangaben fehlen):

```json
{
  "quellcode": {
    "frontend": "https://example.org/fork/haushaltsbuch-frontend",
    "backend": "https://example.org/fork/haushaltsbuch-backend"
  }
}
```

## Sicherheits-Header

Die Sicherheits-Header stehen in `docker/nginx/sicherheits-header.conf`, darunter eine strenge
Content Security Policy. `style-src` erlaubt `'unsafe-inline'`, weil Angular Komponenten-Styles zur
Laufzeit anlegt. Damit `script-src 'self'` ohne Hashes reicht, ist `inlineCritical` im
Production-Build aus, denn es schreibt ein Inline-Skript in `index.html`.
`Cross-Origin-Opener-Policy: same-origin` trennt die App von fremden Fenstern (kein `window.opener` in
beide Richtungen), `Cross-Origin-Resource-Policy: same-origin` verhindert, dass fremde Seiten ihre Dateien
einbinden. `Cross-Origin-Embedder-Policy` fehlt bewusst: Die App braucht keine Cross-Origin-Isolation.
Antworten des Backends (`/api`, Systemstatus, Version) bringen ihre eigenen Header mit. HSTS gehört zur
TLS-Terminierung und folgt mit v1.0. Die Header greifen nur im Image, nicht bei `npm start`.

Deshalb prüft `npm run image:pruefen` (`e2e-image/`) das laufende Image: Die App läuft ohne
CSP-Verstoß, die Header sind gesetzt, tiefe Links liefern `index.html`, die eingehängte
`instanz.json` kommt an, und nur `/api`, der Systemstatus sowie Version und Umgebung gehen ans
Backend. Das Backend ist dabei eine Attrappe im selben Pod. Vorher muss
`npm run image` gelaufen sein.

## Fehlerbilder

Einstieg nach Symptom, für Betrieb und Entwicklung, wie im Backend
([Fehlerbilder](https://github.com/bjoernb94/Haushaltsbuch-Backend/blob/main/docs/betrieb.md#fehlerbilder), dort
auch alles zu Keycloak, Datenbank und Compose). Meldungen sind wörtlich zitiert („…“ steht für eingesetzte Werte),
damit man nach ihnen suchen kann. Hat ein Fehlerbild einen eigenen Abschnitt, stehen Lösung und Hintergrund dort;
sonst steht die Lösung in der Tabelle. Wer ein neues Fehlerbild dokumentiert, ergänzt hier eine Zeile.

**Lokale Umgebung**

| Symptom                                                                                                                                                      | Ursache                                                                                                                     | Lösung                                                                                                                                                                |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dev-Server oder E2E-Tests zeigen nach dem Verschieben oder Umbenennen von Dateien einen alten Stand oder Fehler beim Import                                  | Der laufende Dev-Server liefert noch das alte Bundle; Playwright nutzt einen auf :4200 laufenden mit                        | Dev-Server neu starten oder E2E mit `E2E_PORT=<Port>` gegen einen frischen ([E2E-Tests](tests.md#e2e-tests)); `npm run pruefen` tut das immer                         |
| Login und Registrierung gesperrt, dazu „Anmeldeserver nicht erreichbar“                                                                                      | Keycloak läuft nicht                                                                                                        | Backend mit Keycloak starten ([Lokal mit Keycloak](https://github.com/bjoernb94/Haushaltsbuch-Backend#lokal-mit-keycloak) im Backend)                                 |
| „Backend nicht erreichbar“, „Datenbank nicht erreichbar“ und „Anmeldeserver nicht erreichbar“ zugleich                                                       | Backend läuft nicht auf `localhost:8080`, oder es antwortet nicht in der Zeit ([Systemstatus](architektur.md#systemstatus)) | Backend starten ([Starten](../README.md#starten))                                                                                                                     |
| Ein neuer Pfad außerhalb von `/api` liefert lokal `index.html` oder 404, eine Antwort lässt sich nicht lesen („Es ist ein unerwarteter Fehler aufgetreten.“) | Dev-Server und nginx leiten nur bestimmte Pfade ans Backend weiter                                                          | Pfad in `proxy.conf.json` und in `docker/nginx/default.conf.template` eintragen, mit `npm run image:pruefen` prüfen ([Container](#container))                         |
| Aktionen scheitern mit 403 `CSRF_TOKEN_UNGUELTIG` („Es ist ein unerwarteter Fehler aufgetreten.“)                                                            | Aufruf mit absoluter URL (Angular setzt `X-XSRF-TOKEN` nur bei relativen) oder Cookies während der Sitzung gelöscht         | Nur relative Pfade unter `/api` ([API-Anbindung](architektur.md#api-anbindung)); sonst neu laden und anmelden ([Allgemeine Fehler](oberflaeche.md#allgemeine-fehler)) |
| Unerwartet zum Login mit „Deine Sitzung ist abgelaufen. …“                                                                                                   | Das Backend kennt die Session nicht mehr (abgelaufen, Neustart oder Update des Backends), jede Anfrage endet mit 401        | Neu anmelden ([Ablauf der Sitzung](architektur.md#ablauf-der-sitzung))                                                                                                |

**Tests und CI**

| Symptom                                                                     | Ursache                                                                  | Lösung                                                                                                                                          |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit-Test wartet bis zum Timeout in `whenStable()`                          | Eine Resource lädt und bekommt im Test keine Antwort                     | `detectChanges()` statt `whenStable()` ([Unit-Tests](tests.md#unit-tests))                                                                      |
| E2E: „Executable doesn't exist at …“                                        | Browser von Playwright nicht installiert oder nach einem Update veraltet | `npx playwright install chromium firefox` ([E2E-Tests](tests.md#e2e-tests))                                                                     |
| `npm run e2e:webkit` scheitert an nativen Paketen oder alten Abhängigkeiten | Die Podman-Volumes für `node_modules` und Cache passen nicht mehr        | Volumes löschen ([WebKit](tests.md#webkit))                                                                                                     |
| `npm run e2e:typen` rot nach einer API-Änderung                             | Mock und Specs nutzen das alte Format                                    | Mock und Specs anpassen ([E2E-Tests](tests.md#e2e-tests)), vorher `npm run api:typen` ([API-Typen erzeugen](architektur.md#api-typen-erzeugen)) |
| Barrierefreiheit rot (axe), z.&nbsp;B. `color-contrast`                     | Verstoß gegen WCAG 2.2 AA in einem Szenario                              | Beheben, Kontrast zuerst im Design System ([Barrierefreiheit](tests.md#barrierefreiheit))                                                       |
| Lint: „Links ohne Ziel (…)“                                                 | Datei oder Überschrift umbenannt, Link nicht nachgezogen                 | Link anpassen ([Was `npm run lint` prüft](entwicklung.md#was-npm-run-lint-prüft))                                                               |
| Lint: „Import-Zyklen unter src/app: …“                                      | Zwei Dateien importieren sich gegenseitig, auch über Umwege              | Reine Funktionen in eine eigene Datei, `import type` ([Was `npm run lint` prüft](entwicklung.md#was-npm-run-lint-prüft))                        |
| „Der Build meldet Warnungen (siehe oben); sie zählen als Fehler.“           | Meist ein Budget in `angular.json` überschritten                         | Bundle verkleinern, z.&nbsp;B. lazy laden ([CI und Actions](entwicklung.md#ci-und-actions))                                                     |
| Job `image` rot im Schritt Trivy                                            | Schwachstelle `HIGH` oder `CRITICAL` mit Fix im Image                    | [Schwachstellen im Image](#schwachstellen-im-image)                                                                                             |
| CI rot, Ursache unklar                                                      |                                                                          | `npm run ci:fehler` ([Skripte für den Ablauf](entwicklung.md#skripte-für-den-ablauf))                                                           |
