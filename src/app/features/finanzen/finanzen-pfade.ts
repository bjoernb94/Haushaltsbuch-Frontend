// Pfade im Bereich Finanzübersicht, wie im Glossar des Backends.

/** Ziel von „Konto anlegen“ und „Erstes Konto anlegen“. */
export const KONTO_NEU = '/finanzen/konten/neu';

/** Seite eines Kontos, Ziel eines Klicks auf seine Zeile. */
export function kontoPfad(id: string): string[] {
  return ['/finanzen', 'konten', id];
}

/** „Konto bearbeiten“ (KB-2). */
export function kontoBearbeitenPfad(id: string): string[] {
  return [...kontoPfad(id), 'bearbeiten'];
}
