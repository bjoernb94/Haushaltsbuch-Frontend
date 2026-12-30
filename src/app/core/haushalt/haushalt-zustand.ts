import { computed, inject, Injectable, signal } from '@angular/core';
import { catchError, map, Observable, of, throwError } from 'rxjs';
import { HaushaltAnfrage, Komponente } from '../api/api';
import { fehlerGrund, fehlerId } from '../fehler/fehler-text';
import { problemCode } from '../fehler/problem';
import { HaushaltService } from './haushalt.service';

/**
 * {@code unbekannt}: nicht angemeldet oder noch nicht geladen; {@code ohneHaushalt}: 404 {@code KEIN_HAUSHALT},
 * Schritt 2 der Registrierung fehlt (ADR 0034 im Backend), kein Fehler.
 */
type Stand = 'unbekannt' | 'geladen' | 'ohneHaushalt' | 'fehler';

/**
 * Was der angemeldete Nutzer vom Haushalt für Navigation und Guards braucht: die gebuchten Komponenten. Sitzungsdaten
 * im Sinne von ADR 0018 im Backend; {@code AuthService} lädt sie mit dem Nutzer und setzt sie mit ihm zurück. Kennt
 * {@code AuthService} nicht. Währung und Version braucht nur die Seite, die den Haushalt ändert; sie lädt ihn selbst
 * über {@link HaushaltService}.
 */
@Injectable({ providedIn: 'root' })
export class HaushaltZustand {
  private readonly haushalt = inject(HaushaltService);

  private readonly stand = signal<Stand>('unbekannt');
  private readonly gebucht = signal<Komponente[]>([]);
  /** Fehler beim letzten Laden. */
  private readonly ladefehler = signal<unknown>(null);

  readonly komponenten = this.gebucht.asReadonly();
  /** Die Komponenten konnten nicht geladen werden; der Nutzer bleibt trotzdem angemeldet. */
  readonly komponentenFehler = computed(() => this.stand() === 'fehler');
  /** Grund, warum die Komponenten fehlen (Schlüssel aus {@code fehlerGrund()}), sonst {@code null}. */
  readonly komponentenFehlerGrund = computed(() =>
    this.komponentenFehler() ? fehlerGrund(this.ladefehler()) : null,
  );
  /** Fehler-ID dazu ({@code fehlerId()}), bei einem unerwarteten Fehler. */
  readonly komponentenFehlerId = computed(() =>
    this.komponentenFehler() ? fehlerId(this.ladefehler()) : null,
  );
  readonly ohneHaushalt = computed(() => this.stand() === 'ohneHaushalt');

  /**
   * Lädt die gebuchten Komponenten mit dem Haushalt ({@code GET /api/haushalt}). Scheitert das, ist
   * {@code komponentenFehler} gesetzt, bei 404 {@code KEIN_HAUSHALT} stattdessen {@code ohneHaushalt}; ein 401
   * behandelt der {@code authInterceptor}. Liefert nie einen Fehler.
   */
  laden(): Observable<void> {
    return this.haushalt.lesen().pipe(
      map(({ komponenten }) => this.uebernehmen(komponenten)),
      catchError((error: unknown) => {
        const ohneHaushalt = problemCode(error) === 'KEIN_HAUSHALT';
        this.stand.set(ohneHaushalt ? 'ohneHaushalt' : 'fehler');
        this.ladefehler.set(ohneHaushalt ? null : error);
        this.gebucht.set([]);
        return of(undefined);
      }),
    );
  }

  /**
   * Übernimmt die Komponenten aus einem gerade gelesenen oder geänderten Haushalt, damit Hauptmenü und Startseite
   * ohne eigene Anfrage nachziehen.
   */
  uebernehmen(komponenten: Komponente[]): void {
    this.stand.set('geladen');
    this.ladefehler.set(null);
    this.gebucht.set(komponenten);
  }

  /**
   * Richtet den Haushalt ein (Schritt 2 der Registrierung) und übernimmt seine Komponenten. Gibt es ihn schon
   * (409 {@code KONFLIKT}, z. B. in einem anderen Tab eingerichtet), wird er stattdessen geladen. Andere Fehler:
   * {@code HttpErrorResponse}, Auswertung über {@code problemCode}.
   */
  einrichten(anfrage: HaushaltAnfrage): Observable<void> {
    return this.haushalt.einrichten(anfrage).pipe(
      map(({ komponenten }) => this.uebernehmen(komponenten)),
      catchError((error: unknown) =>
        problemCode(error) === 'KONFLIKT' ? this.laden() : throwError(() => error),
      ),
    );
  }

  /** Vergisst den Haushalt, wenn die Session endet. */
  zuruecksetzen(): void {
    this.stand.set('unbekannt');
    this.ladefehler.set(null);
    this.gebucht.set([]);
  }
}
