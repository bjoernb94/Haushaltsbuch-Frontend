import { Injectable } from '@angular/core';
import { TranslocoTranspiler, TranspileParams } from '@jsverse/transloco';
import { IntlMessageFormat } from 'intl-messageformat';
import { QUELLSPRACHE } from './sprachen';

/**
 * Nachrichten im ICU-Format über `intl-messageformat` (FormatJS): `{name}`, `{anzahl, plural, one {…} other {…}}`,
 * `{art, select, …}`. Kleiner als `@messageformat/core` (ohne CommonJS), Pluralregeln aus `Intl.PluralRules`, also
 * für jede Sprache. Jede Nachricht wird je Sprache einmal übersetzt und dann aus dem Cache formatiert.
 */
@Injectable()
export class IcuTranspiler implements TranslocoTranspiler {
  private sprache: string = QUELLSPRACHE;
  private readonly cache = new Map<string, IntlMessageFormat>();

  transpile({ value, params }: TranspileParams): unknown {
    if (typeof value !== 'string') {
      return value;
    }
    const id = `${this.sprache}\u0000${value}`;
    let nachricht = this.cache.get(id);
    if (!nachricht) {
      nachricht = new IntlMessageFormat(value, this.sprache);
      this.cache.set(id, nachricht);
    }
    return nachricht.format(params);
  }

  onLangChanged(sprache: string): void {
    this.sprache = sprache;
  }
}
