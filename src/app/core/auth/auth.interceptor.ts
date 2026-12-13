import { HttpErrorResponse, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, tap, throwError } from 'rxjs';
import { problemCode } from '../fehler/problem';
import { HAUSHALT_URL } from '../haushalt/haushalt.service';
import { Sitzung } from '../sitzung/sitzung';
import { UngespeicherteEingaben } from '../ungespeichert/ungespeicherte-eingaben';
import { OHNE_ANMELDE_UMLEITUNG } from './auth-context';
import { STARTSEITE } from './auth.guards';
import { AuthService } from './auth.service';

/**
 * Jede Antwort unter /api/** nennt die Restzeit der Sitzung in Headern; sie gehen an {@link Sitzung}, auch bei
 * Fehlern.
 *
 * Auf nicht angemeldete Aufrufe antwortet das Backend mit 401, z. B. wenn die Session abgelaufen ist. Dann läuft
 * derselbe Ablauf wie bei 0 ({@code Sitzung.verloren()}): mit ungespeicherten Eingaben neu anmelden im Dialog, sonst
 * zum Login mit Hinweis und danach zurück zur aktuellen Seite.
 *
 * 403 KEIN_ZUGRIFF heißt, die Komponente ist inzwischen abbestellt: Komponenten neu laden und zur
 * Startseite. Das gilt nicht für deren eigenen Abruf ({@code GET /api/haushalt}, liefert es nie, aber sonst entstünde
 * eine Schleife); die Umleitung muss passieren,
 * ungespeicherte Eingaben halten sie nicht mit einer Rückfrage auf.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const ungespeichert = inject(UngespeicherteEingaben);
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
        auth.komponentenLaden().subscribe(() => {
          ungespeichert.vergessen();
          void router.navigateByUrl(STARTSEITE);
        });
      }
      return throwError(() => error);
    }),
  );
};
