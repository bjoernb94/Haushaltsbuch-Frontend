import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import {
  BankAntwort,
  BankkontoAenderung,
  BankkontoAnfrage,
  BankkontoAntwort,
  BankkontoDetailsAntwort,
  BankMitBankkontenAntwort,
  FinanzuebersichtAntwort,
} from '../../core/api/api';
import { Dezimal } from '../../core/dezimal/dezimal';

/** Die Anfrage zum Anlegen; was fehlt, ist {@code null}: Das Formular prüft vorher, das Backend in jedem Fall. */
export type BankkontoEingabe = { [K in keyof BankkontoAnfrage]-?: BankkontoAnfrage[K] | null };

/**
 * Die Anfrage zum Ändern: die Eingabe wie beim Anlegen, die {@code version} des geladenen Kontos und der eingegebene
 * Kontostand (KB-7), {@code null} ohne.
 */
export type BankkontoAenderungEingabe = BankkontoEingabe &
  Pick<BankkontoAenderung, 'version'> & { kontostand: Dezimal | null };

/** Was das Formular meldet: beim Anlegen die Anfrage, beim Bearbeiten dazu der eingegebene Kontostand (KB-7). */
export type KontoEingabe = BankkontoEingabe &
  Partial<Pick<BankkontoAenderungEingabe, 'kontostand'>>;

const BANKKONTEN_URL = '/api/finanzen/bankkonten';
const BANKEN_URL = '/api/finanzen/banken';
const UEBERSICHT_URL = '/api/finanzen/uebersicht';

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

  /**
   * Kennzahlen über alle sichtbaren Konten in der Währung des Haushalts (FÜ-3, FÜ-13): Summen, Veränderung im Monat und
   * was die Info-Knöpfe dazu brauchen.
   */
  uebersicht(): Observable<FinanzuebersichtAntwort> {
    return this.http.get<FinanzuebersichtAntwort>(UEBERSICHT_URL);
  }

  /** Auswahl für „Konto anlegen“ (KA-3): erst die bekannten Banken, dann die schon verwendeten anderen. */
  banken(): Observable<BankAntwort[]> {
    return this.http.get<BankAntwort[]>(BANKEN_URL);
  }

  /** Feldfehler bei {@code VALIDIERUNG}; dieselbe IBAN gleichzeitig zweimal angelegt: 409 {@code KONFLIKT}. */
  anlegen(anfrage: BankkontoEingabe): Observable<BankkontoAntwort> {
    return this.http.post<BankkontoAntwort>(BANKKONTEN_URL, anfrage);
  }

  /**
   * Ein Konto mit dem, was „Konto bearbeiten“ dazu braucht: gesperrte Felder (KB-4, KB-8) und Anzahl der Buchungen
   * (KB-6). Nicht sichtbar oder gelöscht: 404 {@code NICHT_GEFUNDEN}.
   */
  abrufen(id: string): Observable<BankkontoDetailsAntwort> {
    return this.http.get<BankkontoDetailsAntwort>(`${BANKKONTEN_URL}/${id}`);
  }

  /**
   * Ersetzt alle Angaben. Feldfehler wie beim Anlegen, dazu {@code NichtAenderbar} an einer gesperrten Angabe;
   * veraltete {@code version}: 409 {@code KONFLIKT}; Konto eines anderen Mitglieds: 403 {@code NUR_FUER_INHABER}.
   */
  aendern(id: string, aenderung: BankkontoAenderungEingabe): Observable<BankkontoDetailsAntwort> {
    return this.http.put<BankkontoDetailsAntwort>(`${BANKKONTEN_URL}/${id}`, aenderung);
  }

  /** Löscht das Konto mit allen Buchungen (KB-6). Fehler wie bei {@link aendern}. */
  loeschen(id: string, version: number): Observable<void> {
    return this.http.delete<void>(`${BANKKONTEN_URL}/${id}`, { params: { version } });
  }
}
