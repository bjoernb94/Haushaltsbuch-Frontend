# Entwicklung

Einrichtung, Regeln für den Code, Namen und Sprache, ein neues Fachmodul, Updates, Arbeitsweise mit Git, die Skripte
für den Ablauf eines Tickets und die CI. Starten und Befehle stehen im [README](../README.md), die übrigen Dateien
der Doku in dessen [Tabelle](../README.md#dokumentation). ADR meint die
[Entscheidungen](architektur.md#entscheidungen) im Backend.

## Einrichtung

Node.js, npm und `npm ci` wie im [README](../README.md#voraussetzungen). Für einzelne Aufgaben braucht es mehr:

- **E2E-Tests:** einmalig `npx playwright install chromium firefox` ([E2E-Tests](tests.md#e2e-tests)).
- **WebKit und Container-Image:** Podman (`npm run e2e:webkit`, `npm run image`, `npm run image:pruefen`).
- **API-Typen:** das Backend als `../Haushaltsbuch-Backend` daneben ausgecheckt
  ([API-Typen erzeugen](architektur.md#api-typen-erzeugen)).
- **Skripte für den Ablauf:** die GitHub CLI `gh`, angemeldet.
- **Login und Registrierung gegen das echte Backend:** Backend und Keycloak laufen
  ([Starten](../README.md#starten)).

Klappt lokal etwas nicht, hilft [Fehlerbilder](betrieb.md#fehlerbilder).

### IntelliJ Run Configurations

Gemeinsame Run Configurations liegen in `.run/`, u.&nbsp;a. „Run Frontend“, „Unit-Tests“, „E2E-Tests“, „Lint“,
„Formatieren“ und „Container-Image bauen“.

## Konventionen

Regeln für den Code. Was `npm run lint` davon prüft, steht unter
[Was `npm run lint` prüft](#was-npm-run-lint-prüft).

### Fachliches

- **Keine fachlichen Berechnungen in der SPA** (ADR 0010): Die SPA formatiert nur. Status, Kosten, Termine und
  Sortierung kommen vom Backend. Prüfungen im Formular dienen nur der Bedienung, maßgeblich sind die Feldfehler des
  Backends ([Formularfehler](oberflaeche.md#formularfehler)).
- **Fehlertexte nach `code`** (ADR 0007): `core/fehler` liest nur `code` und `felder` aus der Fehlerantwort, die Texte
  stehen in der Seite, die den Fehler zeigt. `detail` ist nur für Entwickler und wird nie angezeigt. Was die Seite
  nicht selbst behandelt, geht über `core/fehler` ([Allgemeine Fehler](oberflaeche.md#allgemeine-fehler)).
- **Daten:** Fachliche Daten sind ISO-Daten ohne Uhrzeit, und „heute“ bestimmt das Backend. Ausnahme ist reine
  Anzeige ohne fachliche Bedeutung, z.&nbsp;B. der Monat in der Begrüßung: Sie darf aus dem Browser kommen.
- **Formatieren** von Geld und Datum über `shared/format` (`Intl` des Browsers) mit dem Format aus `FormatZustand`
  ([Format](architektur.md#format)), nicht mit `LOCALE_ID`, `CurrencyPipe`,
  `DatePipe` oder `formatCurrency` von Angular: Die halten rund 19&nbsp;kB im initialen Bundle und brauchen
  `registerLocaleData`, das nicht eingerichtet ist.
- **409 `KONFLIKT`:** Eingaben verwerfen, neu laden, Info-Toast ([Konflikte](oberflaeche.md#konflikte-409)).

### Geld

Nie EUR annehmen (ADR 0030). Beträge innerhalb eines Vertrags sind reine Dezimalwerte in seiner `waehrung` (Anzeige mit
`geldText()` bzw. `betrag: waehrung`), außerhalb (Summen der Übersicht, anstehende Kündigungen) ein `Betrag` mit
Währung. Summen über mehrere Fachobjekte stehen in der Währung des Haushalts, das Backend rechnet um (ADR 0033); die
SPA zeigt nur die Hinweise nach `umgerechnet`, `unvollstaendig` und `kursVom` (Texte `gemeinsam.umrechnung.*`; für
Verträge `infoUmrechnung()`, für die Finanzübersicht `kennzahlen-texte.ts`), an
jeder Kennzahl, weil die Flags für alle Summen einer Antwort gelten. Beträge einzelner Objekte bleiben in ihrer
Währung, nie umgerechnet. Die Beispielwerte der Platzhalter-Kacheln stehen in der Währung des Haushalts (bis zur
Antwort Euro).

Betragsfelder sind `<input appZahl [waehrung]>` mit dem gelesenen Dezimalwert als Wert, nie Text mit
`Number()`/`parseFloat` ([Zahlenfelder](oberflaeche.md#zahlenfelder)).

Dezimalwerte (Beträge, Prozent) kommen und gehen als Dezimal-String (`"1234.50"`, #325, [ADR 0037](https://github.com/bjoernb94/Haushaltsbuch-Backend/blob/main/docs/entscheidungen/0037-dezimalwerte-als-string.md) im Backend) und
bleiben in der SPA überall ein String (`Dezimal` aus `core/dezimal`), nie `number`: Eine JavaScript-Zahl trifft nicht
jeden Dezimalwert genau. Angezeigt wird der String direkt mit `Intl.NumberFormat` (`shared/format`), das ihn genau
formatiert. Vergleichen (`dezimalVergleichen()`, z.&nbsp;B. für „Preis ↑“) und Stellen zählen (`dezimalStellen()`, wie
`@Digits`) gehen nur über `core/dezimal`; nur dort steht `big.js` (Lint). Funktionen zum Rechnen gibt es dort bewusst
nicht (ADR 0010); einzige Ausnahme sind Lage und Achse im Preisverlauf, nur zum Zeichnen. Ein Vergleich mit `<` auf zwei
Strings kompiliert, vergleicht aber Text („9.99“ > „10“). Die Nachkommastellen je Währung kommen aus `Intl` (`core/waehrung`,
ISK keine); Formulare prüfen die Regel `Nachkommastellen` des Backends selbst (`nachkommastellenPruefen()`), immer mit
der gewählten Währung. Namen der Währungen („EUR – Euro“) stehen in `core/waehrung`, die Währung des Haushalts liefert
`GET /api/haushalt` (`core/haushalt`); die Seite, die sie braucht, lädt sie.

### Aufbau

- **Angular:** Standalone-Komponenten, Signals, `OnPush` und zoneless (ADR 0017); `strict` und `strictTemplates`
  sind an.
- **Fachmodul:** ein Ordner je Backend-Modul unter `features/` mit Service und Seiten, darin nach Teil der
  Oberfläche gegliedert (`liste/`, `details/`, `formular/`), nicht nach Schicht
  ([Fachmodul anlegen](#fachmodul-anlegen)).
- **Services halten keine Fachdaten** (ADR 0018): Die Daten liegen in der Seite und werden beim Öffnen geladen, nach
  einer Änderung neu. Welche Services Zustand halten dürfen, steht unter [Zustand](architektur.md#zustand).
- **Daten laden** mit `rxResource`, `geladen()` und `ladefehler()`; jede Seite mit Daten hat Lade-, Fehler- (mit
  „Erneut versuchen“) und Leerzustand ([Daten laden](architektur.md#daten-laden)).
- **Schreibende Handler sperren selbst** (`if (this.sendet()) return;`) über ein eigenes Signal, das sie vor der
  Anfrage setzen. Ein gerendertes `disabled` oder ein `input` wie `sendet` am Formular gilt erst nach dem nächsten
  Rendern, und das kommt auch zoneless nicht zwischen den beiden Klicks eines Doppelklicks
  (`e2e/doppelklick.spec.ts`).
- **Listen, die sich ändern,** verfolgen ihre Einträge über eine stabile ID (`track buchung.id`), nie über `$index`:
  Sonst behält eine Zeile ihren Zustand (z.&nbsp;B. eine offene Info-Blase), während sie schon einen anderen Eintrag
  zeigt.
- **Kein Import zwischen Fachmodulen:** Gemeinsames gehört nach `core/` oder `shared/`; die Startseite kennt die
  Fachmodule nur über ihre Kacheln ([Kacheln der Startseite](architektur.md#kacheln-der-startseite)).
- **API-Typen** nur aus `core/api/api.ts`; die `*.generated.ts` nie von Hand ändern
  ([API-Typen erzeugen](architektur.md#api-typen-erzeugen)).

### Was `npm run lint` prüft

Außer den Regeln von ESLint und angular-eslint (samt Template- und Barrierefreiheitsregeln):

- Höchstens 400 Zeilen je Datei unter `src/`, ohne Leer- und Kommentarzeilen (`max-lines`); Specs sind ausgenommen.
  Große Formulare je Tab aufteilen, Navigation oder Hilfsfunktionen in eigene Dateien.
- Kein unbehandeltes Promise (`no-floating-promises`, `no-misused-promises`, typbewusst über `projectService`): Was
  niemand abwartet, wird mit `void` markiert, z.&nbsp;B. `void this.router.navigate(…)`. Jede geprüfte `.ts`-Datei
  muss darum in einer tsconfig stehen (`tsconfig.json` verweist auf app, spec und e2e).
- Kein statischer Import aus einem anderen Fachmodul unter `features/` (`no-restricted-imports`, auch in Specs).
  Einzige Verbindung ist der dynamische Import der Kacheln in `features/start/kacheln.ts`, den die Regel nicht prüft.
- Importe nur nach unten: `core/` importiert nichts aus `shared/`, `shell/` oder `features/`, `shared/` nichts aus
  `shell/` oder `features/` (`no-restricted-imports`, auch in Specs; Schichten in
  [Überblick](architektur.md#überblick)).
- `HttpClient` nur in `*.service.ts` (`no-restricted-imports`; Specs und `*-testdaten.ts` ausgenommen,
  `provideHttpClient` überall erlaubt): Komponenten, Guards und Interceptoren gehen über einen Service.
- Keine Import-Zyklen unter `src/app` (`scripts/zyklen-pruefen.mjs`, läuft vor `ng lint`): `import type` zählt
  nicht. Bei einem Zyklus reine Funktionen ohne DI in eine eigene Datei ziehen, wie `core/fehler/fehler-text.ts`
  neben `allgemeiner-fehler.ts`.
- Jede GitHub Action unter `.github` per Commit-SHA mit Versionskommentar (`scripts/actions-pruefen.mjs`, läuft vor
  `ng lint`; siehe [Actions per Commit-SHA](#actions-per-commit-sha)).
- Jeder relative Link in den Markdown-Dateien des Repos zeigt auf eine vorhandene Datei und, mit `#`, auf eine
  vorhandene Überschrift (`scripts/links-pruefen.mjs`, läuft vor `ng lint`). Links nach außen prüft es nicht, außer
  Links auf `github.com/bjoernb94/Haushaltsbuch-Frontend` und `-Backend` (Repo, `blob/main/…`, `tree/main/…`): die
  gegen dieses Repo bzw. gegen den ausgecheckten Stand von `../Haushaltsbuch-Backend`. Fehlt das Backend (in der
  CI), überspringt es diese Links und sagt es.
- Pfade und Bezeichner in Backticks in `docs/`, README und `CLAUDE.md` gibt es im Repo
  (`scripts/bezeichner-pruefen.mjs`): ein Pfad (mit `/` oder Dateiendung) als Datei oder Ordner, auch ohne Endung
  oder als SCSS-Partial; ein Bezeichner (`camelCase`, `PascalCase`, `KONSTANTE`, `name()`) als Wort im Code. Befehle,
  Werte und Feldnamen prüft es nicht. Beispiele und Begriffe des Backends stehen mit Grund in `AUSNAHMEN` im Skript.
- Jede CSS-Variable `--app-…`, die der Code mit `var()` nutzt, gibt es: deklariert in `src/` oder im TypeScript
  gesetzt (`scripts/tokens-pruefen.mjs`, läuft vor `ng lint`). Ein unbekannter Name ist für den Browser kein Fehler,
  die Farbe fiele nach dem Umbenennen eines Tokens still weg. Ob die Farben zum Design System passen, prüft
  `npm run design:pruefen`.
- Die Übersetzungen sind vollständig (`scripts/texte-pruefen.mjs`, läuft vor `ng lint`): je Sprache aus
  `SPRACHEN` eine Datei, überall die Schlüssel von `de.json`, gültiges ICU mit denselben Platzhaltern, kein HTML und
  keine Formate (`{n, number}`) im Text ([Übersetzung](architektur.md#übersetzung)).
- Transloco und `intl-messageformat` nur in `core/sprache` (`no-restricted-syntax`): Texte nur über `TextPipe` und
  `SpracheZustand.text()`, die nur bekannte Schlüssel annehmen.
- `LOCALE_ID` nur in `app.config.ts` (`no-restricted-syntax`): Es kann sich zur Laufzeit nicht ändern; formatiert wird
  mit `FormatZustand` ([Format](architektur.md#format)).
- `big.js` nur in `core/dezimal/dezimal.ts` (`no-restricted-syntax`): Dezimalwerte bleiben Strings, und Rechnen ist Sache
  des Backends ([Geld](#geld)).
- Das Diagramm [Abhängigkeiten der Ordner](architektur.md#abhängigkeiten-der-ordner) passt zu den Importen
  (`scripts/diagramm-erzeugen.mjs`, gleicher Importgraph wie die Zyklenprüfung in `scripts/importgraph.mjs`). Nach
  einer neuen Abhängigkeit oder einem neuen Fachmodul `npm run doku:diagramm` ausführen und das Ergebnis einchecken.

Gemeinsame Testdaten mehrerer Specs stehen in `*-testdaten.ts` (nur in `tsconfig.spec.json`, nicht im App-Build),
z.&nbsp;B. `features/vertraege/formular/vertrag-testdaten.ts`.

### Design zuerst

Seiten und Verhalten entstehen im [Canvas „Haushaltsbuch“](https://claude.ai/artifact/1MUUwCGUPdDSQ15Ab5QzWb),
der Code folgt daraus (ADR 0020). Der Canvas hat je Bereich eine Seite (Anmeldung, Allgemein, Einstellungen, Verträge),
dazu „Querschnitt“ für Zustände über alle Seiten (Sitzung) und „Grundlagen“ mit den gemeinsamen Bausteinen. Auf jeder
Seite stehen die Abschnitte Ablauf, Fehler und Leer und Laden; das Handy-Artboard steht direkt unter dem breiten.
Bausteine eines Fachmoduls (z.&nbsp;B. Vertragsformular) stehen im Abschnitt „Bausteine“ seiner Seite.

Ein Screen-Artboard bindet Bausteine nur per `dc-import` ein und baut keinen nach, den es als Komponente gibt;
fehlt einer, kommt er zuerst ins Design System und als Artboard auf „Grundlagen“. Ein Zustand (Feldfehler,
Rückfrage, leer, 409 …) ist eine schmale Hülle, die den Screen einbindet und nur dessen Einstellungen setzt. Die Farb-Tokens `--app-*` in `src/styles.scss` sind genau die Farben
des [Design Systems „Haushaltsbuch“](https://claude.ai/artifact/1mDWVeKNzU1Mp3Co6TFD7H), mit denselben Namen; eine
neue Farbe oder ein neuer Baustein kommt zuerst dorthin. Logo, App-Icons und Symbole liegen in den Assets des Design
Systems (Symbole: 24er-Raster, Strich 2, unter 16&nbsp;px 2,5). `--app-trenner` rahmt einen Bereich,
`--app-trenner-innen` trennt darin. Tokens heißen nach ihrer Rolle, nicht nach dem Ort ihres ersten Einsatzes
(Regel im README des Design Systems); umbenannt wird in Design System, Canvas und Code in einem Schritt, ohne Aliase.

Anwendung und Canvas bleiben immer gleich: Muss der Code abweichen (Texte, Bedingungen, Layout), wird das Artboard
in derselben Änderung angepasst; ein Vermerk am Issue allein reicht nicht. Die Doku beschreibt Regeln und Gründe;
Werte wie Dauern, Breiten und Abstände stehen nur im Canvas und im Code, damit sie nicht an zwei Stellen
auseinanderlaufen ([`oberflaeche.md`](oberflaeche.md)).

### Canvas und Design System prüfen

Im Canvas stehen Farben nur als `var(--app-…, <Wert>)`: Der Canvas stellt die Tokens des Design Systems als
CSS-Variablen bereit, und sein Farbwähler schreibt sie so. Farben von SVGs stehen dafür in `style`, nicht in
Attributen wie `stroke="…"`. Abstände, Radien, Schriftgrößen und Deckkraft kommen nur aus den Skalen. Nach jeder Änderung am
Canvas oder am Design System den geänderten Stand laden (Ordner mit `project/`) und
`npm run design:pruefen -- <Ordner>` ausführen; das Skript prüft auch, dass `styles.scss` und `_masse.scss` zu den
Tokens passen. In der CI läuft es nicht, weil sie den Canvas nicht laden kann.

### Ohne UI-Bibliothek

Markup nach Design, Icons als Inline-SVG, die Schrift Manrope lokal aus `@fontsource-variable/manrope`, keine
Anfragen an Dritte (ADR 0016). Formularfelder und Buttons als Mixins in `shared/formular/_formular.scss`, Dialoge mit
dem Mixin `dialog` ([Layout und Navigation](oberflaeche.md#layout-und-navigation)).

Jedes `<select>` steht in `app-auswahl` (`shared/formular/auswahl.ts`): Sie zeichnet das Symbol „aufklappen“ statt
des Pfeils des Browsers, der je Browser dicht am Rand sitzt (Mixin `auswahl`). In der breiten Ansicht ist das
aufgeklappte Menü ein anpassbares select (`appearance: base-select`) wie der Baustein „Menü“, einmal global
(`auswahl-menue` in `styles.scss`); wo der Browser es nicht kann (Firefox) und in der schmalen Ansicht bleibt das Menü
bzw. Auswahlrad des Systems. Es bleibt ein echtes select: Tastatur, Screenreader und Formulare unverändert.

### Maße nur aus den Skalen

Schriftgrößen, Radien und Abstände (`gap`, `padding`, `margin`) kommen aus `src/styles/_masse.scss`
(`@use 'masse' as *;`, Include-Pfad `src/styles`) und heißen wie im Design System: `$abstand-1` bis `$abstand-12`
(Zahl × 4 px) und `$abstand-halb`, `$radius-klein` bis `$radius-pille`, `$schrift-klein` bis `$schrift-anzeige`.
Deckkraft (`opacity`) nur `$deckkraft-gedimmt` für alles, was gerade nicht gilt (gesperrt, ausgeschaltet, Inhalt, der
bei einem Wechsel neu lädt); 0 und 1 nur für Übergänge. Feste Werte nur für Ausnahmen mit Kommentar: 1-px-Linien,
Zeilenhöhen, Layoutmaße. Farben nur als `--app-*`.

## Namen und Sprache

Dieselben Regeln wie im Backend
([Namen und Sprache](https://github.com/bjoernb94/Haushaltsbuch-Backend/blob/main/docs/entwicklung.md#namen-und-sprache)),
mit den Begriffen aus dem
[Glossar](https://github.com/bjoernb94/Haushaltsbuch-Backend/blob/main/docs/glossar.md). Für die SPA heißt das:

- **Fachbegriffe deutsch** wie im Glossar, Umlaute umschrieben: Ordner, Routen, Klassen, Signale und Methoden
  (`features/vertraege`, `VertragService`, `komponentenFehler`, `zurueckZuEinstellungen()`). Ein Ordner unter
  `features/` heißt wie das Fachmodul im Backend; „Bereich“ nur für die Navigation (`bereichGuard`).
- **Technische Rollen als englische Endung** wie im Backend: `Service`, `Guard`, `Interceptor`, `Pipe`
  (`HaushaltService`, `ungespeichertGuard`, `authInterceptor`, `BetragPipe`); feste Namen aus Angular und
  Bibliotheken bleiben (`rxResource`, `canDeactivate`).
- **Rollen ohne Namen in Angular** heißen deutsch, als Endung der Klasse und als Suffix der Datei: `-seite.ts` für
  eine Seite einer Route (`LoginSeite`), `-dialog.ts`, `-kachel.ts`, `-zustand.ts` für eine Klasse, die Zustand hält
  (`HaushaltZustand`, `PreissteigerungZustand`), `-texte.ts` für Texte je Code, `-testdaten.ts` für gemeinsame Daten der Specs.
  Angular-Komponenten haben kein Suffix `.component` (Stil von Angular ab v20); Services `.service.ts`, Routen
  `.routes.ts`.
- **Bezeichner, Kommentare, Doku und Commits** sind deutsch, auch die Schlüssel der Übersetzung. Die Oberfläche
  gibt es auf Deutsch und Englisch ([Sprache der Oberfläche](#sprache-der-oberfläche)).
- **Neue Fachbegriffe** kommen erst ins Glossar im Backend, dann in den Code.

### Sprache der Oberfläche

Die Oberfläche gibt es auf Deutsch und Englisch, umschaltbar zur Laufzeit
([Übersetzung](architektur.md#übersetzung), ADR 0039). Deutsch ist die Quellsprache: Texte entstehen in
`core/sprache/texte/de.json` und kommen über ihren Schlüssel in Template (`TextPipe`) oder Code
(`SpracheZustand.text()`), nie als fester Text. Neue und geänderte Texte gehören sofort in beide Dateien. Schlüssel je Code
stehen als `Record` über den Typ in einer Datei mit Texten, so meldet der Compiler einen neuen Code ohne Text:
Feldregeln in `core/fehler/feldfehler-texte.ts`, Enums der Verträge in `features/vertraege/vertrag-texte.ts`. Namen
von Enums liegen unter `gemeinsam.*`, damit andere Clients sie übernehmen können. Sätze bleiben ein Schlüssel mit
Platzhaltern, statt im Code aus Teilen zusammengesetzt zu werden: Die Wortstellung ist je Sprache anders.

Gleiches heißt überall gleich, damit nichts nach zwei Dingen aussieht:

- Eine Komponente heißt überall wie im Hauptmenü (`core/komponenten/komponente.ts`), auch als Kachel der Startseite.
- Ein Wert, der allein steht (Zelle, Kachel, Zeile), beginnt groß, auch mit Präposition: „Seit …“, „Ab …“,
  „Endet am …“. Klein nur mitten im Satz.
- Kennzahlen tragen den vollen Namen („Kosten pro Monat“); Zeilen unter einer Überschrift, die ihn schon nennt
  (Tab „Kosten“), kürzen ihn („Pro Monat“).
- Die Version steht immer mit „v“ (`v0.2.2`) und auf jeder Seite nur einmal.

Zahlen, Geld und Datum formatiert `shared/format` mit `Intl` nach dem Format aus `FormatZustand`, Namen (Monate,
Währungen) folgen der Sprache ([Format](architektur.md#format)); `<html lang>` folgt der Sprache. `LOCALE_ID` steht
nur in `app.config.ts`, Lint verbietet es überall sonst; die Locale-Daten von Angular sind nicht eingebunden.

## Fachmodul anlegen

Ein neues Fachmodul (z.&nbsp;B. `finanzen` für die Finanzübersicht) folgt dem Muster von `features/vertraege/`:

- [ ] **Design:** Desktop- und Handy-Artboards im [Canvas](https://claude.ai/artifact/1MUUwCGUPdDSQ15Ab5QzWb) sind
      fertig (eigene Seite, Bausteine per `dc-import`), neue Farben oder Bausteine stehen zuerst im Design System.
- [ ] **Ordner:** `features/<modul>/` wie das Backend-Modul, darin oben Service, Routen und Texte, darunter ein
      Unterordner je Teil der Oberfläche (`liste/`, `details/`, `formular/`). Keine Datei über 400 Zeilen
      ([Was `npm run lint` prüft](#was-npm-run-lint-prüft)), Namen nach [Namen und Sprache](#namen-und-sprache).
- [ ] **Service ohne Daten** (ADR 0018): nur Aufrufe mit `HttpClient`, die Seite lädt beim Öffnen und nach
      Änderungen neu. Typen aus `core/api/api.ts`, nach einer API-Änderung `npm run api:typen`.
- [ ] **Routen:** lazy in `app.routes.ts` mit `bereichGuard('<KOMPONENTE>')`, jede Route mit Seitentitel
      (Schlüssel unter `seite.*`), Formulare mit `ungespeichertGuard` und per `loadComponent` in eigenen Chunks
      (ohne Preloading), damit Liste und Details nicht mit jedem Formular wachsen; Liste und Details importieren
      nichts aus `formular/`. Seiten, zu denen „Zurück“ führen kann, bekommen ihren Namen in `shared/herkunft`.
- [ ] **Zustände:** Laden, Fehler mit „Erneut versuchen“ und leer; Fehlertexte nach `code`
      ([Daten laden](architektur.md#daten-laden)).
- [ ] **Navigation:** `verfuegbar: true` und Icon (`KOMPONENTE_ICON`) in `core/komponenten`, Pfad in
      `shell/hauptmenue`.
- [ ] **Kachel auf der Startseite:** im eigenen Ordner `features/<modul>/kachel/` mit dem Rahmen `shared/kachel`
      (Kennzahlen mit dem Mixin `shared/kachel/kennzahl`), in `features/start/kacheln.ts` eintragen bzw. den
      Platzhalter dort ersetzen ([Kacheln der Startseite](architektur.md#kacheln-der-startseite)).
- [ ] **Tests:** Unit-Tests je Seite, Endpunkte in `backendSimulieren()` (`e2e/backend-mock.ts`, eigene Datei wie
      `e2e/vertraege-mock.ts`), E2E für Desktop und Handy ([Tests](tests.md)).
- [ ] **Barrierefreiheit:** jede Seite und jeder Zustand (leer, Ladefehler, Formular mit Fehlern, jeder Tab,
      Dialoge) als Szenario in `e2e-screenshots/szenarien.ts` ([Barrierefreiheit](tests.md#barrierefreiheit)).

## Abhängigkeiten aktualisieren

Dependabot (`.github/dependabot.yml`) öffnet Pull Requests für npm und Basis-Images wöchentlich, für GitHub Actions
monatlich, zusammengefasst in Gruppen (Angular, Lint, Test, übrige Minor- und Patch-Updates). Jeder läuft durch die
CI; scheitert einer, zeigt `npm run ci:fehler -- <pr>` den Grund ([Skripte](#skripte-für-den-ablauf)).

**Angular-Majors** schließt Dependabot aus (ebenso `angular-eslint` und Minor- und Major-Updates von TypeScript, das
Angular nur in bestimmten Versionen unterstützt). Sie kommen von Hand mit `ng update`, denn nur das führt die
Migrationen aus:

1. Branch mit `npm run ticket:starten -- chore …`, dann `npx ng update @angular/core @angular/cli` (bei Bedarf
   `angular-eslint` und `@angular/build` mit); TypeScript folgt dabei der Version, die Angular verlangt.
2. Verlangt die neue Version eine neuere Node.js, `.nvmrc` und das Basis-Image `node` im `Containerfile` mitziehen;
   die CI liest die Version aus `.nvmrc`.
3. `npm run format` (Migrationen formatieren `angular.json` und Code anders als Prettier), dann `npm run pruefen`.
   Der Build scheitert auch an Warnungen (`build:pruefen`): Wächst das initiale Bundle über die Warngrenze der
   Budgets in `angular.json`, ist das ein Befund, kein Grund, die Grenze anzuheben.
4. Was die Migrationen geändert haben, im PR nennen; ändert sich eine Regel der Doku (z.&nbsp;B. neue Defaults im
   Router), die Doku nachziehen.

## Arbeitsweise mit Git

Branches, Labels der Pull Requests, Issue- und PR-Vorlagen gelten für Backend und Frontend gleich und stehen im
Backend unter
[Arbeitsweise mit Git](https://github.com/bjoernb94/Haushaltsbuch-Backend/blob/main/docs/entwicklung.md#arbeitsweise-mit-git),
der Release unter [Veröffentlichen](../README.md#veröffentlichen). Im Frontend gilt zusätzlich:

- Ein Pull Request kommt nach `main`, sobald der [Pflicht-Check „CI ok“](#pflicht-check-ci-ok) grün ist; ein neuer
  Job der CI gehört in dessen `needs`.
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
  Canvas-Stand ([Canvas und Design System prüfen](#canvas-und-design-system-prüfen)).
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

## CI und Actions

Die CI (`.github/workflows/build.yml`) führt Lint, Formatprüfung, Production-Build, `npm audit` für die
Laufzeit-Abhängigkeiten, Unit- und E2E-Tests aus und baut, prüft und scannt das Image. Alle Prüfungen auf einmal
lokal: `npm run pruefen` ([Skripte](#skripte-für-den-ablauf)).

- **Build:** als `npm run build:pruefen` (`scripts/build-pruefen.sh`); er scheitert auch bei Warnungen, z.&nbsp;B.
  einem Budget über der Warngrenze in `angular.json`. `ng build` selbst scheitert nur über `maximumError`.
- **E2E:** fünf Jobs, Chromium mit Mobile Chrome, Firefox in zwei Teilen und WebKit mit Mobile Safari in zwei Teilen.
  Sie laufen im offiziellen Playwright-Image, in dem Browser und Systempakete schon installiert sind; seine Version
  liest die CI aus `package-lock.json`, sie folgt also jedem Update von Playwright. Das Image lädt nur der Job
  `playwright` von `mcr.microsoft.com` (die Registry hängt manchmal minutenlang, deshalb mit Zeitlimit und bis zu
  drei Versuchen) und legt es in den Actions-Cache, einmal pro Playwright-Version; alle anderen Jobs holen es von dort
  (`.github/actions/playwright-image`). Die E2E-Jobs starten es deshalb per `docker run` statt als `container:` des
  Jobs, denn der startet vor dem ersten Schritt.
- **Image:** Der Job baut das Container-Image, startet und prüft es ([Prüfung des Images](tests.md#prüfung-des-images))
  und scannt es ([Schwachstellen im Image](betrieb.md#schwachstellen-im-image)). Er läuft wegen Podman direkt auf dem
  Runner, die Prüfung startet Playwright aber im selben Image (`PLAYWRIGHT_IMAGE` für `npm run image:pruefen`). Der
  Release-Workflow prüft sein eigenes Image genauso, installiert also auch keine Systempakete per apt.
- **Ergebnisse:** im PR als eigene Checks („Ergebnisse Unit-Tests“, „Ergebnisse E2E …“ je Teil, „Ergebnisse
  Container-Image“) und im Summary des jeweiligen Jobs, auch bei grünem Build. Die Abdeckung der Unit-Tests steht im
  Check und im Job-Summary; den HTML-Bericht lädt die CI immer als Artefakt `abdeckung` hoch. Alle Tests schreiben
  JUnit nach `junit/`. Die Playwright-Berichte lädt die CI nur bei Fehlern hoch.
- **API-Typen:** Der Job „API-Typen gegen das Backend“ lädt `docs/openapi.json` vom `main` des Backends, führt
  `npm run api:typen` aus und vergleicht mit dem eingecheckten Stand. Weicht er ab, gibt er eine Warnung mit dem Diff
  im Job-Summary aus, bleibt aber grün und steht nicht in `needs` von „CI ok“: Das Backend darf vorauseilen
  ([API-Typen erzeugen](architektur.md#api-typen-erzeugen)).

Warum ein Lauf gescheitert ist, zeigt `npm run ci:fehler` ([Skripte](#skripte-für-den-ablauf)).

### Pflicht-Check „CI ok“

Pflicht für den Merge nach `main` ist nur der Check „CI ok“ (Ruleset „Main Protection“). Der Job wartet auf alle
anderen, läuft auch, wenn einer scheitert, und scheitert, sobald einer nicht erfolgreich war; übersprungen sein darf
nur das Image, wenn der Release-Workflow `build.yml` mit `ohne_image` aufruft. So muss das Ruleset nicht nachziehen,
wenn Jobs dazukommen oder die E2E-Tests anders aufgeteilt werden; ein neuer Job gehört aber in `needs` von „CI ok“.
Einzige Ausnahme ist „API-Typen gegen das Backend“, der nur warnt.

### Actions per Commit-SHA

Alle Actions in den Workflows sind per Commit-SHA eingebunden, mit der Version als Kommentar
(`actions/checkout@<sha> # v7.0.1`). Ein Tag wie `@v7` kann der Betreiber einer Action jederzeit auf anderen Code
umbiegen, ein Commit nicht; Dependabot hebt SHA und Kommentar zusammen an. `npm run lint` prüft das
(`scripts/actions-pruefen.mjs`); den SHA zu einem Tag liefert `gh api repos/<owner>/<repo>/commits/<tag> --jq .sha`.
