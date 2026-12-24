import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { BankMitBankkontenAntwort } from '../../core/api/api';

const BANKKONTEN_URL = '/api/finanzen/bankkonten';

/**
 * Zugriff auf die Bankkonten, siehe docs/api/finanzen.md im Backend. Hält keine Daten, die Seiten laden sie beim
 * Öffnen und nach Änderungen neu. Fehler: Auswertung über {@code problemCode}.
 */
@Injectable({ providedIn: 'root' })
export class BankkontoService {
  private readonly http = inject(HttpClient);

  /** Die sichtbaren Konten je Bank, in der Reihenfolge des Backends; ohne Konten leer. */
  auflisten(): Observable<BankMitBankkontenAntwort[]> {
    return this.http.get<BankMitBankkontenAntwort[]>(BANKKONTEN_URL);
  }
}
