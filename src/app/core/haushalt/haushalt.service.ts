import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { HaushaltAntwort, HaushaltWaehrungAenderung } from '../api/api';

/**
 * Der Haushalt des Nutzers ({@code GET /api/haushalt}, docs/api.md im Backend), u. a. seine Währung als Vorgabe für
 * neue Verträge (ADR 0030 im Backend). Hält keine Daten (ADR 0018): Wer die Währung braucht, lädt sie beim Öffnen.
 * Noch ohne Haushalt: 404 {@code KEIN_HAUSHALT}.
 */
@Injectable({ providedIn: 'root' })
export class HaushaltService {
  private readonly http = inject(HttpClient);

  lesen(): Observable<HaushaltAntwort> {
    return this.http.get<HaushaltAntwort>('/api/haushalt');
  }

  /**
   * Ändert die Währung; bestehende Einträge behalten ihre. Die {@code version} gilt für den ganzen Haushalt, auch
   * für die Komponenten: veraltet 409 {@code KONFLIKT}.
   */
  waehrungAendern(aenderung: HaushaltWaehrungAenderung): Observable<HaushaltAntwort> {
    return this.http.put<HaushaltAntwort>('/api/haushalt/waehrung', aenderung);
  }
}
