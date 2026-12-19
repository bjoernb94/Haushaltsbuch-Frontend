import { inject, Pipe, PipeTransform } from '@angular/core';
import { FormatZustand } from '../../core/sprache/format-zustand';

/**
 * ISO-Datum in Ziffern nach dem Format: „30.11.2026“, „30/11/2026“, „11/30/2026“. Ohne Monatsnamen, denn Namen folgen
 * der Sprache. Gelesen und formatiert in UTC, damit keine Zeitzone es um einen Tag verschiebt.
 */
export function datumText(iso: string | null, format: string): string {
  return iso
    ? new Intl.DateTimeFormat(format, {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        timeZone: 'UTC',
      }).format(new Date(`${iso}T00:00:00Z`))
    : '';
}

/** Tag und Monat ohne Jahr: „28.10.“, „28/10“, „10/28“; sonst wie {@link datumText}. */
export function tagMonatText(iso: string, format: string): string {
  return new Intl.DateTimeFormat(format, {
    day: '2-digit',
    month: '2-digit',
    timeZone: 'UTC',
  }).format(new Date(`${iso}T00:00:00Z`));
}

/** Nicht rein: Die Pipe liest das Signal des Formats, so zeichnet ein Wechsel auch `OnPush`-Komponenten neu. */
@Pipe({ name: 'datum', pure: false })
export class DatumPipe implements PipeTransform {
  private readonly format = inject(FormatZustand).aktuell;

  transform(iso: string | null): string {
    return datumText(iso, this.format());
  }
}
