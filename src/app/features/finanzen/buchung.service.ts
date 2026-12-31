import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import {
  BuchungAenderung,
  BuchungAnfrage,
  BuchungAntwort,
  BuchungLoeschvorschauAntwort,
  BuchungslisteAntwort,
} from '../../core/api/api';

/**
 * Was die Liste der Buchungen filtert (docs/api/finanzen.md im Backend, „Buchungen auflisten“). Ohne Suche kommt genau
 * ein Monat: ohne {@code monat} der laufende, sonst dieser (vor dem ersten oder nach dem letzten die Grenze); mit
 * {@code suche}, {@code betrag} oder {@code datum} kommen alle Treffer auf einmal, {@code monat} gilt dann nicht.
 */
export interface Buchungsfilter {
  monat?: string;
  suche?: string;
  /** Anfang des Betrags ohne Vorzeichen, z. B. {@code 1234.5}. */
  betrag?: string;
  /** Anfang des Datums {@code JJJJ-MM-TT}, z. B. {@code 2026-12}. */
  datum?: string;
}

/** Die Anfrage zum Erfassen; was fehlt, ist {@code null}: Der Dialog prüft vorher, das Backend in jedem Fall. */
export type BuchungEingabe = { [K in keyof BuchungAnfrage]-?: BuchungAnfrage[K] | null };

/** Die Anfrage zum Ändern: wie beim Erfassen ohne {@code kontostandDavor}, dazu die {@code version}. */
export type BuchungAenderungEingabe = {
  [K in keyof BuchungAenderung]-?: K extends 'version'
    ? BuchungAenderung[K]
    : BuchungAenderung[K] | null;
};

/** Zugriff auf die Buchungen eines Kontos. Hält keine Daten (ADR 0018). */
@Injectable({ providedIn: 'root' })
export class BuchungService {
  private readonly http = inject(HttpClient);

  /**
   * Buchungen eines Monats oder die Treffer einer Suche nach Monaten, neueste zuerst, mit Anfangsbestand und Ausgleich
   * (KO-2 bis KO-5, KO-12). Nicht sichtbar oder
   * gelöscht: 404 {@code NICHT_GEFUNDEN}.
   */
  auflisten(bankkontoId: string, filter: Buchungsfilter = {}): Observable<BuchungslisteAntwort> {
    const params = Object.fromEntries(
      Object.entries(filter).filter((eintrag): eintrag is [string, string] => !!eintrag[1]),
    );
    return this.http.get<BuchungslisteAntwort>(this.url(bankkontoId), { params });
  }

  /**
   * Eine Buchung von Hand (BE-1 bis BE-7). Feldfehler bei {@code VALIDIERUNG}, auch gegen Konto und heute
   * ({@code DatumInZukunft}, {@code VorErstemBuchungstag}, {@code kontostandDavor}); Konto eines anderen Mitglieds:
   * 403 {@code NUR_FUER_INHABER}.
   */
  erfassen(bankkontoId: string, anfrage: BuchungEingabe): Observable<BuchungAntwort> {
    return this.http.post<BuchungAntwort>(this.url(bankkontoId), anfrage);
  }

  /**
   * Ändert eine Buchung (BU-2, BU-4): von Hand alles, aus einem Auszug nur den Namen. Veraltete {@code version}:
   * 409 {@code KONFLIKT}; gelöscht: 404 {@code NICHT_GEFUNDEN}.
   */
  aendern(
    bankkontoId: string,
    id: string,
    aenderung: BuchungAenderungEingabe,
  ): Observable<BuchungAntwort> {
    return this.http.put<BuchungAntwort>(`${this.url(bankkontoId)}/${id}`, aenderung);
  }

  /** Kontostand vorher und nachher für die Rückfrage (BU-3); ändert nichts. Fehler wie {@link loeschen}. */
  loeschvorschau(bankkontoId: string, id: string): Observable<BuchungLoeschvorschauAntwort> {
    return this.http.get<BuchungLoeschvorschauAntwort>(
      `${this.url(bankkontoId)}/${id}/loeschvorschau`,
    );
  }

  /**
   * Löscht eine Buchung von Hand (BU-3). Aus einem Auszug: 409 {@code AUS_KONTOAUSZUG}; veraltete {@code version}:
   * 409 {@code KONFLIKT}.
   */
  loeschen(bankkontoId: string, id: string, version: number): Observable<void> {
    return this.http.delete<void>(`${this.url(bankkontoId)}/${id}`, { params: { version } });
  }

  private url(bankkontoId: string): string {
    return `/api/finanzen/bankkonten/${bankkontoId}/buchungen`;
  }
}
