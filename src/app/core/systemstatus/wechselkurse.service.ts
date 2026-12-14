import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, map, Observable, throwError, timeout } from 'rxjs';
import { ANTWORT_TIMEOUT_MS } from './systemstatus.service';

/**
 * Stand der Wechselkurse der EZB (Komponente {@code ezb} von /actuator/health/wechselkurse, Backend docs/api.md
 * „Wechselkurse“). {@code UNKNOWN}: seit dem Start des Backends noch nichts abgerufen; ein unbekannter Status zählt
 * ebenso. Zeitstempel in UTC, {@code neuesterKurs} als ISO-Datum.
 */
export interface Wechselkursstand {
  status: 'UP' | 'DOWN' | 'UNKNOWN';
  letzterErfolg?: string;
  letzterFehler?: string;
  neuesterKurs?: string;
}

/** Ausschnitt der Antwort von /actuator/health/wechselkurse; prüft auch die Antworten im E2E-Mock. */
export interface WechselkurseAntwort {
  status?: string;
  components?: {
    ezb?: { status?: string; details?: Record<string, string | undefined> };
  };
}

/**
 * Lädt den Stand der Wechselkurse für die Einstellungen. Nicht Teil des Systemstatus: Ohne EZB funktioniert alles außer
 * der Umrechnung. /actuator verlängert die Sitzung nicht; die Seite lädt trotzdem nur beim Öffnen, weil sich der Stand
 * nur ändert, wenn eine Umrechnung die Kurse braucht.
 */
@Injectable({ providedIn: 'root' })
export class WechselkurseService {
  private readonly http = inject(HttpClient);

  /** 503 heißt {@code DOWN} und trägt den Stand; alles andere, auch ein Timeout, ist ein Fehler. */
  lesen(): Observable<Wechselkursstand> {
    return this.http.get<WechselkurseAntwort>('/actuator/health/wechselkurse').pipe(
      timeout(ANTWORT_TIMEOUT_MS),
      map(auswerten),
      catchError((error: unknown) =>
        error instanceof HttpErrorResponse && error.status === 503 && error.error?.components
          ? [auswerten(error.error as WechselkurseAntwort)]
          : throwError(() => error),
      ),
    );
  }
}

function auswerten(antwort: WechselkurseAntwort): Wechselkursstand {
  const ezb = antwort.components?.ezb;
  const status = ezb?.status === 'UP' || ezb?.status === 'DOWN' ? ezb.status : 'UNKNOWN';
  const details = ezb?.details ?? {};
  return {
    status,
    letzterErfolg: details['letzterErfolg'],
    letzterFehler: details['letzterFehler'],
    neuesterKurs: details['neuesterKurs'],
  };
}
