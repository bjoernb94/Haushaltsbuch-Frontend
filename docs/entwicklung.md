# Entwicklung

Aufbau und Verhalten der SPA, Tests und CI, Arbeitsweise und Konventionen. Starten, Befehle und
Projektstruktur stehen im [README](../README.md).

## Anmeldung

Es gibt keine Weiterleitung zu Keycloak: Login und Registrierung sind eigene Seiten der SPA.
Alle Endpunkte, Fehlercodes und Datenformate stehen in
[`docs/api.md`](https://github.com/bjoernb94/Haushaltsbuch-Backend/blob/main/docs/api.md) im
Backend, die Gründe in den
[Entscheidungen](https://github.com/bjoernb94/Haushaltsbuch-Backend/tree/main/docs/entscheidungen)
(ADRs).

| Aufruf                              | Zweck                                                |
| ----------------------------------- | ---------------------------------------------------- |
| `POST /api/anmeldung`               | Login mit E-Mail und Passwort, Backend setzt Session |
| `POST /api/registrierung`           | Konto anlegen, danach direkt angemeldet              |
| `POST /api/haushalt`                | Haushalt einrichten (Schritt 2 der Registrierung)    |
| `POST /api/abmeldung`               | Abmelden                                             |
| `POST /api/sitzung/verlaengern`     | Sitzung sofort verlängern (204)                      |
| `GET /api/nutzer/ich`               | Status: angemeldet (Profil) oder 401                 |
| `GET /api/haushalt`                 | Haushalt: Währung, gebuchte Komponenten, `version`   |
| `POST /api/nutzer/ich/loeschung`    | Konto löschen, bestätigt mit dem Passwort            |
| `GET /actuator/health/systemstatus` | Erreichbarkeit von Datenbank und Anmeldeserver       |
| `GET /actuator/health/wechselkurse` | Stand der Wechselkurse der EZB (Einstellungen)       |

- `AuthService` (`core/auth`) hält den angemeldeten Nutzer als Signal, sonst nur An- und Abmelden, Registrierung,
  Passwortrichtlinie und Sitzung. Die Guards schicken
  Abgemeldete zum Login (mit `returnUrl`) und Angemeldete von Login und Registrierung zur
  Startseite.
- Die Registrierung hat zwei Schritte (ADR 0032 und 0034 im Backend): `/registrierung` legt nur das Konto an und meldet
  an, `/haushalt-einrichten` (`features/anmeldung/haushalt-einrichten`, im Anmelde-Rahmen, nicht in der Shell) richtet
  den Haushalt mit Währung und Komponenten ein. Ein Konto ohne Haushalt ist ein gültiger Zwischenzustand: Liefert `GET
/api/haushalt` 404 `KEIN_HAUSHALT`, ist `ohneHaushalt` gesetzt (kein Ladefehler). Dann schickt `haushaltGuard` jede
  Seite der Shell und `abgemeldetGuard` Login und Registrierung zu Schritt 2, `ohneHaushaltGuard` umgekehrt Schritt 2
  mit Haushalt zur Startseite; so landet auch ein Login dort, die `returnUrl` entfällt. Nach dem Einrichten übernimmt
  `HaushaltZustand.einrichten()` die Komponenten aus der Antwort (bei 409 `KONFLIKT`, den Haushalt gibt es schon,
  lädt er sie), dann geht die Seite zur Startseite. Schritt 2 hat keine
  Uhr der Sitzung: Ein 401 führt zum Login mit Rücksprung, die Auswahl geht verloren. Das Nutzermenü (Impressum,
  Datenschutz) zeigt ohne Haushalt keine „Einstellungen“.
- Der `authInterceptor` gibt die Restzeit der Sitzung aus jeder Antwort unter `/api/**` an `core/sitzung`
  (siehe „Ablauf der Sitzung“). Bei 401 läuft derselbe Ablauf wie bei 0. Aufrufe, bei denen 401 erwartet ist
  (Login, Statusabfrage), setzen dafür `OHNE_ANMELDE_UMLEITUNG`. Auf `/login` leitet er nicht erneut um, damit
  ein weiteres 401 die `returnUrl` nicht überschreibt.
- Die gebuchten Komponenten hält `HaushaltZustand` (`core/haushalt/haushalt-zustand.ts`): `komponenten`,
  `komponentenFehler(Grund)`, `ohneHaushalt`, `laden()`, `uebernehmen()`, `einrichten()`, `zuruecksetzen()`.
  `AuthService` lädt sie mit dem Nutzer (`GET /api/haushalt`) und setzt sie mit ihm zurück; der Zustand kennt
  `AuthService` nicht. `HaushaltService` bleibt der zustandslose HTTP-Zugriff. Die Navigation verlinkt nur
  gebuchte, verfügbare Bereiche; ausgeschaltete stehen ausgegraut als „Ausgeschaltet“ ohne Link da. Noch nicht
  verfügbare bleiben „Demnächst verfügbar“ (Menü) und zeigen ihre Platzhalter-Kachel (Startseite), auch wenn sie
  ausgeschaltet sind. `bereichGuard` leitet alles
  andere zur Startseite um. Scheitert das Laden, zeigt die Shell einen Hinweis mit „Erneut
  versuchen“. Bei 403 `KEIN_ZUGRIFF` lädt der `authInterceptor` die Komponenten neu und geht zur
  Startseite; scheitern mehrere Anfragen gleichzeitig, teilen sie sich ein Neuladen und eine Navigation.
- CSRF: Angular schickt den Header `X-XSRF-TOKEN` aus dem Cookie `XSRF-TOKEN` mit (nur bei
  relativen URLs, deshalb laufen alle Aufrufe über `/api`).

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
  Info-Box „Deine Sitzung ist abgelaufen. …“ (kein Toast), danach zurück. Das Center wird nur ausgeblendet.
- **Mit ungespeicherten Eingaben** bleibt die Seite stehen: Dialog „Deine Sitzung ist abgelaufen“
  (`shell/sitzung/sitzung-anmelden`) mit fester E-Mail-Adresse (`autocomplete="username"`) und Passwort, ohne
  Zeitlimit. Die Seite dahinter ist weichgezeichnet (`::backdrop`, `blur(20px)`) und inert; die Eingaben bleiben
  im Speicher, kein `sessionStorage`. Fehler am Feld, Fehler ohne Feld als Toast. „Abmelden“ verwirft ohne
  Rückfrage.
- **Mehrere Tabs** stimmen sich per `BroadcastChannel` ab: neue Restzeit, Abmelden bzw. Ablauf und erneutes
  Anmelden gelten in allen Tabs desselben Browsers.
- **401** ohne erwartete Antwort löst denselben Ablauf aus; `fehlerMelden()` zeigt für `NICHT_ANGEMELDET` keinen
  Fehler-Toast.

Im E2E-Mock trägt jede Antwort unter `/api` die Header (`backendSimulieren(page, { sitzung: { rest, maxRest } })`);
die Tests steuern die Zeit mit `page.clock`, die für den ganzen Browser-Kontext gilt.

### Systemstatus

Login, Registrierung und die Fußzeile der App fragen den Systemstatus beim Öffnen und dann alle
30&nbsp;s ab. Ist das Backend nicht erreichbar, gelten auch Datenbank und Anmeldeserver als nicht
erreichbar. Fehlt ein Dienst, sind Login und Registrierung gesperrt; in der App zeigen ihn nur die
Einstellungen, Impressum und Datenschutz ohne Session in der Fußzeile.

Die Einstellungen zeigen unter „Systemstatus“ auch den Stand der Wechselkurse der EZB
(`/actuator/health/wechselkurse`, `core/systemstatus/wechselkurse.service.ts`), einmal beim Öffnen geladen; das
Backend lädt die Kurse erst, wenn eine Umrechnung sie braucht. `UP`: „Kurse vom …“ (neuester Kurs), `DOWN` (503):
„Abruf fehlgeschlagen“ mit dem letzten erfolgreichen Abruf in Ortszeit, `UNKNOWN`: „Noch nicht abgerufen“; ohne
Antwort „Unbekannt“ wie die Währung. Die EZB sperrt nichts, sie gehört im Backend bewusst nicht zum Systemstatus.

### Benachrichtigungen

Rückmeldungen nach Aktionen stehen an einem festen Ort, nicht mehr in der Seite: Seiten rufen
`Benachrichtigungen.melden()` (`core/benachrichtigungen`) mit Art, Titel und optional Text, Link und
`dauerhaft`. Die Seite springt dafür nicht, der Fokus bleibt, wo er ist; verschwindet sein Element (z.&nbsp;B.
nach dem Löschen), setzt die Seite ihn sinnvoll neu.

- **Toasts** (`shared/benachrichtigungen`, einmal in `App`, damit die Live-Region vor der ersten Meldung
  steht): oben rechts unter der Glocke, neueste oben; bis 900&nbsp;px über die volle Breite unter der
  Kopfzeile, ohne Kopfzeile (Login, Registrierung) weiter oben. Sie stehen immer im selben Abstand unter dem,
  was oben steht: Kopfzeile und eigene Leisten tragen `data-kopf`, der Stapel misst deren Unterkante, solange
  Toasts stehen. Der Streifen der Umgebung bleibt beim Scrollen oben stehen, sticky Teile stehen darunter.
  Erfolg 5&nbsp;s, Info 6&nbsp;s, Warnung 8&nbsp;s mit Zeitbalken, Fehler und `dauerhaft` bleiben. Maus oder
  Fokus halten die Zeit an. Höchstens drei; ein vierter schiebt den ältesten zeitgesteuerten ins Center.
  Fehler als `alert`, sonst `status`, die Art steht für Screenreader vor dem Titel.
- **Meldungscenter** hinter der Glocke (`shared/glocke`): Abgelaufene Toasts kommen ungelesen hinein,
  geschlossene gelesen; höchstens 50. Zähler ab 10 „9+“, „Alle als gelesen“, „Alle entfernen“, je
  Eintrag gelesen markieren und entfernen, Zeitangabe („Vor 5 Min.“). Bis 640&nbsp;px ein Blatt von unten.
- **Speicher:** Das Center liegt im `sessionStorage` des Tabs, gebunden an die E-Mail-Adresse des Nutzers
  (ein anderer Nutzer verwirft es). Es übersteht Neuladen und Seitenwechsel; Abmelden leert es vorher
  (`leeren()`), eine abgelaufene Sitzung blendet es aus, bis sich derselbe Nutzer wieder anmeldet (nach dem
  neu Anmelden im Dialog bleibt es stehen). Das ist
  neben `AuthService`, `HaushaltZustand` und Systemstatus die Ausnahme zu ADR&nbsp;0018 und steht in der Datenschutzerklärung.
- **Vor dem Login** nur Toasts, jeweils 8&nbsp;s: abgemeldet, Konto angelegt ohne automatische Anmeldung. Die
  abgelaufene Sitzung steht als Hinweis-Box auf dem Login.
- **Was am Ort bleibt:** Feldfehler am Feld, die Fehlerbox über dem Formular, Ladefehler mit „Erneut
  versuchen“, der 409-Hinweis auf der Seite Komponenten.

### Allgemeine Fehler

Fehler, die keine Seite selbst behandelt, sehen überall gleich aus (`core/fehler/fehler-text.ts` ohne DI,
`fehlerMelden()` in `core/fehler/allgemeiner-fehler.ts`).
`fehlerGrund()` unterscheidet zwei Fälle:

- **Nicht erreichbar** – keine Antwort (Status 0), Fehlerseite von nginx (502–504) oder
  `KEYCLOAK_NICHT_ERREICHBAR`: „Der Server ist gerade nicht erreichbar.“
- **Unerwartet** – `INTERNER_FEHLER`, Fehler im Programm (`ANFRAGE_UNGUELTIG`, `METHODE_NICHT_ERLAUBT`,
  `CSRF_TOKEN_UNGUELTIG`) und alles Unbekannte: „Es ist ein unerwarteter Fehler aufgetreten.“

Nach einer Aktion (Speichern, Löschen, Schalter, Anmeldung, Registrierung) meldet die Seite im `default`
mit `fehlerMelden()` einen Fehler-Toast: ihren eigenen Titel („Der Vertrag konnte nicht gelöscht werden.“), als
Text `fehlerText()`, also den Grund mit „Bitte versuche es später erneut.“ bzw. „Bitte versuche es erneut.“
Ladefehler bleiben in der Hinweis-Box mit „Erneut versuchen“; die Seite stellt ihren Satz vor den Grund („Die
Verträge konnten nicht geladen werden. Der Server ist gerade nicht erreichbar.“).

`CSRF_TOKEN_UNGUELTIG` kommt nur, wenn das Cookie `XSRF-TOKEN` fehlt oder verfälscht ist: Das Backend setzt es bei
jeder Antwort neu, Angular liest es vor jeder Anfrage. In der SPA passiert das praktisch nur, wenn jemand die
Cookies löscht, während die Seite offen ist; dann fehlt auch die Session, ein neuer Versuch endete mit 401. Es gibt
deshalb keinen automatischen neuen Versuch.

### Ungespeicherte Eingaben

Ein Formular meldet Änderungen an `core/ungespeichert`. Wer es verlässt, wird im Dialog der Shell
gefragt: `ungespeichertGuard` (`canDeactivate`) auf Routen mit Formular, `bestaetigen()` für alles andere,
das ein Formular schließt oder verlässt, etwa das Abmelden. Umleitungen, die passieren müssen (403, 401 ohne
ungespeicherte Eingaben), und erfolgreiches Speichern rufen vorher `vergessen()` auf. Läuft die Sitzung mit
ungespeicherten Eingaben ab, bleiben sie: neu anmelden im Dialog (siehe „Ablauf der Sitzung“). Beim Schließen des Tabs und beim Neuladen
erscheint nur der Standarddialog des Browsers.

### Passwortregeln

Die Regeln für Passwörter lädt die Registrierung beim Öffnen vom Backend
(`GET /api/nutzer/passwortrichtlinie`, die Richtlinie des Keycloak-Realms als `code` und `parameter`,
ADR 0026 im Backend). `features/anmeldung/registrierung/passwort-regeln.ts` hat dazu nur die Texte, die
Reihenfolge der Abhakliste (wie im Design; Regeln, die sich nicht vorab prüfen lassen wie die Historie,
und unbekannte Codes am Ende, ohne Häkchen) und die Prüfungen wie in Keycloak (Länge in UTF-16-Zeichen,
Buchstaben und Ziffern nach Unicode). Am Feld steht die erste verletzte Regel. Entscheidend bleibt
Keycloak: Lehnt es ein Passwort ab, kommt ein Feldfehler an `passwort` mit dem Code der Regel.

Solange die Regeln laden, steht unter dem Passwort „Anforderungen werden geladen …“; scheitert das
Laden, ein Hinweis mit „Erneut versuchen“. In beiden Fällen lässt sich nicht absenden. Fehlt ein Dienst
(Systemstatus), steht der Grund oben und die Regeln gelten als „wird geladen“; sobald der Dienst wieder
da ist, lädt die Seite sie neu. Einen neuen Code der Richtlinie im Backend hier ergänzen.

## Oberfläche

Das Design im Canvas „Haushaltsbuch“ ist maßgeblich (ADR 0020, siehe [Konventionen](#konventionen)).

### Layout

- **Ab 901 px:** Alle Seiten der Shell, auch die Startseite, haben links eine mitlaufende Seitenleiste
  (`shell/hauptmenue`) mit Logo, allen Bereichen (ausgeschaltete und noch nicht verfügbare gedimmt, ohne
  Link), unten „Einstellungen“ und dem Copyright. Daneben steht eine mitlaufende, durchscheinende Kopfzeile:
  der Seitentitel (die `h1`), optional mit Pfad davor („Einstellungen ›“), und die Hauptaktion als kleiner
  Primärknopf stehen bündig mit dem Inhalt. Der hat links und rechts denselben Abstand: höchstens
  1152&nbsp;px breit, mittig neben der Seitenleiste, mindestens 24&nbsp;px (`raender.neben-seitenleiste`).
  Glocke (`shared/glocke`) und Nutzermenü stehen am rechten Fensterrand; wo der Seitenteil
  davor endet, misst `kopfAusrichten()`. Einen Trennstrich gibt es nur, wenn die Hauptaktion direkt neben der
  Glocke steht. Die Fußzeile
  der Shell zeigt nur Impressum und Datenschutz, mittig zur ganzen Seite. Version und Systemstatus stehen in
  den Einstellungen, die Umgebung zeigt der Streifen.
- **Bis 900 px:** Jede Seite hat eine mitlaufende, durchscheinende Kopfzeile ohne Logo und Titel. Die Shell
  ergänzt die Tab-Leiste und blendet ihre Fußzeile aus; die Einstellungen erreicht man über das Nutzermenü.
  Mehr als fünf Einträge (mit Übersicht, in fester Reihenfolge): Die Tab-Leiste zeigt vier und „Mehr“, der
  Rest öffnet sich als Blatt von unten (Fokus hinein, Esc, Klick daneben und Navigation schließen, Fokus zurück
  auf „Mehr“). Liegt die aktuelle Seite im Blatt, ist „Mehr“ markiert. Heute gibt es genau fünf; die Liste
  kommt über das Token `HAUPTMENUE_BEREICHE`, damit Unit-Tests „Mehr“ prüfen können.
- **Seitenaktionen:** Seiten melden Titel, Pfad, „Zurück“ und Hauptaktion mit `seitenaktionenMelden()`
  (`shared/seitenaktionen`). Ihre eigene `h1` trägt die Klasse `nur-mobil`, so gibt es je Breite genau eine.
  „Zurück“ und „+“ stehen nur bis 900 px in der Kopfzeile, Titel, Pfad und Hauptaktion ab 901 px. Meldet
  eine Seite `eigeneLeiste` (Neuer Vertrag: Abbrechen | Sichern), bekommt sie bis 900 px weder Kopfzeile
  noch Tab-Leiste.
- **Impressum und Datenschutz** haben die Kopfzeile mit Logo am linken Rand (Variante `einfach`), „Zurück“
  im Inhalt und eine Fußzeile mit Copyright; ohne Session auch mit Systemstatus und Version.

### Verträge

Details (`/vertraege/:id`, Tab in `?tab=`) und Bearbeiten (`/vertraege/:id/bearbeiten`) sind Kind-Routen
der Liste. Die Liste lädt die Daten und gibt sie weiter; `GET /api/vertraege/{id}` nutzt die SPA deshalb
bewusst nicht. Neuer Vertrag (`/vertraege/neu`) ist eine eigene Seite.

- Auf dem Desktop stehen die Details in einem Panel neben der Liste, Bearbeiten öffnet ein modales Sheet
  (natives `dialog`). Bis 900 px nehmen beide den ganzen Bildschirm ein.
- Schließen geht im Verlauf zurück, wenn die Seite den Eintrag selbst geöffnet hat (Navigation-State
  `intern`), sonst ersetzt es ihn. So schließt der Zurück-Button, und geteilte Links funktionieren.
- Esc, ein Klick daneben und der Zurück-Button schließen alle über die Route, damit
  `ungespeichertGuard` nachfragt. Navigationen innerhalb der Seite übergeben `scroll: 'manual'`.

### Einstellungen

Die Einstellungen (`/einstellungen`, über Seitenleiste und Kontomenü) führen bis 900 px mit „Zurück“ zur
Herkunft, ohne sie zur Startseite; ab 901 px gibt es dort kein „Zurück“. Ihre Unterseiten
(`/einstellungen/profil`, `/einstellungen/waehrung`, `/einstellungen/komponenten`, eigene Routen in
`einstellungen.routes.ts`) zählen
nicht dazu und führen mit „Zurück“ bzw. ab 901 px mit dem Pfad „Einstellungen ›“ immer zu den Einstellungen
(`zurueckZuEinstellungen()`):

- Von den Einstellungen geöffnet (State `intern`) geht „Zurück“ im Verlauf zurück (`shared/zurueck-link`),
  auf genau den Eintrag der Einstellungen samt ihrer Herkunft. Auch nach dem Neuladen.
- Direkt aufgerufen navigiert es zu `/einstellungen`, dort ohne Herkunft.
- „Einstellungen“ im Kontomenü ist auf den Unterseiten markiert (`aria-current`) und ein neuer Schritt: Die
  Einstellungen bekommen die Unterseite als Herkunft.

Bis 900 px zeigt der Kopf „‹ Einstellungen“ statt „Zurück“ (`text` der Seitenaktion).

Die Seite Komponenten lädt den Haushalt (`GET /api/haushalt`) beim Öffnen selbst, samt `version`. Jeder Schalter
speichert sofort per `PUT /api/haushalt/komponenten`, ohne Speichern-Knopf; die Seite ist deshalb kein Formular mit
ungespeicherten Eingaben. Die Rückmeldung kommt als Toast mit dem kurzen Namen (`kurz` in `core/komponenten`):
„Versorgungsverträge eingeschaltet.“ bzw. „… ausgeschaltet.“, bei einem Fehler „… konnte nicht ein-/ausgeschaltet
werden.“, und der Schalter springt zurück. Solange ein `PUT` läuft, nimmt kein Schalter Eingaben an (`aria-disabled`,
damit der Fokus bleibt; gedimmt nur der geklickte), sonst erzeugten schnelle Klicks mit derselben `version` selbst einen 409. Die letzte eingeschaltete Komponente ist gesperrt, darunter „Mindestens eine Komponente bleibt eingeschaltet.“;
maßgeblich ist aber `VALIDIERUNG` aus dem Backend. Die Komponenten jeder Antwort (auch des Ladens) gibt sie mit
`uebernehmen()` an `HaushaltZustand`, damit Hauptmenü und Startseite ohne eigene Anfrage passen; wer die Seite
vorher verlässt, bricht den `PUT` nicht ab. Bei 409 `KONFLIKT` lädt sie den aktuellen Stand und weist in einer
Hinweis-Box „Info“ darauf hin, bis zur nächsten Änderung (Ausnahme von der Regel für 409, siehe „Konventionen“).

Die Einstellungen zeigen im Abschnitt „Haushalt“ rechts neben „Währung“ die aktuelle Währung aus
`GET /api/haushalt` („EUR – Euro“), beim Laden nichts, ohne Antwort „Unbekannt“; der Link bleibt, denn die
Unterseite lädt selbst. Die Seite Währung lädt den Haushalt beim Öffnen samt `version`; ohne ihn lässt sich nichts
speichern, darum stehen beim Laden und bei einem Ladefehler („Erneut versuchen“) Hinweise statt des Formulars.
Gespeichert wird erst mit „Speichern“ (`PUT /api/haushalt/waehrung`), nicht beim Auswählen: Manche Browser lösen
schon beim Blättern mit den Pfeiltasten eine Änderung aus. „Speichern“ ist gesperrt ohne Änderung, während des
`PUT` und wenn ein Dienst fehlt („Ändern ist gerade nicht möglich.“). Eine geänderte Auswahl meldet sich bei
`core/ungespeichert`. Erfolg als Toast „Währung auf USD geändert.“ mit „Neue Einträge erfasst du in US-Dollar.
Bestehende Einträge bleiben, wie sie sind.“; `VALIDIERUNG` am Feld (`Formularfehler`), alles andere als
Fehler-Toast „Die Währung konnte nicht geändert werden.“, die Auswahl bleibt. Die `version` gilt für den ganzen
Haushalt (ADR 0034 im Backend): Jede Änderung antwortet mit dem ganzen Haushalt, die Seiten übernehmen die neue
`version`. Ein 409 heißt deshalb, dass anderswo (etwa in einem anderen Tab) Währung oder Komponenten geändert
wurden; darum nennen die Texte dazu den Haushalt, nicht die Währung oder die Komponenten.

Das Profil zeigt die Angaben aus `AuthService` und „Konto löschen“. Der Knopf öffnet die Rückfrage „Konto
endgültig löschen?“ (`profil/konto-loeschen-dialog`, Design System: Dialog mit Feld) mit dem Passwort; der Fokus
liegt im Feld. Fehler stehen am Feld, ohne Fehlerbox, und der Dialog bleibt offen: leer „Gib dein Passwort ein.“,
falsch (400 `VALIDIERUNG`, Feldcode `PasswortFalsch`) „Das Passwort stimmt nicht. …“. `ANMELDUNG_GESPERRT` und
alles andere kommen als Fehler-Toast „Dein Konto konnte nicht gelöscht werden.“; nichts ist gelöscht, die Session
gilt weiter. Während das Backend löscht, sind beide Knöpfe gesperrt und Esc schließt nicht. Auf 200 ist die
Session beendet: wie beim Abmelden `leeren()`, `zuruecksetzen()`, `vergessen()`, dann zum Login mit einem Toast,
„Dein Konto wurde gelöscht.“ oder bei `kontoGeloescht: false` (Daten gelöscht, Konto in Keycloak nicht) eine
dauerhafte Warnung mit Link zum Kontakt im Impressum. Meldet sich der Nutzer dann an, kommt
`KONTO_UNVOLLSTAENDIG` mit demselben Verweis auf den Support. Fehlt ein Dienst, ist „Konto löschen“ gesperrt
(„Löschen ist gerade nicht möglich.“).

Dialoge nutzen das Mixin `dialog` aus `src/styles/_dialog.scss` (natives `dialog`, höchstens 420 px, bis 900 px
als Blatt von unten mit der Handlung über „Abbrechen“), wie `bausteine.css` im Canvas.

## Tests und CI

Die E2E-Tests simulieren das Backend im Browser (`e2e/backend-mock.ts`) und brauchen weder
Backend noch Keycloak. Playwright startet den Dev-Server selbst oder nutzt einen bereits
laufenden auf Port 4200. Die Browser installiert einmalig `npx playwright install chromium firefox`.

Jede simulierte Antwort nennt ihren Typ, im Mock wie in den Specs und `e2e-screenshots/szenarien.ts` (#253):
`antwort<HaushaltAntwort>(route, …)` aus `e2e/antwort.ts` (ohne Typ ist `json` `never`), Fehler über
`problem(route, status, code, detail?, felder?)` bzw. `problemAntwort()`, `code` vom Typ `Fehlercode` (alle Codes
der OpenAPI, abgeleitet in `core/api/api.ts`). Typen aus `core/api/api.ts`, fehlt ein Alias, kommt er dorthin;
`/actuator/**` und `instanz.json` stehen nicht in der OpenAPI und nutzen die Typen der SPA (`SystemstatusAntwort`,
`WechselkurseAntwort`, `InfoAntwort`, `Instanzangaben`). Liest der Mock Felder einer Anfrage, bekommt
`postDataJSON()` den Anfrage-Typ. So scheitert `npm run e2e:typen`, wenn sich die API ändert, statt dass die Tests
mit dem alten Format grün bleiben. `route.fulfill()` direkt nur ohne JSON (Status ohne Inhalt, 502 von nginx).
`e2e-image/backend-attrappe.mjs` bleibt untypisiert: Sie prüft nur Routing und Header des Images.

Die Tests laufen am Desktop in Chromium, Firefox und WebKit (Safari), auf dem Handy in Mobile Chrome
(Pixel 7) und Mobile Safari (iPhone 15). Auf dem Handy nur die Tests mit Tag `@mobil`
(`test('…', { tag: '@mobil' }, …)`), denn die übrigen gehen von der Desktop-Ansicht aus. Ein neuer
Test, der eine Breite bis 900 px prüft, bekommt den Tag; erst Desktop, dann Handy in einem Test bleibt
ohne. Abweichungen einzelner Browser nur per `test.skip` mit Grund.

### Barrierefreiheit

`e2e/barrierefreiheit.spec.ts` prüft jeden Zustand aus `e2e-screenshots/szenarien.ts` mit axe
(`@axe-core/playwright`) gegen WCAG 2.2 AA, am Desktop (1280 px) und bei 390 px. Ein neues Szenario bekommt die
Prüfung also ohne weiteren Code; ein Zustand, den kein Szenario zeigt (Fehler, Dialog, Tab), wird als Szenario
ergänzt. Einzelne Tests können `barrierefrei(page)` aus `e2e/barrierefreiheit.ts` auch selbst aufrufen. Die Prüfung
trägt den Tag `@a11y` und läuft nur im Projekt `chromium`, da axe in allen Browsern dasselbe meldet.

Ein Verstoß wird behoben, nicht ausgenommen. Fehlt Kontrast, ändert sich zuerst die Farbe im Design System, dann
`styles.scss` und die betroffenen Artboards (ADR 0020). Eine Ausnahme gilt nur für einen Selektor, nie für eine ganze
Regel, und steht mit Begründung in `barrierefrei(page, ausnahmen)` bzw. in `IMMER` in `e2e/barrierefreiheit.ts`.
Heute ist das nur der Beispielinhalt der Platzhalter-Kacheln (`.demnaechst .inhalt`): erfundene Zahlen,
`aria-hidden` und als „Beispiel“ markiert, also reine Dekoration (WCAG 1.4.3).

Eine Resource, die lädt, zählt als offene Aufgabe (`PendingTasks`): `fixture.whenStable()` wartet, bis die Antwort
da ist. Bleibt sie im Test aus (`NEVER`, offener `Subject`, unbeantwortete Anfrage am `HttpTestingController`), die
Seite mit `fixture.detectChanges()` statt `whenStable()` zeichnen (die Specs haben dafür `warten = false` bzw.
`anstossen()`). `reload()` und neue `params` laden erst im nächsten Durchlauf: Nach dem Klick auf „Erneut versuchen“
erst `detectChanges()`, dann die Anfrage mit `expectOne()` erwarten.

Unit-Tests für etwas, das in Frames (`requestAnimationFrame`) oder nach Zeit geschieht, laufen mit
`vi.useFakeTimers()` (bildet auch `requestAnimationFrame` nach) und schalten mit
`vi.advanceTimersByTimeAsync()` weiter; das Rendern danach (zoneless über `setTimeout` bzw.
`requestAnimationFrame`) läuft dann gleich mit. Nicht mit `vi.waitFor` real auf Frames warten: Auf
einem ausgelasteten Kern reicht dessen Timeout von 1 s nicht (#209).

WebKit unterstützt Playwright nur unter Ubuntu und Debian. `npm run e2e:webkit` startet die Tests
deshalb per Podman im offiziellen Playwright-Image in der Version aus `package-lock.json`, mit dem Netz
des Hosts, nutzt also einen laufenden Dev-Server. Argumente gehen an Playwright, z. B.
`--project=webkit`. Ohne `CI` oder `E2E_WEBKIT` fehlen die WebKit-Projekte, damit `npm run e2e`
auch ohne installiertes WebKit läuft. `node_modules` und `.angular/cache` liegen dabei in eigenen
Podman-Volumes (`haushaltsbuch-webkit-node-modules`, `haushaltsbuch-webkit-angular-cache`), denn das
`node_modules` des Hosts hat die nativen Pakete seines Systems; unter macOS fehlen dem Container sonst
die für Linux. Der erste Lauf und jeder nach einer Änderung an `package-lock.json` führt im Container
`npm ci` aus und dauert länger. Unter macOS ist das Netz des Hosts das der Podman-VM, der Dev-Server
startet dort also immer im Container. Bei Problemen hilft `podman volume rm` der beiden Volumes.

Die CI (`.github/workflows/build.yml`) führt Lint, Formatprüfung, Production-Build,
`npm audit` für die Laufzeit-Abhängigkeiten, Unit- und E2E-Tests aus. Der Build läuft als
`npm run build:pruefen` (`scripts/build-pruefen.sh`) und scheitert auch bei Warnungen, z.&nbsp;B. einem
Budget über der Warngrenze in `angular.json`; `ng build` selbst scheitert nur über `maximumError`. Die E2E-Tests verteilt sie
auf fünf Jobs: Chromium mit Mobile Chrome, Firefox in zwei Teilen und WebKit mit Mobile Safari in
zwei Teilen. Diese laufen im offiziellen Playwright-Image, in dem Browser und Systempakete schon
installiert sind. Seine Version liest die CI aus `package-lock.json`, sie folgt also jedem Update
von Playwright. Das Image lädt nur der Job `playwright` von `mcr.microsoft.com` (die Registry hängt manchmal
minutenlang, deshalb mit Zeitlimit und bis zu drei Versuchen) und legt es in den Actions-Cache, einmal pro
Playwright-Version; alle anderen Jobs holen es von dort (`.github/actions/playwright-image`). Die E2E-Jobs
starten es deshalb per `docker run` statt als `container:` des Jobs, denn der startet vor dem ersten Schritt.
Außerdem baut sie das Container-Image,
startet es und prüft es. Dieser Job läuft wegen Podman direkt auf dem Runner, die Prüfung startet
Playwright aber im selben Image (`PLAYWRIGHT_IMAGE` für `npm run image:pruefen`). Lokal nutzt sie
ohne diese Variable die installierten Browser. Der Release-Workflow prüft sein eigenes Image genauso,
installiert also auch keine Systempakete per apt.

Bekannte Schwachstellen im Image findet Trivy (`.github/actions/image-scannen`, im Job `image` jedes PRs, auch der
Dependabot-PRs für nginx und node, und im Release vor dem Push). Es scannt das Laufzeit-Image als Archiv
(`podman save`) und scheitert bei `HIGH` oder `CRITICAL`, aber nur, wenn es einen Fix gibt (`--ignore-unfixed`);
ein Fund ohne Ausweg blockierte sonst jeden PR. Das Ergebnis steht als Tabelle im Job-Summary. `npm audit`
prüft nur die npm-Pakete, im Image landen davon aber nur die gebauten Dateien. Ein Fund wird behoben, nicht
weggeklickt: meist reicht ein neuer Build (das `Containerfile` führt `apk upgrade` aus, siehe
[Betrieb](betrieb.md#container)) oder das nächste Basis-Image von Dependabot (Docker wöchentlich, montags).
Betrifft ein Fund das Image nachweislich nicht, kommt seine CVE-ID in `.trivyignore`, darüber ein Kommentar mit
Begründung, Issue und Datum und dahinter ein Ablaufdatum (`exp:JJJJ-MM-TT`), damit er wieder auffällt. Lokal
läuft der Scan nicht in `npm run pruefen`; bei Bedarf nach `npm run image`:

```bash
podman save --output /tmp/image.tar haushaltsbuch-frontend:latest
podman run --rm -v /tmp/image.tar:/image.tar:ro -v ./.trivyignore:/.trivyignore:ro docker.io/aquasec/trivy \
  image --input /image.tar --severity HIGH,CRITICAL --ignore-unfixed --ignorefile /.trivyignore
```

Alle Actions in den Workflows sind per Commit-SHA eingebunden, mit der Version als Kommentar
(`actions/checkout@<sha> # v7.0.1`). Ein Tag wie `@v7` kann der Betreiber einer Action jederzeit auf anderen Code
umbiegen, ein Commit nicht; Dependabot hebt SHA und Kommentar zusammen an. `npm run lint` prüft das
(`scripts/actions-pruefen.mjs`); den SHA zu einem Tag liefert `gh api repos/<owner>/<repo>/commits/<tag> --jq .sha`.

Pflicht für den Merge nach `main` ist nur der Check „CI ok“ (Ruleset „Main Protection“). Der Job wartet auf
alle anderen, läuft auch, wenn einer scheitert, und scheitert, sobald einer nicht erfolgreich war;
übersprungen sein darf nur das Image, wenn der Release-Workflow `build.yml` mit `ohne_image` aufruft. So
muss das Ruleset nicht nachziehen, wenn Jobs dazukommen oder die E2E-Tests anders aufgeteilt werden; ein
neuer Job gehört aber in `needs` von „CI ok“.

Die Testergebnisse stehen im PR als eigene Checks („Ergebnisse Unit-Tests“, „Ergebnisse E2E …“ je
Teil, „Ergebnisse Container-Image“) und im Summary des jeweiligen Jobs, auch bei grünem Build. Die
Abdeckung der Unit-Tests steht im Check und im Job-Summary; den HTML-Bericht lädt die CI immer als
Artefakt `abdeckung` hoch. Alle Tests schreiben JUnit nach `junit/`. Die Playwright-Berichte lädt die
CI nur bei Fehlern hoch.

`npm run test:ci` scheitert, wenn die Abdeckung insgesamt unter die Mindestwerte fällt
(`coverageThresholds` in der Konfiguration `ci` des Test-Builders in `angular.json`, für Anweisungen,
Zweige, Funktionen und Zeilen; nicht je Datei). Sie liegen je 1 Prozentpunkt unter dem gemessenen
Stand, abgerundet (#109). Steigt die Abdeckung deutlich, die Werte nach derselben Regel nachziehen;
gesenkt werden sie nur mit Begründung im PR. Keine Datei soll mehr als 2 ungetestete Zweige haben:
eine Lücke bekommt einen Test, oder der unnötige Zweig fällt weg. Ein Zweig, der nur den Typ
eingrenzt oder vor einem Zustand schützt, den die Oberfläche nicht erreicht (z. B. `close` eines
Dialogs nach dem Zerstören), darf ungetestet bleiben. Einen eigenen Unit-Test bekommt nur, was eigene
Logik hat (etwa Tastaturbedienung, Dialoge, Guards); reine Darstellung ist über die Eltern abgedeckt.

## API-Typen

Die Typen der API stehen in `src/app/core/api/api.generated.ts`. `npm run api:typen` erzeugt die
Datei aus `../Haushaltsbuch-Backend/docs/openapi.json`, das Backend muss also daneben ausgecheckt
sein. Nach einer API-Änderung im Backend das Skript ausführen und das Ergebnis mit einchecken. Die
CI prüft nur, dass der eingecheckte Stand kompiliert, nicht, ob er zur Beschreibung im Backend
passt. Sprechende Namen für die Typen stehen in `core/api/api.ts`.

### Prüfregeln

`npm run api:typen` erzeugt außerdem `src/app/core/api/pruefregeln.generated.ts`
(`scripts/pruefregeln-erzeugen.mjs`, nicht von Hand ändern): die Feldregeln jeder Anfrage aus
`x-regeln` der OpenAPI (ADR 0025 im Backend), Schlüssel ist der Feldpfad wie im Feldfehler, Einträge
einer Liste mit `[]` (`preise[].betrag.wert`). Die Standardangaben von JSON Schema (`minLength`,
`maximum` …) liest der Generator nicht, maßgeblich ist `x-regeln`. Steht ein Feld in `required` ohne
`NotNull` oder `NotEmpty`, bricht er ab.

`core/pruefung` prüft damit eine Anfrage vor dem Absenden: `anfragePruefen('VertragAnfrage', anfrage)`
liefert Feldfehler im selben Format wie `felder` einer Antwort `VALIDIERUNG`, mit Index im Pfad
(`preise[2].gueltigAb`). Texte mit `x-bereinigt` bereinigt sie vorher wie das Backend (Leerraum
am Rand wie `strip()` in Java, geschützte Leerzeichen bleiben, leer wird `null`); alle anderen
Felder prüft sie, wie sie sind, auch das Passwort (`x-unbereinigt`). Felder eines fehlenden Objekts prüft sie nicht, wie `@Valid`. Kommt im Backend ein neuer
`code` dazu, kompiliert die SPA erst, wenn `core/pruefung` ihn kennt.

Nicht geprüft werden Enums (ein unbekannter Wert ist im Backend `ANFRAGE_UNGUELTIG`, kein Feldfehler;
die Formulare bieten nur gültige Werte an) und Regeln über mehrere Felder; die meldet nur das Backend.

### Formularfehler

Alle Formulare zeigen Fehler gleich (ADR 0025 im Backend); den Zustand hält `Formularfehler`
(`shared/formular/formularfehler.ts`), das Formular sagt ihm nur, wie es prüft (meist
`anfragePruefen()` mit der Anfrage, die es senden würde), welches Feld zu welchem Pfad gehört und
welche Texte es selbst hat.

- **Wann geprüft wird:** Ein Feld wird geprüft, wenn man es nach einer Änderung verlässt; Felder,
  die man nur mit Tab durchläuft, bleiben ohne Fehler. Hat ein Feld einen Fehler, prüft jede
  Änderung es sofort neu: Der Fehler verschwindet, sobald es passt, und wechselt den Text bei einer
  anderen Regel. Beim Absenden werden alle Felder geprüft. Verlässt man ein Feld mit gedrückter Maus- oder
  Fingertaste, prüft `nachDemKlick()` erst nach dem Klick; sonst verschöbe der Fehlertext das Layout, und der Klick
  auf „Speichern“ ginge daneben.
- **Anzeige:** Text am Feld (`aria-invalid`, `aria-describedby`). Erst nach dem Absenden steht über
  dem Formular die Hinweis-Box „Bitte prüfe die markierten Felder.“, solange ein Feld einen Fehler
  hat; der Fokus geht aufs erste Feld mit Fehler (`fehlerFokussieren()`), bei Tabs auf den ersten
  Tab mit Fehler. Ein Fehler ohne Feld (Serverfehler, keine Verbindung) kommt nicht ins Formular:
  `antwort()` liefert dann `false`, und die Seite meldet ihn als Fehler-Toast (siehe „Allgemeine Fehler“);
  Eingaben und Fokus bleiben.
- **Fehler des Backends:** `antwort(error)` ordnet `felder` über ihren Pfad den Feldern zu, auch mit
  Index (`preise[2].gueltigAb`), und zeigt sie sofort, auch Regeln über mehrere Felder. Sie gehen
  dem eigenen Fehler am Feld vor und verschwinden, sobald man das Feld ändert.
- **Fehler der Vorschau:** Prüft das Backend schon beim Tippen (Vertragsformular:
  `POST /api/vertraege/vorschau`), gibt das Formular die `felder` einer 400 `VALIDIERUNG` an
  `vorschau(felder, fokus)`; jede Antwort ersetzt die Fehler der vorigen, eine erfolgreiche nimmt sie
  weg. Sie stehen wie die des Backends am Feld (nach denen beim Speichern, vor den eigenen), ohne
  Fehlerbox. Hat das Feld mit dem Fokus sich seit dem letzten Verlassen geändert, tippt man noch: Neue
  Fehler warten, bis man es verlässt, weggefallene verschwinden sofort. Andere Fehler der Vorschau
  (500, keine Verbindung) lassen die bisherigen stehen, die Zusammenfassung zeigt dann keine Werte.
  Was schon an einem einzelnen Feld scheitert, schickt das Vertragsformular gar nicht erst mit
  (`vorschauAuswahl()`), damit die übrigen Werte stehen bleiben; die Positionen der übrigen Zeilen merkt
  es sich, `vorschauFelder()` legt die Pfade der Antwort auf die Zeilen im Formular zurück.
- **Texte:** je `code` allgemein in `core/fehler/feldfehler-texte.ts`, Werte wie Grenzen aus den
  `parameter`n des Feldfehlers. Ein Formular überschreibt einen Text für ein Feld nur, wo der
  allgemeine nicht passt (z.&nbsp;B. „Bitte gib den Anbieter ein.“), und hat die Texte zu Regeln
  über mehrere Felder.
- **Was das Formular selbst prüft:** nur, was sonst still verloren ginge: Eingaben, die sich nicht
  lesen lassen (z.&nbsp;B. „abc“ als Anteil), und der Wert zu einem Schalter, den es nur in der SPA
  gibt („Gekündigt“ braucht „Gekündigt zum“). Dazu bei der Registrierung die Passwortrichtlinie (siehe
  „Passwortregeln“).
- **Codes ohne Feld:** Gehört ein Code des Backends ohne `felder` zu einem Feld (z.&nbsp;B.
  `EMAIL_BEREITS_VERGEBEN`), gibt die Seite ihn als `antwort(error, felder)` an; der Text steht dann
  am Feld. Fehler der Anmeldung ohne Feld (falsche Zugangsdaten, gesperrtes oder unvollständiges Konto)
  stehen wie im Design in der Box über dem Login, bis man tippt.
- **Wo:** alle Formulare: Vertrag anlegen und bearbeiten, „Wieder aufnehmen“, Anmeldung und
  Registrierung.

## Arbeitsweise mit Git

Auf `main` wird nicht direkt committet. Jede Änderung entsteht auf einem eigenen Branch und
kommt per Pull Request nach `main`, sobald die CI grün ist.

- Branch-Namen: `feature/<kurzname>` für neue Funktionen, `fix/<kurzname>` für Fehlerbehebungen,
  `docs/<kurzname>` für reine Doku-Änderungen, `chore/<kurzname>` für Wartung (Abhängigkeiten,
  Konfiguration, Umbauten ohne neue Funktion). Gehört der Branch zu einem Issue, die Nummer
  voranstellen, z.&nbsp;B. `feature/12-haushalt`.
- Issues entstehen über die Vorlagen in `.github/ISSUE_TEMPLATE/` (Aufgabe, Fehler), jedes mit „Fertig, wenn“;
  auch ein per `gh issue create` angelegtes Issue folgt ihrer Gliederung. Die Aufgabe setzt kein Label, der Fehler `bug`.
- Pull Requests folgen der Vorlage (`.github/pull_request_template.md`); ihre Checkliste fragt nur, was die CI nicht prüft.
- Im Pull Request das Issue mit `Closes #<nummer>` verknüpfen, damit es beim Merge geschlossen wird.
- Branches nach dem Merge löschen.

### Skripte für den Ablauf

Wiederkehrende Schritte eines Tickets liegen als Skripte in `scripts/`; jedes erklärt sich mit `--help`.

- **`npm run ticket:starten -- <typ> [<issue>] <kurzname>`:** holt `main`, legt den Branch
  `<typ>/<issue>-<kurzname>` ohne Upstream an (mit `origin/main` als Upstream ginge `git push` nach `main`)
  und zeigt das Issue mit Kommentaren sowie den Stand aller darin genannten Issues und PRs, auch im
  Backend. `--zeigen <issue>` zeigt nur, ohne Branch.
- **`npm run pruefen`:** alle Prüfungen der CI nacheinander (Lint, Format, Unit-Tests, Build mit Warnungen
  als Fehler, E2E,
  WebKit, Image und Image-Prüfung), auch nach einem Fehlschlag weiter, am Ende eine Übersicht; die
  Ausgaben liegen in `ausgaben/pruefen/`. E2E und WebKit laufen gegen einen frischen Dev-Server auf :4302
  (`E2E_PORT`), nicht gegen einen schon laufenden auf :4200, der ein veraltetes Bundle liefern oder mitten
  im Lauf wegfallen kann. `--schnell` lässt WebKit und Image aus, `--design <Ordner>` prüft zusätzlich einen
  geladenen Canvas-Stand.
- **`npm run screenshots -- <Szenario|/pfad> …`:** Bilder für Desktop (1280 × 800) und Handy (393 px)
  mit simuliertem Backend, gegen einen frischen Dev-Server auf :4301 (`playwright.screenshots.config.ts`,
  nicht Teil der CI). Die Zustände (Seite, Backend, Schritte wie „Toast auslösen“) stehen in
  `e2e-screenshots/szenarien.ts`; ein Pfad ohne Szenario läuft angemeldet mit den Beispielverträgen.
  Das Skript wartet, bis Ein- und Ausblendungen fertig sind. `--liste` zeigt die Szenarien, `-o` den Ordner
  (Standard `ausgaben/screenshots/`).
- **`npm run pr:anlegen -- [-x <stichwort>]… <datei>`:** pusht den Branch und legt den PR an: Label nach
  Präfix, Milestone aus dem Issue (sonst `-m`), `Closes #<n>`, die Checkliste der Vorlage mit den per `-x`
  abgehakten Punkten. Die Datei enthält den Text für „Worum geht es?“; `--trocken` zeigt nur, was
  entstünde.
- **`npm run ci:fehler -- [<pr>|<branch>]`:** woran die CI gescheitert ist, z.&nbsp;B. bei einem
  Dependabot-PR: je fehlgeschlagenem Job der Schritt und nur die aussagekräftigen Zeilen (fehlgeschlagene
  Tests mit Meldung, ESLint, Prettier, npm- und GitHub-Fehler). `-l <lauf-id>` wertet einen bestimmten
  Lauf aus; das ganze Log liegt in `ausgaben/ci-fehler/`. Dasselbe Skript gibt es im Backend.

## IntelliJ Run Configurations

Gemeinsame Run Configurations liegen in `.run/`, u.&nbsp;a. „Run Frontend“, „Unit-Tests“,
„E2E-Tests“, „Lint“, „Formatieren“ und „Container-Image bauen“.

## Fachbereich anlegen

Ein neuer Bereich (z.&nbsp;B. Finanzübersicht) folgt dem Muster von `features/vertraege/`:

- [ ] **Design:** Desktop- und 390-px-Artboards im [Canvas](https://claude.ai/artifact/1MUUwCGUPdDSQ15Ab5QzWb)
      sind fertig, neue Farben oder Bausteine stehen zuerst im Design System.
- [ ] **Ordner:** `features/<modul>/` wie das Backend-Modul, darin oben Service, Routen und Texte, darunter
      ein Unterordner je Bereich der Oberfläche (`liste/`, `details/`, `formular/`), nicht je Schicht. Keine Datei
      über 400 Zeilen ohne Leer- und Kommentarzeilen (Specs ausgenommen; prüft `npm run lint`): große Formulare
      je Tab aufteilen, Navigation oder Hilfsfunktionen in eigene Dateien.
- [ ] **Service ohne Daten** (ADR 0018): nur Aufrufe mit `HttpClient`, die Seite lädt beim Öffnen und
      nach Änderungen neu. Typen aus `core/api/api.ts`, nach einer API-Änderung `npm run api:typen`.
- [ ] **Routen:** lazy in `app.routes.ts` mit `bereichGuard('<KOMPONENTE>')`, jede Route mit Seitentitel
      (`'<Seite> – Haushaltsbuch'`), Formulare mit `ungespeichertGuard` und per `loadComponent` in eigenen Chunks
      (ohne Preloading), damit Liste und Details nicht mit jedem Formular wachsen; Liste und Details importieren
      nichts aus `formular/`. Seiten, zu denen „Zurück“ führen
      kann, bekommen ihren Namen in `shared/herkunft`.
- [ ] **Zustände:** Laden, Fehler mit „Erneut versuchen“ und leer; Fehlertexte nach `code`. Laden mit `rxResource`
      und `geladen()`/`ladefehler()` aus `shared/zustaende` (Konventionen, „Daten laden“).
- [ ] **Navigation:** `verfuegbar: true` in `core/komponenten`, Pfad und Icon in `shell/hauptmenue`.
- [ ] **Kachel auf der Startseite:** im eigenen Ordner `features/<modul>/kachel/` mit dem Rahmen `shared/kachel`
      (Kennzahlen mit dem Mixin `shared/kachel/kennzahl`), lädt ihre Daten selbst und hat Lade- und Fehlerzustand.
      In `features/start/kacheln.ts` eintragen bzw. den Platzhalter dort ersetzen, nur per
      `laden: () => import('…').then((m) => m.…)`: Die Startseite lädt den Code erst, wenn sie die Kachel zeigt;
      bis dahin steht der Rahmen mit „Wird geladen …“. Gibt es den Bereich noch nicht, liegt seine Platzhalter-Kachel
      in `features/start/` und zieht mit dem Fachbereich um.
- [ ] **Tests:** Unit-Tests je Seite, Endpunkte in `backendSimulieren()` (`e2e/backend-mock.ts`, eigene
      Datei wie `e2e/vertraege-mock.ts`), E2E für Desktop und 390 px.
- [ ] **Barrierefreiheit:** jede Seite und jeder Zustand (leer, Ladefehler, Formular mit Fehlern, jeder Tab,
      Dialoge) als Szenario in `e2e-screenshots/szenarien.ts`; `e2e/barrierefreiheit.spec.ts` prüft sie damit
      gegen WCAG 2.2 AA (Abschnitt „Barrierefreiheit“ unter „Tests und CI“).

## Konventionen

ADR meint die [Entscheidungen](https://github.com/bjoernb94/Haushaltsbuch-Backend/tree/main/docs/entscheidungen)
im Backend.

- **Keine fachlichen Berechnungen in der SPA** (ADR 0010): Die SPA formatiert nur. Status, Kosten,
  Termine und Sortierung kommen vom Backend. Prüfungen im Formular dienen nur der Bedienung,
  maßgeblich sind die Feldfehler des Backends.
- **Fehlertexte nach `code`** (ADR 0007): `core/fehler` liest nur `code` und `felder` aus der
  Fehlerantwort, die Texte stehen in der Seite, die den Fehler zeigt. `detail` ist nur für Entwickler und wird nie
  angezeigt. Ohne bekannten `code` erscheint der allgemeine Text aus `core/fehler/fehler-text.ts`
  (siehe „Allgemeine Fehler“).
- **Geld** (ADR 0030 im Backend): nie EUR annehmen. Beträge innerhalb eines Vertrags sind reine Zahlen in seiner
  `waehrung` (Anzeige mit `geldText()` bzw. `betrag: waehrung`), außerhalb (Summen der Übersicht, anstehende
  Kündigungen) ein `Betrag` mit Währung. Summen über mehrere Fachobjekte stehen in der Währung des Haushalts, das
  Backend rechnet um (ADR 0033); die SPA zeigt nur die Hinweise nach `umgerechnet`, `unvollstaendig` und `kursVom`
  (für Verträge `infoUmrechnung()`), an jeder Kennzahl, weil die Flags für alle Summen einer Antwort gelten. Beträge
  einzelner Objekte bleiben in ihrer Währung, nie umgerechnet. Die Beispielwerte der Platzhalter-Kacheln stehen in
  der Währung des Haushalts (bis zur Antwort Euro). Die Nachkommastellen je Währung kommen aus `Intl` (`core/waehrung`, ISK
  keine); Formulare prüfen die Regel `Nachkommastellen` des Backends selbst (`nachkommastellenPruefen()`), immer
  mit der gewählten Währung. Namen der Währungen („EUR – Euro“) stehen in `core/waehrung`, die Währung des
  Haushalts liefert `GET /api/haushalt` (`core/haushalt`); die Seite, die sie braucht, lädt sie.
- **Daten:** Fachliche Daten sind ISO-Daten ohne Uhrzeit, und „heute“ bestimmt das Backend.
  Ausnahme ist reine Anzeige ohne fachliche Bedeutung, z.&nbsp;B. der Monat in der Begrüßung: Sie
  darf aus dem Browser kommen.
- **Aufbau eines Fachbereichs:** ein Ordner je Backend-Modul unter `features/` mit Service und
  Seiten. Services halten keine Fachdaten (ADR 0018): Die Daten liegen in der Seite und werden beim Öffnen
  geladen, nach einer Änderung neu. So bleibt nach dem Abmelden nichts für den nächsten Nutzer im
  Speicher. Ausgenommen sind Sitzungsdaten im `AuthService` (Nutzer) und im `HaushaltZustand` (gebuchte
  Komponenten), der Systemstatus und das Meldungscenter
  (im `sessionStorage` des Tabs, beim Abmelden geleert).
- **409 `KONFLIKT`** (ADR 0012 im Backend, veraltete `version`): Die Seite verwirft die Eingaben, lädt den aktuellen
  Stand und meldet einen Info-Toast „… wurde inzwischen geändert. Bitte prüfen und erneut …“ (z.&nbsp;B. „Der
  Vertrag wurde inzwischen geändert. Bitte prüfen und erneut bearbeiten.“, „Dein Haushalt wurde inzwischen
  geändert. Bitte prüfen und erneut speichern.“). Eingaben zusammenzuführen hieße, fachlich zu entscheiden, welche
  gelten. Ausnahme: Die Seite Komponenten speichert jeden Schalter sofort, es gibt also keine Eingaben zu verwerfen;
  sie behält ihre Info-Box über der Liste, damit sichtbar bleibt, warum die Schalter anders stehen als geklickt.
- **Zustände einer Seite:** Jede Seite mit Daten hat einen Lade- und einen Fehlerzustand mit
  „Erneut versuchen“ sowie einen Leerzustand. Den Fehler zeigt `shared/hinweis-box` mit `aktionText="Erneut
versuchen"` und `(aktion)`; der Knopf steht dann neben der Box.
- **Daten laden** (#256): Eine Seite lädt mit `rxResource` über die Services, nicht mit eigenem Signalpaar und
  `subscribe()`; mehrere Aufrufe zusammen über `forkJoin({ … })` im `stream`. `shared/zustaende/ladezustand.ts`
  macht daraus die Signale des Templates: `geladen(resource)` ist der zuletzt geladene Stand (vor dem ersten
  `null`), bleibt beim Neuladen und nach einem Fehler stehen und wirft anders als `value()` nie;
  `ladefehler(resource)` ist der Satz aus `fehlerGrund()`, während eines neuen Versuchs `null`. Das Template prüft
  den Fehler zuerst, dann die Daten, sonst „Wird geladen …“:

  ```ts
  private readonly ladung = rxResource({ stream: () => this.service.lesen() });
  protected readonly daten = geladen(this.ladung);
  protected readonly fehler = ladefehler(this.ladung);
  protected laden(): void { this.ladung.reload(); } // „Erneut versuchen“
  ```

  - `reload()` tut nichts, solange die Resource lädt. Kann sich der Stand ändern, während noch geladen wird (Liste
    der Verträge: Speichern oder Löschen in den Details), zählt ein Signal als `params` hoch: Andere `params`
    brechen das laufende Laden ab, so überschreibt ein älterer Stand keinen neueren; `geladen()` lässt die
    bisherigen Daten dabei stehen.
  - Was nach dem Laden geschehen soll (Fokus nach dem Löschen), wartet in einem `effect` auf `status()` und den
    Stand, nicht in einem Callback des Ladens.
  - Formulare übernehmen den geladenen Stand in einem `effect` ins `FormControl`; die Antwort des Speicherns geht mit
    `ladung.set(antwort)` in die Resource, so gilt sie als neuer Stand (Währung, Komponenten). Was auch nach dem
    Verlassen der Seite noch ankommen muss (Komponenten an `HaushaltZustand`), ruft die Antwort des Speicherns
    selbst auf: Nach dem Zerstören nimmt die Resource nichts mehr an.
  - Schreibende Aufrufe (Speichern, Löschen) bleiben `subscribe()` nach den bestehenden Regeln.
  - Nicht `httpResource`: Die Services bleiben die API-Schicht (ADR 0018), Specs mocken sie weiter per `useValue`.

- **Meldungen und Chips:** genau die vier Zustände des Design Systems, Fehler, Warnung, Info und Erfolg
  (`art` der Hinweis-Box), bei Chips (`shared/chip`, `ton`) statt Fehler „neutral“. „Hinweis“ ist kein Zustand.
- **Angular:** Standalone-Komponenten, Signals, `OnPush` und zoneless (ADR 0017); `strict` und
  `strictTemplates` sind an.
- **Was `npm run lint` außer den Regeln von ESLint und angular-eslint prüft:**
  - Höchstens 400 Zeilen je Datei unter `src/`, ohne Leer- und Kommentarzeilen (`max-lines`); Specs sind
    ausgenommen.
  - Kein unbehandeltes Promise (`no-floating-promises`, `no-misused-promises`, typbewusst über `projectService`):
    Was niemand abwartet, wird mit `void` markiert, z.&nbsp;B. `void this.router.navigate(…)`. Jede geprüfte
    `.ts`-Datei muss darum in einer tsconfig stehen (`tsconfig.json` verweist auf app, spec und e2e).
  - Kein statischer Import aus einem anderen Fachbereich unter `features/` (`no-restricted-imports`, auch in
    Specs): Gemeinsames gehört nach `core/` oder `shared/`. Einzige Verbindung ist der dynamische Import der
    Kacheln in `features/start/kacheln.ts`, den die Regel nicht prüft.
  - Keine Import-Zyklen unter `src/app` (`scripts/zyklen-pruefen.mjs`, läuft vor `ng lint`): `import type` zählt
    nicht. Bei einem Zyklus reine Funktionen ohne DI in eine eigene Datei ziehen, wie `core/fehler/fehler-text.ts`
    neben `allgemeiner-fehler.ts`.
  - Jede GitHub Action unter `.github` per Commit-SHA mit Versionskommentar (`scripts/actions-pruefen.mjs`, läuft
    vor `ng lint`; siehe „Tests und CI“).
  - Gemeinsame Testdaten mehrerer Specs stehen in `*-testdaten.ts` (nur in `tsconfig.spec.json`, nicht im
    App-Build), z.&nbsp;B. `features/vertraege/formular/vertrag-testdaten.ts`.
- **Oberfläche ohne UI-Bibliothek** (ADR 0016): Markup nach Design, Icons als Inline-SVG, die Schrift
  Manrope lokal aus `@fontsource-variable/manrope`, Formularfelder und Buttons als Mixins in
  `shared/formular/_formular.scss`. Jedes `<select>` steht in `app-auswahl` (`shared/formular/auswahl.ts`): Sie zeichnet
  das Symbol „aufklappen“ statt des Pfeils des Browsers, der je Browser dicht am Rand sitzt (Mixin `auswahl`). Ab
  901 px ist das aufgeklappte Menü ein anpassbares select (`appearance: base-select`) wie der Baustein „Menü“, einmal
  global (`auswahl-menue` in `styles.scss`); wo der Browser es nicht kann (Firefox) und bis 900 px bleibt das Menü
  bzw. Auswahlrad des Systems. Es bleibt ein echtes select: Tastatur, Screenreader und Formulare unverändert.
- **Design zuerst** (ADR 0020): Seiten und Verhalten entstehen im
  [Canvas „Haushaltsbuch“](https://claude.ai/artifact/1MUUwCGUPdDSQ15Ab5QzWb), der Code folgt daraus.
  Die Farb-Tokens `--app-*` in `src/styles.scss` sind genau die Farben des
  [Design Systems „Haushaltsbuch“](https://claude.ai/artifact/1mDWVeKNzU1Mp3Co6TFD7H), mit denselben
  Namen; eine neue Farbe oder ein neuer Baustein kommt zuerst dorthin. Anwendung und Canvas
  bleiben immer gleich: Muss der Code abweichen (Texte, Bedingungen, Layout), wird das Artboard in derselben
  Änderung angepasst; ein Vermerk am Issue allein reicht nicht.
- **Canvas und Design System prüfen:** Im Canvas stehen Farben nur als `var(--app-…, <Wert>)`: Der Canvas stellt
  die Tokens des Design Systems als CSS-Variablen bereit, und sein Farbwähler schreibt sie so. Farben von SVGs
  stehen dafür in `style`, nicht in Attributen wie `stroke="…"`. Abstände, Radien und Schriftgrößen kommen nur aus
  den Skalen. Nach jeder Änderung am Canvas oder am Design System den geänderten Stand laden (Ordner mit
  `project/`) und `npm run design:pruefen -- <Ordner>` ausführen; das Skript prüft auch, dass `styles.scss` und
  `_masse.scss` zu den Tokens passen. In der CI läuft es nicht, weil sie den Canvas nicht laden kann.
- **Maße nur aus den Skalen:** Schriftgrößen, Radien und Abstände (`gap`, `padding`, `margin`) kommen aus
  `src/styles/_masse.scss` (`@use 'masse' as *;`) und heißen wie im Design System: `$abstand-1` bis
  `$abstand-12` (Zahl × 4 px) und `$abstand-halb`, `$radius-klein` bis `$radius-pille`, `$schrift-klein` bis
  `$schrift-anzeige`. Feste Werte nur für Ausnahmen mit Kommentar: 1-px-Linien, Zeilenhöhen, Layoutmaße.
