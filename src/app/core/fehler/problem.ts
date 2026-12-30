import { HttpErrorResponse } from '@angular/common/http';
import { Feldfehler, Problem } from '../api/api';

function problem(error: unknown): Partial<Problem> | null {
  return error instanceof HttpErrorResponse && typeof error.error === 'object' ? error.error : null;
}

/** Stabiler Code der Fehlerantwort, sonst {@code null} (z. B. HTML-Fehlerseite eines Proxys). */
export function problemCode(error: unknown): string | null {
  const code = problem(error)?.code;
  return typeof code === 'string' ? code : null;
}

/** Feldfehler der Fehlerantwort, sonst leer. */
export function problemFelder(error: unknown): Feldfehler[] {
  const felder = problem(error)?.felder;
  return Array.isArray(felder) ? felder : [];
}

/**
 * Trace-ID der Fehlerantwort (W3C Trace Context, 32 Hex-Zeichen), dieselbe wie in jeder Logzeile der Anfrage; sonst
 * {@code null}, auch wenn sie nicht so aussieht (das Tracing im Backend ist aus, oder ein Proxy hat geantwortet).
 */
export function problemTraceId(error: unknown): string | null {
  const traceId = problem(error)?.traceId;
  return typeof traceId === 'string' && /^[0-9a-f]{32}$/.test(traceId) ? traceId : null;
}
