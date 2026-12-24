import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import {
  BankAntwort,
  BankkontoAnfrage,
  BankkontoAntwort,
  BankMitBankkontenAntwort,
} from '../../core/api/api';

/** Die Anfrage zum Anlegen; was fehlt, ist {@code null}: Das Formular prüft vorher, das Backend in jedem Fall. */
export type BankkontoEingabe = { [K in keyof BankkontoAnfrage]-?: BankkontoAnfrage[K] | null };

const BANKKONTEN_URL = '/api/finanzen/bankkonten';
const BANKEN_URL = '/api/finanzen/banken';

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

  /** Auswahl für „Konto anlegen“ (KA-3): erst die bekannten Banken, dann die schon verwendeten anderen. */
  banken(): Observable<BankAntwort[]> {
    return this.http.get<BankAntwort[]>(BANKEN_URL);
  }

  /** Feldfehler bei {@code VALIDIERUNG}; dieselbe IBAN gleichzeitig zweimal angelegt: 409 {@code KONFLIKT}. */
  anlegen(anfrage: BankkontoEingabe): Observable<BankkontoAntwort> {
    return this.http.post<BankkontoAntwort>(BANKKONTEN_URL, anfrage);
  }
}
