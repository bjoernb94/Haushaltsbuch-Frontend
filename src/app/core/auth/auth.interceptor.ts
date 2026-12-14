import { HttpErrorResponse, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, tap, throwError } from 'rxjs';
import { problemCode } from '../fehler/problem';
import { HaushaltZustand } from '../haushalt/haushalt-zustand';
import { HAUSHALT_URL } from '../haushalt/haushalt.service';
import { Sitzung } from '../sitzung/sitzung';
import { UngespeicherteEingaben } from '../ungespeichert/ungespeicherte-eingaben';
import { OHNE_ANMELDE_UMLEITUNG } from './auth-context';
import { STARTSEITE } from './auth.guards';

/**
 * Nach 403 {@code KEIN_ZUGRIFF}: Komponenten neu laden und zur Startseite. Scheitern mehrere Anfragen gleichzeitig,
 * teilen sie sich ein Neuladen und eine Navigation; ein 403 danach startet ein neues.
 */
@Injectable({ providedIn: 'root' })
export class ZugriffEntzogen {
  private readonly haushalt = inject(HaushaltZustand);
  private readonly router = inject(Router);
  private readonly ungespeichert = inject(UngespeicherteEingaben);
  private laeuft = false;

  melden(): void {
    if (this.laeuft) {
      return;
    }
    this.laeuft = true;
    this.haushalt.laden().subscribe(() => {
      this.laeuft = false;
      this.ungespeichert.vergessen();
      void this.router.navigateByUrl(STARTSEITE);
    });
  }
}

/**
 * Jede Antwort unter /api/** nennt die Restzeit der Sitzung in Headern; sie gehen an {@link Sitzung}, auch bei
 * Fehlern.
 *
 * Auf nicht angemeldete Aufrufe antwortet das Backend mit 401, z. B. wenn die Session abgelaufen ist. Dann läuft
 * derselbe Ablauf wie bei 0 ({@code Sitzung.verloren()}): mit ungespeicherten Eingaben neu anmelden im Dialog, sonst
 * zum Login mit Hinweis und danach zurück zur aktuellen Seite.
 *
 * 403 KEIN_ZUGRIFF heißt, die Komponente ist inzwischen abbestellt: Komponenten neu laden und zur Startseite
 * ({@link ZugriffEntzogen}, einmal auch bei mehreren gleichzeitig). Das gilt nicht für deren eigenen Abruf
 * ({@code GET /api/haushalt}, liefert es nie, aber sonst entstünde eine Schleife); die Umleitung muss passieren,
 * ungespeicherte Eingaben halten sie nicht mit einer Rückfrage auf.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const zugriffEntzogen = inject(ZugriffEntzogen);
  const sitzung = inject(Sitzung);
  const api = req.url.startsWith('/api/');
  return next(req).pipe(
    tap((event) => {
      if (api && event instanceof HttpResponse) {
        sitzung.kopf(event.headers);
      }
    }),
    catchError((error: unknown) => {
      if (api && error instanceof HttpErrorResponse) {
        sitzung.kopf(error.headers);
        if (error.status === 401 && !req.context.get(OHNE_ANMELDE_UMLEITUNG)) {
          sitzung.verloren();
        }
      }
      if (problemCode(error) === 'KEIN_ZUGRIFF' && req.url !== HAUSHALT_URL) {
        zugriffEntzogen.melden();
      }
      return throwError(() => error);
    }),
  );
};
