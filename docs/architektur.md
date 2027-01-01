# Architektur

Aufbau der SPA: Schichten, Zustand, Anbindung der API, wie Seiten laden, Anmeldung und Sitzung, Komponenten,
Übersetzung und der Start der Anwendung. Das Verhalten der Oberfläche steht in [`oberflaeche.md`](oberflaeche.md),
die Regeln für Code in [`entwicklung.md`](entwicklung.md#konventionen), Tests in [`tests.md`](tests.md). Die Gründe
stehen in den [Entscheidungen](#entscheidungen) im Backend.

## Überblick

Die SPA spricht nur mit dem
[Haushaltsbuch-Backend](https://github.com/bjoernb94/Haushaltsbuch-Backend); Endpunkte, Fehlercodes und
Datenformate stehen in dessen [`docs/api.md`](https://github.com/bjoernb94/Haushaltsbuch-Backend/blob/main/docs/api.md),
das Gesamtbild in [`docs/architektur.md`](https://github.com/bjoernb94/Haushaltsbuch-Backend/blob/main/docs/architektur.md).
Das Backend übernimmt die Anmeldung und rechnet alles Fachliche, die SPA formatiert nur (ADR 0010). Ausgeliefert
wird sie mit nginx auf demselben Origin wie die API ([Betrieb](betrieb.md#container)).

Angular mit Standalone-Komponenten, Signals, `OnPush` und zoneless (ADR 0017), `strict` und `strictTemplates`;
keine UI-Bibliothek (ADR 0016). Das Design im Canvas „Haushaltsbuch“ ist maßgeblich (ADR 0020, siehe
[Design zuerst](entwicklung.md#design-zuerst)).

```mermaid
flowchart TD
  routes["app.routes.ts"]
  subgraph lazy["lazy geladen"]
    anmeldung["features/anmeldung, features/rechtliches"]
    shell["shell/"]
    start["features/start"]
    modul["features/&lt;modul&gt;"]
  end
  shared["shared/"]
  core["core/"]
  backend[("Backend: /api, /actuator")]

  routes -.-> anmeldung
  routes -.-> shell
  shell -.-> start
  shell -.-> modul
  start -. "import() in kacheln.ts" .-> modul
  anmeldung --> shared
  shell --> shared
  start --> shared
  modul --> shared
  anmeldung --> core
  shell --> core
  start --> core
  modul --> core
  shared -.-> core
  core -- HttpClient --> backend
```

Gestrichelt sind Grenzen, an denen per `loadComponent`, `loadChildren` oder `import()` ein eigener Chunk lädt;
durchgezogen die erlaubten statischen Importe. Importe laufen nur nach unten: `core/` kennt weder `shared/` noch
Features, `shared/` kennt keine Features, und kein Fachmodul importiert ein anderes (das prüft `npm run lint`,
[Was `npm run lint` prüft](entwicklung.md#was-npm-run-lint-prüft)). Die Einstellungen sind wie ein Fachmodul ein
eigener Chunk unter der Shell.

### Abhängigkeiten der Ordner

Das Diagramm oben ist von Hand gezeichnet. Das folgende erzeugt `npm run doku:diagramm` aus den Importen unter
`src/app` (`scripts/diagramm-erzeugen.mjs`, Specs und `*-testdaten.ts` ausgenommen), `npm run lint` scheitert, wenn
es nicht mehr stimmt. Durchgezogen: mindestens ein statischer Import, gestrichelt: nur `import()`.

<!-- abhaengigkeiten:anfang (erzeugt von npm run doku:diagramm, nicht von Hand ändern) -->

```mermaid
flowchart TD
  app["app.*.ts"]
  shell["shell/"]
  features_anmeldung["features/anmeldung/"]
  features_einstellungen["features/einstellungen/"]
  features_finanzen["features/finanzen/"]
  features_rechtliches["features/rechtliches/"]
  features_start["features/start/"]
  features_vertraege["features/vertraege/"]
  shared["shared/"]
  core["core/"]
  app -.-> shell
  app -.-> features_anmeldung
  app -.-> features_einstellungen
  app -.-> features_finanzen
  app -.-> features_rechtliches
  app -.-> features_start
  app -.-> features_vertraege
  app --> shared
  app --> core
  shell --> shared
  shell --> core
  features_anmeldung --> shared
  features_anmeldung --> core
  features_einstellungen --> shared
  features_einstellungen --> core
  features_finanzen --> shared
  features_finanzen --> core
  features_rechtliches --> shared
  features_rechtliches --> core
  features_start -.-> features_finanzen
  features_start -.-> features_vertraege
  features_start --> shared
  features_start --> core
  features_vertraege --> shared
  features_vertraege --> core
  shared --> core
```

<!-- abhaengigkeiten:ende -->

## Schichten

```
src/app/
  core/        Dienste ohne eigene Oberfläche
    api/         erzeugte API-Typen und Prüfregeln (*.generated.ts), sprechende Namen in api.ts
    auth/        angemeldeter Nutzer, An- und Abmelden, Registrierung, Guards, authInterceptor
    benachrichtigungen/  Toasts und Meldungscenter (Zustand)
    fehler/      Grund und Text allgemeiner Fehler, Texte der Feldfehler
    haushalt/    HaushaltService (HTTP) und HaushaltZustand (gebuchte Komponenten)
    instanz/     Angaben des Betreibers aus instanz.json
    kategorien/  KategorieService (Katalog für Buchungen und Verträge), Namen, Farben, Sortierung
    komponenten/ Komponenten mit Titel, Icon und verfuegbar
    dezimal/     Dezimalwerte der API als String: vergleichen, Stellen zählen (big.js nur hier)
    pruefung/    Feldregeln aus der OpenAPI anwenden (anfragePruefen)
    sitzung/     Restzeit, Verlängern, Ablauf, Abstimmung der Tabs
    systemstatus/  Erreichbarkeit der Dienste, Wechselkurse der EZB
    ungespeichert/ ungespeicherte Eingaben, Guard und Rückfrage
    version/     Version und Umgebung von Frontend und Backend
    waehrung/    Namen und Nachkommastellen der Währungen
  features/    Seiten, lazy geladen, je Backend-Modul ein Ordner
    anmeldung/   login/, registrierung/ (Schritt 1), haushalt-einrichten/ (Schritt 2), anmelde-rahmen/
    einstellungen/ Einstellungen mit den Unterseiten profil/, sprache/, waehrung/, komponenten/ und kategorien/
    rechtliches/ Impressum und Datenschutz, mit und ohne Session erreichbar
    finanzen/    Finanzübersicht: oben Service, Routen und Pfade, darunter uebersicht/, konto-neu/,
                 konto-bearbeiten/ und konto-formular/ (für beide)
    start/       Startseite: kacheln.ts und die Platzhalter-Kacheln der Komponenten ohne eigene Kachel
    vertraege/   oben Service, Routen und Texte, darunter liste/, details/, formular/ und kachel/
  shared/      Bausteine für mehrere Features: Toasts, Dialoge, Chips, Format, Formular, Kopf- und Fußzeile,
               Glocke, Herkunft, Hinweis-Box, Kachel, Monatswahl, Nutzermenü, Seitenaktionen, Zeilenmenü, Zurück-Link,
               Zustände …
  shell/       Rahmen der angemeldeten Seiten: hauptmenue/ (Seitenleiste, Tab-Leiste), sitzung/ (Dialoge)
src/styles.scss          Farb-Tokens (--app-*) und Grundstile
src/styles/_masse.scss   Skalen für Schrift, Radien, Abstände und Deckkraft
src/styles/_dialog.scss  Mixin für Dialoge
```

- **`core/`** hat keine Oberfläche. Die Services sind HTTP-Zugriffe ohne Fachdaten; welche Zustand halten, steht
  unter [Zustand](#zustand).
- **`features/`** hat einen Ordner je Backend-Modul, dazu `anmeldung/`, `start/`, `einstellungen/` und
  `rechtliches/`. Kein Fachmodul importiert statisch aus einem anderen; die Startseite kennt sie nur über
  [`kacheln.ts`](#kacheln-der-startseite). Aufbau eines Fachmoduls:
  [Fachmodul anlegen](entwicklung.md#fachmodul-anlegen).
- **`shared/`** hat Bausteine, die mehrere Features nutzen; Kopf- und Fußzeile auch Impressum und Datenschutz.
- **`shell/`** ist der Rahmen der angemeldeten Seiten und lazy geladen, Login und Registrierung laden ihn nicht.
  Er hat die Uhr der Sitzung, den Dialog für ungespeicherte Eingaben und das Layout
  ([Layout und Navigation](oberflaeche.md#layout-und-navigation)).

## Zustand

Es gibt keine Store-Bibliothek (NgRx o.&nbsp;Ä.): Was die ganze Anwendung braucht, halten Services auf Root-Ebene
(`providedIn: 'root'`) als Signals; was eine Seite lädt, hält die Seite selbst in einer `rxResource`
([Daten laden](#daten-laden)) und verwirft es beim Verlassen. Mit Signals, `OnPush` und zoneless (ADR 0017) reicht
das: Ein Store brächte Aktionen, Reducer und einen zweiten Weg zu den Daten, ohne dass es geteilten Zustand gibt, der
ihn rechtfertigte.

Services halten keine Daten eines Nutzers oder Haushalts
([ADR 0018](https://github.com/bjoernb94/Haushaltsbuch-Backend/blob/main/docs/entscheidungen/0018-services-halten-keine-fachdaten.md)
mit seiner Ergänzung): Die Seite lädt sie beim Öffnen und nach jeder Änderung neu ([Daten laden](#daten-laden)),
so bleibt nach dem Abmelden nichts für den nächsten Nutzer im Speicher. Die Regel gilt für alle Services, nicht nur
in `features/`.

- **Daten eines Nutzers oder Haushalts** halten nur `AuthService` (angemeldeter Nutzer), `HaushaltZustand`
  (gebuchte Komponenten) und das Meldungscenter (`Benachrichtigungen`). Abmelden leert sie. Das Meldungscenter liegt
  im `sessionStorage` des Tabs, gebunden an den angemeldeten Nutzer; als einziges übersteht es das Neuladen und
  steht deshalb in der Datenschutzerklärung ([Benachrichtigungen](oberflaeche.md#benachrichtigungen)).
- **Zustand ohne Nutzer** dürfen Services halten: Zustand der Oberfläche (`UngespeicherteEingaben`,
  `Seitenaktionen`, `SpracheZustand`, `FormatZustand`), Ablauf der Sitzung (`Sitzung`) und Angaben zur Instanz
  (`SystemstatusService`, `VersionService`, `InstanzService`).

Ein neuer Service mit Zustand ohne Nutzer braucht keinen Eintrag; soll einer Daten eines Nutzers oder Haushalts
halten, ist das eine neue Ausnahme im ADR und hier, und der Service wird beim Abmelden geleert.

## API-Anbindung

- **API-Typen** kommen aus der OpenAPI-Beschreibung des Backends (ADR 0013): `core/api/api.generated.ts`, erzeugt
  mit `npm run api:typen` ([API-Typen erzeugen](#api-typen-erzeugen)), sprechende Namen in `core/api/api.ts`.
  HTTP bleibt `HttpClient` mit Interceptors, einen erzeugten Client gibt es nicht.
- **Services** rufen nur auf; die Seite lädt beim Öffnen und nach Änderungen neu ([Daten laden](#daten-laden)).
- **Fehler** kommen als `ProblemDetail` mit `code` (ADR 0007). `core/fehler` liest nur `code` und `felder`; die
  Seite, die den Fehler zeigt, hat die Texte ([Allgemeine Fehler](oberflaeche.md#allgemeine-fehler)).
- **Feldregeln** prüft die SPA vor dem Absenden mit den Regeln aus der OpenAPI ([Prüfregeln](#prüfregeln)),
  maßgeblich bleiben die Feldfehler des Backends ([Formularfehler](oberflaeche.md#formularfehler)).
- **CSRF:** Angular schickt den Header `X-XSRF-TOKEN` aus dem Cookie `XSRF-TOKEN` mit, nur bei relativen URLs;
  deshalb laufen alle Aufrufe über `/api`.

### API-Typen erzeugen

Die Typen der API stehen in `src/app/core/api/api.generated.ts`, die Feldregeln in
`src/app/core/api/pruefregeln.generated.ts`; beide nie von Hand ändern. `npm run api:typen` erzeugt sie aus
`../Haushaltsbuch-Backend/docs/openapi.json`, das Backend muss also daneben ausgecheckt sein. Nach einer
API-Änderung im Backend das Skript ausführen und das Ergebnis mit einchecken. Der Job „API-Typen gegen das Backend“
der CI erzeugt die Typen aus der OpenAPI auf dem `main` des Backends und warnt, wenn sie vom eingecheckten Stand
abweichen; er blockiert nicht, weil das Backend vorauseilen darf ([CI und Actions](entwicklung.md#ci-und-actions)).
Sprechende Namen für die Typen stehen
in `core/api/api.ts`.

Die Prüfregeln erzeugt `scripts/pruefregeln-erzeugen.mjs` aus `x-regeln` (ADR 0025). Die Standardangaben von JSON
Schema (`minLength`, `maximum` …) liest der Generator nicht, maßgeblich ist `x-regeln`. Steht ein Feld in `required`
ohne `NotNull` oder `NotEmpty`, bricht er ab.

### Prüfregeln

`core/api/pruefregeln.generated.ts` enthält die Feldregeln jeder Anfrage aus `x-regeln` der OpenAPI (ADR 0025),
Schlüssel ist der Feldpfad wie im Feldfehler, Einträge einer Liste mit `[]` (`preise[].betrag.wert`). Erzeugt wird
die Datei mit den API-Typen ([API-Typen erzeugen](#api-typen-erzeugen)).

`core/pruefung` prüft damit eine Anfrage vor dem Absenden: `anfragePruefen('VertragAnfrage', anfrage)` liefert
Feldfehler im selben Format wie `felder` einer Antwort `VALIDIERUNG`, mit Index im Pfad (`preise[2].gueltigAb`).
Texte mit `x-bereinigt` bereinigt sie vorher wie das Backend (Leerraum am Rand wie `strip()` in Java, geschützte
Leerzeichen bleiben, leer wird `null`); alle anderen Felder prüft sie, wie sie sind, auch das Passwort
(`x-unbereinigt`). Felder eines fehlenden Objekts prüft sie nicht, wie `@Valid`. Kommt im Backend ein neuer `code`
dazu, kompiliert die SPA erst, wenn `core/pruefung` ihn kennt. Regeln zu Zahlen (`DecimalMin`, `Digits`, `Positive` …)
prüfen den Dezimal-String genau über `core/dezimal`; einen String, der keiner ist, meldet nur `Dezimalzahl`, ein Datum
in anderer Schreibweise nur `Datum`, wie im Backend ([Geld](entwicklung.md#geld)).

Nicht geprüft werden Enums (ein unbekannter Wert ist im Backend `ANFRAGE_UNGUELTIG`, kein Feldfehler; die Formulare
bieten nur gültige Werte an) und Regeln über mehrere Felder; die meldet nur das Backend.

## Daten laden

Eine Seite lädt mit `rxResource` über die Services (#256), nicht mit `httpResource` und nicht mit eigenem
Signalpaar und `subscribe()`; mehrere Aufrufe zusammen über `forkJoin({ … })` im `stream`.
`shared/zustaende/ladezustand.ts` macht daraus die Signale des Templates: `geladen(resource)` ist der zuletzt
geladene Stand (vor dem ersten `null`), bleibt beim Neuladen und nach einem Fehler stehen und wirft anders als
`value()` nie; `ladefehler(resource)` ist der Satz zu `fehlerGrund()` in der aktuellen Sprache (im Injection-Kontext aufrufen), während eines neuen Versuchs `null`. Das
Template prüft den Fehler zuerst, dann die Daten, sonst „Wird geladen …“:

```ts
private readonly ladung = rxResource({ stream: () => this.service.lesen() });
protected readonly daten = geladen(this.ladung);
protected readonly fehler = ladefehler(this.ladung);
protected laden(): void { this.ladung.reload(); } // „Erneut versuchen“
```

- `reload()` tut nichts, solange die Resource lädt. Kann sich der Stand ändern, während noch geladen wird (Liste der
  Verträge: Speichern oder Löschen in den Details), zählt ein Signal als `params` hoch: Andere `params` brechen das
  laufende Laden ab, so überschreibt ein älterer Stand keinen neueren; `geladen()` lässt die bisherigen Daten dabei
  stehen.
- Was nach dem Laden geschehen soll (Fokus nach dem Löschen), wartet in einem `effect` auf `status()` und den Stand,
  nicht in einem Callback des Ladens.
- Formulare übernehmen den geladenen Stand in einem `effect` ins `FormControl`. Hängt der Schritt vom vorigen Stand
  ab (Kontoformular: neu beginnen, nur auffrischen oder auf das Konto nach 409 warten), entscheidet ihn ein
  `linkedSignal` über `previous`, der `effect` führt ihn nur aus. Die Antwort des Speicherns geht mit
  `ladung.set(antwort)` in die Resource, so gilt sie als neuer Stand (Währung, Komponenten).
- Was jeder geladene Stand außerhalb der Seite bewirkt (Komponenten an `HaushaltZustand`), steht als `tap` im
  `stream` der Resource, nicht in einem `effect`. Was auch nach dem Verlassen der Seite noch ankommen muss, ruft die
  Antwort des Speicherns selbst auf: Nach dem Zerstören nimmt die Resource nichts mehr an.
- Den Fehler des Speicherns gibt die Seite dem Formular über eine Methode (`viewChild`, `speicherfehlerZeigen()`),
  nicht als `input`: Er ist ein Ereignis, und dieselbe Antwort zweimal muss zweimal erscheinen. Ist das Formular
  schon fort (Seite verlassen, Dialog zu), zeigt niemand mehr etwas an.
- Steht ein Teil der Anfrage in der Adresse (Monat der Kontoseite, `?monat=`), ist er ein `linkedSignal` über die
  Eingabe der Route: Es folgt der Adresse, wenn sie sich von außen ändert, aber nicht dem, was die Seite selbst
  hineinschreibt (`replaceUrl`) oder solange ein Dialog schließt (`konto-monat.ts`). Bei einem Wechsel bleibt der alte
  Stand über `geladen()` stehen; ein Fehler dann ist ein Toast, die Hinweis-Box nur, solange nichts zu sehen ist.
- Schreibende Aufrufe (Speichern, Löschen) bleiben `subscribe()`.
- Nicht `httpResource`: Die Services bleiben die API-Schicht (ADR 0018), Specs mocken sie weiter per `useValue`.

Jede Seite mit Daten hat Lade-, Fehler- und Leerzustand. Den Fehler zeigt `shared/hinweis-box` mit
`aktionText="Erneut versuchen"` und `(aktion)`; der Knopf steht dann neben der Box. Wie Specs mit einer ladenden
Resource umgehen: [Unit-Tests](tests.md#unit-tests).

## Anmeldung und Sitzung

Es gibt keine Weiterleitung zu Keycloak: Login und Registrierung sind eigene Seiten der SPA, die SPA hält nur das
Session-Cookie (ADR 0002, 0009).

Welche Endpunkte die SPA dafür aufruft und was sie antworten, steht im Backend unter
[Endpunkte](https://github.com/bjoernb94/Haushaltsbuch-Backend/blob/main/docs/api.md#endpunkte) und [Anmeldung und Zugriffsschutz](https://github.com/bjoernb94/Haushaltsbuch-Backend/blob/main/docs/api.md#anmeldung-und-zugriffsschutz).

- `AuthService` (`core/auth`) hält den angemeldeten Nutzer als Signal, sonst nur An- und Abmelden, Registrierung,
  Passwortrichtlinie und Sitzung. Er fragt `GET /api/nutzer/ich` einmal: 401 heißt abgemeldet, andere Fehler auch,
  aber ohne das Ergebnis zu merken. Die Guards schicken Abgemeldete zum Login (mit `returnUrl`) und Angemeldete von
  Login und Registrierung zur Startseite.
- Die Registrierung hat zwei Schritte (ADR 0032, 0034): `/registrierung` legt nur das Konto an und meldet an,
  `/haushalt-einrichten` (`features/anmeldung/haushalt-einrichten`, im Anmelde-Rahmen, nicht in der Shell) richtet
  den Haushalt mit Währung und Komponenten ein. Ein Konto ohne Haushalt ist ein gültiger Zwischenzustand: Liefert
  `GET /api/haushalt` 404 `KEIN_HAUSHALT`, ist `ohneHaushalt` gesetzt (kein Ladefehler). Dann schickt
  `haushaltGuard` jede Seite der Shell und `abgemeldetGuard` Login und Registrierung zu Schritt 2,
  `ohneHaushaltGuard` umgekehrt Schritt 2 mit Haushalt zur Startseite; so landet auch ein Login dort, die
  `returnUrl` entfällt. Nach dem Einrichten übernimmt `HaushaltZustand.einrichten()` die Komponenten aus der Antwort
  (bei 409 `KONFLIKT`, den Haushalt gibt es schon, lädt er sie), dann geht die Seite zur Startseite. Schritt 2 hat
  keine Uhr der Sitzung: Ein 401 führt zum Login mit Rücksprung, die Auswahl geht verloren. Das Nutzermenü
  (Impressum, Datenschutz) zeigt ohne Haushalt keine „Einstellungen“.
- Der `authInterceptor` gibt die Header der Sitzung aus jeder Antwort unter `/api/**` an `core/sitzung` (siehe
  [Ablauf der Sitzung](#ablauf-der-sitzung)). Bei 401 läuft derselbe Ablauf wie bei 0. Aufrufe, bei denen 401
  erwartet ist (Login, Statusabfrage), setzen dafür das Context-Token `OHNE_ANMELDE_UMLEITUNG`. Auf `/login` leitet
  er nicht erneut um, damit ein weiteres 401 die `returnUrl` nicht überschreibt.

### Ablauf der Sitzung

Wie lange eine Sitzung hält, was sie verlängert und welche Header die Restzeit tragen (`Sitzung-Rest`,
`Sitzung-Max-Rest`), steht im Backend unter [Sitzung](https://github.com/bjoernb94/Haushaltsbuch-Backend/blob/main/docs/api.md#sitzung) (ADR&nbsp;0029). Weil jeder Request unter
`/api/**` die Sitzung verlängert, macht die SPA **keine `/api/**`-Abfragen ohne Zutun des Nutzers** (kein
regelmäßiges Nachladen); `/actuator/**` verlängert nichts.

Die einzige Ausnahme ist die Seite eines Kontoimports
([ADR 0048](https://github.com/bjoernb94/Haushaltsbuch-Backend/blob/main/docs/entscheidungen/0048-fortschritt-des-kontoimports-abfragen.md)):
Solange der Import `LESEN` ist, ruft sie ihn alle 2&nbsp;Sekunden ab (`import-abfrage.ts`), nur solange sie offen
und sichtbar ist (im Hintergrund-Tab nicht, beim Zurückkommen sofort) und höchstens 10&nbsp;Minuten lang; danach
steht „Das Lesen dauert länger als erwartet.“ mit „Erneut versuchen“. Der Nutzer wartet dort vor dem Bildschirm, die
Sitzung bleibt so lange offen. Jede weitere Abfrage im Hintergrund braucht eine eigene Entscheidung.

`Sitzung` (`core/sitzung`) rechnet mit Zeitstempeln (stimmt auch nach dem Standby), die Uhr läuft in der Shell
(Login, Impressum und Datenschutz warnen nicht):

- **Verlängern:** Klicken und Tippen rufen `POST /api/sitzung/verlaengern`, wenn der letzte Aufruf über
  5&nbsp;Minuten her ist oder weniger als das bleibt (frühestens alle 30&nbsp;s ein neuer Versuch).
- **Warnung** (`shell/sitzung/sitzung-warnung`): 2&nbsp;Minuten vor dem Ablauf „Du wirst gleich abgemeldet“
  (`alertdialog`) mit Countdown, vorgelesen nur beim Öffnen. „Angemeldet bleiben“ (Fokus, auch Esc) verlängert;
  „Abmelden“ fragt bei ungespeicherten Eingaben nach. Nur, solange Verlängern hilft (`Sitzung-Rest` <
  `Sitzung-Max-Rest`).
- **Festes Ende:** keine Warnung, stattdessen Toasts `warnung` 10 und 2&nbsp;Minuten vorher („Deine Sitzung endet
  um 18:42.“, der zweite `dauerhaft`), je einmal für alle Tabs, gemeldet vom sichtbaren.
- **Bei 0** meldet die SPA ab (`POST /api/abmeldung`), denn ihre Uhr geht nur ungefähr; ein späterer Request würde
  die Sitzung sonst verlängern. Ohne ungespeicherte Eingaben geht es zu `/login?returnUrl=…&grund=sitzung` mit der
  Info-Box „Deine Sitzung ist abgelaufen. …“ (kein Toast), danach zurück. Das Meldungscenter wird nur ausgeblendet.
- **Mit ungespeicherten Eingaben** bleibt die Seite stehen: Dialog „Deine Sitzung ist abgelaufen“
  (`shell/sitzung/sitzung-anmelden`) mit fester E-Mail-Adresse (`autocomplete="username"`) und Passwort, ohne
  Zeitlimit. Die Seite dahinter ist weichgezeichnet (`::backdrop`) und inert; die Eingaben bleiben
  im Speicher, kein `sessionStorage`. Fehler am Feld, Fehler ohne Feld als Toast. „Abmelden“ verwirft ohne
  Rückfrage.
- **Mehrere Tabs** stimmen sich per `BroadcastChannel` ab: Neue Restzeit, Ablauf, Abmelden und erneutes Anmelden
  gelten in allen Tabs desselben Browsers. Das Session-Cookie teilen sie sich, darum gibt es drei Fälle (#386):
  - _Abmelden_ (Nutzermenü, Warnung) und _Konto löschen_ (über `Sitzung.kontoGeloescht()`, ohne
    `POST /api/abmeldung`, die Session ist schon fort) senden `abgemeldet`, nicht `beendet` wie der Ablauf. Die
    anderen Tabs leeren ihr Meldungscenter und gehen zu `/login` ohne `grund=sitzung`, mit dem Toast „Du wurdest
    abgemeldet.“. Mit ungespeicherten Eingaben nach dem Abmelden bleibt die Seite stehen wie beim Ablauf, der Dialog
    heißt dann „Du wurdest in einem anderen Tab abgemeldet“. Nach „Konto löschen“ ginge das nicht mehr, die Eingaben
    gehen ohne Rückfrage verloren. Steht der Dialog nach dem Ablauf schon, geht es ohne Toast zum Login.
  - _Anmelden_ sendet `angemeldet` mit der E-Mail-Adresse. Derselbe Nutzer setzt einen Tab im Dialog fort. Ein
    anderer (auch eine Nachricht ohne Adresse aus einer älteren Version) gehört nicht zu diesem Tab: Er verwirft
    Eingaben, Meldungscenter und Nutzer ohne Rückfrage und geht zu `/login?grund=anderesKonto` (Info-Box, ohne
    `returnUrl`, denn die Seite gehörte dem vorigen Nutzer). Sonst sendete er mit dem Cookie des neuen Nutzers.
- **401** ohne erwartete Antwort löst denselben Ablauf aus; `fehlerMelden()` zeigt für `NICHT_ANGEMELDET` keinen
  Fehler-Toast.

Wie die E2E-Tests die Sitzung simulieren: [E2E-Tests](tests.md#e2e-tests).

### Systemstatus

`systemstatusBeobachten()` (im Injection Context) fragt `/actuator/health/systemstatus` beim Öffnen und dann alle
30&nbsp;s ab: Login, Registrierung und die Fußzeile der App. Kommt binnen 5&nbsp;s keine Antwort (etwa weil die
Prüfung der Datenbank auf den Pool wartet), gelten alle drei Dienste als nicht erreichbar; das verrät nichts über
den Aufbau. Ein 503 trägt den Status der einzelnen Dienste trotzdem. Der zuletzt bekannte Status übersteht
Seitenwechsel.

Fehlt ein Dienst, sind Login und Registrierung gesperrt; in der App zeigen ihn nur die Einstellungen, Impressum und
Datenschutz ohne Session in ihrer Fußzeile. Die Fußzeile der Shell fragt trotzdem ab (ohne ihn zu zeigen), weil das
Laden der Version daran hängt.

Die Einstellungen zeigen unter „Systemstatus“ auch den Stand der Wechselkurse der EZB
(`/actuator/health/wechselkurse`, `core/systemstatus/wechselkurse.service.ts`), einmal beim Öffnen geladen; das
Backend lädt die Kurse erst, wenn eine Umrechnung sie braucht. `UP`: „Kurse vom …“ (neuester Kurs), `DOWN` (503):
„Abruf fehlgeschlagen“ mit dem letzten erfolgreichen Abruf in Ortszeit, `UNKNOWN`: „Noch nicht abgerufen“; ohne
Antwort „Unbekannt“. Die EZB sperrt nichts, sie gehört im Backend bewusst nicht zum Systemstatus.

### Version und Umgebung

Login und Registrierung zeigen in der Fußzeile die Version des Frontends (aus der `package.json`, fehlt nie) und
die Umgebung (Stage) des Backends aus `/actuator/info`; in der Shell zeigen sie nur die Einstellungen. Impressum und
Datenschutz haben sie nicht in der Fußzeile, das Impressum nennt sie unter „Über das Projekt“ (eine Version je
Seite, [Sprache der Oberfläche](entwicklung.md#sprache-der-oberfläche)). Außerhalb von `PROD` steht über jeder Seite ein Streifen, seine Höhe in
`--app-streifen-hoehe`. Er bleibt beim Scrollen oben stehen (sticky); Kopfzeile, Seitenleiste und eigene Leisten
stehen darunter, damit nichts springt, wenn er wegscrollen würde.

`core/version` lädt die Angaben, sobald der Systemstatus das Backend erreicht, und versucht es erneut, bis eine
Antwort da ist; ohne fehlen nur Badge und Streifen. Commit und Build-Zeit (Frontend per `--define` beim Bauen des
Images, Backend aus der Info) stehen nur im Impressum.

### Passwortregeln

Die Regeln für Passwörter lädt die Registrierung beim Öffnen vom Backend (`GET /api/nutzer/passwortrichtlinie`, die
Richtlinie des Keycloak-Realms als `code` und `parameter`, ADR 0026). `features/anmeldung/registrierung/passwort-regeln.ts`
hat dazu nur die Texte, die Reihenfolge der Abhakliste (wie im Design; Regeln, die sich nicht vorab prüfen lassen
wie die Historie, und unbekannte Codes am Ende, ohne Häkchen) und die Prüfungen wie in Keycloak (Länge in
UTF-16-Zeichen, Buchstaben und Ziffern nach Unicode). Ein Fehler soll nicht doppelt rot erscheinen: Markiert die
Abhakliste die verletzte Regel, steht am Feld nur „Das Passwort erfüllt noch nicht alle Regeln.“, `aria-describedby`
verweist auf Fehler und Liste. Den genauen Text der Regel zeigt das Feld nur, wenn die Liste ihn nicht zeigen kann
(Historie, gesperrte Passwörter, unbekannte Codes, die Höchstlänge des Felds ohne Regel). Entscheidend bleibt
Keycloak: Lehnt es ein Passwort ab, kommt ein Feldfehler an `passwort` mit dem Code der Regel.

Solange die Regeln laden, steht unter dem Passwort „Anforderungen werden geladen …“; scheitert das Laden, ein
Hinweis mit „Erneut versuchen“. In beiden Fällen lässt sich nicht absenden. Fehlt ein Dienst (Systemstatus), steht
der Grund oben und die Regeln gelten als „wird geladen“; sobald der Dienst wieder da ist, lädt die Seite sie neu.
Einen neuen Code der Richtlinie im Backend hier ergänzen.

## Komponenten

Ein Haushalt bucht Komponenten (Verträge, Finanzen, Versorgung, Portfolio; ADR 0003). `HaushaltZustand`
(`core/haushalt/haushalt-zustand.ts`) hält sie: `komponenten`, `komponentenFehler(Grund)`, `ohneHaushalt`,
`laden()`, `uebernehmen()`, `einrichten()`, `zuruecksetzen()`. `AuthService` lädt sie mit dem Nutzer aus dem
Haushalt (`GET /api/haushalt`, ADR 0034) und setzt sie mit ihm zurück; der Zustand kennt `AuthService` nicht.
`HaushaltService` bleibt der zustandslose HTTP-Zugriff.

- Die Navigation verlinkt nur gebuchte, verfügbare Bereiche (`verfuegbar` in `core/komponenten`); ausgeschaltete
  stehen ausgegraut als „Ausgeschaltet“ ohne Link da. Noch nicht verfügbare bleiben „Demnächst verfügbar“ (Menü)
  und zeigen ihre Platzhalter-Kachel (Startseite), auch wenn sie ausgeschaltet sind. Eine verfügbare Komponente
  ohne eigene Kachel zeigt ihren Platzhalter nur gebucht, weiter als Beispiel markiert. `bereichGuard` leitet alles
  andere zur Startseite um; mit mehreren Komponenten genügt eine davon (die Kategorien gehören zu Verträgen und
  Finanzübersicht).
- Eine Komponente heißt überall wie im Hauptmenü (`titel` in `core/komponenten`, `komponenteTitel()`): beim
  Einrichten, auf der Startseite, in den Einstellungen und in Meldungen
  (`gemeinsam.komponente.*`). Beim Einrichten sind die verfügbaren
  vorausgewählt; noch nicht verfügbare sind wählbar und tragen den Chip „Demnächst verfügbar“.
- Scheitert das Laden, bleibt der Nutzer angemeldet; die Shell zeigt einen Hinweis mit „Erneut versuchen“ und keine
  Bereiche in der Navigation.
- Bei 403 `KEIN_ZUGRIFF` lädt der `authInterceptor` die Komponenten neu und geht zur Startseite; scheitern mehrere
  Anfragen gleichzeitig, teilen sie sich ein Neuladen und eine Navigation.
- Die Seite Komponenten in den Einstellungen gibt jede Antwort an `HaushaltZustand.uebernehmen()`, damit Navigation
  und Startseite ohne eigene Anfrage passen ([Einstellungen](oberflaeche.md#einstellungen)).

### Kacheln der Startseite

Die Startseite kennt die Fachmodule nur über `features/start/kacheln.ts`: je Komponente eine Kachel, geladen per
`laden: () => import('…').then((m) => m.…)` und gezeigt über `NgComponentOutlet`. Die Kachel liegt im Fachmodul
(`features/<modul>/kachel/`) im Rahmen `shared/kachel`, lädt ihre Daten selbst und hat Lade- und Fehlerzustand.
Solange der Code der Kachel lädt, zeigt der Rahmen „Wird geladen …“, scheitert das Laden, die Hinweis-Box mit
„Erneut versuchen“. Den dynamischen Import prüft `no-restricted-imports` nicht; er ist die einzige Verbindung
zwischen Fachmodulen. Platzhalter-Kacheln noch nicht verfügbarer Komponenten liegen in `features/start/`, bis ihr
Fachmodul eine eigene Kachel hat; sie bekommen die Währung des Haushalts für ihre Beispielwerte (`mitWaehrung`).

## Übersetzung

Die Oberfläche wechselt die Sprache zur Laufzeit, ohne Neuladen (ADR 0039): Transloco in `core/sprache`, Texte je
Sprache in `core/sprache/texte/<sprache>.json`, Nachrichten im ICU-Format. Welche Sprache gilt, entscheidet
`SpracheZustand`; Komponenten kennen Transloco nicht (Lint).

- **Texte holen:** im Template `{{ 'aktion.abmelden' | text }}` (`TextPipe`), im Code `SpracheZustand.text()`. Beide
  nehmen nur einen `Schluessel`: den Typ der Pfade in `de.json`, ohne Generator. Ein Tippfehler bricht den Build,
  im Template über `strictTemplates`. Die Pipe ist nicht rein und liest das Signal der Sprache; so zeichnet ein
  Wechsel auch `OnPush`-Komponenten neu, ohne sie neu aufzubauen (Fokus und Eingaben bleiben).
- **Laden:** Deutsch ist die Quellsprache und liegt im Start-Bundle. Jede andere Sprache lädt beim Wechsel per
  `import()` (`texte-laden.ts`) als eigene Datei mit Hash im Namen: nach einem Update keine alten Texte aus dem Cache,
  keine eigene nginx-Route, keine Anfrage über `HttpClient` und damit nichts unter `/api` (ADR 0029). Der Pfad mit
  Platzhalter deckt alle Dateien in `texte/` ab; eine neue Sprache braucht nur ihren Eintrag in `SPRACHEN`
  (`sprachen.ts`) und ihre Datei. Scheitert das Laden, bleibt die alte Sprache, und `wechseln()` schlägt fehl.
- **Start und Tabs:** `provideSprache()` (`app.config.ts`) wartet beim Start auf die gemerkte Sprache
  (`localStorage`, `haushaltsbuch.sprache`), sonst die des Browsers (`navigator.languages`: steht `de*` vorn,
  Deutsch, sonst Englisch); so zeichnet die erste Seite schon in der richtigen Sprache. Die des Browsers merkt sich
  die App nicht, damit eine spätere Änderung dort noch greift. Ein Wechsel merkt sich die Wahl, andere Tabs folgen
  über das `storage`-Ereignis; überholt ein späterer Wechsel ein langsames Laden, gilt und bleibt nur der spätere.
  `<html lang>` wechselt mit. Unit-Tests (`src/testumgebung.ts`) und Playwright (`locale`) melden einen deutschen
  Browser.
- **Sprache des Kontos:** Vor der Anmeldung wählt man sie über die Sprachwahl (`shared/sprachwahl`,
  [Sprachwahl](oberflaeche.md#sprachwahl)); „Konto erstellen“ schickt sie als `sprache` mit, dazu das passende
  `format` (`FORMAT_ZUR_SPRACHE`), nie ein gemerktes. Nach `GET /api/nutzer/ich` übernimmt `AuthService` Sprache und
  Format des Kontos und merkt sie, bevor der Nutzer gilt: Die erste Seite danach zeichnet schon in ihr, bis dahin
  gilt die gemerkte. Lädt die Sprache nicht, bleibt die bisherige, die Anmeldung geht weiter. Nach dem Abmelden
  bleiben beide gemerkt, der Login steht also in der Sprache des letzten Kontos. Geändert werden beide in den
  Einstellungen ([Sprache und Format](oberflaeche.md#sprache-und-format)); die Antwort übernimmt
  `AuthService.kontoAktualisieren()`. Geladene Texte merkt sich `SpracheZustand`, `vorladen()` lädt ohne umzuschalten.
- **ICU:** `IcuTranspiler` formatiert mit `intl-messageformat` (FormatJS): benannte Platzhalter, `plural` und
  `select`, Pluralregeln aus `Intl.PluralRules`. Zahlen, Beträge und Datum stehen nicht als `{n, number}` oder
  `{d, date}` im Text, sondern kommen fertig aus `shared/format` (Format getrennt von der Sprache, [Format](#format)); `#` im
  `plural` nur für kleine Anzahlen, sonst der Platzhalter selbst (`{max}`): `#` setzt Tausenderpunkte der Sprache.
- **Ohne DI:** Funktionen und Klassen, die Texte bauen (`feldfehlerText()`, `Formularfehler`), bekommen eine
  `TextFunktion`, meist `SpracheZustand.text()`.
- **Schlüssel** nach Bedeutung, nicht nach Ort (`aktion.abmelden`, nicht `nutzermenue.knopf2`). Was andere Clients
  ebenso brauchen (Fehler nach `code`, Enums, Benachrichtigungen), steht unter `gemeinsam.*`. Kein HTML in Texten.
- **Seitentitel:** `SeitentitelStrategy` macht aus einem Schlüssel im `title` der Route „<Text> – Haushaltsbuch“ und
  setzt ihn nach einem Sprachwechsel neu. „Haushaltsbuch“ ist der Produktname (`PRODUKTNAME`) und bleibt in jeder
  Sprache. Jede Route nennt einen Schlüssel; ein fertiger Text im `title` bliebe, wie er ist.
- **Prüfung:** `npm run lint` prüft die Dateien (`scripts/texte-pruefen.mjs`): je Sprache eine Datei, überall die
  Schlüssel von `de.json`, gültiges ICU mit denselben Platzhaltern, kein HTML, keine Formate.

### Format

Das Format (`de-DE`, `en-GB`, `en-US`, wie `Format` in der API) bestimmt Reihenfolge und Trennzeichen von Datum,
Zahlen und Beträgen; es wechselt zur Laufzeit wie die Sprache. `LOCALE_ID` kann das nicht und steht deshalb nur in
`app.config.ts` (für Angular selbst); überall sonst verbietet Lint es.

- **Regel:** Namen folgen der **Sprache**, Ziffern, Trennzeichen und Reihenfolge dem **Format**. Deutsch mit Format
  USA zeigt „12/17/2026“, aber „Dezember 2026“. Eine Locale aus beidem (`de-US`) geht nicht: Dafür hat `Intl` keine
  Daten und fällt auf `de` zurück („17.12.2026“). Deshalb nimmt `shared/format` zwei Locales: das Format für
  `geldText()`, `datumText()`, `zeitpunktText()` und Uhrzeiten, die Sprache für `monatText()`. Wörter und
  Währungsnamen kommen aus der Übersetzung (`gemeinsam.vergangen.*`, `gemeinsam.waehrung.*`), so wie im Design und in
  jedem Browser gleich.
- **Prozent** wie Beträge nach dem Format, samt Zeichen: „2,5 %“, „2.5%“ (`prozentText()` in `shared/format`).
- **Datum nur in Ziffern** („17.12.2026“, „17/12/2026“, „12/17/2026“), auch mit Uhrzeit: Mittlere Stile von `Intl`
  enthalten im Englischen Monatsnamen („Dec 17, 2026“), die mit Sprache Deutsch falsch wären. `datumText()` liest
  und formatiert in UTC, damit kein Datum um einen Tag rutscht. Die Uhrzeit folgt dem Format (USA „3:26 PM“).
- **`FormatZustand`** (`core/sprache`): `aktuell()` ist das gemerkte Format (`localStorage`, `haushaltsbuch.format`),
  sonst das zur Sprache passende (Deutsch `de-DE`, Englisch `en-GB`). Andere Tabs folgen über das `storage`-Ereignis.
  `uebernehmen()` setzt und merkt ein Format (das Konto nach dem Login; die Einstellungen, #324), `vergessen()`
  lässt es wieder der Sprache folgen (nach einem Wechsel in der Sprachwahl ohne Session).
- **Neu zeichnen:** Wer formatiert, liest `aktuell()` in einem `computed()`, im Template oder in einer nicht reinen
  Pipe (`BetragPipe`, `DatumPipe`); Funktionen außerhalb einer Komponente bekommen das Format als Argument. So ändert
  ein Wechsel alle Beträge und Daten der offenen Seite ohne Neuladen. Zahlenfelder lesen und zeigen nach dem
  Format und halten den gelesenen Dezimal-String, nicht den Text ([Zahlenfelder](oberflaeche.md#zahlenfelder)); Fehlertexte aus
  `core/fehler` schreiben Grenzen im Format.

## Anwendungsstart

`app.config.ts` richtet die Anwendung ein; was davon nicht Standard ist, hat einen Grund:

- **`provideBrowserGlobalErrorListeners()`:** Fehler außerhalb von Angular (`error`, `unhandledrejection` des
  Fensters) gehen an den `ErrorHandler`, der sie wie alle anderen Fehler im Programm in die Konsole schreibt. Einen
  eigenen `ErrorHandler` gibt es nicht; dass solche Fehler im Betrieb sichtbar werden, ist #118, ein Chunk, der nicht
  lädt, #273. Fehler einer Anfrage behandelt die Seite ([Allgemeine Fehler](oberflaeche.md#allgemeine-fehler)).
- **`canceledNavigationResolution: 'computed'`:** Bricht die Rückfrage bei ungespeicherten Eingaben eine Navigation
  über den Zurück-Button ab, stellt der Router den Verlauf des Browsers wieder her; mit dem Standard `replace` fehlte
  danach ein Eintrag ([Ungespeicherte Eingaben](oberflaeche.md#ungespeicherte-eingaben)).
- **`scrollPositionRestoration: 'enabled'`:** Eine neue Seite beginnt oben, sonst bliebe z.&nbsp;B. eine Meldung oben
  außerhalb des Blickfelds; zurück im Verlauf stellt der Router die alte Position wieder her.
- **`withComponentInputBinding()`:** Parameter der Route kommen als `input()` in die Seite, nicht über
  `ActivatedRoute`.
- **`provideSprache()`:** Übersetzung und Seitentitel; beim Start wartet die App auf die gemerkte Sprache
  ([Übersetzung](#übersetzung)).
- **`LOCALE_ID` `de-DE`** nur für Angular selbst ([Format](#format)) und CSRF-Header wie unter
  [API-Anbindung](#api-anbindung); zu Sprache und Formaten siehe
  [Sprache der Oberfläche](entwicklung.md#sprache-der-oberfläche).

## Entscheidungen

Die Architekturentscheidungen (ADRs) für Backend und Frontend stehen im Backend
([ADR 0021](https://github.com/bjoernb94/Haushaltsbuch-Backend/blob/main/docs/entscheidungen/0021-doku-im-repo.md)).
Ihr [Index](https://github.com/bjoernb94/Haushaltsbuch-Backend/blob/main/docs/entscheidungen/README.md) nennt Status
und Ersatz und kennzeichnet, welche für das Frontend gelten; die Doku hier nennt sie nur mit Nummer. Eine neue
Entscheidung, auch eine nur für das Frontend, kommt als neuer Eintrag ins Backend.
