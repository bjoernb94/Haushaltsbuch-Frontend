# Betrieb

Container-Image, Angaben des Betreibers (`instanz.json`) und Sicherheits-Header. Wie die ganze
Anwendung per Compose startet, steht in
[`docs/betrieb.md`](https://github.com/bjoernb94/Haushaltsbuch-Backend/blob/main/docs/betrieb.md) im Backend.

## Container

```bash
npm run image
```

Das Image (`Containerfile`) baut die App und liefert sie mit nginx ohne Root-Rechte auf Port 8080
aus. nginx leitet `/api`, `/actuator/health/systemstatus`, `/actuator/health/wechselkurse` und `/actuator/info` an `BACKEND_URL` weiter
(Standard `http://backend:8080`), damit die Cookies beim selben Origin bleiben (ADR 0019). `npm run image` gibt
Commit und Build-Zeit als `--build-arg` (`COMMIT`, `BUILD_ZEIT`) mit; sie stehen später im
Impressum. Ohne diese Angaben fehlen sie dort, die Version aus der `package.json` steht immer.

Basis ist `nginx-unprivileged` auf Alpine. Der Build aktualisiert dessen Pakete (`apk upgrade`), denn Upstream
baut das Image nur ab und zu neu, und Fixes für Schwachstellen in Alpine kämen sonst erst Wochen später an. Das
kostet rund 15 MB, und ein späterer Build desselben Commits kann neuere Pakete enthalten. Jedes Image scannt
die CI vor dem Merge und vor dem Veröffentlichen mit Trivy (siehe
[Schwachstellen im Image](tests.md#schwachstellen-im-image)). Schon veröffentlichte Tags werden nicht nachträglich gescannt
oder neu gebaut; einen Fund behebt das nächste Release.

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
  "rechtsgrundlage": "Art. 6 Abs. 1 lit. b DSGVO",
  "speicherort": "Beispiel-Rechenzentrum (Platzhalter)",
  "logAufbewahrungTage": 14,
  "stand": "2026-11-08"
}
```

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
