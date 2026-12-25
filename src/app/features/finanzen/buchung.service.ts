import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { BuchungslisteAntwort } from '../../core/api/api';

/**
 * Was die Liste der Buchungen filtert (docs/api/finanzen.md im Backend, „Buchungen auflisten“). Ohne Angabe wird
 * geblättert, mit {@code monat} ab diesem Monat (naechsterMonat der vorigen Seite); mit {@code suche}, {@code betrag}
 * oder {@code datum} kommen alle Treffer auf einmal.
 */
export interface Buchungsfilter {
  monat?: string;
  suche?: string;
  /** Anfang des Betrags ohne Vorzeichen, z. B. {@code 1234.5}. */
  betrag?: string;
  /** Anfang des Datums {@code JJJJ-MM-TT}, z. B. {@code 2026-12}. */
  datum?: string;
}

/** Zugriff auf die Buchungen eines Kontos. Hält keine Daten (ADR 0018). */
@Injectable({ providedIn: 'root' })
export class BuchungService {
  private readonly http = inject(HttpClient);

  /**
   * Buchungen nach Monaten, neueste zuerst, mit Anfangsbestand und Ausgleich (KO-2 bis KO-5). Nicht sichtbar oder
   * gelöscht: 404 {@code NICHT_GEFUNDEN}.
   */
  auflisten(bankkontoId: string, filter: Buchungsfilter = {}): Observable<BuchungslisteAntwort> {
    const params = Object.fromEntries(
      Object.entries(filter).filter((eintrag): eintrag is [string, string] => !!eintrag[1]),
    );
    return this.http.get<BuchungslisteAntwort>(
      `/api/finanzen/bankkonten/${bankkontoId}/buchungen`,
      { params },
    );
  }
}
