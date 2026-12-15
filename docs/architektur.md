# Architektur

Aufbau der SPA: Schichten, Zustand, Datenfluss, Anmeldung und Sitzung, Komponenten und wie Seiten laden. Das
Verhalten der Oberfläche steht in [`verhalten.md`](verhalten.md), die Regeln für Code in
[`konventionen.md`](konventionen.md), Tests und CI in [`tests.md`](tests.md). Die Gründe stehen in den
[Entscheidungen](#entscheidungen) im Backend.

## Überblick

Die SPA spricht nur mit dem
[Haushaltsbuch-Backend](https://github.com/bjoernb94/Haushaltsbuch-Backend); Endpunkte, Fehlercodes und
Datenformate stehen in dessen [`docs/api.md`](https://github.com/bjoernb94/Haushaltsbuch-Backend/blob/main/docs/api.md),
das Gesamtbild in [`docs/architektur.md`](https://github.com/bjoernb94/Haushaltsbuch-Backend/blob/main/docs/architektur.md).
Das Backend übernimmt die Anmeldung und rechnet alles Fachliche, die SPA formatiert nur (ADR 0010). Ausgeliefert
wird sie mit nginx auf demselben Origin wie die API ([Betrieb](betrieb.md#container)).

Angular mit Standalone-Komponenten, Signals, `OnPush` und zoneless (ADR 0017), `strict` und `strictTemplates`;
keine UI-Bibliothek (ADR 0016). Das Design im Canvas „Haushaltsbuch“ ist maßgeblich (ADR 0020, siehe
[Konventionen](konventionen.md#design-zuerst)).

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
    komponenten/ Komponenten mit Titel, Icon und verfuegbar
    pruefung/    Feldregeln aus der OpenAPI anwenden (anfragePruefen)
    sitzung/     Restzeit, Verlängern, Ablauf, Abstimmung der Tabs
    systemstatus/  Erreichbarkeit der Dienste, Wechselkurse der EZB
    ungespeichert/ ungespeicherte Eingaben, Guard und Rückfrage
    version/     Version und Umgebung von Frontend und Backend
    waehrung/    Namen und Nachkommastellen der Währungen
  features/    Seiten, lazy geladen, je Backend-Modul ein Ordner
    anmeldung/   login/, registrierung/ (Schritt 1), haushalt-einrichten/ (Schritt 2), anmelde-rahmen/
    einstellungen/ Einstellungen mit den Unterseiten profil/, waehrung/ und komponenten/
    rechtliches/ Impressum und Datenschutz, mit und ohne Session erreichbar
    start/       Startseite: kacheln.ts und die Platzhalter-Kacheln noch nicht verfügbarer Bereiche
    vertraege/   oben Service, Routen und Texte, darunter liste/, details/, formular/ und kachel/
  shared/      Bausteine für mehrere Bereiche: Toasts, Dialoge, Chips, Format, Formular, Kopf- und Fußzeile,
               Glocke, Herkunft, Hinweis-Box, Kachel, Nutzermenü, Seitenaktionen, Zurück-Link, Zustände …
  shell/       Rahmen der angemeldeten Bereiche: hauptmenue/ (Seitenleiste, Tab-Leiste), sitzung/ (Dialoge)
src/styles.scss          Farb-Tokens (--app-*) und Grundstile
src/styles/_masse.scss   Skalen für Schrift, Radien und Abstände
src/styles/_dialog.scss  Mixin für Dialoge
```

- **`core/`** hat keine Oberfläche. Die Services sind HTTP-Zugriffe ohne Fachdaten; welche Zustand halten, steht
  unter [Zustand](#zustand).
- **`features/`** hat einen Ordner je Backend-Modul, dazu `anmeldung/`, `start/`, `einstellungen/` und
  `rechtliches/`. Kein Fachbereich importiert statisch aus einem anderen; die Startseite kennt sie nur über
  [`kacheln.ts`](#kacheln-der-startseite). Aufbau eines Fachbereichs:
  [Fachbereich anlegen](konventionen.md#fachbereich-anlegen).
- **`shared/`** hat Bausteine, die mehrere Bereiche nutzen; Kopf- und Fußzeile auch Impressum und Datenschutz.
- **`shell/`** ist der Rahmen der angemeldeten Seiten und lazy geladen, Login und Registrierung laden ihn nicht.
  Er hat die Uhr der Sitzung, den Dialog für ungespeicherte Eingaben und das Layout
  ([Layout und Navigation](verhalten.md#layout-und-navigation)).

## Zustand

Services halten keine Daten eines Nutzers oder Haushalts
([ADR 0018](https://github.com/bjoernb94/Haushaltsbuch-Backend/blob/main/docs/entscheidungen/0018-services-halten-keine-fachdaten.md)
mit seiner Ergänzung): Die Seite lädt sie beim Öffnen und nach jeder Änderung neu ([Daten laden](#daten-laden)),
so bleibt nach dem Abmelden nichts für den nächsten Nutzer im Speicher. Die Regel gilt für alle Services, nicht nur
in `features/`.

- **Daten eines Nutzers oder Haushalts** halten nur `AuthService` (angemeldeter Nutzer), `HaushaltZustand`
  (gebuchte Komponenten) und das Meldungscenter (`Benachrichtigungen`). Abmelden leert sie. Das Meldungscenter liegt
  im `sessionStorage` des Tabs, gebunden an den angemeldeten Nutzer; als einziges übersteht es das Neuladen und
  steht deshalb in der Datenschutzerklärung ([Benachrichtigungen](verhalten.md#benachrichtigungen)).
- **Zustand ohne Nutzer** dürfen Services halten: Zustand der Oberfläche (`UngespeicherteEingaben`,
  `Seitenaktionen`), Ablauf der Sitzung (`Sitzung`) und Angaben zur Instanz (`SystemstatusService`,
  `VersionService`, `InstanzService`).

Ein neuer Service mit Zustand ohne Nutzer braucht keinen Eintrag; soll einer Daten eines Nutzers oder Haushalts
halten, ist das eine neue Ausnahme im ADR und hier, und der Service wird beim Abmelden geleert.

## Datenfluss

- **API-Typen** kommen aus der OpenAPI-Beschreibung des Backends (ADR 0013): `core/api/api.generated.ts`, erzeugt
  mit `npm run api:typen` ([API-Typen](tests.md#api-typen-und-prüfregeln)), sprechende Namen in `core/api/api.ts`.
  HTTP bleibt `HttpClient` mit Interceptors, einen erzeugten Client gibt es nicht.
- **Services** rufen nur auf; die Seite lädt beim Öffnen und nach Änderungen neu ([Daten laden](#daten-laden)).
- **Fehler** kommen als `ProblemDetail` mit `code` (ADR 0007). `core/fehler` liest nur `code` und `felder`; die
  Seite, die den Fehler zeigt, hat die Texte ([Allgemeine Fehler](verhalten.md#allgemeine-fehler)).
- **Feldregeln** prüft die SPA vor dem Absenden mit den Regeln aus der OpenAPI ([Prüfregeln](#prüfregeln)),
  maßgeblich bleiben die Feldfehler des Backends ([Formularfehler](verhalten.md#formularfehler)).
- **CSRF:** Angular schickt den Header `X-XSRF-TOKEN` aus dem Cookie `XSRF-TOKEN` mit, nur bei relativen URLs;
  deshalb laufen alle Aufrufe über `/api`.

### Prüfregeln

`core/api/pruefregeln.generated.ts` enthält die Feldregeln jeder Anfrage aus `x-regeln` der OpenAPI (ADR 0025),
Schlüssel ist der Feldpfad wie im Feldfehler, Einträge einer Liste mit `[]` (`preise[].betrag.wert`). Erzeugt wird
die Datei mit den API-Typen ([API-Typen und Prüfregeln](tests.md#api-typen-und-prüfregeln)).

`core/pruefung` prüft damit eine Anfrage vor dem Absenden: `anfragePruefen('VertragAnfrage', anfrage)` liefert
Feldfehler im selben Format wie `felder` einer Antwort `VALIDIERUNG`, mit Index im Pfad (`preise[2].gueltigAb`).
Texte mit `x-bereinigt` bereinigt sie vorher wie das Backend (Leerraum am Rand wie `strip()` in Java, geschützte
Leerzeichen bleiben, leer wird `null`); alle anderen Felder prüft sie, wie sie sind, auch das Passwort
(`x-unbereinigt`). Felder eines fehlenden Objekts prüft sie nicht, wie `@Valid`. Kommt im Backend ein neuer `code`
dazu, kompiliert die SPA erst, wenn `core/pruefung` ihn kennt.

Nicht geprüft werden Enums (ein unbekannter Wert ist im Backend `ANFRAGE_UNGUELTIG`, kein Feldfehler; die Formulare
bieten nur gültige Werte an) und Regeln über mehrere Felder; die meldet nur das Backend.

## Daten laden

Eine Seite lädt mit `rxResource` über die Services (#256), nicht mit `httpResource` und nicht mit eigenem
Signalpaar und `subscribe()`; mehrere Aufrufe zusammen über `forkJoin({ … })` im `stream`.
`shared/zustaende/ladezustand.ts` macht daraus die Signale des Templates: `geladen(resource)` ist der zuletzt
geladene Stand (vor dem ersten `null`), bleibt beim Neuladen und nach einem Fehler stehen und wirft anders als
`value()` nie; `ladefehler(resource)` ist der Satz aus `fehlerGrund()`, während eines neuen Versuchs `null`. Das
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
- Formulare übernehmen den geladenen Stand in einem `effect` ins `FormControl`; die Antwort des Speicherns geht mit
  `ladung.set(antwort)` in die Resource, so gilt sie als neuer Stand (Währung, Komponenten). Was auch nach dem
  Verlassen der Seite noch ankommen muss (Komponenten an `HaushaltZustand`), ruft die Antwort des Speicherns selbst
  auf: Nach dem Zerstören nimmt die Resource nichts mehr an.
- Schreibende Aufrufe (Speichern, Löschen) bleiben `subscribe()`.
- Nicht `httpResource`: Die Services bleiben die API-Schicht (ADR 0018), Specs mocken sie weiter per `useValue`.

Jede Seite mit Daten hat Lade-, Fehler- und Leerzustand. Den Fehler zeigt `shared/hinweis-box` mit
`aktionText="Erneut versuchen"` und `(aktion)`; der Knopf steht dann neben der Box. Wie Specs mit einer ladenden
Resource umgehen: [Unit-Tests](tests.md#unit-tests).

## Anmeldung und Sitzung

Es gibt keine Weiterleitung zu Keycloak: Login und Registrierung sind eigene Seiten der SPA, die SPA hält nur das
Session-Cookie (ADR 0002, 0009).

| Aufruf                               | Zweck                                                |
| ------------------------------------ | ---------------------------------------------------- |
| `POST /api/anmeldung`                | Login mit E-Mail und Passwort, Backend setzt Session |
| `POST /api/registrierung`            | Konto anlegen, danach direkt angemeldet              |
| `POST /api/haushalt`                 | Haushalt einrichten (Schritt 2 der Registrierung)    |
| `POST /api/abmeldung`                | Abmelden                                             |
| `POST /api/sitzung/verlaengern`      | Sitzung sofort verlängern (204)                      |
| `GET /api/nutzer/ich`                | Status: angemeldet (Profil) oder 401                 |
| `GET /api/haushalt`                  | Haushalt: Währung, gebuchte Komponenten, `version`   |
| `POST /api/nutzer/ich/loeschung`     | Konto löschen, bestätigt mit dem Passwort            |
| `GET /api/nutzer/passwortrichtlinie` | Regeln für Passwörter (öffentlich)                   |
| `GET /actuator/health/systemstatus`  | Erreichbarkeit von Datenbank und Anmeldeserver       |
| `GET /actuator/health/wechselkurse`  | Stand der Wechselkurse der EZB (Einstellungen)       |
| `GET /actuator/info`                 | Version und Umgebung des Backends (öffentlich)       |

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

Eine Sitzung läuft nach 30&nbsp;Minuten ohne Aktivität ab (das Kürzere aus Session-Timeout und _SSO Session Idle_)
und spätestens nach _SSO Session Max_ (10&nbsp;h), siehe `docs/api.md` und ADR&nbsp;0029 im Backend. Jede Antwort
unter `/api/**` mit Session trägt die Restzeit in Sekunden: `Sitzung-Rest` (Inaktivität) und `Sitzung-Max-Rest`
(festes Ende). Einen Abfrage-Endpunkt gibt es nicht, jeder Request verlängert die Sitzung. Deshalb macht die SPA
**keine `/api/**`-Abfragen ohne Zutun des Nutzers** (kein regelmäßiges Nachladen); `/actuator/**` verlängert nichts.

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
  Zeitlimit. Die Seite dahinter ist weichgezeichnet (`::backdrop`, `blur(20px)`) und inert; die Eingaben bleiben
  im Speicher, kein `sessionStorage`. Fehler am Feld, Fehler ohne Feld als Toast. „Abmelden“ verwirft ohne
  Rückfrage.
- **Mehrere Tabs** stimmen sich per `BroadcastChannel` ab: neue Restzeit, Abmelden bzw. Ablauf und erneutes
  Anmelden gelten in allen Tabs desselben Browsers.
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
Antwort „Unbekannt“ wie die Währung. Die EZB sperrt nichts, sie gehört im Backend bewusst nicht zum Systemstatus.

### Version und Umgebung

Login und Registrierung, ohne Session auch Impressum und Datenschutz, zeigen in der Fußzeile die Version des
Frontends (aus der `package.json`, fehlt nie) und die Umgebung (Stage) des Backends aus `/actuator/info`; in der
Shell zeigen sie nur die Einstellungen. Außerhalb von `PROD` steht über jeder Seite ein Streifen, seine Höhe in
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
UTF-16-Zeichen, Buchstaben und Ziffern nach Unicode). Am Feld steht die erste verletzte Regel. Entscheidend bleibt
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
  und zeigen ihre Platzhalter-Kachel (Startseite), auch wenn sie ausgeschaltet sind. `bereichGuard` leitet alles
  andere zur Startseite um.
- Scheitert das Laden, bleibt der Nutzer angemeldet; die Shell zeigt einen Hinweis mit „Erneut versuchen“ und keine
  Bereiche in der Navigation.
- Bei 403 `KEIN_ZUGRIFF` lädt der `authInterceptor` die Komponenten neu und geht zur Startseite; scheitern mehrere
  Anfragen gleichzeitig, teilen sie sich ein Neuladen und eine Navigation.
- Die Seite Komponenten in den Einstellungen gibt jede Antwort an `HaushaltZustand.uebernehmen()`, damit Navigation
  und Startseite ohne eigene Anfrage passen ([Einstellungen](verhalten.md#einstellungen)).

### Kacheln der Startseite

Die Startseite kennt die Fachbereiche nur über `features/start/kacheln.ts`: je Komponente eine Kachel, geladen per
`laden: () => import('…').then((m) => m.…)` und gezeigt über `NgComponentOutlet`. Die Kachel liegt im Fachbereich
(`features/<modul>/kachel/`) im Rahmen `shared/kachel`, lädt ihre Daten selbst und hat Lade- und Fehlerzustand.
Solange der Code der Kachel lädt, zeigt der Rahmen „Wird geladen …“, scheitert das Laden, die Hinweis-Box mit
„Erneut versuchen“. Den dynamischen Import prüft `no-restricted-imports` nicht; er ist die einzige Verbindung
zwischen Fachbereichen. Platzhalter-Kacheln noch nicht verfügbarer Bereiche liegen in `features/start/`, bis es den
Fachbereich gibt.

## Entscheidungen

Die Architekturentscheidungen (ADRs) für Backend und Frontend stehen im Backend unter
[`docs/entscheidungen`](https://github.com/bjoernb94/Haushaltsbuch-Backend/tree/main/docs/entscheidungen)
(ADR 0021). Für das Frontend sind diese wichtig:

| ADR                                                                                                                                 | Kurz                                                                                                  |
| ----------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| [0002](https://github.com/bjoernb94/Haushaltsbuch-Backend/blob/main/docs/entscheidungen/0002-anmeldung-ueber-backend.md)            | Die SPA schickt E-Mail und Passwort ans Backend und hält nur das Session-Cookie, keine Weiterleitung. |
| [0003](https://github.com/bjoernb94/Haushaltsbuch-Backend/blob/main/docs/entscheidungen/0003-komponenten-statt-keycloak-rollen.md)  | Gebuchte Komponenten stehen in der Datenbank; das Backend prüft sie je Pfad (403 `KEIN_ZUGRIFF`).     |
| [0007](https://github.com/bjoernb94/Haushaltsbuch-Backend/blob/main/docs/entscheidungen/0007-fehler-als-problemdetail-mit-code.md)  | Fehler als `ProblemDetail` mit stabilem `code` und `felder`; `detail` ist nur für Entwickler.         |
| [0009](https://github.com/bjoernb94/Haushaltsbuch-Backend/blob/main/docs/entscheidungen/0009-nur-session-anmeldung.md)              | Nur Session-Anmeldung, keine Bearer-Tokens.                                                           |
| [0010](https://github.com/bjoernb94/Haushaltsbuch-Backend/blob/main/docs/entscheidungen/0010-berechnungen-nur-im-backend.md)        | Fachliche Berechnungen nur im Backend; die SPA formatiert nur.                                        |
| [0012](https://github.com/bjoernb94/Haushaltsbuch-Backend/blob/main/docs/entscheidungen/0012-konflikterkennung-per-version.md)      | Veraltete `version` beim Speichern oder Löschen ergibt 409 `KONFLIKT`.                                |
| [0013](https://github.com/bjoernb94/Haushaltsbuch-Backend/blob/main/docs/entscheidungen/0013-openapi-als-vertrag-mit-der-spa.md)    | Die OpenAPI-Beschreibung ist der Vertrag mit der SPA; die Typen werden daraus erzeugt.                |
| [0016](https://github.com/bjoernb94/Haushaltsbuch-Backend/blob/main/docs/entscheidungen/0016-oberflaeche-ohne-ui-bibliothek.md)     | Keine UI-Bibliothek: Markup nach Design, Inline-SVG, Schrift lokal.                                   |
| [0017](https://github.com/bjoernb94/Haushaltsbuch-Backend/blob/main/docs/entscheidungen/0017-standalone-signals-onpush-zoneless.md) | Standalone-Komponenten, Signals, `OnPush` und zoneless.                                               |
| [0018](https://github.com/bjoernb94/Haushaltsbuch-Backend/blob/main/docs/entscheidungen/0018-services-halten-keine-fachdaten.md)    | Services halten keine Fachdaten; die Seite lädt beim Öffnen und nach Änderungen neu.                  |
| [0019](https://github.com/bjoernb94/Haushaltsbuch-Backend/blob/main/docs/entscheidungen/0019-auslieferung-ueber-nginx.md)           | Auslieferung mit nginx auf demselben Origin wie die API, strenge CSP.                                 |
| [0020](https://github.com/bjoernb94/Haushaltsbuch-Backend/blob/main/docs/entscheidungen/0020-design-zuerst.md)                      | Design zuerst: Der Canvas ist maßgeblich, der Code folgt.                                             |
| [0021](https://github.com/bjoernb94/Haushaltsbuch-Backend/blob/main/docs/entscheidungen/0021-doku-im-repo.md)                       | Dokumentation im Repo, kein Wiki.                                                                     |
| [0024](https://github.com/bjoernb94/Haushaltsbuch-Backend/blob/main/docs/entscheidungen/0024-validierung.md)                        | Nur gültige Daten in der Datenbank; das Backend lehnt ab, statt zu korrigieren.                       |
| [0025](https://github.com/bjoernb94/Haushaltsbuch-Backend/blob/main/docs/entscheidungen/0025-validierung-in-der-spa.md)             | Die SPA prüft Feldregeln aus der OpenAPI vorab und zeigt alle Fehler einheitlich.                     |
| [0026](https://github.com/bjoernb94/Haushaltsbuch-Backend/blob/main/docs/entscheidungen/0026-passwortrichtlinie-aus-keycloak.md)    | Die Passwortregeln kommen aus Keycloak, die SPA hat nur Texte und Prüfungen.                          |
| [0027](https://github.com/bjoernb94/Haushaltsbuch-Backend/blob/main/docs/entscheidungen/0027-fehlercodes-in-der-openapi.md)         | Jeder Endpunkt listet seine Fehlercodes in der OpenAPI (Typ `Fehlercode`).                            |
| [0029](https://github.com/bjoernb94/Haushaltsbuch-Backend/blob/main/docs/entscheidungen/0029-restzeit-der-sitzung-als-header.md)    | Restzeit der Sitzung als Header; keine `/api/**`-Abfragen ohne Zutun des Nutzers.                     |
| [0030](https://github.com/bjoernb94/Haushaltsbuch-Backend/blob/main/docs/entscheidungen/0030-waehrung-je-haushalt.md)               | Währung je Haushalt, Ausnahmen je Fachobjekt; nie EUR annehmen.                                       |
| [0032](https://github.com/bjoernb94/Haushaltsbuch-Backend/blob/main/docs/entscheidungen/0032-registrierung-in-zwei-schritten.md)    | Registrierung in zwei Schritten; ein Nutzer ohne Haushalt ist gültig.                                 |
| [0033](https://github.com/bjoernb94/Haushaltsbuch-Backend/blob/main/docs/entscheidungen/0033-summen-in-der-haushaltswaehrung.md)    | Summen in der Haushaltswährung, umgerechnet vom Backend; die SPA zeigt nur die Hinweise.              |
| [0034](https://github.com/bjoernb94/Haushaltsbuch-Backend/blob/main/docs/entscheidungen/0034-haushalt-als-eine-ressource.md)        | Der Haushalt ist eine Ressource mit einer `version` für Währung und Komponenten.                      |

Eine neue Entscheidung, auch eine nur für das Frontend, kommt als neuer Eintrag ins Backend.
