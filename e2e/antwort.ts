import type { Route } from '@playwright/test';
import type { Fehlercode, Feldfehler, Problem } from '../src/app/core/api/api';

/**
 * Fehlerantwort im Format des Backends (`docs/api.md`, ADR 0007): `code` nur aus den Codes der OpenAPI,
 * `detail` englisch und nur für Entwickler.
 */
export type ProblemAntwort = Problem & { code: Fehlercode; detail?: string };

/**
 * Antwortet mit JSON. Der Typ muss genannt werden (`antwort<HaushaltAntwort>(route, …)`, ohne ihn ist `json`
 * `never`): So prüft `npm run e2e:typen` jede simulierte Antwort gegen die OpenAPI und ein geändertes Format
 * fällt dort auf, statt dass die Tests mit dem alten grün bleiben.
 */
export function antwort<T = never>(
  route: Route,
  json: NoInfer<T>,
  optionen: { status?: number; headers?: Record<string, string> } = {},
) {
  return route.fulfill({ ...optionen, json });
}

/** Trace-ID jeder simulierten Fehlerantwort; das Backend schickt sie mit jedem Fehler (`traceId`, ADR 0054). */
export const TRACE_ID = '4bf92f3577b34da6a3ce929d0e0e4736';

/** Optionen für `route.fulfill()` mit einer Fehlerantwort; für Tests, die selbst `fulfill` aufrufen. */
export function problemAntwort(
  status: number,
  code: Fehlercode,
  { detail, felder }: { detail?: string; felder?: Feldfehler[] } = {},
) {
  const json: ProblemAntwort = {
    type: 'about:blank',
    status,
    code,
    detail,
    felder,
    traceId: TRACE_ID,
  };
  return { status, contentType: 'application/problem+json', json };
}

/** Antwortet mit einer Fehlerantwort (siehe {@link problemAntwort}). */
export function problem(
  route: Route,
  status: number,
  code: Fehlercode,
  detail?: string,
  felder?: Feldfehler[],
) {
  return route.fulfill(problemAntwort(status, code, { detail, felder }));
}
