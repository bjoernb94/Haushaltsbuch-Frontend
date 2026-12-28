import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import {
  KontoimportAntwort,
  KontoimportDateiAntwort,
  KontoimportDublettenAntwort,
  KontoimportEntscheidungen,
  KontoimportUebernahme,
  KontoimportUebernahmeAntwort,
  KontoimportVorschauAntwort,
} from '../../../core/api/api';

const IMPORTE_URL = '/api/finanzen/importe';

/**
 * Kontoauszüge eines Kontos hochladen, lesen lassen, die Vorschau prüfen und übernehmen, siehe „Kontoimport“ in docs/api/finanzen.md im Backend. Hält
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

  /**
   * Was der Import am Konto ändern würde, bei jedem Abruf neu gerechnet; nur in {@code PRUEFEN}, sonst 409
   * {@code IMPORT_NICHT_AENDERBAR}.
   */
  vorschau(id: string): Observable<KontoimportVorschauAntwort> {
    return this.http.get<KontoimportVorschauAntwort>(`${IMPORTE_URL}/${id}/vorschau`);
  }

  /**
   * Die einzelnen Dubletten einer Datei, gerechnet wie die Vorschau; 404 {@code NICHT_GEFUNDEN}, wenn die Datei nicht
   * zum Import gehört, 409 {@code IMPORT_NICHT_AENDERBAR} wie dort.
   */
  dubletten(id: string, dateiId: string): Observable<KontoimportDublettenAntwort> {
    return this.http.get<KontoimportDublettenAntwort>(
      `${IMPORTE_URL}/${id}/vorschau/dateien/${dateiId}/dubletten`,
    );
  }

  /** Ersetzt alle Entscheidungen der Vorschau; Antwort ist die neu gerechnete Vorschau. Am Konto ändert sich nichts. */
  entscheidungenSpeichern(
    id: string,
    entscheidungen: KontoimportEntscheidungen,
  ): Observable<KontoimportVorschauAntwort> {
    return this.http.put<KontoimportVorschauAntwort>(
      `${IMPORTE_URL}/${id}/entscheidungen`,
      entscheidungen,
    );
  }

  /**
   * Speichert, was die Vorschau zeigt (PR-7). 409 {@code VORSCHAU_VERALTET} (das Konto hat sich geändert, PR-12),
   * {@code KEINE_NEUEN_BUCHUNGEN} und {@code IMPORT_NICHT_AENDERBAR}; 400 {@code VALIDIERUNG} bei offener
   * Kontostand-Frage. Die Entscheidungen der Anfrage sind auch bei einem Fehler gespeichert.
   */
  uebernehmen(
    id: string,
    anfrage: KontoimportUebernahme,
  ): Observable<KontoimportUebernahmeAntwort> {
    return this.http.post<KontoimportUebernahmeAntwort>(`${IMPORTE_URL}/${id}/uebernahme`, anfrage);
  }

  /** Löscht den Import mit seinen Dateien, auch während gelesen wird (LE-3). */
  verwerfen(id: string): Observable<void> {
    return this.http.delete<void>(`${IMPORTE_URL}/${id}`);
  }
}
