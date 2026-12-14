import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import {
  HaushaltAnfrage,
  HaushaltAntwort,
  HaushaltKomponentenAenderung,
  HaushaltWaehrungAenderung,
} from '../api/api';

/** Der ganze Haushalt; 404 {@code KEIN_HAUSHALT} heißt: Schritt 2 der Registrierung fehlt (ADR 0034 im Backend). */
export const HAUSHALT_URL = '/api/haushalt';

/**
 * Der Haushalt des Nutzers als eine Ressource ({@code GET /api/haushalt}, ADR 0034 im Backend): Währung als Vorgabe
 * für neue Verträge (ADR 0030 im Backend), gebuchte Komponenten und eine {@code version} für das Ganze. Geändert wird
 * er in Teilen, jede Änderung antwortet mit dem ganzen Haushalt. Hält keine Daten (ADR 0018): Wer ihn braucht, lädt
 * ihn beim Öffnen. Noch ohne Haushalt: 404 {@code KEIN_HAUSHALT}.
 */
@Injectable({ providedIn: 'root' })
export class HaushaltService {
  private readonly http = inject(HttpClient);

  lesen(): Observable<HaushaltAntwort> {
    return this.http.get<HaushaltAntwort>(HAUSHALT_URL);
  }

  /** Richtet den Haushalt ein (Schritt 2 der Registrierung); gibt es ihn schon, 409 {@code KONFLIKT}. */
  einrichten(anfrage: HaushaltAnfrage): Observable<HaushaltAntwort> {
    return this.http.post<HaushaltAntwort>(HAUSHALT_URL, anfrage);
  }

  /**
   * Ändert die Währung; bestehende Einträge behalten ihre. Die {@code version} gilt für den ganzen Haushalt, auch
   * für die Komponenten: veraltet 409 {@code KONFLIKT}.
   */
  waehrungAendern(aenderung: HaushaltWaehrungAenderung): Observable<HaushaltAntwort> {
    return this.http.put<HaushaltAntwort>(`${HAUSHALT_URL}/waehrung`, aenderung);
  }

  /**
   * Ersetzt die gebuchten Komponenten; die Daten ausgeschalteter bleiben erhalten. Mindestens eine (400
   * {@code VALIDIERUNG}), {@code version} wie bei {@link waehrungAendern}.
   */
  komponentenAendern(aenderung: HaushaltKomponentenAenderung): Observable<HaushaltAntwort> {
    return this.http.put<HaushaltAntwort>(`${HAUSHALT_URL}/komponenten`, aenderung);
  }
}
