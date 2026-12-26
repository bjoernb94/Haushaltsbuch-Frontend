import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { KontoimportAntwort, KontoimportDateiAntwort } from '../../../core/api/api';

const IMPORTE_URL = '/api/finanzen/importe';

/**
 * Kontoauszüge eines Kontos hochladen und lesen lassen, siehe „Kontoimport“ in docs/api/finanzen.md im Backend. Hält
 * keine Daten; die Seite lädt den Import beim Öffnen. Fehler: Auswertung über {@code problemCode}.
 */
@Injectable({ providedIn: 'root' })
export class KontoimportService {
  private readonly http = inject(HttpClient);

  /**
   * Legt den Import an, Zustand {@code HOCHLADEN}. 409 {@code IMPORT_OFFEN}: Das Konto hat schon einen (LE-5);
   * 409 {@code BANK_NICHT_LESBAR}: Auszüge der Bank lassen sich nicht lesen (IM-11).
   */
  anlegen(bankkontoId: string): Observable<KontoimportAntwort> {
    return this.http.post<KontoimportAntwort>(
      `/api/finanzen/bankkonten/${bankkontoId}/importe`,
      null,
    );
  }

  abrufen(id: string): Observable<KontoimportAntwort> {
    return this.http.get<KontoimportAntwort>(`${IMPORTE_URL}/${id}`);
  }

  /**
   * Lädt eine Datei hoch (Teil {@code datei}). 413 {@code DATEI_ZU_GROSS} (über 10 MB) und {@code IMPORT_ZU_GROSS}
   * (alle zusammen über 100 MB), 400 {@code DATEI_LEER}, 409 {@code IMPORT_NICHT_AENDERBAR}.
   */
  hochladen(id: string, datei: File): Observable<KontoimportDateiAntwort> {
    const teile = new FormData();
    teile.append('datei', datei, datei.name);
    return this.http.post<KontoimportDateiAntwort>(`${IMPORTE_URL}/${id}/dateien`, teile);
  }

  /** Entfernt eine Datei; danach muss neu gelesen werden. 409 {@code IMPORT_NICHT_AENDERBAR} wie beim Hochladen. */
  entfernen(id: string, dateiId: string): Observable<void> {
    return this.http.delete<void>(`${IMPORTE_URL}/${id}/dateien/${dateiId}`);
  }

  /**
   * Das Backend liest die Dateien im Hintergrund, Zustand {@code LESEN}. 409 {@code IMPORT_OHNE_DATEIEN} und
   * {@code IMPORT_NICHT_AENDERBAR} (in {@code PRUEFEN} ohne Änderung).
   */
  lesen(id: string): Observable<KontoimportAntwort> {
    return this.http.post<KontoimportAntwort>(`${IMPORTE_URL}/${id}/lesen`, null);
  }

  /** Löscht den Import mit seinen Dateien, auch während gelesen wird (LE-3). */
  verwerfen(id: string): Observable<void> {
    return this.http.delete<void>(`${IMPORTE_URL}/${id}`);
  }
}
