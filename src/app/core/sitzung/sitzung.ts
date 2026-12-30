import { HttpHeaders } from '@angular/common/http';
import { DestroyRef, DOCUMENT, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { Router } from '@angular/router';
import { tap } from 'rxjs';
import { AuthService } from '../auth/auth.service';
import { Benachrichtigungen } from '../benachrichtigungen/benachrichtigungen';
import { fehlerMelden } from '../fehler/allgemeiner-fehler';
import { UngespeicherteEingaben } from '../ungespeichert/ungespeicherte-eingaben';

/**
 * {@code aktiv}: läuft. {@code warnung}: läuft wegen Inaktivität bald ab, Dialog mit Countdown. {@code neu-anmelden}:
 * abgelaufen (oder in einem anderen Tab abgemeldet) mit ungespeicherten Eingaben, Dialog mit Passwort über der
 * stehengebliebenen Seite. {@code beendet}: abgelaufen oder abgemeldet, auf dem Weg zum Login.
 */
export type SitzungZustand = 'aktiv' | 'warnung' | 'neu-anmelden' | 'beendet';

/** Warum der Dialog „neu anmelden“ offen ist: abgelaufen oder in einem anderen Tab abgemeldet. */
export type NeuAnmeldenGrund = 'abgelaufen' | 'abgemeldet';

/** So lange vor dem Ablauf wegen Inaktivität warnt der Dialog. */
export const WARNUNG_MS = 2 * 60_000;
/** Eine Eingabe verlängert, wenn der letzte Aufruf so lange her ist oder weniger als das bleibt. */
export const DROSSEL_MS = 5 * 60_000;
/** Scheitert das Verlängern, frühestens danach wieder. */
const NEUER_VERSUCH_MS = 30_000;
/** Vor dem festen Ende (SSO Session Max) je ein Toast, so lange vorher; der letzte bleibt stehen. */
export const ENDE_HINWEISE_MS = [10 * 60_000, 2 * 60_000] as const;
const KANAL = 'haushaltsbuch.sitzung';

type Nachricht =
  | { typ: 'stand'; ablauf: number; ende: number; zeit: number }
  // Abgelaufen (Uhr oder 401): Das Center bleibt für dieselbe Person.
  | { typ: 'beendet' }
  // Abgemeldet oder Konto gelöscht: Das Center wird überall geleert.
  | { typ: 'abgemeldet'; geloescht: boolean }
  // Mit Adresse: Nur derselbe Nutzer setzt einen Tab nach dem Ablauf fort.
  | { typ: 'angemeldet'; email: string }
  | { typ: 'angekuendigt'; ende: number; stufe: number };

/**
 * Ablauf der Sitzung (WCAG 2.2.1, 2.2.5, 2.2.6): Das Backend nennt die Restzeit in den Headern {@code Sitzung-Rest}
 * (bis zum Ablauf wegen Inaktivität) und {@code Sitzung-Max-Rest} (bis zum festen Ende) jeder Antwort unter
 * {@code /api/**}; der {@code authInterceptor} reicht sie her (ADR 0029 im Backend). Abfragen gibt es nicht, jeder
 * Request verlängert. Die Uhr rechnet mit Zeitstempeln, so stimmt sie auch nach dem Standby.
 *
 * Lässt sich verlängern, warnt die Shell zwei Minuten vorher; Klicken und Tippen verlängern gedrosselt. Sonst kündigen
 * zwei Toasts das feste Ende an. Bei 0 meldet die App ab: mit ungespeicherten Eingaben bleibt die Seite stehen und
 * der Dialog fragt das Passwort ab, ohne zum Login zu wechseln, sonst geht es zum Login mit Hinweis. Die Tabs stimmen
 * sich per {@code BroadcastChannel} ab; meldet sich in einem anderen Tab ein anderer Nutzer an, vergisst dieser Tab
 * alles vom vorigen und geht zum Login. Hält keine Fachdaten.
 */
@Injectable({ providedIn: 'root' })
export class Sitzung {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly ungespeichert = inject(UngespeicherteEingaben);
  private readonly benachrichtigungen = inject(Benachrichtigungen);
  private readonly dokument = inject(DOCUMENT);

  private readonly _zustand = signal<SitzungZustand>('aktiv');
  private readonly _restSekunden = signal(0);
  private readonly _verlaengert = signal(false);
  private readonly _neuAnmeldenGrund = signal<NeuAnmeldenGrund>('abgelaufen');

  readonly zustand = this._zustand.asReadonly();
  /** Titel des Dialogs „neu anmelden“. */
  readonly neuAnmeldenGrund = this._neuAnmeldenGrund.asReadonly();
  /** Sekunden bis zum Ablauf, solange gewarnt wird. */
  readonly restSekunden = this._restSekunden.asReadonly();
  /** „Angemeldet bleiben“ läuft. */
  readonly verlaengert = this._verlaengert.asReadonly();

  /** Zeitstempel (ms) des Ablaufs wegen Inaktivität und des festen Endes; {@code null}, solange keiner bekannt ist. */
  private ablauf: number | null = null;
  private ende: number | null = null;
  private letzterAufruf = 0;
  private letzterVersuch = 0;
  /** Welcher Toast vor dem festen Ende schon kam (Stufe 1 bzw. 2), auch in einem anderen Tab. */
  private angekuendigt = { ende: 0, stufe: 0 };
  private email: string | null = null;
  private readonly kanal =
    typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(KANAL);

  constructor() {
    this.kanal?.addEventListener('message', ({ data }: MessageEvent<Nachricht>) =>
      this.empfangen(data),
    );
    inject(DestroyRef).onDestroy(() => this.kanal?.close());
    // Angemeldet (auch in einem anderen Tab nach dem Ablauf): Die Uhr läuft wieder.
    effect(() => {
      const email = this.auth.nutzer()?.email ?? null;
      untracked(() => {
        if (email && !this.email) {
          this._zustand.set('aktiv');
          this.senden({ typ: 'angemeldet', email });
        }
        this.email = email;
      });
    });
  }

  /** Restzeit aus einer Antwort unter {@code /api/**}; ohne Session fehlen die Header. */
  kopf(headers: HttpHeaders): void {
    const rest = Number(headers.get('Sitzung-Rest') ?? NaN);
    const maxRest = Number(headers.get('Sitzung-Max-Rest') ?? NaN);
    if (!Number.isFinite(rest) || !Number.isFinite(maxRest)) {
      return;
    }
    const jetzt = Date.now();
    this.stand(jetzt + rest * 1000, jetzt + maxRest * 1000, jetzt);
    this.senden({ typ: 'stand', ablauf: this.ablauf!, ende: this.ende!, zeit: jetzt });
  }

  /**
   * Startet die Uhr der Shell: jede Sekunde prüfen, Klicken und Tippen als Aktivität. Endet mit der Shell (Login,
   * Impressum ohne Shell warnen nicht).
   */
  ueberwachen(destroyRef: DestroyRef): void {
    const takt = setInterval(() => this.pruefen(), 1000);
    const aktiv = () => this.aktivitaet();
    // Erst in einem eigenen Task: Firefox löst visibilitychange mitten im Rendern eines Templates aus und arbeitet
    // dort auch Microtasks ab; ein Signal darf dann nicht geschrieben werden (NG0600). Ein Task läuft nie mitten im
    // Rendern.
    const sichtbar = () => setTimeout(() => this.pruefen());
    this.dokument.addEventListener('pointerdown', aktiv, { capture: true, passive: true });
    this.dokument.addEventListener('keydown', aktiv, { capture: true, passive: true });
    this.dokument.addEventListener('visibilitychange', sichtbar);
    this.pruefen();
    destroyRef.onDestroy(() => {
      clearInterval(takt);
      this.dokument.removeEventListener('pointerdown', aktiv, { capture: true });
      this.dokument.removeEventListener('keydown', aktiv, { capture: true });
      this.dokument.removeEventListener('visibilitychange', sichtbar);
    });
  }

  /** Stellt den Zustand nach der Uhr: Warnung, Ablauf oder Toast vor dem festen Ende. */
  pruefen(): void {
    const zustand = this._zustand();
    if (
      zustand === 'neu-anmelden' ||
      zustand === 'beendet' ||
      this.ablauf === null ||
      this.ende === null
    ) {
      return;
    }
    const jetzt = Date.now();
    if (this.verlaengerbar()) {
      const rest = this.ablauf - jetzt;
      if (rest <= 0) {
        this.ablaufen(true);
      } else if (rest <= WARNUNG_MS) {
        this._restSekunden.set(Math.ceil(rest / 1000));
        this._zustand.set('warnung');
      } else {
        this._zustand.set('aktiv');
      }
      return;
    }
    this._zustand.set('aktiv');
    const rest = this.ende - jetzt;
    if (rest <= 0) {
      this.ablaufen(true);
    } else {
      this.endeAnkuendigen(rest);
    }
  }

  /** Klicken oder Tippen: verlängert gedrosselt, solange das hilft und kein Dialog offen ist. */
  aktivitaet(): void {
    if (this._zustand() !== 'aktiv' || this.ablauf === null || !this.verlaengerbar()) {
      return;
    }
    const jetzt = Date.now();
    const faellig = jetzt - this.letzterAufruf > DROSSEL_MS || this.ablauf - jetzt < DROSSEL_MS;
    if (faellig && jetzt - this.letzterVersuch > NEUER_VERSUCH_MS) {
      this.letzterVersuch = jetzt;
      this.auth.sitzungVerlaengern().subscribe({ error: () => undefined });
    }
  }

  /** „Angemeldet bleiben“ in der Warnung; der Dialog schließt, sobald die neue Restzeit da ist. */
  bleiben(): void {
    if (this._verlaengert()) {
      return;
    }
    this._verlaengert.set(true);
    this.auth
      .sitzungVerlaengern()
      .pipe(tap({ finalize: () => this._verlaengert.set(false) }))
      .subscribe({
        next: () => this.pruefen(),
        error: (error: unknown) =>
          fehlerMelden(
            this.benachrichtigungen,
            { schluessel: 'gemeinsam.meldung.sitzung.verlaengernFehler' },
            error,
          ),
      });
  }

  /**
   * Abmelden über das Nutzermenü oder die Warnung: erst nach Rückfrage bei ungespeicherten Eingaben, das Center des
   * Nutzers geleert, dann zum Login. Die anderen Tabs gehen mit.
   */
  async abmelden(): Promise<void> {
    if (!(await this.ungespeichert.bestaetigen())) {
      return;
    }
    // Solange die Sitzung besteht: Meldungen des Nutzers vergessen, nichts bleibt für den nächsten.
    this.benachrichtigungen.leeren();
    this._zustand.set('beendet');
    this.senden({ typ: 'abgemeldet', geloescht: false });
    // Auch wenn das Backend nicht antwortet, ist der Nutzer im Frontend abgemeldet.
    const zumLogin = () => this.abgemeldetZumLogin();
    this.auth.abmelden().subscribe({ complete: zumLogin, error: zumLogin });
  }

  /** „Abmelden“ im Dialog nach dem Ablauf: Die Session ist schon fort, die Eingaben gehen verloren. */
  abmeldenNachAblauf(): void {
    this.ungespeichert.vergessen();
    this.benachrichtigungen.leeren();
    this._zustand.set('beendet');
    this.auth.zuruecksetzen();
    this.abgemeldetZumLogin();
  }

  /**
   * Das Konto ist gelöscht, die Session damit schon fort (kein {@code POST /api/abmeldung}): alles vergessen wie beim
   * Abmelden, ohne Rückfrage; die anderen Tabs gehen zum Login. Zum Login mit dem eigenen Toast geht der Aufrufer.
   */
  kontoGeloescht(): void {
    this.benachrichtigungen.leeren();
    this.ungespeichert.vergessen();
    this._zustand.set('beendet');
    this.senden({ typ: 'abgemeldet', geloescht: true });
    this.auth.zuruecksetzen();
  }

  /** Im Dialog nach dem Ablauf wieder angemeldet: Die Seite geht weiter, die anderen Tabs auch. */
  wiederAngemeldet(): void {
    this._zustand.set('aktiv');
    const email = this.auth.nutzer()?.email;
    if (email) {
      this.senden({ typ: 'angemeldet', email });
    }
    this.pruefen();
  }

  /** Das Backend kennt die Session nicht mehr (401 ohne erwartete Antwort): wie der Ablauf, ohne abzumelden. */
  verloren(): void {
    if (this.router.url.split('?')[0] === '/login') {
      // Ein weiteres 401 paralleler Aufrufe darf die returnUrl auf dem Login nicht überschreiben.
      this.auth.zuruecksetzen();
      return;
    }
    this.ablaufen(false);
  }

  private verlaengerbar(): boolean {
    return this.ablauf !== null && this.ende !== null && this.ablauf < this.ende;
  }

  private stand(ablauf: number, ende: number, zeit: number): void {
    this.ablauf = ablauf;
    this.ende = ende;
    this.letzterAufruf = Math.max(this.letzterAufruf, zeit);
    this.pruefen();
  }

  /**
   * Bei 0 (abmelden: die Session im Backend sicher beenden, die Uhr hier geht nur ungefähr), nach 401 oder weil ein
   * anderer Tab es meldet. Mit ungespeicherten Eingaben der Dialog, sonst zum Login.
   */
  private ablaufen(abmelden: boolean, senden = true): void {
    const zustand = this._zustand();
    if (zustand === 'neu-anmelden' || zustand === 'beendet') {
      return;
    }
    if (senden) {
      this.senden({ typ: 'beendet' });
    }
    if (this.ungespeichert.vorhanden() && this.auth.angemeldet()) {
      // Eine offene Rückfrage (z. B. „Abmelden“ in der Warnung) endet ohne Verwerfen.
      this.ungespeichert.antworten(false);
      this._neuAnmeldenGrund.set('abgelaufen');
      this._zustand.set('neu-anmelden');
      if (abmelden) {
        this.auth.sitzungBeenden().subscribe({ error: () => undefined });
      }
      return;
    }
    this._zustand.set('beendet');
    const zumLogin = () => this.abgelaufenZumLogin();
    if (abmelden) {
      this.auth.abmelden().subscribe({ complete: zumLogin, error: zumLogin });
    } else {
      this.auth.zuruecksetzen();
      zumLogin();
    }
  }

  /** Zum Login mit Hinweis; danach zurück zur Seite von vorher. Das Center bleibt für dieselbe Person. */
  private abgelaufenZumLogin(): void {
    this.ungespeichert.vergessen();
    const url = this.router.url;
    if (url.split('?')[0] !== '/login') {
      void this.router.navigate(['/login'], { queryParams: { returnUrl: url, grund: 'sitzung' } });
    }
  }

  /**
   * Ein anderer Tab hat abgemeldet oder das Konto gelöscht: Das Center geht wie dort. Mit ungespeicherten Eingaben nach
   * dem Abmelden der Dialog (die Session ist schon fort), sonst ohne Rückfrage zum Login. Steht der Dialog nach dem
   * Ablauf schon, geht es ohne Toast zum Login wie mit „Abmelden“ darin.
   */
  private abgemeldetEmpfangen(geloescht: boolean): void {
    const zustand = this._zustand();
    if (zustand === 'beendet') {
      return;
    }
    this.benachrichtigungen.leeren();
    if (
      zustand !== 'neu-anmelden' &&
      !geloescht &&
      this.ungespeichert.vorhanden() &&
      this.auth.angemeldet()
    ) {
      this.ungespeichert.antworten(false);
      this._neuAnmeldenGrund.set('abgemeldet');
      this._zustand.set('neu-anmelden');
      return;
    }
    this.ungespeichert.vergessen();
    this._zustand.set('beendet');
    this.auth.zuruecksetzen();
    if (zustand === 'neu-anmelden') {
      void this.router.navigateByUrl('/login');
    } else {
      this.abgemeldetZumLogin();
    }
  }

  /**
   * In einem anderen Tab hat sich ein anderer Nutzer angemeldet; das Session-Cookie gehört jetzt ihm. Eingaben, Center
   * und Nutzer dieses Tabs verwerfen, ohne Rückfrage, und zum Login mit Hinweis, ohne Rücksprung zur Seite von vorher.
   */
  private anderesKonto(): void {
    this.benachrichtigungen.leeren();
    this.ungespeichert.vergessen();
    this._zustand.set('beendet');
    this.auth.zuruecksetzen();
    void this.router.navigate(['/login'], { queryParams: { grund: 'anderesKonto' } });
  }

  private abgemeldetZumLogin(): void {
    void this.router.navigateByUrl('/login').then(() =>
      this.benachrichtigungen.melden({
        art: 'erfolg',
        titel: { schluessel: 'gemeinsam.meldung.anmeldung.abgemeldet' },
      }),
    );
  }

  /** Toast 10 und 2 Minuten vor dem festen Ende, je einmal für alle Tabs, gemeldet vom sichtbaren. */
  private endeAnkuendigen(rest: number): void {
    const stufe = ENDE_HINWEISE_MS.filter((vorher) => rest <= vorher).length;
    if (Math.abs(this.angekuendigt.ende - this.ende!) > 5000) {
      this.angekuendigt = { ende: this.ende!, stufe: 0 };
    }
    if (stufe <= this.angekuendigt.stufe || this.dokument.visibilityState !== 'visible') {
      return;
    }
    this.angekuendigt = { ende: this.ende!, stufe };
    this.senden({ typ: 'angekuendigt', ...this.angekuendigt });
    this.benachrichtigungen.melden({
      art: 'warnung',
      titel: {
        schluessel: 'gemeinsam.meldung.sitzung.ende',
        parameter: { uhrzeit: { typ: 'uhrzeit', wert: new Date(this.ende!).toISOString() } },
      },
      text: { schluessel: 'gemeinsam.meldung.sitzung.endeText' },
      dauerhaft: stufe === ENDE_HINWEISE_MS.length,
    });
  }

  private empfangen(nachricht: Nachricht): void {
    switch (nachricht.typ) {
      case 'stand':
        this.stand(nachricht.ablauf, nachricht.ende, nachricht.zeit);
        break;
      case 'beendet':
        this.ablaufen(false, false);
        break;
      case 'abgemeldet':
        this.abgemeldetEmpfangen(nachricht.geloescht);
        break;
      case 'angemeldet':
        // Ohne Adresse (Tab mit älterer Version) wie ein anderer Nutzer: lieber einmal zu oft zum Login.
        if (this.email && nachricht.email !== this.email) {
          this.anderesKonto();
        } else if (this._zustand() === 'neu-anmelden') {
          this._zustand.set('aktiv');
        }
        break;
      case 'angekuendigt':
        if (
          nachricht.stufe > this.angekuendigt.stufe ||
          nachricht.ende !== this.angekuendigt.ende
        ) {
          this.angekuendigt = { ende: nachricht.ende, stufe: nachricht.stufe };
        }
        break;
    }
  }

  private senden(nachricht: Nachricht): void {
    this.kanal?.postMessage(nachricht);
  }
}
