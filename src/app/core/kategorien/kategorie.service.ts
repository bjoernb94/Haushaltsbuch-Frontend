import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { KategorieAenderung, KategorieAnfrage, KategorieAntwort } from '../api/api';

export const KATEGORIEN_URL = '/api/kategorien';

/**
 * Der Kategorienkatalog des Haushalts ({@code /api/kategorien}, ADR 0057 im Backend): ein Katalog für Buchungen und
 * Verträge, erreichbar mit einer der beiden Komponenten. Hält keine Daten (ADR 0018): Wer ihn braucht, lädt ihn beim
 * Öffnen. Die Anzahlen in {@code nutzung} zählen nur, was der Nutzer sieht (HK-4).
 */
@Injectable({ providedIn: 'root' })
export class KategorieService {
  private readonly http = inject(HttpClient);

  /** Der ganze Katalog, auch ausgeblendete Kategorien, nach Art; die Reihenfolge darin sortiert die SPA selbst. */
  abrufen(): Observable<KategorieAntwort[]> {
    return this.http.get<KategorieAntwort[]>(KATEGORIEN_URL);
  }

  /** Legt eine eigene Kategorie an; der 101.: 409 {@code ZU_VIELE_KATEGORIEN}. */
  anlegen(anfrage: KategorieAnfrage): Observable<KategorieAntwort> {
    return this.http.post<KategorieAntwort>(KATEGORIEN_URL, anfrage);
  }

  /** Ersetzt alle Angaben, auch Ausblenden und Einblenden; veraltete {@code version}: 409 {@code KONFLIKT}. */
  aendern(id: string, aenderung: KategorieAenderung): Observable<KategorieAntwort> {
    return this.http.put<KategorieAntwort>(`${KATEGORIEN_URL}/${id}`, aenderung);
  }

  /**
   * Löscht endgültig. Eine benutzte Kategorie braucht {@code ersatzId}, zu der alles wechselt, was sie nutzt, sonst
   * 409 {@code WIRD_VERWENDET}.
   */
  loeschen(id: string, version: number, ersatzId: string | null): Observable<void> {
    let params = new HttpParams().set('version', version);
    if (ersatzId) {
      params = params.set('ersatzId', ersatzId);
    }
    return this.http.delete<void>(`${KATEGORIEN_URL}/${id}`, { params });
  }
}
