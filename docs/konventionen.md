# Konventionen

Regeln für den Code und Checkliste für einen neuen Fachbereich. ADR meint die
[Entscheidungen](architektur.md#entscheidungen) im Backend. Was `npm run lint` davon prüft, steht unter
[Was `npm run lint` prüft](#was-npm-run-lint-prüft).

## Fachliches

- **Keine fachlichen Berechnungen in der SPA** (ADR 0010): Die SPA formatiert nur. Status, Kosten, Termine und
  Sortierung kommen vom Backend. Prüfungen im Formular dienen nur der Bedienung, maßgeblich sind die Feldfehler des
  Backends ([Formularfehler](verhalten.md#formularfehler)).
- **Fehlertexte nach `code`** (ADR 0007): `core/fehler` liest nur `code` und `felder` aus der Fehlerantwort, die Texte
  stehen in der Seite, die den Fehler zeigt. `detail` ist nur für Entwickler und wird nie angezeigt. Was die Seite
  nicht selbst behandelt, geht über `core/fehler` ([Allgemeine Fehler](verhalten.md#allgemeine-fehler)).
- **Daten:** Fachliche Daten sind ISO-Daten ohne Uhrzeit, und „heute“ bestimmt das Backend. Ausnahme ist reine
  Anzeige ohne fachliche Bedeutung, z.&nbsp;B. der Monat in der Begrüßung: Sie darf aus dem Browser kommen.
- **Formatieren** von Geld und Datum über `shared/format` (`Intl` des Browsers), nicht mit `CurrencyPipe`,
  `DatePipe` oder `formatCurrency` von Angular: Die halten rund 19&nbsp;kB im initialen Bundle und brauchen
  `registerLocaleData`, das nicht eingerichtet ist.
- **409 `KONFLIKT`:** Eingaben verwerfen, neu laden, Info-Toast ([Konflikte](verhalten.md#konflikte-409)).

### Geld

Nie EUR annehmen (ADR 0030). Beträge innerhalb eines Vertrags sind reine Zahlen in seiner `waehrung` (Anzeige mit
`geldText()` bzw. `betrag: waehrung`), außerhalb (Summen der Übersicht, anstehende Kündigungen) ein `Betrag` mit
Währung. Summen über mehrere Fachobjekte stehen in der Währung des Haushalts, das Backend rechnet um (ADR 0033); die
SPA zeigt nur die Hinweise nach `umgerechnet`, `unvollstaendig` und `kursVom` (für Verträge `infoUmrechnung()`), an
jeder Kennzahl, weil die Flags für alle Summen einer Antwort gelten. Beträge einzelner Objekte bleiben in ihrer
Währung, nie umgerechnet. Die Beispielwerte der Platzhalter-Kacheln stehen in der Währung des Haushalts (bis zur
Antwort Euro).

Die Nachkommastellen je Währung kommen aus `Intl` (`core/waehrung`, ISK keine); Formulare prüfen die Regel
`Nachkommastellen` des Backends selbst (`nachkommastellenPruefen()`), immer mit der gewählten Währung. Namen der
Währungen („EUR – Euro“) stehen in `core/waehrung`, die Währung des Haushalts liefert `GET /api/haushalt`
(`core/haushalt`); die Seite, die sie braucht, lädt sie.

## Aufbau

- **Angular:** Standalone-Komponenten, Signals, `OnPush` und zoneless (ADR 0017); `strict` und `strictTemplates`
  sind an.
- **Fachbereich:** ein Ordner je Backend-Modul unter `features/` mit Service und Seiten, darin nach Bereich der
  Oberfläche gegliedert (`liste/`, `details/`, `formular/`), nicht nach Schicht
  ([Fachbereich anlegen](#fachbereich-anlegen)).
- **Services halten keine Fachdaten** (ADR 0018): Die Daten liegen in der Seite und werden beim Öffnen geladen, nach
  einer Änderung neu. So bleibt nach dem Abmelden nichts für den nächsten Nutzer im Speicher. Ausgenommen sind die
  Sitzungsdaten in `AuthService` (Nutzer) und `HaushaltZustand` (gebuchte Komponenten), der Systemstatus und das
  Meldungscenter (im `sessionStorage` des Tabs, beim Abmelden geleert).
- **Daten laden** mit `rxResource`, `geladen()` und `ladefehler()`; jede Seite mit Daten hat Lade-, Fehler- (mit
  „Erneut versuchen“) und Leerzustand ([Daten laden](architektur.md#daten-laden)).
- **Kein Import zwischen Fachbereichen:** Gemeinsames gehört nach `core/` oder `shared/`; die Startseite kennt die
  Fachbereiche nur über ihre Kacheln ([Kacheln der Startseite](architektur.md#kacheln-der-startseite)).
- **API-Typen** nur aus `core/api/api.ts`; die `*.generated.ts` nie von Hand ändern
  ([API-Typen und Prüfregeln](tests.md#api-typen-und-prüfregeln)).

### Was `npm run lint` prüft

Außer den Regeln von ESLint und angular-eslint (samt Template- und Barrierefreiheitsregeln):

- Höchstens 400 Zeilen je Datei unter `src/`, ohne Leer- und Kommentarzeilen (`max-lines`); Specs sind ausgenommen.
  Große Formulare je Tab aufteilen, Navigation oder Hilfsfunktionen in eigene Dateien.
- Kein unbehandeltes Promise (`no-floating-promises`, `no-misused-promises`, typbewusst über `projectService`): Was
  niemand abwartet, wird mit `void` markiert, z.&nbsp;B. `void this.router.navigate(…)`. Jede geprüfte `.ts`-Datei
  muss darum in einer tsconfig stehen (`tsconfig.json` verweist auf app, spec und e2e).
- Kein statischer Import aus einem anderen Fachbereich unter `features/` (`no-restricted-imports`, auch in Specs).
  Einzige Verbindung ist der dynamische Import der Kacheln in `features/start/kacheln.ts`, den die Regel nicht prüft.
- Keine Import-Zyklen unter `src/app` (`scripts/zyklen-pruefen.mjs`, läuft vor `ng lint`): `import type` zählt
  nicht. Bei einem Zyklus reine Funktionen ohne DI in eine eigene Datei ziehen, wie `core/fehler/fehler-text.ts`
  neben `allgemeiner-fehler.ts`.
- Jede GitHub Action unter `.github` per Commit-SHA mit Versionskommentar (`scripts/actions-pruefen.mjs`, läuft vor
  `ng lint`; siehe [Actions per Commit-SHA](tests.md#actions-per-commit-sha)).
- Jeder relative Link in den Markdown-Dateien des Repos zeigt auf eine vorhandene Datei und, mit `#`, auf eine
  vorhandene Überschrift (`scripts/links-pruefen.mjs`, läuft vor `ng lint`). Links nach außen prüft es nicht.

Gemeinsame Testdaten mehrerer Specs stehen in `*-testdaten.ts` (nur in `tsconfig.spec.json`, nicht im App-Build),
z.&nbsp;B. `features/vertraege/formular/vertrag-testdaten.ts`.

## Oberfläche

### Design zuerst

Seiten und Verhalten entstehen im [Canvas „Haushaltsbuch“](https://claude.ai/artifact/1MUUwCGUPdDSQ15Ab5QzWb)
(Seiten Anmeldung, Allgemein, Verträge mit Artboards für Desktop und 390&nbsp;px, Grundlagen mit den gemeinsamen
Bausteinen), der Code folgt daraus (ADR 0020). Die Farb-Tokens `--app-*` in `src/styles.scss` sind genau die Farben
des [Design Systems „Haushaltsbuch“](https://claude.ai/artifact/1mDWVeKNzU1Mp3Co6TFD7H), mit denselben Namen; eine
neue Farbe oder ein neuer Baustein kommt zuerst dorthin. Logo, App-Icons und Symbole liegen in den Assets des Design
Systems (Symbole: 24er-Raster, Strich 2, unter 16&nbsp;px 2,5). `--app-trenner` rahmt einen Bereich,
`--app-trenner-innen` trennt darin.

Anwendung und Canvas bleiben immer gleich: Muss der Code abweichen (Texte, Bedingungen, Layout), wird das Artboard
in derselben Änderung angepasst; ein Vermerk am Issue allein reicht nicht.

### Canvas und Design System prüfen

Im Canvas stehen Farben nur als `var(--app-…, <Wert>)`: Der Canvas stellt die Tokens des Design Systems als
CSS-Variablen bereit, und sein Farbwähler schreibt sie so. Farben von SVGs stehen dafür in `style`, nicht in
Attributen wie `stroke="…"`. Abstände, Radien und Schriftgrößen kommen nur aus den Skalen. Nach jeder Änderung am
Canvas oder am Design System den geänderten Stand laden (Ordner mit `project/`) und
`npm run design:pruefen -- <Ordner>` ausführen; das Skript prüft auch, dass `styles.scss` und `_masse.scss` zu den
Tokens passen. In der CI läuft es nicht, weil sie den Canvas nicht laden kann.

### Ohne UI-Bibliothek

Markup nach Design, Icons als Inline-SVG, die Schrift Manrope lokal aus `@fontsource-variable/manrope`, keine
Anfragen an Dritte (ADR 0016). Formularfelder und Buttons als Mixins in `shared/formular/_formular.scss`, Dialoge mit
dem Mixin `dialog` ([Layout und Navigation](verhalten.md#layout-und-navigation)).

Jedes `<select>` steht in `app-auswahl` (`shared/formular/auswahl.ts`): Sie zeichnet das Symbol „aufklappen“ statt
des Pfeils des Browsers, der je Browser dicht am Rand sitzt (Mixin `auswahl`). Ab 901 px ist das aufgeklappte Menü
ein anpassbares select (`appearance: base-select`) wie der Baustein „Menü“, einmal global (`auswahl-menue` in
`styles.scss`); wo der Browser es nicht kann (Firefox) und bis 900 px bleibt das Menü bzw. Auswahlrad des Systems.
Es bleibt ein echtes select: Tastatur, Screenreader und Formulare unverändert.

### Maße nur aus den Skalen

Schriftgrößen, Radien und Abstände (`gap`, `padding`, `margin`) kommen aus `src/styles/_masse.scss`
(`@use 'masse' as *;`, Include-Pfad `src/styles`) und heißen wie im Design System: `$abstand-1` bis `$abstand-12`
(Zahl × 4 px) und `$abstand-halb`, `$radius-klein` bis `$radius-pille`, `$schrift-klein` bis `$schrift-anzeige`.
Feste Werte nur für Ausnahmen mit Kommentar: 1-px-Linien, Zeilenhöhen, Layoutmaße. Farben nur als `--app-*`.

## Fachbereich anlegen

Ein neuer Bereich (z.&nbsp;B. Finanzübersicht) folgt dem Muster von `features/vertraege/`:

- [ ] **Design:** Desktop- und 390-px-Artboards im [Canvas](https://claude.ai/artifact/1MUUwCGUPdDSQ15Ab5QzWb) sind
      fertig, neue Farben oder Bausteine stehen zuerst im Design System.
- [ ] **Ordner:** `features/<modul>/` wie das Backend-Modul, darin oben Service, Routen und Texte, darunter ein
      Unterordner je Bereich der Oberfläche (`liste/`, `details/`, `formular/`). Keine Datei über 400 Zeilen
      ([Was `npm run lint` prüft](#was-npm-run-lint-prüft)).
- [ ] **Service ohne Daten** (ADR 0018): nur Aufrufe mit `HttpClient`, die Seite lädt beim Öffnen und nach
      Änderungen neu. Typen aus `core/api/api.ts`, nach einer API-Änderung `npm run api:typen`.
- [ ] **Routen:** lazy in `app.routes.ts` mit `bereichGuard('<KOMPONENTE>')`, jede Route mit Seitentitel
      (`'<Seite> – Haushaltsbuch'`), Formulare mit `ungespeichertGuard` und per `loadComponent` in eigenen Chunks
      (ohne Preloading), damit Liste und Details nicht mit jedem Formular wachsen; Liste und Details importieren
      nichts aus `formular/`. Seiten, zu denen „Zurück“ führen kann, bekommen ihren Namen in `shared/herkunft`.
- [ ] **Zustände:** Laden, Fehler mit „Erneut versuchen“ und leer; Fehlertexte nach `code`
      ([Daten laden](architektur.md#daten-laden)).
- [ ] **Navigation:** `verfuegbar: true` in `core/komponenten`, Pfad und Icon in `shell/hauptmenue`.
- [ ] **Kachel auf der Startseite:** im eigenen Ordner `features/<modul>/kachel/` mit dem Rahmen `shared/kachel`
      (Kennzahlen mit dem Mixin `shared/kachel/kennzahl`), in `features/start/kacheln.ts` eintragen bzw. den
      Platzhalter dort ersetzen ([Kacheln der Startseite](architektur.md#kacheln-der-startseite)).
- [ ] **Tests:** Unit-Tests je Seite, Endpunkte in `backendSimulieren()` (`e2e/backend-mock.ts`, eigene Datei wie
      `e2e/vertraege-mock.ts`), E2E für Desktop und 390 px ([Tests](tests.md)).
- [ ] **Barrierefreiheit:** jede Seite und jeder Zustand (leer, Ladefehler, Formular mit Fehlern, jeder Tab,
      Dialoge) als Szenario in `e2e-screenshots/szenarien.ts` ([Barrierefreiheit](tests.md#barrierefreiheit)).
