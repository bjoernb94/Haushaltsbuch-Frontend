import { computed, inject, linkedSignal, Resource, Signal } from '@angular/core';
import { fehlerGrund, fehlerId } from '../../core/fehler/fehler-text';
import { SpracheZustand } from '../../core/sprache/sprache-zustand';

// Seiten laden ihre Daten mit rxResource über die Services (docs/architektur.md „Daten laden“); diese
// zwei Signale machen daraus Lade-, Fehler- und Datenzustand des Templates.

/**
 * Der zuletzt geladene Stand der Resource, vor dem ersten {@code null}. Bleibt beim Neuladen stehen, auch wenn sich
 * dafür {@code params} ändern (die Resource selbst fällt dann auf {@code undefined} zurück), und nach einem
 * Fehler (das Template prüft {@link ladefehler} zuerst). Wirft anders als {@code value()} nie. Stehen bleibt ein
 * Stand, der gelesen wurde, wie es das Template bei jedem Zeichnen tut: Das Signal rechnet erst beim Lesen.
 */
export function geladen<T>(resource: Resource<T | undefined>): Signal<T | null> {
  return linkedSignal<T | undefined, T | null>({
    source: () => (resource.hasValue() ? resource.value() : undefined),
    computation: (wert, vorher) => wert ?? vorher?.value ?? null,
  }).asReadonly();
}

/** Ein Ladefehler, wie ihn die Hinweis-Box zeigt: der Grund als Satz, bei einem unerwarteten Fehler die Fehler-ID. */
export interface Ladefehler {
  grund: string;
  fehlerId: string | null;
}

/**
 * Grund des Ladefehlers ({@code fehlerGrund()}) in der aktuellen Sprache mit der Fehler-ID ({@code fehlerId()}), sonst
 * {@code null} (Injection-Kontext).
 * Während eines neuen Versuchs {@code null}, obwohl {@code error()} der Resource bis zur Antwort stehen bleibt: Die
 * Seite zeigt dann „Wird geladen …“.
 */
export function ladefehler(resource: Resource<unknown>): Signal<Ladefehler | null> {
  const sprache = inject(SpracheZustand);
  return computed(() => {
    const error = resource.isLoading() ? undefined : resource.error();
    return error ? { grund: sprache.text(fehlerGrund(error)), fehlerId: fehlerId(error) } : null;
  });
}
