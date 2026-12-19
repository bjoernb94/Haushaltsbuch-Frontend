import { HttpClient, HttpContext, HttpErrorResponse } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import {
  catchError,
  finalize,
  firstValueFrom,
  from,
  map,
  Observable,
  of,
  shareReplay,
  switchMap,
  tap,
} from 'rxjs';
import {
  Passwortregel,
  PasswortrichtlinieAntwort,
  ProfilAntwort,
  RegistrierungAnfrage,
} from '../api/api';
import { OHNE_ANMELDE_UMLEITUNG } from './auth-context';
import { HaushaltZustand } from '../haushalt/haushalt-zustand';
import { FormatZustand } from '../sprache/format-zustand';
import { SpracheZustand } from '../sprache/sprache-zustand';

const OHNE_UMLEITUNG = () => new HttpContext().set(OHNE_ANMELDE_UMLEITUNG, true);

/**
 * Anmeldung über das eigene Formular der SPA. Das Backend holt die Tokens bei Keycloak und
 * hält sie in der Session; die SPA kennt nur das Session-Cookie und fragt den Status über
 * GET /api/nutzer/ich ab. Mit dem Nutzer lädt er die gebuchten Komponenten in den {@link HaushaltZustand} und setzt
 * sie mit ihm zurück. Sprache und Format des Kontos gelten ab dann und bleiben gemerkt, auch nach dem Abmelden.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly haushalt = inject(HaushaltZustand);
  private readonly sprache = inject(SpracheZustand);
  private readonly format = inject(FormatZustand);

  /** {@code undefined}, solange der Status noch nicht beim Backend abgefragt wurde. */
  private readonly aktuellerNutzer = signal<ProfilAntwort | null | undefined>(undefined);

  readonly nutzer = computed(() => this.aktuellerNutzer() ?? null);
  readonly angemeldet = computed(() => !!this.aktuellerNutzer());
  /** Ob das Backend schon geantwortet hat; bis dahin ist offen, ob eine Session besteht. */
  readonly sitzungBekannt = computed(() => this.aktuellerNutzer() !== undefined);

  /** Die laufende erste Abfrage, solange sie läuft. */
  private laufendePruefung: Observable<boolean> | null = null;

  /**
   * Liefert, ob eine Session besteht. Fragt nur beim ersten Aufruf das Backend; das setzt
   * nebenbei das XSRF-TOKEN-Cookie, das der Login-POST braucht. Wer fragt, während die Abfrage
   * noch läuft (etwa mehrere Guards beim direkten Aufruf einer Seite), bekommt dieselbe.
   */
  sitzungPruefen(): Observable<boolean> {
    const bekannt = this.aktuellerNutzer();
    if (bekannt !== undefined) {
      return of(bekannt !== null);
    }
    this.laufendePruefung ??= this.nutzerLaden().pipe(
      finalize(() => (this.laufendePruefung = null)),
      shareReplay(1),
    );
    return this.laufendePruefung;
  }

  /** Fehler: {@link HttpErrorResponse}, Auswertung über {@code problemCode}. */
  anmelden(email: string, passwort: string): Observable<void> {
    return this.http
      .post<void>('/api/anmeldung', { email, passwort }, { context: OHNE_UMLEITUNG() })
      .pipe(
        switchMap(() => this.nutzerLaden()),
        map(() => undefined),
      );
  }

  /**
   * Legt das Konto an; das Backend meldet den Nutzer danach direkt an. Liefert, ob diese
   * Anmeldung geklappt hat (sonst muss sich der Nutzer selbst anmelden).
   * Fehler: {@link HttpErrorResponse}, Auswertung über {@code problemCode}.
   */
  registrieren(registrierung: RegistrierungAnfrage): Observable<boolean> {
    return this.http
      .post<void>('/api/registrierung', registrierung, { context: OHNE_UMLEITUNG() })
      .pipe(switchMap(() => this.nutzerLaden()));
  }

  /**
   * Regeln für Passwörter aus der Richtlinie von Keycloak (öffentlich, ADR 0026 im Backend), in der Reihenfolge
   * der Richtlinie.
   */
  passwortrichtlinie(): Observable<Passwortregel[]> {
    return this.http
      .get<PasswortrichtlinieAntwort>('/api/nutzer/passwortrichtlinie', {
        context: OHNE_UMLEITUNG(),
      })
      .pipe(map(({ regeln }) => regeln));
  }

  abmelden(): Observable<void> {
    return this.sitzungBeenden().pipe(tap({ finalize: () => this.zuruecksetzen() }));
  }

  /**
   * Beendet die Session im Backend, ohne den Nutzer hier zu vergessen: Nach Ablauf der Sitzung bleibt die Seite mit
   * ungespeicherten Eingaben stehen, bis er sich im Dialog neu anmeldet.
   */
  sitzungBeenden(): Observable<void> {
    return this.http.post<void>('/api/abmeldung', null, { context: OHNE_UMLEITUNG() });
  }

  /**
   * Erneuert die Sitzung sofort (204, die neue Restzeit steht in den Headern). 401 behandelt der
   * {@code authInterceptor} wie jedes andere.
   */
  sitzungVerlaengern(): Observable<void> {
    return this.http.post<void>('/api/sitzung/verlaengern', null);
  }

  /**
   * Übernimmt das Konto aus der Antwort einer Änderung (Sprache, Format): samt neuer `version`, Sprache und Format gelten
   * sofort. Das Promise endet, wenn die Sprache umgeschaltet ist; Laden ihre Texte nicht, bleibt die bisherige.
   */
  async kontoAktualisieren(profil: ProfilAntwort): Promise<void> {
    this.aktuellerNutzer.set(profil);
    await firstValueFrom(this.kontoUebernehmen(profil));
  }

  /**
   * Lädt das Konto neu (`GET /api/nutzer/ich`), etwa nach 409, und übernimmt es wie {@link kontoAktualisieren}. Den
   * Haushalt lädt er dabei nicht. Fehler: {@link HttpErrorResponse}; 401 behandelt der {@code authInterceptor}.
   */
  kontoNeuLaden(): Observable<void> {
    return this.http
      .get<ProfilAntwort>('/api/nutzer/ich')
      .pipe(switchMap((profil) => from(this.kontoAktualisieren(profil))));
  }

  /** Vergisst den Nutzer, z. B. wenn das Backend die Session beendet hat (401). */
  zuruecksetzen(): void {
    this.aktuellerNutzer.set(null);
    this.haushalt.zuruecksetzen();
  }

  private nutzerLaden(): Observable<boolean> {
    return this.http.get<ProfilAntwort>('/api/nutzer/ich', { context: OHNE_UMLEITUNG() }).pipe(
      // Erst die Sprache des Kontos, dann der Nutzer: Die erste Seite danach zeichnet schon in ihr.
      switchMap((nutzer) => this.kontoUebernehmen(nutzer).pipe(map(() => nutzer))),
      tap((nutzer) => this.aktuellerNutzer.set(nutzer)),
      switchMap(() => this.haushalt.laden()),
      map(() => this.angemeldet()),
      catchError((error: unknown) => {
        if (error instanceof HttpErrorResponse && error.status === 401) {
          this.zuruecksetzen();
        }
        // Backend nicht erreichbar o. Ä.: vorerst als abgemeldet behandeln (der Login zeigt
        // dann den Fehler), aber nicht merken, damit die nächste Prüfung es erneut versucht.
        return of(false);
      }),
    );
  }

  /**
   * Sprache und Format des Kontos übernehmen. Laden die Texte nicht (z. B. offline), bleibt die bisherige Sprache; die
   * Anmeldung geht trotzdem weiter.
   */
  private kontoUebernehmen({ sprache, format }: ProfilAntwort): Observable<void> {
    this.format.uebernehmen(format);
    if (sprache === this.sprache.aktuell()) {
      // Gilt schon: nur merken, ohne auf das Laden zu warten.
      void this.sprache.wechseln(sprache);
      return of(undefined);
    }
    return from(this.sprache.wechseln(sprache)).pipe(
      catchError((fehler: unknown) => {
        console.error(fehler);
        return of(undefined);
      }),
    );
  }
}
