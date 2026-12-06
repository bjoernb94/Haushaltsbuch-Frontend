import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { KontoLoeschungAnfrage, KontoLoeschungAntwort } from '../../../core/api/api';

/** Konto des angemeldeten Nutzers; hält nichts (ADR 0018). */
@Injectable({ providedIn: 'root' })
export class KontoService {
  private readonly http = inject(HttpClient);

  /**
   * Löscht das Konto, bestätigt mit dem Passwort (Backend `docs/api.md`, „Konto löschen“). Auf 200 ist die
   * Session beendet, auch bei {@code kontoGeloescht: false} (Daten gelöscht, Konto in Keycloak nicht). Falsches
   * Passwort: 400 VALIDIERUNG mit Feldfehler {@code PasswortFalsch} an {@code passwort}; gesperrt: 403
   * ANMELDUNG_GESPERRT. Bei Fehlern ist nichts gelöscht und die Session gilt weiter.
   */
  loeschen(anfrage: KontoLoeschungAnfrage): Observable<KontoLoeschungAntwort> {
    return this.http.post<KontoLoeschungAntwort>('/api/nutzer/ich/loeschung', anfrage);
  }
}
