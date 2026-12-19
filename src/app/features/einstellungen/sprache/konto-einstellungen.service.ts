import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import {
  NutzerFormatAenderung,
  NutzerSpracheAenderung,
  ProfilAntwort,
} from '../../../core/api/api';

/**
 * Sprache und Format am Konto (Backend#300); hält nichts (ADR 0018). Beide antworten mit dem ganzen Konto samt neuer
 * {@code version}; eine veraltete gibt 409 {@code KONFLIKT}. Übernehmen muss die Antwort {@code AuthService}.
 */
@Injectable({ providedIn: 'root' })
export class KontoEinstellungenService {
  private readonly http = inject(HttpClient);

  spracheAendern(anfrage: NutzerSpracheAenderung): Observable<ProfilAntwort> {
    return this.http.put<ProfilAntwort>('/api/nutzer/ich/sprache', anfrage);
  }

  formatAendern(anfrage: NutzerFormatAenderung): Observable<ProfilAntwort> {
    return this.http.put<ProfilAntwort>('/api/nutzer/ich/format', anfrage);
  }
}
