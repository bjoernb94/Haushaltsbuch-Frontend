import {
  defer,
  distinctUntilChanged,
  EMPTY,
  fromEvent,
  map,
  merge,
  Observable,
  repeat,
  scan,
  startWith,
  switchMap,
  takeWhile,
  timer,
} from 'rxjs';
import { KontoimportAntwort } from '../../../../core/api/api';

/** Abstand der Abfragen, wie der Job im Backend liest (ADR 0048). */
export const TAKT_MS = 2_000;
/** So lange fragt die Seite höchstens ab; danach „Das Lesen dauert länger als erwartet.“ */
export const FRIST_MS = 10 * 60_000;

/**
 * Stand der Abfrage: der zuletzt abgerufene Import ({@code null} vor dem ersten) und ob die Frist um ist; dann
 * bleibt der letzte Fortschritt stehen.
 */
export interface Abfrage {
  import: KontoimportAntwort | null;
  dauert: boolean;
}

/** Sichtbarkeit der Seite, sofort und bei jeder Änderung. */
export function sichtbarkeit(dokument: Document): Observable<boolean> {
  return fromEvent(dokument, 'visibilitychange').pipe(
    startWith(null),
    map(() => dokument.visibilityState === 'visible'),
    distinctUntilChanged(),
  );
}

/**
 * Ruft den Import ab und danach alle {@link TAKT_MS} wieder, solange er {@code LESEN} ist (Ausnahme von ADR 0029,
 * siehe ADR 0048 im Backend). Abgefragt wird nur bei sichtbarer Seite; wird sie wieder sichtbar, sofort. Endet mit
 * dem ersten Import in einem anderen Zustand oder nach {@link FRIST_MS} mit {@code dauert}; ein Fehler beendet sie
 * ebenfalls, ebenso das Abbestellen (Seite verlassen).
 */
export function abfragen(
  laden: () => Observable<KontoimportAntwort>,
  sichtbar: Observable<boolean>,
): Observable<Abfrage> {
  const abrufe = sichtbar.pipe(
    switchMap((ja) => (ja ? defer(laden).pipe(repeat({ delay: TAKT_MS })) : EMPTY)),
  );
  const frist = timer(FRIST_MS).pipe(map(() => null));
  return merge(abrufe, frist).pipe(
    scan<KontoimportAntwort | null, Abfrage>(
      (vorher, i) => (i ? { import: i, dauert: false } : { ...vorher, dauert: true }),
      { import: null, dauert: false },
    ),
    takeWhile((a) => !a.dauert && a.import?.zustand === 'LESEN', true),
  );
}
