import { firstValueFrom } from 'rxjs';
import { Importzustand, KontoimportDateiAntwort } from '../../../../core/api/api';
import { problemCode } from '../../../../core/fehler/problem';
import { Grund } from './import-dateien';
import { KontoimportService } from '../kontoimport.service';

/** Was „Weiter zur Vorschau“ tun soll und wohin es meldet. */
export interface Ablauf {
  service: KontoimportService;
  bankkontoId: string;
  /** Der Import, falls es ihn schon gibt (offen am Konto oder bei einem früheren Versuch angelegt). */
  importId: string | null;
  /** Zustand des geladenen Imports; {@code null}, wenn er neu ist. */
  zustand: Importzustand | null;
  /** Dateien im Import, die entfernt werden sollen. */
  entfernen: readonly string[];
  /** Dateien, die hochgeladen werden sollen, der Reihe nach. */
  hochladen: readonly { schluessel: string; datei: File }[];
  /** Wie viele Dateien danach ohnehin im Import liegen (schon hochgeladen, nicht entfernt). */
  vorhanden: number;
  /** {@code false}, sobald die Seite fort ist: dann nichts mehr senden. */
  laeuft(): boolean;
  angelegt(id: string): void;
  entfernt(dateiId: string): void;
  hochgeladen(schluessel: string, antwort: KontoimportDateiAntwort): void;
  uebersprungen(schluessel: string, grund: Grund): void;
}

/** Ergebnis: weiter zum Import oder (alle Dateien übersprungen) zurück zum Feld. */
export type Ausgang = { art: 'weiter'; importId: string } | { art: 'keineDatei' };

/** Grund, wenn das Backend eine Datei ablehnt; der Rest des Imports geht weiter. Andere Fehler brechen ab. */
const ABGELEHNT: Readonly<Record<string, Grund>> = {
  DATEI_ZU_GROSS: 'zuGross',
  DATEI_LEER: 'leer',
};

/**
 * „Weiter zur Vorschau“: legt den Import an (falls nötig), entfernt Dateien, lädt die neuen einzeln hoch (sonst
 * passten 50 Dateien nicht in die 11 MB einer Anfrage hinter nginx) und lässt ihn lesen. Ein Fehler bricht ab
 * (Promise abgelehnt); was bis dahin geschah, ist gemeldet, ein neuer Versuch macht nur den Rest. Lesen nur, wenn
 * sich etwas geändert hat oder der Import nicht schon gelesen ist ({@code PRUEFEN}, {@code LESEN}).
 */
export async function ablaufen(a: Ablauf): Promise<Ausgang> {
  let importId = a.importId;
  let geaendert = false;
  if (!importId) {
    importId = (await firstValueFrom(a.service.anlegen(a.bankkontoId))).id;
    a.angelegt(importId);
  }
  for (const dateiId of a.entfernen) {
    if (!a.laeuft()) {
      return { art: 'weiter', importId };
    }
    await firstValueFrom(a.service.entfernen(importId, dateiId));
    a.entfernt(dateiId);
    geaendert = true;
  }
  let vorhanden = a.vorhanden;
  for (const datei of a.hochladen) {
    if (!a.laeuft()) {
      return { art: 'weiter', importId };
    }
    try {
      a.hochgeladen(
        datei.schluessel,
        await firstValueFrom(a.service.hochladen(importId, datei.datei)),
      );
      vorhanden++;
      geaendert = true;
    } catch (error: unknown) {
      const grund = ABGELEHNT[problemCode(error) ?? ''];
      if (!grund) {
        throw error;
      }
      a.uebersprungen(datei.schluessel, grund);
    }
  }
  if (!vorhanden) {
    return { art: 'keineDatei' };
  }
  const gelesen = a.zustand === 'PRUEFEN' || a.zustand === 'LESEN';
  if (a.laeuft() && (geaendert || !gelesen)) {
    await firstValueFrom(a.service.lesen(importId));
  }
  return { art: 'weiter', importId };
}
