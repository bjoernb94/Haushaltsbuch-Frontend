import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { timeout } from 'rxjs';
import { Sprache, SPRACHEN } from '../sprache/sprachen';

/** Angaben, die die Datenschutzerklärung in der jeweiligen Sprache zeigt. */
export interface Instanztexte {
  rechtsgrundlage: string;
  speicherort: string;
}

/** Angaben des Betreibers dieser Instanz für Impressum und Datenschutzerklärung. */
export interface Instanzangaben {
  betreiber: { name: string; anschrift: string[]; email: string };
  logAufbewahrungTage: number;
  /** ISO-Datum. */
  stand: string;
  /** Je Sprache der Oberfläche, alle Pflicht. */
  texte: Record<Sprache, Instanztexte>;
}

/** Eigene Links zum Quellcode, z. B. für einen Fork, nur http(s); ohne Angabe gilt der Standard. */
export interface Quellcode {
  frontend?: string;
  backend?: string;
}

/** Den Quellcode liest auch eine Datei ohne vollständige Betreiberangaben. */
export type Instanzstand =
  | { zustand: 'laedt' }
  /** Keine oder unvollständige Datei: Der Betreiber hat nichts hinterlegt. */
  | { zustand: 'fehlt'; quellcode: Quellcode }
  | { zustand: 'fehler' }
  | { zustand: 'da'; angaben: Instanzangaben; quellcode: Quellcode };

/** Hängt der Betreiber ins Image ein (siehe docs/betrieb.md); nginx liefert ohne Datei 404. */
export const INSTANZ_URL = '/instanz.json';

const ANTWORT_TIMEOUT_MS = 5_000;

/** Lädt die Angaben des Betreibers einmal; nach einem Fehler beim nächsten Aufruf erneut. */
@Injectable({ providedIn: 'root' })
export class InstanzService {
  private readonly http = inject(HttpClient);

  private readonly _stand = signal<Instanzstand>({ zustand: 'laedt' });
  private geladen = false;
  private laedt = false;

  readonly stand = this._stand.asReadonly();

  laden(): void {
    if (this.geladen || this.laedt) {
      return;
    }
    this.laedt = true;
    this._stand.set({ zustand: 'laedt' });
    this.http
      .get<unknown>(INSTANZ_URL)
      .pipe(timeout(ANTWORT_TIMEOUT_MS))
      .subscribe({
        next: (antwort) => this.fertig(pruefen(antwort)),
        // 404 und ein Text statt JSON (z. B. index.html bei npm start) heißen: nichts hinterlegt.
        error: (error: unknown) =>
          this.fertig(
            error instanceof HttpErrorResponse && (error.status === 404 || error.status === 200)
              ? { zustand: 'fehlt', quellcode: {} }
              : { zustand: 'fehler' },
          ),
      });
  }

  private fertig(stand: Instanzstand): void {
    this.laedt = false;
    this.geladen = stand.zustand !== 'fehler';
    this._stand.set(stand);
  }
}

const text = (wert: unknown): wert is string => typeof wert === 'string' && wert.trim() !== '';

const link = (wert: unknown) => (text(wert) && /^https?:\/\//.test(wert) ? wert : undefined);

/** Texte aller Sprachen, sonst {@code null}: Jede Sprache in {@link SPRACHEN} braucht jeden Wert. */
function texteLesen(wert: unknown): Record<Sprache, Instanztexte> | null {
  const alle = (wert ?? {}) as Record<string, Record<string, unknown> | null | undefined>;
  const gelesen: Partial<Record<Sprache, Instanztexte>> = {};
  for (const sprache of SPRACHEN) {
    const rechtsgrundlage = alle[sprache]?.['rechtsgrundlage'];
    const speicherort = alle[sprache]?.['speicherort'];
    if (!text(rechtsgrundlage) || !text(speicherort)) {
      return null;
    }
    gelesen[sprache] = { rechtsgrundlage, speicherort };
  }
  return gelesen as Record<Sprache, Instanztexte>;
}

function pruefen(antwort: unknown): Instanzstand {
  const a = (antwort ?? {}) as Record<string, unknown>;
  const b = (a['betreiber'] ?? {}) as Record<string, unknown>;
  const texte = texteLesen(a['texte']);
  const anschrift = b['anschrift'];
  const tage = a['logAufbewahrungTage'];
  const q = (a['quellcode'] ?? {}) as Record<string, unknown>;
  const quellcode: Quellcode = { frontend: link(q['frontend']), backend: link(q['backend']) };
  const vollstaendig =
    text(b['name']) &&
    Array.isArray(anschrift) &&
    anschrift.length > 0 &&
    anschrift.every(text) &&
    text(b['email']) &&
    typeof tage === 'number' &&
    Number.isInteger(tage) &&
    tage > 0 &&
    typeof a['stand'] === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(a['stand']);
  if (!vollstaendig || !texte) {
    return { zustand: 'fehlt', quellcode };
  }
  return {
    zustand: 'da',
    angaben: {
      betreiber: {
        name: b['name'] as string,
        anschrift: anschrift as string[],
        email: b['email'] as string,
      },
      logAufbewahrungTage: tage,
      stand: a['stand'] as string,
      texte,
    },
    quellcode,
  };
}
