# Oberfläche

Wie sich die Oberfläche verhält und warum: Rückmeldungen, Fehler, Formulare, Layout und die einzelnen Bereiche.
Maßgeblich ist das Design im [Canvas „Haushaltsbuch“](https://claude.ai/artifact/1MUUwCGUPdDSQ15Ab5QzWb) (ADR 0020);
Werte wie Dauern, Breiten und Abstände stehen dort oder im Code, nicht hier
([Design zuerst](entwicklung.md#design-zuerst)). Anmeldung, Sitzung und Komponenten stehen in
[`architektur.md`](architektur.md).

## Benachrichtigungen

Rückmeldungen nach Aktionen stehen an einem festen Ort, nicht in der Seite: Seiten rufen
`Benachrichtigungen.melden()` (`core/benachrichtigungen`) mit Art, Titel und optional Text, Link und `dauerhaft`,
Texte immer als Schlüssel und Parameter ([Texte der Meldungen](#texte-der-meldungen)).
Die Seite springt dafür nicht, der Fokus bleibt, wo er ist; verschwindet sein Element (z.&nbsp;B. nach dem
Löschen), setzt die Seite ihn sinnvoll neu. Dieselbe Regel gilt im Design System („Toast oder Box?“ in dessen
README): Zeigt ein Artboard eine solche Rückmeldung als Box, ist das Artboard falsch, nicht der Code.

- **Toasts** (`shared/benachrichtigungen`, einmal in `App`, damit die Live-Region vor der ersten Meldung steht):
  Sie stehen immer im selben Abstand unter dem, was oben steht: Kopfzeile und eigene Leisten tragen `data-kopf`, der
  Stapel misst deren Unterkante in jedem Frame, solange Toasts stehen. Bis 900&nbsp;px stehen sie unten, neueste unten
  (#377): Oben verdeckten sie Überschrift und Felder, an denen man gerade arbeitet, unten erreicht man sie mit dem
  Daumen. Dort halten sie 8&nbsp;px Abstand über dem, was unten liegt und `data-fuss` trägt (Tab-Leiste, Blätter von
  unten; nur, was bis an den Rand reicht), und über der Tastatur (`visualViewport`), sonst 16&nbsp;px über dem sicheren
  Rand. Am Desktop oben rechts unter der Glocke, neueste oben; solange oben eine Leiste steht, die `data-toasts-unten`
  trägt (die Auswahlleiste der Mehrfachauswahl), unten rechts, neueste unten, damit sie weder Leiste noch Liste
  verdecken. Über einem modalen Dialog (alle Dialoge der App öffnen
  mit `showModal()`) hängt der Stapel im obersten Dialog und steht dort als Popover in der obersten Ebene: Außerhalb
  wäre er verdeckt und inert, das „×“ und „Kopieren“ eines Fehler-Toasts ließen sich nicht bedienen. Beim Umhängen
  laufen Einblenden und Zeitbalken weiter, ohne Toasts oder Dialog steht er wieder in `App`. Erfolg, Info und Warnung verschwinden nach
  einer Zeit, die mit der Wichtigkeit wächst (Warnung mit Zeitbalken); Fehler und `dauerhaft` bleiben, bis man sie
  schließt. Maus oder Fokus halten die Zeit an, damit niemand beim Lesen unterbrochen wird. Der Stapel ist begrenzt:
  Ein neuer Toast schiebt den ältesten zeitgesteuerten ins Center, Fehler gehen nie verloren. Fehler als `alert`,
  sonst `status`, die Art steht für Screenreader vor dem Titel. Eine Handlung zur Meldung (`aktion`, z.&nbsp;B.
  „Rückgängig“) steht als Textknopf unter dem Text; der Toast steht dann 8&nbsp;s. Ein Klick darauf entfernt ihn ohne
  Eintrag im Center und führt sie aus; abgelaufen kommt er ohne die Handlung ins Center, denn danach gilt sie nicht
  mehr.
- **Meldungscenter** hinter der Glocke (`shared/glocke`): Abgelaufene Toasts kommen ungelesen hinein, geschlossene
  gelesen, damit nichts unbemerkt verschwindet. Es hält nur die neuesten Einträge; jeder lässt sich als gelesen
  markieren und entfernen, alle auf einmal ebenso.
- **Speicher:** Das Center liegt im `sessionStorage` des Tabs, gebunden an die E-Mail-Adresse des Nutzers (ein
  anderer Nutzer verwirft es). Es übersteht Neuladen und Seitenwechsel; Abmelden und Konto löschen leeren es vorher
  (`leeren()`), auch in allen anderen Tabs, ebenso die Anmeldung eines anderen Nutzers in einem anderen Tab
  ([Mehrere Tabs](architektur.md#ablauf-der-sitzung)). Eine abgelaufene Sitzung blendet es nur aus, bis sich derselbe
  Nutzer wieder anmeldet (nach dem neu Anmelden im Dialog bleibt es stehen). Das ist eine der Ausnahmen zu ADR&nbsp;0018 ([Zustand](architektur.md#zustand)) und steht in
  der Datenschutzerklärung.
- **Vor dem Login** nur zeitgesteuerte Toasts ohne Center, denn es gibt noch keinen Nutzer, an den es gebunden
  wäre: abgemeldet, Konto angelegt ohne automatische Anmeldung. Sie verschwinden beim Anmelden. Die abgelaufene
  Sitzung und die Anmeldung eines anderen Kontos in einem anderen Tab stehen als Hinweis-Box auf dem Login.
- **Was am Ort bleibt:** Feldfehler am Feld, die Fehlerbox über dem Formular, Ladefehler mit „Erneut versuchen“,
  der 409-Hinweis auf der Seite Komponenten.

Meldungen und Chips kennen genau die vier Zustände des Design Systems: Fehler, Warnung, Info und Erfolg (`art` der
Hinweis-Box), bei Chips (`shared/chip`, `ton`) statt Fehler „neutral“. „Hinweis“ ist kein Zustand.

### Texte der Meldungen

Eine Meldung trägt keinen fertigen Text, sondern eine `Nachricht` (`core/benachrichtigungen/nachricht.ts`): einen
Schlüssel der Übersetzung und rohe Parameter. Erst `NachrichtPipe` (`shared/benachrichtigungen`) macht daraus Text. So
wechseln offene Toasts und alte Einträge der Glocke Sprache und Format mit, auch nach dem Neuladen.

- **Parameter nennen ihren Typ,** wenn sie nicht so angezeigt werden, wie sie sind: `datum` (ISO-Datum), `uhrzeit`
  (ISO-Zeitpunkt), `betrag` (Dezimal-String mit `waehrung`) und `text` (wieder ein Schlüssel, z.&nbsp;B. der Name einer
  Komponente). Namen aus den Daten und Anzahlen stehen ohne Typ. Der Client formatiert damit allein nach den Daten,
  ohne je Schlüssel zu wissen, was ein Parameter ist.
- **Dasselbe Modell** ist für die dauerhaften Benachrichtigungen des Backends vorgesehen (bjoernb94/Haushaltsbuch-Backend#183).
  Die Schlüssel stehen deshalb unter `gemeinsam.meldung.*`. `betrag` nutzt bisher keine Meldung der SPA.
- **Beim Lesen aus dem Speicher** verwirft das Center Einträge, die diese Version nicht anzeigen kann: mit fertigem
  Text von früher, unbekanntem Schlüssel oder fehlendem Parameter. Sonst bräche ein alter Eintrag nach einem Update
  die Glocke.

## Allgemeine Fehler

Fehler, die keine Seite selbst behandelt (`default`), sehen überall gleich aus (`core/fehler/fehler-text.ts` ohne
DI, `fehlerMelden()` in `core/fehler/allgemeiner-fehler.ts`). `fehlerGrund()` liefert den Schlüssel
(`gemeinsam.fehler.grund.*`) und unterscheidet zwei Fälle:

- **Nicht erreichbar** – keine Antwort (Status 0), Fehlerseite von nginx (502–504) oder
  `KEYCLOAK_NICHT_ERREICHBAR`: „Der Server ist gerade nicht erreichbar.“
- **Unerwartet** – `INTERNER_FEHLER`, Fehler im Programm (`ANFRAGE_UNGUELTIG`, `METHODE_NICHT_ERLAUBT`,
  `CSRF_TOKEN_UNGUELTIG`) und alles Unbekannte: „Es ist ein unerwarteter Fehler aufgetreten.“

Nach einer Aktion (Speichern, Löschen, Schalter, Anmeldung, Registrierung) meldet die Seite im `default` mit
`fehlerMelden()` einen Fehler-Toast: ihren eigenen Titel („Der Vertrag konnte nicht gelöscht werden.“), als Text
`fehlerSchluessel()`, also den Grund mit „Bitte versuche es später erneut.“ bzw. „Bitte versuche es erneut.“ Ladefehler
bleiben in der Hinweis-Box mit „Erneut versuchen“; die Seite stellt ihren Satz vor den Grund („Die Verträge konnten
nicht geladen werden. Der Server ist gerade nicht erreichbar.“).

Bei einem unerwarteten Fehler steht unter dem Text die **Fehler-ID** (`traceId` der Fehlerantwort, `fehlerId()` in
`core/fehler/fehler-text.ts`), ganz und mit „Kopieren“ (Baustein `shared/fehler-id`): im Toast, im Meldungscenter und
in der Hinweis-Box eines Ladefehlers (`ladefehler()` liefert Grund und ID). Dieselbe ID steht in jeder Logzeile der
Anfrage im Backend, so findet der Betreiber den Fehler, wenn ein Nutzer sie ihm nennt. Fehlt sie (ältere Backends,
Tracing aus) oder war der Server nicht erreichbar, steht nichts da. Ohne Zwischenablage im Browser (über HTTP außer
localhost) fehlt nur der Knopf; ein Klick markiert die ID ganz. Eine Kachel der Startseite, deren Code nicht lädt, hat
keine: Da kam keine Antwort des Backends.

`CSRF_TOKEN_UNGUELTIG` kommt nur, wenn das Cookie `XSRF-TOKEN` fehlt oder verfälscht ist (wann das Backend es
setzt: [Ablauf für die SPA](https://github.com/bjoernb94/Haushaltsbuch-Backend/blob/main/docs/api.md#ablauf-für-die-spa)).
In der SPA passiert das praktisch nur, wenn jemand die Cookies löscht, während die Seite offen ist; dann fehlt auch
die Session, ein neuer Versuch endete mit 401. Es gibt deshalb keinen automatischen neuen Versuch.

Fehler im Programm selbst (JavaScript-Fehler, ein Chunk, der nicht lädt) zeigt die Oberfläche bisher nicht
([Anwendungsstart](architektur.md#anwendungsstart)).

## Konflikte (409)

Bei 409 `KONFLIKT` (ADR 0012, veraltete `version`) verwirft die Seite die Eingaben, lädt den aktuellen Stand und
meldet einen Info-Toast „… wurde inzwischen geändert. Bitte prüfen und erneut …“ (z.&nbsp;B. „Der Vertrag wurde
inzwischen geändert. Bitte prüfen und erneut bearbeiten.“, „Dein Haushalt wurde inzwischen geändert. Bitte prüfen
und erneut speichern.“). Eingaben zusammenzuführen hieße, fachlich zu entscheiden, welche gelten.

Die `version` des Haushalts gilt für Währung und Komponenten zusammen (ADR 0034), deshalb nennen deren Texte den
Haushalt. Ausnahme ist die Seite Komponenten: Sie speichert jeden Schalter sofort, es gibt also keine Eingaben zu
verwerfen; sie zeigt eine Info-Box über der Liste, damit sichtbar bleibt, warum die Schalter anders stehen als
geklickt ([Einstellungen](#einstellungen)). Ebenso „Import prüfen“ bei `VORSCHAU_VERALTET`: Die Zahlen ändern sich
unter der Hand, die Info-Box sagt warum und dass noch nichts importiert ist ([Finanzübersicht](#finanzübersicht)).

Beim Anlegen gibt es keine `version` und keinen Stand zum Neuladen. 409 heißt dort, dass jemand gleichzeitig
dasselbe angelegt hat; die Seite zeigt das wie den passenden Feldfehler und lässt die Eingaben stehen (z.&nbsp;B.
„Konto anlegen“, [Finanzübersicht](#finanzübersicht)).

## Ungespeicherte Eingaben

Ein Formular meldet Änderungen an `core/ungespeichert`, bei jeder Änderung neu und ohne `distinctUntilChanged`:
Belegt es sich neu (nach 409) und meldet dabei direkt „keine Eingaben“, ginge die nächste Eingabe sonst unter. Wer es verlässt, wird im Dialog der Shell gefragt:
`ungespeichertGuard` (`canDeactivate`) auf Routen mit Formular, `bestaetigen()` für alles andere, das ein Formular
schließt oder verlässt; das Abmelden fragt, bevor die Sitzung endet. Umleitungen, die passieren müssen (403, 401
ohne ungespeicherte Eingaben), und erfolgreiches Speichern rufen vorher `vergessen()` auf. Läuft die Sitzung mit
ungespeicherten Eingaben ab, bleiben sie: neu anmelden im Dialog
([Ablauf der Sitzung](architektur.md#ablauf-der-sitzung)). Beim Schließen des Tabs und beim Neuladen erscheint nur
der Standarddialog des Browsers.

Eine Seite kann eigene Texte für die Rückfrage melden (`Rueckfrage`, z.&nbsp;B. „Import verwerfen?“) und dazu
`verworfen`, das nur nach „Verwerfen“ im Dialog läuft (so löscht Schritt 1 des Imports einen schon angelegten Import),
nie nach `vergessen()`.

Bricht die Rückfrage eine Navigation über den Zurück-Button ab, bleibt der Verlauf des Browsers stimmig
([Anwendungsstart](architektur.md#anwendungsstart)).

## Formularfehler

Alle Formulare zeigen Fehler gleich (ADR 0025); den Zustand hält `Formularfehler` (`shared/formular/formularfehler.ts`),
das Formular sagt ihm nur, wie es prüft (meist `anfragePruefen()` mit der Anfrage, die es senden würde, siehe
[Prüfregeln](architektur.md#prüfregeln)), welches Feld zu welchem Pfad gehört und welche Texte es selbst hat.

- **Wann geprüft wird:** Ein Feld wird geprüft, wenn man es nach einer Änderung verlässt; Felder, die man nur mit
  Tab durchläuft, bleiben ohne Fehler. Hat ein Feld einen Fehler, prüft jede Änderung es sofort neu: Der Fehler
  verschwindet, sobald es passt, und wechselt den Text bei einer anderen Regel. Beim Absenden werden alle Felder
  geprüft. Verlässt man ein Feld mit gedrückter Maus- oder Fingertaste, prüft `nachDemKlick()` erst nach dem Klick;
  sonst verschöbe der Fehlertext das Layout, und der Klick auf „Speichern“ ginge daneben.
- **Anzeige:** Text am Feld (`aria-invalid`, `aria-describedby`). Erst nach dem Absenden steht über dem Formular die
  Hinweis-Box „Bitte prüfe die markierten Felder.“, solange ein Feld einen Fehler hat; der Fokus geht aufs erste Feld
  mit Fehler (`fehlerFokussieren()`), bei Tabs auf den ersten Tab mit Fehler. Ein Fehler ohne Feld (Serverfehler,
  keine Verbindung) kommt nicht ins Formular: `antwort()` liefert dann `false`, und die Seite meldet ihn als
  Fehler-Toast ([Allgemeine Fehler](#allgemeine-fehler)); Eingaben und Fokus bleiben.
- **Fehler des Backends:** `antwort(error)` ordnet `felder` über ihren Pfad den Feldern zu, auch mit Index
  (`preise[2].gueltigAb`), und zeigt sie sofort, auch Regeln über mehrere Felder. Sie gehen dem eigenen Fehler am
  Feld vor und verschwinden, sobald man das Feld ändert.
- **Fehler der Vorschau:** Prüft das Backend schon beim Tippen (Vertragsformular: `POST /api/vertraege/vorschau`),
  gibt das Formular die `felder` einer 400 `VALIDIERUNG` an `vorschau(felder, fokus)`; jede Antwort ersetzt die
  Fehler der vorigen, eine erfolgreiche nimmt sie weg. Sie stehen wie die des Backends am Feld (nach denen beim
  Speichern, vor den eigenen), ohne Fehlerbox. Hat das Feld mit dem Fokus sich seit dem letzten Verlassen geändert,
  tippt man noch: Neue Fehler warten, bis man es verlässt, weggefallene verschwinden sofort. Andere Fehler der
  Vorschau (500, keine Verbindung) lassen die bisherigen stehen, die Zusammenfassung zeigt dann keine Werte. Was
  schon an einem einzelnen Feld scheitert, schickt das Vertragsformular gar nicht erst mit (`vorschauAuswahl()`),
  damit die übrigen Werte stehen bleiben; die Positionen der übrigen Zeilen merkt es sich, `vorschauFelder()` legt
  die Pfade der Antwort auf die Zeilen im Formular zurück.
- **Texte:** je `code` allgemein in `core/fehler/feldfehler-texte.ts`, Werte wie Grenzen aus den `parameter`n des
  Feldfehlers, Zahlen und Daten darin im Format (Option `format` von `Formularfehler`). Ein Formular überschreibt einen Text für ein Feld nur, wo der allgemeine nicht passt (z.&nbsp;B.
  „Bitte gib den Anbieter ein.“), und hat die Texte zu Regeln über mehrere Felder.
- **Was das Formular selbst prüft:** nur, was sonst still verloren ginge: Zahlen, die sich nicht lesen lassen oder
  mehrdeutig sind ([Zahlenfelder](#zahlenfelder)), der Wert zu einem Schalter, den es nur in der SPA gibt („Gekündigt“ braucht
  „Gekündigt zum“), und die Nachkommastellen der gewählten Währung (`nachkommastellenPruefen()`). Dazu bei der
  Registrierung die Passwortrichtlinie ([Passwortregeln](architektur.md#passwortregeln)).
- **Codes ohne Feld:** Gehört ein Code des Backends ohne `felder` zu einem Feld (z.&nbsp;B.
  `EMAIL_BEREITS_VERGEBEN`), gibt die Seite ihn als `antwort(error, felder)` an; der Text steht dann am Feld. Fehler
  der Anmeldung ohne Feld (falsche Zugangsdaten, gesperrtes oder unvollständiges Konto) stehen wie im Design in der
  Box über dem Login, bis man tippt.
- **Lädt:** Solange eine Anfrage läuft, ist der Knopf gesperrt, trägt `aria-busy` und nennt den Vorgang („Wird
  gespeichert …“); die Felder bleiben bedienbar. Die Texte und Ausnahmen (Kopfleiste, Knopf mit Fokus im Dialog)
  stehen im Design System beim Knopf.
- **Pflicht und optional:** „*“ und „(optional)“ nur, wo ein Formular beides mischt; sind alle Felder Pflicht
  (Anmeldung, Registrierung, Haushalt einrichten, Dialoge mit Passwort), gibt es keine Markierung.
- **Wo:** alle Formulare: Vertrag anlegen und bearbeiten, „Wieder aufnehmen“, Anmeldung, Registrierung, Haushalt
  einrichten, Währung, „Konto löschen“ und neu Anmelden nach Ablauf der Sitzung.

## Zahlenfelder

Beträge und Prozent (Vertragsformular, „Wieder aufnehmen“) sind Textfelder mit `appZahl` (`shared/formular/zahl-feld.ts`,
#319); gelesen und gezeigt wird mit `shared/format/zahl-eingabe.ts`.

- **Lieber ablehnen als raten:** Gelesen wird nur die Schreibweise des Formats (`1.234,50` bei `de-DE`, `1,234.50` bei
  `en-GB`/`en-US`, jeweils auch ohne Tausendertrenner, `,5` als 0,5). Falsch gesetzte Tausendertrenner (`12.50` bei
  `de-DE`), andere Zeichen (auch Währungszeichen: Die Einheit steht schon im Feld) und ein Trenner am Ende sind
  „nicht lesbar“; der Text bleibt stehen, damit man ihn korrigieren kann. Eine Grenze für die Zahl der Ziffern gibt
  es beim Lesen nicht (der Wert bleibt ein Dezimal-String, nie `number`), die Stellen prüft `Digits`. Genau drei Ziffern nach dem Dezimaltrenner
  hinter höchstens drei Ziffern (`1.234` bei `en-GB`) sind „mehrdeutig“, der Fehler nennt den anderen Betrag („Meinst
  du 1,234.00?“): Keine Währung hat drei Nachkommastellen, wer so schreibt, meint fast immer Tausender. Zu viele
  Nachkommastellen lehnt die Prüfung des Werts ab (`Digits`, `Nachkommastellen`), nicht das Lesen. Prozent kennen
  weder Tausendertrenner noch Minus.
- **Der Wert, nicht der Text:** Das Feld liest bei jeder Eingabe, im Formular liegt immer der gelesene Wert als
  Dezimal-String wie in der API (`"1234.5"`, bzw. der Lesefehler); Prüfung (`core/pruefung`, `x-regeln`), Vorschau und Anfrage sehen nur sie. Beim Verlassen zeigt das
  Feld den Wert neu formatiert (`1234,5` → `1.234,50`, mit den Nachkommastellen der Währung, nie gerundet), damit man
  sieht, wie er gelesen wurde.
- **Formatwechsel** (auch aus einem anderen Tab) ändern nur die Anzeige und den Platzhalter (`0,00` / `0.00`), nie den
  Wert, und zählen nicht als ungespeicherte Eingabe. Im Feld, in dem man gerade tippt, gilt bis zum Verlassen das
  Format vom Betreten: Der Text unter dem Cursor ändert sich nicht, und er wird nicht plötzlich anders gelesen.
- **Fehlertexte** am Betrag nennen ein Beispiel im Format („z.&nbsp;B. 1.234,50“, ohne Nachkommastellen „1.234“;
  `betragFehlerText()` in `shared/formular/zahl-fehler.ts`).
- **Datumsfelder bleiben natives `<input type="date">`** (bewusste Abweichung vom Format): Der Browser zeigt sein
  eigenes Format und liefert immer ISO; es gibt nichts falsch zu lesen, und Tastatur, Screenreader und die
  Datumsauswahl auf dem Handy funktionieren ohne eigenen Code. Angezeigte Daten außerhalb von Feldern folgen dem
  Format (`datumText()`).

## Layout und Navigation

Die Oberfläche kennt zwei Breiten: **schmal** bis 900&nbsp;px (Handy, kleines Tablet) und **breit** ab 901&nbsp;px.
Die Doku, die Stile und die E2E-Tests (`@mobil`, [E2E-Tests](tests.md#e2e-tests)) richten sich nach dieser Grenze;
alle anderen Maße stehen im Canvas.

- **Breit:** Alle Seiten der Shell, auch die Startseite, haben links eine mitlaufende Seitenleiste
  (`shell/hauptmenue`) mit Logo, allen Bereichen (ausgeschaltete und noch nicht verfügbare gedimmt, ohne Link),
  unten „Einstellungen“ und dem Copyright. Daneben steht eine mitlaufende, durchscheinende Kopfzeile (der
  Weichzeichner auf eigener Ebene, damit Menüs nicht darin gefangen sind): der Seitentitel (die `h1`), optional mit
  Pfad davor („Einstellungen ›“), und die Hauptaktion als kleiner Primärknopf stehen bündig mit dem Inhalt. Der
  Inhalt ist in der Breite begrenzt und steht mittig neben der Seitenleiste (`raender.neben-seitenleiste`). Steht
  er in einer schmaleren Spalte (Einstellungen und ihre Unterseiten), meldet die Seite `schmal`, und Titel, Pfad und
  Hauptaktion richten sich an dieser Spalte aus statt an der vollen Breite. Glocke
  (`shared/glocke`) und Nutzermenü (`shared/nutzermenue`, eine Instanz) stehen am rechten Fensterrand; wo der
  Seitenteil davor endet, misst `kopfAusrichten()`. Einen Trennstrich gibt es nur, wenn die Hauptaktion direkt
  neben der Glocke steht. Die Fußzeile der Shell zeigt nur Impressum und Datenschutz, mittig unter der
  Seitenleiste. Version und Systemstatus stehen in den Einstellungen, die Umgebung zeigt der Streifen
  ([Version und Umgebung](architektur.md#version-und-umgebung)).
- **Schmal:** Jede Seite hat eine mitlaufende, durchscheinende Kopfzeile ohne Logo und Titel, mit „Zurück“, „+“
  (Hauptaktion), Glocke und Nutzermenü (über der Tab-Leiste, solange das Menü offen ist). Die Shell ergänzt die
  Tab-Leiste und blendet ihre Fußzeile aus; die Einstellungen erreicht man über das Nutzermenü. Mehr als fünf
  Einträge (mit Übersicht, in fester Reihenfolge): Die Tab-Leiste zeigt vier und „Mehr“, der Rest öffnet sich als
  Blatt von unten (Fokus hinein, Esc, Klick daneben und Navigation schließen, Fokus zurück auf „Mehr“). Liegt die
  aktuelle Seite im Blatt, ist „Mehr“ markiert. Heute gibt es genau fünf; die Liste kommt über das Token
  `HAUPTMENUE_BEREICHE`, damit Unit-Tests „Mehr“ prüfen können. Auf dem Handy öffnet sich auch das Meldungscenter
  als Blatt von unten.
- **Seitenaktionen:** Seiten melden Titel, Pfad, „Zurück“ und Hauptaktion mit `seitenaktionenMelden()`
  (`shared/seitenaktionen`). Optional ein `titelZusatz` hinter dem Titel („Schritt 1 von 2“, unter 1100&nbsp;px weg)
  und eine zweite Aktion `zweit` („Importieren“): breit ein sekundärer kleiner Knopf mit Symbol links der
  Hauptaktion, nur das Symbol, wenn der Kopf eng wird; schmal ein Symbol vor „+“, außer die Seite hat `mehr`, dann
  steht sie dort als erster Eintrag. Ihre eigene `h1` trägt die Klasse `nur-mobil`, so gibt es je Breite genau eine.
  „Zurück“ und „+“ stehen nur schmal in der Kopfzeile, Titel, Pfad und Hauptaktion nur breit. Meldet eine Seite
  `eigeneLeiste` (Neuer Vertrag: Abbrechen | Sichern), bekommt sie schmal weder Kopfzeile noch Tab-Leiste.
- **Dialoge** nutzen das Mixin `dialog` aus `src/styles/_dialog.scss` (natives `dialog`, schmal als Blatt von unten
  mit der Handlung über „Abbrechen“), wie `bausteine.css` im Canvas. Eine Rückfrage (`shared/bestaetigen-dialog`)
  schließt mit der Antwort; mit `sendetText` bleibt sie offen, bis die Anfrage durch ist, und nach einem Fehler steht
  sie noch da (Fehler-Toast darüber, wie im Design System). Solange sie wartet, nimmt sie weder Esc noch „Abbrechen“
  an; „Ja“ ist nur `aria-disabled`, damit der Fokus darauf bleibt.
- **Menü an einer Listenzeile** („…“, Baustein Menü) ist `shared/zeilenmenue`: nur ab 901 px, dort auch per
  Rechtsklick auf die Zeile; Pfeiltasten, Pos1, Ende, Esc (Fokus zurück auf „…“) und Tab. Bis 900 px öffnet ein
  Tippen die Zeile, dort stehen alle Aktionen. Die Einträge legt die Zeile hinein (`button appMenueEintrag`).
- **Monatswahl** (`shared/monatswahl`, Baustein Monatswahl) meldet nur die Wahl; den Monat hält die Seite, die
  Grenzen und den laufenden Monat liefert das Backend. Ihre Ebene (breit Popover, schmal Blatt von unten) ist wie
  das Nutzermenü nicht modal: Esc, ein Klick daneben und Tab hinaus schließen sie, denn sie ist eine Auswahl, keine
  Rückfrage. Esc, Klick daneben und Wahl geben den Fokus an den Monatsnamen zurück.
- **Wo „Löschen“ steht:** immer am Objekt selbst (Details, Dialog), damit es in jeder Breite erreichbar ist; breit
  zusätzlich als Abkürzung im Menü der Zeile, abgesetzt als letzter Eintrag, mit derselben Rückfrage (Vertrag,
  Buchung). Nimmt das Löschen viel mit (Konto mit allen Buchungen, Benutzerkonto), steht es nur abgesetzt in einer
  eigenen Karte unter dem Formular und fehlt im Menü: Der Umweg schützt vor dem versehentlichen Klick.
- **Weitere Aktionen im Kopf:** Bis 900 px stehen Aktionen, die breit auf der Seite selbst stehen (z.&nbsp;B. „Konto
  bearbeiten“), hinter „…“ rechts in der Kopfzeile, statt sie mit Symbolen zu füllen. Die Seite meldet sie als
  Seitenaktion `mehr`; die Kopfzeile nutzt dafür `shared/zeilenmenue` mit `schmal` (nur bis 900&nbsp;px, Einträge
  44&nbsp;px hoch).
- **Scrollen:** Eine neue Seite beginnt oben ([Anwendungsstart](architektur.md#anwendungsstart)); Navigationen
  innerhalb einer Seite übergeben `scroll: 'manual'` ([Verträge](#verträge)).

### Sprachwahl

Ohne Session wählt man die Sprache selbst (`shared/sprachwahl`): auf Login und Registrierung, auf Impressum und
Datenschutz rechts in der Kopfzeile. Mit Session gilt die Sprache des Kontos, dort gibt es keine Sprachwahl
([Übersetzung](architektur.md#übersetzung)). Ein leiser Textknopf (Weltkugel, aktuelle Sprache, Pfeil,
`aria-expanded`) öffnet eine kleine Liste wie das Nutzermenü: jede Sprache in ihrer eigenen Sprache (mit `lang`),
damit man die eigene findet, auch wenn man die aktuelle nicht lesen kann; die aktuelle mit Haken und
`aria-current`. Esc, Klick daneben und die Wahl schließen sie, der Fokus geht zurück auf den Knopf; Tab hinaus
schließt sie auch. Ein eigener Umschalter für das Format fehlt: Vor der Anmeldung folgt es der Sprache.

Auf Login und Registrierung steht sie, solange Markenfläche und Inhalt nebeneinander stehen, oben rechts über dem
Inhalt (gedämpft); untereinander rechts in der grünen Fläche auf einer Mittellinie mit dem Logo (hell). Sie steht
vor dem Formular in der Tab-Reihenfolge. Scheitert das Laden einer Sprache, bleibt die alte, und ein Fehler-Toast
meldet es. Auf Impressum und Datenschutz erscheint sie erst, wenn feststeht, dass keine Session besteht, damit sie
nicht kurz vor dem Nutzermenü aufblitzt.

### Impressum und Datenschutz

`/impressum` und `/datenschutz` (`features/rechtliches`) sind mit und ohne Session erreichbar, ohne Guard; sie
prüfen die Session selbst (Nutzermenü, Ziel von „Zurück“). Sie haben die Kopfzeile mit Logo am linken Rand
(Variante `einfach`), „Zurück“ im Inhalt und eine Fußzeile mit Copyright; ohne Session auch mit
Systemstatus, nie mit Version ([Version und Umgebung](architektur.md#version-und-umgebung)).

Die Links (`shared/rechtliche-links`) geben die aktuelle Seite als `herkunft` im Navigation-State mit
(`shared/herkunft`); beim Wechsel zwischen den beiden bleibt sie erhalten. Der Link „Einstellungen“ im Nutzermenü
macht es ebenso. Die Angaben des Betreibers kommen aus `instanz.json` (`core/instanz`), nie aus dem Code; fehlt die
Datei oder ist sie unvollständig, steht dort ein Hinweis. Lizenz (fest) und Links zum Quellcode stehen immer
([Angaben des Betreibers](betrieb.md#angaben-des-betreibers)).

Beide Seiten gibt es auf Deutsch und Englisch, beide nach deutschem Recht; maßgeblich ist die deutsche Fassung, das
sagt die englische unter dem Stand. Die Datenschutzerklärung hat je Sprache eine eigene Vorlage
(`features/rechtliches/datenschutz-text`), ein langer Rechtstext lässt sich so am Stück lesen und prüfen; eine
Änderung gehört immer in beide. Das kurze Impressum nutzt Schlüssel. Was die App im Browser speichert (Cookies,
`localStorage`, `sessionStorage`) und am Konto, steht dort vollständig: Kommt etwas dazu, gehört es in den Text.

## Verträge

Details (`/vertraege/:id`, Tab in `?tab=`) und Bearbeiten (`/vertraege/:id/bearbeiten`) sind Kind-Routen der Liste.
Die Liste lädt die Daten und gibt sie weiter; `GET /api/vertraege/{id}` nutzt die SPA deshalb bewusst nicht. Neuer
Vertrag (`/vertraege/neu`) ist eine eigene Seite.

- Breit stehen die Details in einem Panel neben der Liste, Bearbeiten öffnet ein modales Sheet (natives `dialog`).
  Schmal nehmen beide den ganzen Bildschirm ein, aber verschieden (Design System, Rahmen): Die Details sind eine
  Ebene mit „Zurück“ und liegen unter der Tab-Leiste, die bedienbar bleibt; Bearbeiten und „Wieder aufnehmen“ sind
  eine Aufgabe mit „Abbrechen | Sichern“ und liegen als `dialog` über ihr. Wer eine Aufgabe verlassen will, bricht
  ab; aus den Details kommt man jederzeit in einen anderen Bereich.
- Neu und Bearbeiten speichern an derselben Stelle: breit in einer Fußleiste „Abbrechen“ + Primärknopf, die unten
  klebt (an der Seite bzw. am Sheet), damit Speichern auch in langen Tabs ohne Scrollen erreichbar ist; das Sheet
  zeigt oben dann nur den Titel. Das Sheet hat breit eine feste Höhe, damit es beim Wechsel der Tabs nicht springt
  und die Fußleiste auch bei kurzem Inhalt unten steht. Wie „Wieder aufnehmen“ ist es selbst die weiße Fläche: Das
  Formular steht darin ohne eigene Karte (die braucht es nur auf der Seite „Neuer Vertrag“), die Fußleiste reicht über
  die ganze Breite. „Sichern“ gibt es nur schmal in der Kopfleiste (Knopf-Regel im Design System). Beide
  „Abbrechen“ führen über dieselbe Route, fragen also gleich nach.
- Schließen geht im Verlauf zurück, wenn die Seite den Eintrag selbst geöffnet hat (Navigation-State `intern`),
  sonst ersetzt es ihn. So schließt der Zurück-Button, und geteilte Links funktionieren.
- Esc, ein Klick daneben und der Zurück-Button schließen alle über die Route, damit `ungespeichertGuard` nachfragt.
  Navigationen innerhalb der Seite übergeben `scroll: 'manual'`. Die Stile des Sheets stehen in
  `shared/layout/_sheet.scss`, auch für „Buchung erfassen“ ([Finanzübersicht](#finanzübersicht)).
- **Kategorie** (`shared/kategorieauswahl`): im Vertrag Pflicht, ohne „Ohne Kategorie“ (AN-21; an einer Buchung ist sie
  freiwillig, siehe [Finanzübersicht](#finanzübersicht)); „Bitte wählen“ steht nur im leeren Feld,
  nicht in der Liste, denn wählen lässt es sich nicht. Zur Wahl stehen nicht
  ausgeblendete Ausgaben für Verträge, eine schon gespeicherte bleibt sichtbar (AN-19). „Neue Kategorie anlegen …“
  steht als letzte Option hinter einem Trenner und öffnet unter dem Feld einen Bereich mit Name und Farbe (Vorschlag
  wie in den Einstellungen); angelegt wird sie als Ausgabe nur für Verträge (AN-20). Ein natives `select` kann
  keinen Knopf enthalten, deshalb die Option; das Feld selbst behält den bisherigen Wert, bis „Anlegen“ gelingt.
  Enter im Namen legt an, Esc schließt nur den Bereich (nicht das Sheet). Danach Erfolgs-Toast, die neue ist gewählt,
  der Fokus steht wieder auf dem Feld; die übrigen Eingaben bleiben. Die Kategorie bleibt, auch wenn der Vertrag
  nicht gespeichert wird; deshalb lädt die Liste den Katalog bei jedem Öffnen von Bearbeiten neu. 409
  `ZU_VIELE_KATEGORIEN` ist ein Fehler-Toast, der Bereich bleibt mit den Eingaben offen.

Beträge eines Vertrags stehen in seiner `waehrung`; Summen der Übersicht in der Währung des Haushalts, mit den
Hinweisen zur Umrechnung ([Geld](entwicklung.md#geld)).

In der Liste stehen die Beträge rechtsbündig mit Ziffern gleicher Breite, damit man sie vergleichen kann: breit ganz
rechts vor „…“, kompakt oben rechts neben dem Namen. Kompakt heißt: Die Liste selbst ist schmal (Container Query,
also auch neben den Details), nicht nur das Fenster. Die Kennzahlen darüber stehen schmal 2 × 2, damit der erste
Vertrag ohne Scrollen sichtbar ist. Ohne Verträge entfallen sie: Vier Nullen sagen nichts, und der Leerzustand mit
„Ersten Vertrag anlegen“ soll direkt unter dem Titel stehen. Gibt es nur beendete Verträge, bleiben sie.
Die Fristen in der Kachel der Startseite haben dieselbe Zeilengestalt wie die kompakte Liste: Name links, Betrag
rechtsbündig daneben, der Frist-Chip immer darunter.

Eine Kündigungsfrist hat in Liste, Details und auf der Startseite denselben Ton, dasselbe Symbol und dasselbe Wort
(`fristChip()` in `vertrag-texte.ts`, Regel im Design System, Bausteine Chips und Kennzahl): in Liste und Startseite
als Chip, in den Details als Kennzahl: Der Wert nennt ruhig das Datum („bis 30.11.2026“), darüber steht klein
„Jetzt kündigen“ mit Symbol in Warnfarbe. Die nächste Preisänderung zeigt dort ebenso „Preis steigt“ bzw. „Preis
sinkt“. Ob eine Frist drängt, sagt nie die Farbe allein (WCAG 1.4.1): Dringend ist Warnung mit Symbol und „Jetzt
kündigen“, alles andere neutral. Erfolg nie, denn Grün liest sich
als „alles gut“, eine Frist ist aber eine Aufgabe. Was dringend ist, entscheidet das Backend (`dringend`, ADR 0010).

## Finanzübersicht

Die Übersicht lädt Konten, Kennzahlen (`GET /api/finanzen/uebersicht`) und die Währung des Haushalts zusammen; ein
Fehler bei einem davon zeigt die Hinweis-Box.

- Oben vier Kennzahlen in der Währung des Haushalts: Gesamtsaldo, Girokonten, Erspartes und „Veränderung 12/2026“, wie
  über den Verträgen schmal 2 × 2 und ohne Konten nicht da. Die Veränderung gilt dem laufenden Kalendermonat bis
  heute wie die Einnahmen und Ausgaben im Konto; ein Strich bis Monatsende hülfe niemandem. Einnahmen und Ausgaben über alle Konten fehlen bewusst:
  Ohne erkannte Umbuchungen wären beide zu hoch, in der Veränderung heben sie sich auf. Negative Werte tragen
  Minuszeichen und Farbe (FÜ-5), die Veränderung ein Vorzeichen wie die Monatssummen im Konto.
- Die Info-Knöpfe zeigen nur die zutreffenden Sätze (`kennzahlen-texte.ts`): am Gesamtsaldo den ältesten Stand und
  Konten ohne Buchungen, am Ersparten, was dazu zählt, an der Veränderung je Grund des Backends die Konten, die nicht
  mitzählen. Kurs und fehlender Kurs stehen an jeder Kennzahl ([Geld](entwicklung.md#geld)); ohne Satz kein Knopf.
  Private Konten erwähnt der Text vorerst nicht. Ohne Buchungen steht „–“ mit dem Satz, wann der Wert erscheint;
  zählt kein Konto mit (nur Festgeld oder alte Auszüge), „–“ mit den Gründen.
- Je Konto in anderer Währung darunter „umgerechnet …“ (FÜ-6), ohne Kurs „gerade kein Kurs“: Daran sieht man, welches
  Konto in den Summen fehlt, der Info-Text sagt es nur allgemein. Die Zwischensumme der Bank und den gelben Hinweis
  „Seit 104 Tagen kein neuer Auszug“ liefert das Backend fertig (FÜ-4, FÜ-7), die SPA kennt keine Grenzen.

„Konto anlegen“ (`/finanzen/konten/neu`) ist eine eigene Seite wie „Neuer Vertrag“: breit eine Karte in der schmalen
Spalte mit klebender Fußleiste, schmal ohne Karte mit der Leiste „Abbrechen | Sichern“.

- Die Auswahl der Banken kommt vom Backend, in seiner Reihenfolge (KA-3); die SPA kennt keine Bank selbst. Darunter
  steht „Andere Bank …“ mit Textfeld. Der Hinweis „Kontoauszüge dieser Bank können wir noch nicht lesen …“ hängt an
  `lesbareFormate` und steht an der Auswahl bzw. bei „Andere Bank …“ unter dem Namen.
- Die IBAN steht beim Tippen in Vierergruppen und Großbuchstaben, gesendet wird sie so (das Backend bereinigt sie).
  Prüfsumme und Länge prüft die SPA wie das Backend (Regel `Iban` in `core/pruefung`). Ob Bank und IBAN
  zusammenpassen, ob die IBAN schon vergeben ist und ob eine „andere“ Bank in der Auswahl steht, meldet nur das
  Backend beim Speichern, als Feldfehler: Die Bankleitzahlen gehören nicht in die SPA. Wechselt man danach die Bank,
  verschwindet der Fehler an der IBAN, denn er galt der vorigen.
- Den Zinssatz gibt es nur ohne Girokonto (KA-11); ist er ausgeblendet, wird er nicht gesendet.
- Inhaber und Sichtbarkeit fehlen, solange ein Haushalt aus einer Person besteht (HR-9); das Backend setzt sie.

Die Seite eines Kontos (`/finanzen/konten/:id`, ein Klick auf seine Zeile) zeigt einen Kalendermonat (KO-12) und lädt
das Konto und diesen Monat getrennt; ein Fehler beim ersten Laden zeigt die Hinweis-Box, „Erneut versuchen“ lädt
beide neu, 404 wie bei „Konto bearbeiten“.

- Oben Bank, Kontotyp und Zinssatz (KO-11) mit den Labels „Nur für dich sichtbar“ und „Konto von …“
  (`inhaberVorname`), daneben „Konto bearbeiten“, bis 900&nbsp;px hinter „…“ im Kopf. Ob der Nutzer es ändern darf,
  sagt `bearbeitbar`; die SPA leitet das nicht aus `inhaberId` ab. Ohne das Recht fehlen „Konto bearbeiten“ und das
  Menü am Konto in der Übersicht (HR-3).
- Kennzahlen Kontostand und Stand, ohne Kontoauszug „–“; dazu Einnahmen und Ausgaben im gewählten Monat („Ausgaben
  03/2024“, Monat und Beträge, beide positiv, aus `monate[0]` vom Backend), aus Auszügen und von Hand. Im laufenden
  Monat (ob er es ist, sagt `laufenderMonat`) sagt der Info-Knopf „bis heute“ und dass nach dem letzten Auszug
  Gebuchtes fehlt, bis es importiert oder von Hand erfasst ist; in einem vergangenen „Alle Buchungen im März 2024“
  (KO-8, KO-9). Ohne Buchungen stattdessen nur „Noch keine Buchungen“, ohne Suche und Monatswahl (KO-7), mit
  „Kontoauszüge importieren“, wenn man es bearbeiten darf.
- Hat das Konto einen offenen Import, der gelesen wird oder gelesen ist (`offenerImport`: `LESEN`, `PRUEFEN`,
  `FEHLGESCHLAGEN`), steht oben der Hinweis mit dem Weg zu ihm; „Importieren“ führt dann ebenfalls dorthin (LE-5).
- Der Monat steht in der Adresse (`?monat=JJJJ-MM`), ohne Angabe der laufende; eine Angabe in anderer Form gilt als
  keine. Neben der Suche steht rechts die Monatswahl (`shared/monatswahl`, bis 900&nbsp;px darunter in voller Breite)
  mit den Grenzen `ersterMonat` und `letzterMonat` und den Punkten aus `monateMitBuchungen`. Ein Wechsel ersetzt den
  Eintrag im Verlauf (`replaceUrl`), Zurück verlässt also die Seite; nennt das Backend an einer Grenze einen anderen
  Monat, übernimmt die Adresse ihn (`konto-monat.ts`).
- Beim Wechsel zeigt die Monatswahl sofort den neuen Monat; Kennzahlen und Liste des alten bleiben stehen und sind
  nach 300&nbsp;ms gedimmt (`$deckkraft-gedimmt`, `aria-busy`), bis der neue da ist. Bei schnellem Blättern zählt nur
  der zuletzt gewählte. Danach sagt ein Status den Monat an („März 2024“, ohne Buchungen „März 2024, keine
  Buchungen“); der Fokus bleibt in der Monatswahl. Scheitert ein Wechsel, kommt ein Fehler-Toast, Monatswahl und
  Adresse gehen zum gezeigten Monat zurück.
- Bis 900&nbsp;px blättert auch Wischen mit dem Finger über die Buchungen (`konto-wischen.ts`, KO-2): nach links der
  nächste, nach rechts der vorige Monat, an den Grenzen nichts, während einer Suche gar nicht. Es zählt ab 60&nbsp;px
  waagerecht und mindestens 1,5-mal so weit wie senkrecht; `touch-action: pan-y pinch-zoom` lässt Scrollen und Zoomen
  beim Browser. Es ist eine Ergänzung, alles bleibt mit den Pfeilen erreichbar. Einen Übergang gibt es
  nicht: Inhalt bewegt sich in der App nirgends, nur Ebenen darüber (Blatt, Dialog, Toast).
- Ohne Suche eine Karte für den Monat mit der Summe des Backends. Ein Monat ohne Buchungen ist kein Fehler: Karte mit
  seiner Überschrift und „Keine Buchungen in diesem Monat“, am eigenen Konto „Fehlt ein Kontoauszug? Kontoauszüge
  importieren“, die Kennzahlen 0,00&nbsp;€.
- Labels je `kennzeichen`; Anfangsbestand und Ausgleich benennt die SPA selbst, ihr Betrag steht ohne die Farben von
  Ein- und Ausgabe, der Info-Knopf am Label erklärt die Berechnung aus `berechnung`.
- Die Kategorie (`kategorie` der Buchung) steht nur als Anzeige mit Punkt und Name hinter dem Datum, bis 900&nbsp;px in
  einer eigenen Zeile darunter (AN-10); für Screenreader mit „Kategorie“ davor. Ohne Kategorie steht dort nichts,
  ebenso bei Anfangsbestand und Ausgleich. Geändert wird sie im Dialog oder für mehrere in der Mehrfachauswahl
  (unten). Auch bei Konten, die man nur ansieht, ist sie zu sehen (HR-3).
- Die Suche fragt 300&nbsp;ms nach dem letzten Tastendruck (Leeren sofort) und schickt die Eingabe immer als `suche`,
  dazu als `betrag` und `datum`, wenn sie sich im Format des Nutzers so lesen lässt (`buchung-suche.ts`): „1.234,50“
  bzw. „1,234.50“ wird `1234.50`, „18.12.2026“ `2026-12-18`, „12.2026“ `2026-12`. Ohne Jahr („18.12.“) bleibt es beim
  Text, denn das Backend sucht Daten nur ab dem Jahr.
- Die Suche geht über alle Monate (KO-5), als eigene Anfrage neben der des Monats; solange sie läuft, ist die
  Monatswahl weg, die Kennzahlen bleiben beim gewählten Monat, Leeren zeigt ihn wieder ohne neue Anfrage. Sie liefert
  höchstens 200 Treffer, die neuesten zuerst, je Monat eine Karte; die Monatssummen gelten für diese Treffer. Meldet das Backend `weitereTreffer`, steht unter der Liste „Mehr als 200 Treffer. Bitte
  genauer suchen.“ (`role="status"` wie „Keine Buchung gefunden.“). Die Zahl steht im Text, das Backend liefert sie
  nicht mit; ändert sich die Grenze dort, ändert sich der Text mit.

Filter nach Kategorie und Mehrfachauswahl (#417, AN-15, AN-16; `konto-kategorien.ts`, `konto-auswahl.ts`,
`konto-filterzustaende.ts`, `konto-filter.ts`, `konto-offene.ts`, Bausteine `shared/auswahlleiste` und `shared/kategoriemenue`):

- Neben der Suche filtert die Kategorieauswahl (Eingabe `filter`) nach einer Kategorie oder „Ohne Kategorie“ (die
  offenen). Der Filter steht in der Adresse (`?kategorie=OHNE` oder die ID, `replaceUrl`), eine Angabe in anderer Form
  gilt als keiner; gesetzt ist das Feld grün. Zur Wahl stehen die Kategorien, die im Konto vorkommen
  (`kategorienImKonto`), und die für Buchungen, die nicht ausgeblendet sind; eine gewählte ausgeblendete bleibt. Den
  Katalog lädt die Seite mit (`GET /api/kategorien`), ein Fehler zeigt die Hinweis-Box der Seite.
- Ohne Suche grenzt er den Monat ein, der Monat bleibt; ein Monat ohne Treffer sagt „Keine Buchungen in „Wohnen“ in
  diesem Monat“, bei „Ohne Kategorie“ „In diesem Monat ist alles zugeordnet“. Ist im ganzen Konto nichts mehr offen
  (`anzahlOhneKategorie` 0), steht statt des Monats die Karte „Alles zugeordnet“. Mit Suche müssen beide zutreffen.
- Bei „Ohne Kategorie“ im Monat steht darunter „Im ganzen Konto sind es 51.“ mit „Alle zuordnen“, wenn es in anderen
  Monaten weitere offene gibt (nur mit `bearbeitbar`). „Alle zuordnen“ fragt mit `alleMonate` die offenen aller Monate
  (höchstens 200, darüber „Mehr als 200 Buchungen ohne Kategorie. Ordne diese zu, dann erscheinen die nächsten.“) und
  startet die Mehrfachauswahl; die Monatswahl ist solange weg.
- „Auswählen“ (nur mit `bearbeitbar`) startet die Mehrfachauswahl, bis 900&nbsp;px auch langes Drücken (500&nbsp;ms) einer
  Zeile, die dann gewählt ist. Wählbar sind gespeicherte Buchungen, Anfangsbestand und Ausgleich nicht. Vorn steht ein
  Kästchen, die ganze Zeile ist sein Label; Stift, „…“ und Wischen sind aus. Die Auswahlleiste steht ab 901&nbsp;px an
  der Stelle von Suche und Filter und klebt unter der Kopfzeile, bis 900&nbsp;px unten über der Tab-Leiste, Suche und
  Filter bleiben dann gedimmt und gesperrt stehen, damit beim langen Drücken nichts verrutscht. Esc oder „×“ beendet
  sie, der Fokus geht auf „Auswählen“ (nach „Alle zuordnen“ auf dessen Knopf).
- Das Kategoriemenü in der Leiste ordnet mit einem Klick zu (`PUT …/buchungen/kategorien`), bewusst kein `select`,
  dessen Pfeiltasten schon zuordnen würden. „Ohne Kategorie lassen“ macht offen; „Neue Kategorie anlegen …“ gibt es nur,
  wenn alle gewählten dieselbe Richtung haben: Die Kategorie wird erst angelegt, dann zugeordnet; scheitert das
  Zuordnen, bleibt sie.
- Danach ein Erfolgs-Toast „12 Buchungen zugeordnet: Lebensmittel“ bzw. „12 Buchungen ohne Kategorie“ mit
  „Rückgängig“ (`POST …/kategorien/{zuordnungId}/zuruecknehmen`, ADR 0059), das auch nach Verlassen der Seite noch
  gilt; neu geladen wird nur die offene Seite. Nimmt das Backend sie nicht mehr zurück (404: verbraucht oder durch eine
  neuere ersetzt), kommt ein Info-Toast und die Liste lädt neu; jeder andere Fehler ist ein Fehler-Toast.
- Im Filter „Ohne Kategorie“ läuft die Auswahl nach dem Zuordnen weiter, solange die neu geladene Ansicht noch offene
  zeigt; im Monat endet sie, wenn er leer ist, nach „Alle zuordnen“ kommen die nächsten 200, bis im Konto nichts mehr
  offen ist, dann zurück zum Monat mit „Alles zugeordnet“. Sonst endet sie nach dem Zuordnen.
- Gibt es eine gewählte Buchung nicht mehr (404 beim Zuordnen), kommt ein Info-Toast, die Liste lädt neu und die
  Auswahl bleibt; andere Fehler sind ein Fehler-Toast, die Auswahl bleibt ebenso.

„Buchung erfassen“ (Hauptaktion im Kopf, `…/buchung-erfassen`) und „Buchung bearbeiten“ (`…/buchungen/:buchungId`) sind ein Dialog über der Seite des Kontos, als Kind-Routen mit `ungespeichertGuard`: breit
in der Fenstermitte, schmal im Vollbild mit „Abbrechen | Titel | Sichern“, Schließen wie bei den Verträgen
([Verträge](#verträge)). Die Zeile selbst reagiert nicht auf Klicks; bis 900&nbsp;px öffnet ihr Stift den Dialog,
breit „…“ an der Zeile (auch per Rechtsklick) mit „Bearbeiten“ und, wenn `loeschbar`, „Löschen“.
Die Hauptaktion, die Stifte und die Menüs gibt es nur bei `bearbeitbar`.

- Konto und Buchung kommen von der Seite; eine Buchung, die dort nicht geladen ist (geteilter Link), schließt den
  Dialog still. Was sich ändern lässt, sagen `angabenAenderbar`, `nameAenderbar` und `loeschbar`: von Hand alles,
  aus einem Auszug nur der Name, mit „Name laut Bank“ als Platzhalter und darunter den übrigen Angaben; die übrigen
  Felder gehen unverändert mit, ein leerer Name stellt den der Bank wieder her (BU-4, BU-5). Zu den Angaben gehören,
  wenn gefüllt, die der Bank: Buchungstext, Mandat, Referenz und IBAN der Gegenseite in Vierergruppen (#425), weil
  Regeln sie brauchen.
- Die Kategorie ist freiwillig (AN-21): „Kategorie (optional)“ mit „Ohne Kategorie“ als erstem Eintrag, von Hand und
  aus einem Auszug. Zur Wahl stehen die Kategorien für Buchungen jeder Art (eine Erstattung steht in einer
  Ausgabenkategorie), die Gruppe der Richtung zuerst, ohne ausgeblendete außer der gespeicherten. „Neue Kategorie
  anlegen …“ legt sie mit der Art der Richtung nur für Buchungen an, sonst wie im Vertrag. Der Dialog lädt den Katalog
  beim Öffnen selbst (`buchung-kategorien.ts`); bis er da ist „Wird geladen …“, ein Fehler zeigt die Hinweis-Box mit
  „Erneut versuchen“. Gesendet wird `kategorieId` immer, unverändert wie geliefert: Nur eine andere zählt im Backend
  als von Hand gesetzt, so bleibt eine Zuordnung durch eine Regel beim Speichern ohne Änderung, wie sie ist (AN-11).
  „Ohne Kategorie“ macht die Buchung offen; einen Zustand „bewusst ohne“ gibt es nicht.
- Vorbelegt sind Ausgabe und das heutige Datum des Browsers; die Grenzen (`DatumInZukunft`, `VorErstemBuchungstag`)
  prüft nur das Backend (ADR 0010). Ohne `ersterBuchungstag` fragt die erste Buchung nach dem Kontostand davor
  (BE-6). Liegt das Datum in einem der `abgedeckteZeitraeume`, steht ein Hinweis darunter; speichern geht trotzdem
  (BE-5). Einheit und Beispiele folgen der Währung des Kontos.
- „Buchung löschen“ holt erst die `loeschvorschau` und fragt dann mit dem Kontostand vorher und nachher (BU-3); ist es
  die letzte Buchung, sagt die Rückfrage, dass das Konto danach keinen Kontostand hat. Im Dialog und aus dem Menü
  dieselbe Rückfrage (`buchung-dialog/buchung-loeschen`); aus dem Menü steht sie direkt über der Seite, ohne den
  Dialog darunter.
- Der Dialog nimmt `?monat=` mit, damit Schließen auch ohne Verlauf in den Monat zurückführt.
- Nach dem Speichern lädt die Seite Konto und Liste neu (`nach-aenderung.ts`). Nach Erfassen und Ändern wechselt sie
  in den Monat der Buchung (auch rückdatiert, auch nach geändertem Datum), scrollt zu ihr und setzt den Fokus auf
  ihren Stift (breit auf „…“); erst wenn der Router nach dem Schließen die alte Scrollposition hergestellt hat
  (`KontoNavigation.schliesst`), dann kommt auch der Monat in die Adresse. Nach dem Erfassen leert sie die Suche; nach
  dem Ändern bleibt eine Suche stehen, der Monat der Buchung gilt, sobald man sie leert. Nach dem Löschen bleibt sie
  im Monat, der Fokus geht an seine Überschrift; nach 409 lädt sie den Monat neu.
- Fehler: Feldfehler am Feld, sonst ein Fehler-Toast; Dialog und Eingaben bleiben. 409 `KONFLIKT` oder
  `AUS_KONTOAUSZUG`: Info-Toast, die Seite lädt neu und der Dialog füllt sich mit dem neuen Stand (er bleibt offen).
  404: Info-Toast, der Dialog schließt. Hat inzwischen jemand die erste Buchung erfasst (`NichtAenderbar` an
  `kontostandDavor`), entfällt das Feld nach einem Info-Toast.

„Kontoauszüge importieren“, Schritt 1 (`/finanzen/importieren`), ist eine Seite wie „Konto anlegen“ (Karte mit
klebender Fußleiste, schmal „Abbrechen | Importieren | Weiter“), mit „Schritt 1 von 2“ hinter dem Titel. Wege
hinein: „Importieren“ im Kopf der Finanzübersicht (nur mit einem Konto, das man bearbeiten darf) und eines Kontos,
„…“ an der Zeile des Kontos, der Leerzustand des Kontos und der Link im Toast nach „Konto anlegen“ (nur wenn die Bank
`lesbareFormate` hat). `?konto=` belegt das Konto vor und ist die Herkunft für Pfad und „Abbrechen“, sonst die
Finanzübersicht; ein einziges Konto ist immer vorbelegt.

- Zur Wahl stehen nur Konten mit `bearbeitbar`. Formate, `accept` und Texte folgen den `lesbareFormate` der Bank;
  ohne lesbares Format steht statt des Felds der Hinweis auf den Support (IM-11).
- Das Upload-Feld (`shared/upload-feld`, Baustein des Design Systems) prüft nichts selbst. Die Seite überspringt
  Dateien mit fremder Endung, über 10&nbsp;MB und leere (`import-dateien.ts`), zeigt sie als „übersprungen“ und lädt
  sie nie hoch; `accept` filtert nur den Dialog vor, beim Ziehen gilt es nicht. Dieselbe Datei (Name und Größe) nur
  einmal. Ein Limit für die Summe zeigt sie nicht an, das meldet nur das Backend: 100&nbsp;MB je Import
  (`IMPORT_ZU_GROSS`) und 500&nbsp;MB in allen offenen Importen des Haushalts (`DATEIEN_IM_HAUSHALT_ZU_GROSS`), beide
  als dauerhafter Fehler-Toast, die Auswahl bleibt.
- Angelegt wird der Import erst mit „Weiter zur Vorschau“ (`import-ablauf.ts`): anlegen, entfernte Dateien löschen,
  die neuen einzeln hochladen (je eine Anfrage, so passt jede in die 11&nbsp;MB von nginx), dann `lesen` und weiter
  zu `/finanzen/importe/:id`, mit der Herkunft (Finanzübersicht oder Konto) im Router-State. Ist der Import schon gelesen und hat sich nichts geändert,
  entfällt `lesen`. Lehnt das Backend eine Datei ab (`DATEI_ZU_GROSS`, `DATEI_LEER`), wird sie markiert und der Rest
  geht weiter; jeder andere Fehler bricht mit Fehler-Toast ab, die Auswahl bleibt, und ein neuer Versuch lädt nur, was
  fehlt. `IMPORT_OFFEN`, `IMPORT_NICHT_AENDERBAR` und 404 sind ein Info-Toast, danach lädt die Seite neu.
- Hat das gewählte Konto einen offenen Import in `HOCHLADEN` (oder kommt man mit `?import=` aus seiner Vorschau),
  stehen seine Dateien im Feld, Dateien eines anderen Kontos (`ANDERES_KONTO`) oben in der aufgeklappten Liste (nur
  dort lassen sie sich entfernen) und dazu die Box „… gehört nicht zu …“; „Weiter“ geht erst, wenn sie entfernt sind
  (LE-4). In jedem anderen Zustand steht statt des Felds der
  Hinweis auf den Import.
- Jeder Weg hinaus fragt, sobald eine Datei da ist („Import verwerfen?“, [Ungespeicherte
  Eingaben](#ungespeicherte-eingaben)); „Verwerfen“ löscht einen schon angelegten Import, vorher wird nichts gesendet.

Die Seite eines Imports (`/finanzen/importe/:id`, `import-vorgang.ts`) folgt seinem Zustand; Pfad und „Import
abbrechen“ führen zur Finanzübersicht, wenn er dort begann, sonst (auch über den Hinweis im Konto oder nach dem
Neuladen) zum Konto.

- `LESEN`: Konto, Balken und „12 von 50 Dateien“ (LE-1), abgefragt wie unter [Ablauf der
  Sitzung](architektur.md#ablauf-der-sitzung) beschrieben. Wer die Seite verlässt, findet den Import über den Hinweis im
  Konto wieder (LE-2); wer bleibt, sieht danach die Vorschau.
- `FEHLGESCHLAGEN` und die abgelaufene Frist: Box mit „Erneut versuchen“; nach einem Fehlschlag liest das neu
  (`lesen`, gelesene Dateien behalten ihr Ergebnis), nach der Frist fragt die Seite wieder ab. Ein Fehler beim Abruf
  beendet die Abfrage mit dem Ladefehler.
- `HOCHLADEN` (eine Datei eines anderen Kontos, LE-4) führt zu Schritt 1, `UEBERNOMMEN` zum Konto, 404 mit Info-Toast
  zur Herkunft.
- „Import abbrechen“ fragt wie „Abbrechen“ in der Vorschau nach („Import verwerfen?“), denn die hochgeladenen Dateien
  gehen verloren (LE-3); danach ohne Toast zur Herkunft.
- `PRUEFEN`: „Import prüfen“, Schritt 2 von 2 (`import-vorschau.ts`), ganz aus `GET …/vorschau`. Breit klebt unten
  „Abbrechen | Zurück | 1.210 Buchungen importieren“, schmal trägt die Seite ihre eigene Leiste „Zurück | Importieren“
  (erst wenn die Vorschau geladen ist, vorher Kopf und Tab-Leiste wie sonst). „Zurück“ führt zu Schritt 1 mit
  `?import=` und, wenn der Import nicht in der Finanzübersicht begann, `?konto=` (PR-8).
- Bereiche in fester Reihenfolge, jeder nur, wenn es ihn gibt: Kennzahlen, Kontostand-Frage oder -Vergleich,
  ausgelassene Dateien und solche mit abweichendem Endsaldo, Dubletten, nicht gefundene Buchungen, „Automatisch
  ergänzt“, „Gelesene Dateien“ nach Jahren (ein einziges Jahr aufgeklappt). Die Texte bauen `vorschau-texte.ts` und
  `dubletten-texte.ts` aus Codes und Werten; die SPA rechnet nichts. Ohne lesbare Datei nur die Fehler-Box und die
  Gründe, ohne neue Buchungen eine Info-Box und kein „Importieren“, bis eine Dublette behalten wird (PR-14).
  Füllt der Import aber leere Angaben an vorhandenen Buchungen (`vervollstaendigteBuchungen`, #411), erklärt die
  Info-Box das, und der Hauptknopf heißt „48 Buchungen ergänzen“, schmal „Ergänzen“. Mit neuen Buchungen bleibt er,
  und der Info-Knopf an „Schon vorhanden“ nennt die Zahl der ergänzten.
- Dubletten (`dubletten-datei.ts`, PR-3, PR-4, PR-11): je Datei eine Auswahl für alle, darunter jede Dublette einzeln;
  weicht eine ab, ist für alle nichts gewählt und „Einzeln gewählt“ steht da (als Status, damit Screenreader den
  Wechsel ansagen). Unsichere Treffer tragen den Chip „Unsicher“. Eine Datei ist offen, solange sie nicht ausgelassen
  ist; ihre Dubletten lädt sie beim ersten Öffnen (`GET …/vorschau/dateien/{dateiId}/dubletten`) und behält sie, denn
  die Treffer hängen nicht von der Auswahl ab. Eine einzelne Wahl in einer ausgelassenen Datei nimmt sie wieder auf.
- Nicht gefundene Buchungen (PR-10): je Buchung „Behalten“ oder „Beim Import löschen“. Weicht „Kontostand danach“ vom
  Auszug ab (`abweichungVomAuszug`) oder bleibt der heutige Kontostand (`kontostandBleibt`), erklärt es der Info-Knopf
  an der Kennzahl; Betrag und Anzahl kommen vom Backend, die SPA nennt nur die Namen der behaltenen.
- Jede Wahl bei Dubletten und nicht gefundenen Buchungen gilt sofort in der Seite und geht gleich mit allen
  Entscheidungen als `PUT …/entscheidungen` ans Backend; die Zahlen und der Hauptknopf kommen aus dessen Antwort. Bis
  dahin ist „Importieren“ gesperrt (`aria-disabled`, der Fokus bleibt), damit niemand eine alte Zahl bestätigt; scheitert
  das Speichern, gilt wieder die gespeicherte Wahl, mit Toast. Wer die Seite vorher verlässt (z.&nbsp;B. „Zurück“),
  bricht den `PUT` nicht ab, damit die Wahl nicht verloren geht; ein Fehler meldet sich dann nicht mehr. Die Antwort
  zum Kontostand geht dagegen 500&nbsp;ms nach der letzten Änderung (beim Verlassen sofort); sie ändert die Zahl im
  Knopf nicht und geht beim Importieren mit. Ein Betrag, der sich nicht lesen lässt, geht nicht hinaus. Beim Vergleich
  ohne Pflicht ist „Ja“ vorgewählt, gesendet wird es erst, wenn der Nutzer es wählt.
- „Importieren“ prüft zuerst die Kontostand-Frage (Fehler am Feld, Fokus dorthin), sendet dann `POST …/uebernahme` mit
  `buchungsstand` und allen Entscheidungen und führt zum Konto mit dauerhaftem Erfolgs-Toast (PR-7), der neue und
  ergänzte Buchungen nennt. Hat der Import nur ergänzt, löscht das Backend ihn danach (`id` ist `null`); die SPA geht
  ebenso zum Konto.
  `VORSCHAU_VERALTET` lädt neu und zeigt die Info-Box (PR-12), `KEINE_NEUEN_BUCHUNGEN` einen Info-Toast und lädt neu,
  `IMPORT_NICHT_AENDERBAR` und 404 lassen die Seite dem Zustand des Imports folgen. Ohne Server ein dauerhafter
  Fehler-Toast, die Vorschau bleibt.

„Konto bearbeiten“ (`/finanzen/konten/:id/bearbeiten`, über die Seite des Kontos oder breit über „…“ am Konto in der
Übersicht) nutzt dasselbe Formular, ausgefüllt mit dem Abruf des Kontos (KB-1). Pfad, „Abbrechen“ und Speichern
führen zurück zum Konto (KB-3), Löschen zur Finanzübersicht.

- Währung und IBAN stehen nur zum Lesen da, wenn das Backend sie sperrt (`waehrungAenderbar`, `ibanAenderbar`; KB-4,
  KB-8), mit dem Grund darunter; gesendet werden sie unverändert. Sperrt das Backend sie erst inzwischen, steht
  `NichtAenderbar` am Feld.
- Hat der Nutzer den Kontostand eingegeben (`eingegebenerKontostand`), steht er im Abschnitt „Kontostand“ als „Kontostand
  am …“ zum Korrigieren (KB-7); der Tag bleibt. Kommt er aus einem Kontoauszug, fehlt das Feld, und gesendet wird
  `null`.
- Zwischen Formular und „Konto löschen“ steht die Karte „Importe“ (`konto-importe.ts`, IL-1) mit den übernommenen
  Importen aus `GET …/bankkonten/{id}/importe`, geladen mit dem Konto; ohne Importe fehlt sie. Ab sechs zeigt sie die
  fünf neuesten und „Ältere Importe anzeigen“ (IL-2); die Liste kommt vollständig, eingeblendet wird nur in der SPA.
  „Löschen“ holt erst die Rückfrage (`GET …/importe/{id}/loeschvorschau`), alle Zahlen darin kommen vom Backend:
  gelöschte und bleibende Buchungen, beim einzigen Import, dass kein Auszug bleibt, sonst der Kontostand vorher und
  nachher (gleich: „bleibt gleich“, mit `core/dezimal` verglichen), und wie viele der gelöschten eine von Hand gesetzte
  Kategorie haben (`kategorienVonHand`, AN-18): Sie kommen mit einem neuen Import nicht zurück, ohne sie fehlt der
  Satz. „Import löschen“ wirkt sofort und ohne `version`
  (IL-3); danach Toast, Fokus auf „Importe“ (nach dem letzten auf die Gruppe „Konto“ im Formular, nie neben „Konto löschen“), und die Seite lädt Konto und Importe nach.
- Das Nachladen ändert die `version` des Kontos nicht, deshalb bleiben alle Eingaben im Formular stehen; neu kommen
  die Sperren (die IBAN ist ohne Importe wieder änderbar, KB-8). Ausnahme „Kontostand am …“: Er gehört zu einem Saldo,
  der mit dem Import wegfallen oder wieder zählen kann (IL-7); ist es ein anderer, gilt dessen Wert, sonst schriebe
  Speichern die alte Zahl auf einen anderen Tag. Hat jemand das Konto inzwischen geändert (neue `version`), bleibt der
  alte Stand, und Speichern meldet 409. Nach 409 beginnt das Formular dagegen mit dem nächsten Stand neu (Eingang
  `stand`). Ein Fehler beim Löschen lässt die Rückfrage offen; 404 (inzwischen gelöscht) ist ein Info-Toast, der
  Eintrag geht.
- „Konto löschen“ steht abgesetzt in einer eigenen Karte unter dem Formular (KB-5). Die Rückfrage nennt Name und
  `anzahlBuchungen` (KB-6). „für alle in deinem Haushalt“ steht in ihr und in der Rückfrage zum Import nur bei einem
  gemeinsamen Konto (`inhaberId` ist `null`); solange jeder Haushalt aus einer Person besteht (HR-9), gibt es keins.
  Ein Fehler lässt sie offen ([Dialoge](#layout-und-navigation)).
- 409 `KONFLIKT` beim Speichern oder Löschen wie in [Konflikte](#konflikte-409); 404 (inzwischen gelöscht): Info-Toast
  und zurück zur Übersicht, beim Laden statt „Erneut versuchen“ „Zurück zu Finanzübersicht“. 403
  `NUR_FUER_INHABER` nennt den Grund im Fehler-Toast (`fehlerSchluessel()`), ein neuer Versuch hilft nicht.

## Einstellungen

Die Einstellungen (`/einstellungen`, über Seitenleiste und Nutzermenü) führen schmal mit „Zurück“ zur Herkunft,
ohne sie zur Startseite; breit gibt es dort kein „Zurück“. Ihre Unterseiten (`/einstellungen/profil`, `/einstellungen/sprache`,
`/einstellungen/waehrung`, `/einstellungen/komponenten`, `/einstellungen/kategorien`, eigene Routen in
`einstellungen.routes.ts`) zählen nicht
dazu und führen mit „Zurück“ bzw. breit mit dem Pfad „Einstellungen ›“ immer zu den Einstellungen
(`zurueckZuEinstellungen()`):

- Von den Einstellungen geöffnet (State `intern`) geht „Zurück“ im Verlauf zurück (`shared/zurueck-link`), auf genau
  den Eintrag der Einstellungen samt ihrer Herkunft. Auch nach dem Neuladen.
- Direkt aufgerufen navigiert es zu `/einstellungen`, dort ohne Herkunft.
- „Einstellungen“ im Nutzermenü ist auf den Unterseiten markiert (`aria-current`) und ein neuer Schritt: Die
  Einstellungen bekommen die Unterseite als Herkunft.

Schmal zeigt der Kopf „‹ Einstellungen“ statt „Zurück“ (`text` der Seitenaktion).

### Komponenten

Die Seite Komponenten lädt den Haushalt (`GET /api/haushalt`) beim Öffnen selbst, samt `version`. Jeder Schalter
speichert sofort per `PUT /api/haushalt/komponenten`, ohne Speichern-Knopf; die Seite ist deshalb kein Formular mit
ungespeicherten Eingaben. Die Rückmeldung kommt als Toast mit dem Namen der Komponente (`gemeinsam.komponente.*`): „Versorgungsverträge eingeschaltet.“ bzw. „… ausgeschaltet.“, bei einem Fehler „… konnte nicht ein-/ausgeschaltet
werden.“, und der Schalter springt zurück.

Solange ein `PUT` läuft, nimmt kein Schalter Eingaben an (`aria-disabled`, damit der Fokus bleibt; gedimmt nur der
geklickte), sonst erzeugten schnelle Klicks mit derselben `version` selbst einen 409. Die letzte eingeschaltete
Komponente ist gesperrt, darunter „Mindestens eine Komponente bleibt eingeschaltet.“; maßgeblich ist aber
`VALIDIERUNG` aus dem Backend. Die Komponenten jeder Antwort (auch des Ladens und des Neuladens nach 409) gibt sie mit
`uebernehmen()` an `HaushaltZustand`, damit Hauptmenü und Startseite ohne eigene Anfrage passen; wer die Seite
vorher verlässt, bricht den `PUT` nicht ab. Bei 409 `KONFLIKT` lädt sie den aktuellen Stand und weist in einer
Hinweis-Box „Info“ darauf hin, bis zur nächsten Änderung ([Konflikte](#konflikte-409)).

### Währung

Die Einstellungen zeigen „Währung“ im Abschnitt „Haushalt“ wie „Profil“ und „Komponenten“ als reinen Link ohne Wert
und laden dafür den Haushalt nicht: Lange Namen brächen die Zeile, die Unterseite zeigt die Währung ohnehin, und die
Startseite nennt sie über die Beträge.

Die Seite Währung lädt den Haushalt beim Öffnen samt `version`; ohne ihn lässt sich nichts speichern, darum stehen
beim Laden und bei einem Ladefehler („Erneut versuchen“) Hinweise statt des Formulars. Gespeichert wird erst mit
„Speichern“ (`PUT /api/haushalt/waehrung`), nicht beim Auswählen: Manche Browser lösen schon beim Blättern mit den
Pfeiltasten eine Änderung aus. „Speichern“ ist gesperrt ohne Änderung, während des `PUT` und wenn ein Dienst fehlt
(„Ändern ist gerade nicht möglich.“). Eine geänderte Auswahl meldet sich bei `core/ungespeichert`. Erfolg als Toast
„Währung auf USD geändert.“ mit „Neue Einträge erfasst du in US-Dollar. Bestehende Einträge bleiben, wie sie
sind.“; `VALIDIERUNG` am Feld (`Formularfehler`), alles andere als Fehler-Toast „Die Währung konnte nicht geändert
werden.“, die Auswahl bleibt. Jede Änderung am Haushalt antwortet mit dem ganzen Haushalt, die Seiten übernehmen die
neue `version`; ein 409 heißt, dass anderswo (etwa in einem anderen Tab) Währung oder Komponenten geändert wurden.

### Kategorien

Ein Katalog für Buchungen und Verträge (ADR 0057 im Backend), erreichbar mit einer der beiden Komponenten: Ohne
beide fehlt der Link in „Haushalt“ und `bereichGuard` lässt nicht hinein. Als einzige Unterseite über die volle
Breite, mit der Hauptaktion „Neue Kategorie“ im Kopf. Je Art (Ausgaben, Einnahmen, Zwischen eigenen Konten) eine
Karte, darin alphabetisch nach dem **angezeigten** Namen in der Sprache: Das Backend kennt für Standardkategorien nur
den Schlüssel, übersetzt werden sie in der SPA (`gemeinsam.kategorie.*`), also sortiert auch sie. Die Anzahlen zählen
nur, was der Nutzer sieht; Regeln gehören zur Finanzübersicht und fehlen ohne sie.

- **Gebuchte Komponenten:** Mit beiden gibt es die Filter Alle, Buchungen, Verträge, Ausgeblendet, unter dem Namen
  die Verwendung und im Formular „Verwenden für“. Mit nur einer gelten nur deren Kategorien, die Filter Alle und
  Ausgeblendet, unter dem Namen „Standardkategorie“ bzw. „Eigene Kategorie“; mit nur Verträgen fehlt im Formular
  auch die Art (immer Ausgabe für Verträge).
- **Formular** als Kind-Route (`neu`, `:kategorieId`) über der Seite wie „Buchung erfassen“: breit ein Dialog, bis
  900 px Vollbild mit „Abbrechen | Titel | Sichern“. Eine unbekannte ID schließt still. Verwendungen, die noch
  gebraucht werden, sind gesperrt (`aria-disabled`, der Grund steht darunter); nutzen Verträge die Kategorie, bleibt
  sie Ausgabe. Wer die Art einer Kategorie mit Buchungen ändert, bestätigt erst, wie die Buchungen dann zählen.
- **Standardnamen:** Ein unveränderter Name geht als `null` mit dem Schlüssel zurück, damit eine neue Farbe in der
  deutschen Oberfläche nicht den englischen Namen ersetzt. Ein neuer Name darf keinem vorhandenen gleichen, ohne
  Groß- und Kleinschreibung, auch keinem Standardnamen in **einer anderen Sprache** (`SpracheZustand.ausAllenSprachen()`):
  sonst stünde er in jener Oberfläche doppelt da. Das Backend vergleicht nur gespeicherte Namen.
- **Ausblenden und Einblenden:** breit im Zeilenmenü (sofort, mit dem gespeicherten Stand), im Formular in jeder
  Breite als Schalter „In Auswahlen anzeigen“, der wie jede andere Angabe erst mit Speichern gilt. Ein eigener Knopf
  im Formular wirkte sofort, verwarf dabei die Eingaben und sah aus wie ein zweites „Abbrechen“. Zielen Regeln auf
  die Kategorie, fragt Ausblenden nach, im Formular beim Speichern (nach der Rückfrage zur Art).
- **Löschen:** breit im Zeilenmenü, im Formular als einzige Aktion unter „Abbrechen | Speichern“, abgetrennt, damit
  es nicht wie ein weiterer Abschluss des Formulars wirkt. Es gilt dem gespeicherten Stand; Eingaben verwirft es,
  wie das Löschen einer Buchung. Bei einer unbenutzten fragt es einfach nach; eine benutzte braucht eine
  Ersatzkategorie (gleiche Art, sichtbar, jede gebrauchte Verwendung), Alternative „Stattdessen ausblenden“; nutzen
  Buchungen in Konten, die der Nutzer nicht sieht, sie, steht das als Hinweis dabei. 409 `WIRD_VERWENDET`
  (inzwischen benutzt) lädt neu und fragt nach dem Ersatz.
- **Fehler:** 409 `ZU_VIELE_KATEGORIEN` als Fehler-Toast mit Grund, das Formular bleibt offen. `KONFLIKT` und
  `NICHT_GEFUNDEN` wie überall ([Konflikte](#konflikte-409)): Info-Toast, neu laden, das Formular belegt mit dem neuen
  Stand neu vor bzw. schließt.
- Einen Hinweis für Haushalte mit mehreren Mitgliedern („Änderungen gelten für alle“) gibt es noch nicht: Die API
  nennt die Zahl der Mitglieder nicht.

### Sprache und Format

Die Einstellungen zeigen „Sprache und Format“ im Abschnitt „Konto“ neben „Profil“, als Link ohne Wert. Beides gehört
zum Konto, nicht zum Haushalt: Die Web-App übernimmt es auf jedem Gerät nach der Anmeldung
([Übersetzung](architektur.md#übersetzung)); eine spätere native App darf dem System folgen. Die Seite liest Werte und
`version` aus `AuthService` und lädt nichts.

Anders als die Währung speichert jede Auswahl **sofort** (`PUT /api/nutzer/ich/sprache` bzw. `/format`), ohne
„Speichern“ und ohne ungespeicherte Eingaben: Eine Wahl ist hier eine einzelne Änderung wie ein Schalter bei den
Komponenten, und die App soll sie gleich zeigen. Dass Chrome unter Windows schon beim Blättern mit den Pfeiltasten in
der geschlossenen Auswahl ändert, ist bekannt und hingenommen.

- **Sprache:** Namen in der eigenen Sprache („Deutsch“, „English“, mit `lang`), keine Flaggen. Erst laden die Texte
  (`SpracheZustand.vorladen()`), dann speichert die Seite, dann wechselt die App: So steht im Konto nie eine Sprache,
  die sie nicht zeigen kann. Die Auswahl bleibt dasselbe Element, der Fokus also darauf. Toast in der neuen Sprache
  („The language is now English.“). Laden die Texte nicht, Fehler-Toast, nichts gespeichert.
- **Format:** Jede Option nennt das Land und dahinter seine Schreibweise („USA (12/17/2026 · 1,234.50)“, festes
  Datum, Zahl ohne Währung, denn die Seite kennt die des Haushalts nicht): Man sieht vor dem Wählen, was man bekommt,
  und muss nicht ausprobieren, zumal jede Wahl sofort speichert. Toast nur mit dem Land („Format auf USA geändert.“).
  Ein Sprachwechsel ändert das Format nicht; ein „Wie die Sprache“ gibt es nicht.
- Fehler: Die Auswahl springt zurück, Fehler-Toast (`fehlerMelden()`). 409 `KONFLIKT` (anderswo geändert): Info-Toast,
  `AuthService.kontoNeuLaden()`, Sprache und Format daraus gelten ([Konflikte](#konflikte-409)).
- Solange ein `PUT` läuft, nimmt keine Auswahl eine Änderung an (`aria-disabled`, damit der Fokus bleibt; die Auswahl
  springt zurück), sonst gäbe die alte `version` einen 409. Fehlt ein Dienst, sind beide gesperrt mit „Ändern ist
  gerade nicht möglich.“
- Bis 640 px steht die Auswahl unter der Beschriftung, breiter rechts daneben.

### Profil

Das Profil zeigt die Angaben aus `AuthService`, „Daten exportieren“ und „Konto löschen“.

„Daten exportieren“ (`profil/datenexport`) fordert eine Kopie aller Daten an, die das Backend im Hintergrund per
E-Mail verschickt; ohne Rückfrage und Passwort, weil sie nur an die Adresse des Kontos geht.

- Der Stand kommt beim Öffnen (`GET /api/nutzer/ich/export`) und danach aus der Antwort des `POST`. Kein Polling:
  Jeder Aufruf verlängert die Sitzung. Ob die E-Mail inzwischen raus ist, zeigt erst das nächste Öffnen.
- Gesperrt ist der Knopf, solange der Stand lädt, bei `OFFEN` und bis `erneutMoeglichAb`. Wie lange das ist, kennt die
  SPA nicht; den Zeitpunkt vergleicht sie mit der Uhr des Browsers, verbindlich prüft das Backend. Am Ende der Sperre
  wird der Knopf von selbst frei.
- 429 `EXPORT_ZU_FRUEH` (z.&nbsp;B. in einem zweiten Tab angefordert): Info-Toast, danach lädt der Stand neu. Alles
  andere als Fehler-Toast „Der Export konnte nicht angefordert werden.“
- Lädt der Stand nicht, steht das mit „Erneut versuchen“ in der Karte; der Knopf bleibt nutzbar.
- Der Systemstatus sperrt nicht: Fehlt Keycloak oder der Mailserver, wartet der Auftrag im Backend.

„Konto löschen“ öffnet die Rückfrage „Konto endgültig
löschen?“ (`profil/konto-loeschen-dialog`, Design System: Dialog mit Feld) mit dem Passwort; der Fokus liegt im
Feld. Fehler stehen am Feld, ohne Fehlerbox, und der Dialog bleibt offen: leer „Gib dein Passwort ein.“, falsch (400
`VALIDIERUNG`, Feldcode `PasswortFalsch`) „Das Passwort stimmt nicht. …“. `ANMELDUNG_GESPERRT` und alles andere
kommen als Fehler-Toast „Dein Konto konnte nicht gelöscht werden.“; nichts ist gelöscht, die Session gilt weiter.
Während das Backend löscht, sind beide Knöpfe gesperrt und Esc schließt nicht.

Auf 200 ist die Session beendet: wie beim Abmelden `leeren()`, `zuruecksetzen()`, `vergessen()`, dann zum Login mit
einem Toast, „Dein Konto wurde gelöscht.“ oder bei `kontoGeloescht: false` (Daten gelöscht, Konto in Keycloak nicht)
eine dauerhafte Warnung mit Link zum Kontakt im Impressum. Meldet sich der Nutzer dann an, kommt
`KONTO_UNVOLLSTAENDIG` mit demselben Verweis auf den Support. Fehlt ein Dienst, ist „Konto löschen“ gesperrt
(„Löschen ist gerade nicht möglich.“).
