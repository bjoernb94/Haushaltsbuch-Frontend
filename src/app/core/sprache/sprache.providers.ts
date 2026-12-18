import {
  EnvironmentProviders,
  inject,
  isDevMode,
  makeEnvironmentProviders,
  provideAppInitializer,
} from '@angular/core';
import { TitleStrategy } from '@angular/router';
import { provideTransloco, provideTranslocoTranspiler } from '@jsverse/transloco';
import { IcuTranspiler } from './icu.transpiler';
import { SeitentitelStrategy } from './seitentitel.strategy';
import { QUELLSPRACHE, SPRACHEN } from './sprachen';
import { SpracheZustand } from './sprache-zustand';

/**
 * Übersetzung zur Laufzeit (Transloco, Nachrichten im ICU-Format über `IcuTranspiler`). Ohne Loader von Transloco: Die
 * Texte lädt `SpracheZustand` selbst (`texte-laden.ts`), damit ein gescheitertes Laden später erneut gehen kann. Beim
 * Start gilt die gemerkte Sprache, bevor die erste Seite zeichnet (kein Wechsel sichtbar).
 */
export function provideSprache(): EnvironmentProviders {
  return makeEnvironmentProviders([
    provideTransloco({
      config: {
        availableLangs: [...SPRACHEN],
        defaultLang: QUELLSPRACHE,
        prodMode: !isDevMode(),
        missingHandler: { logMissingKey: true },
      },
    }),
    // Nach provideTransloco: ersetzt dessen Standard-Transpiler ({{ name }}) durch ICU.
    provideTranslocoTranspiler(IcuTranspiler),
    provideAppInitializer(() => inject(SpracheZustand).starten()),
    { provide: TitleStrategy, useExisting: SeitentitelStrategy },
  ]);
}
