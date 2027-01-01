import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map, of, switchMap } from 'rxjs';
import { Komponente } from '../api/api';
import { HaushaltZustand } from '../haushalt/haushalt-zustand';
import { istVerfuegbar } from '../komponenten/komponente';
import { AuthService } from './auth.service';

/** Ziel nach der Anmeldung, wenn keine (gültige) returnUrl angegeben ist. */
export const STARTSEITE = '/start';

/** Schritt 2 der Registrierung; jeder ohne Haushalt landet hier (ADR 0032 und 0034 im Backend). */
export const HAUSHALT_EINRICHTEN = '/haushalt-einrichten';

/** Bereiche der App nur mit Session, sonst zum Login (mit Rücksprung). */
export const angemeldetGuard: CanActivateFn = (_route, state) => {
  const router = inject(Router);
  return inject(AuthService)
    .sitzungPruefen()
    .pipe(
      map(
        (angemeldet) =>
          angemeldet || router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } }),
      ),
    );
};

/**
 * Login und Registrierung nur ohne Session; Angemeldete gehen direkt zur Startseite, ohne Haushalt zu Schritt 2
 * der Registrierung.
 */
export const abgemeldetGuard: CanActivateFn = () => {
  const router = inject(Router);
  const haushalt = inject(HaushaltZustand);
  return inject(AuthService)
    .sitzungPruefen()
    .pipe(
      map((angemeldet) =>
        angemeldet
          ? router.parseUrl(haushalt.ohneHaushalt() ? HAUSHALT_EINRICHTEN : STARTSEITE)
          : true,
      ),
    );
};

/**
 * Die Shell nur mit Haushalt, sonst zu Schritt 2 der Registrierung. Ohne Session entscheidet
 * {@link angemeldetGuard}.
 */
export const haushaltGuard: CanActivateFn = () => {
  const router = inject(Router);
  const haushalt = inject(HaushaltZustand);
  return inject(AuthService)
    .sitzungPruefen()
    .pipe(map(() => !haushalt.ohneHaushalt() || router.parseUrl(HAUSHALT_EINRICHTEN)));
};

/**
 * Schritt 2 der Registrierung nur angemeldet und ohne Haushalt; mit Haushalt zur Startseite. Konnten die Komponenten
 * nicht geladen werden, ist unklar, ob es den Haushalt gibt: ein neuer Versuch, scheitert der, zeigt die Startseite
 * den Fehler mit „Erneut versuchen“.
 */
export const ohneHaushaltGuard: CanActivateFn = (_route, state) => {
  const router = inject(Router);
  const haushalt = inject(HaushaltZustand);
  return inject(AuthService)
    .sitzungPruefen()
    .pipe(
      switchMap((angemeldet) =>
        angemeldet && haushalt.komponentenFehler()
          ? haushalt.laden().pipe(map(() => angemeldet))
          : of(angemeldet),
      ),
      map((angemeldet) => {
        if (!angemeldet) {
          return router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
        }
        return haushalt.ohneHaushalt() || router.parseUrl(STARTSEITE);
      }),
    );
};

/**
 * Bereich einer Komponente nur, wenn sie gebucht und schon verfügbar ist, sonst zur Startseite; bei mehreren reicht
 * eine davon (Kategorien: Verträge oder Finanzübersicht). Reine Anzeige, der Schutz liegt im Backend. Konnten die
 * Komponenten nicht geladen werden, gibt es hier einen neuen Versuch.
 */
export function bereichGuard(...komponenten: readonly Komponente[]): CanActivateFn {
  return () => {
    const haushalt = inject(HaushaltZustand);
    const router = inject(Router);
    return (haushalt.komponentenFehler() ? haushalt.laden() : of(undefined)).pipe(
      map(
        () =>
          komponenten.some((k) => haushalt.komponenten().includes(k) && istVerfuegbar(k)) ||
          router.parseUrl(STARTSEITE),
      ),
    );
  };
}

/** Nur Pfade innerhalb der App, damit returnUrl nicht auf fremde Seiten führt. */
export function sichereRuecksprungUrl(url: string | null | undefined): string {
  return url?.startsWith('/') && !url.startsWith('//') && !url.startsWith('/login')
    ? url
    : STARTSEITE;
}
