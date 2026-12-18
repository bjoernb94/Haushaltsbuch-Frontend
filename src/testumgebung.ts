import { EnvironmentProviders, Provider } from '@angular/core';
import { provideSprache } from './app/core/sprache/sprache.providers';

/**
 * Provider für jeden Unit-Test (`providersFile` in `angular.json`): was jede Komponente braucht, unabhängig davon, was
 * sie tut. Hier nur die Übersetzung, damit Templates mit `TextPipe` ohne eigenen Provider laufen (Quellsprache Deutsch).
 */
const provider: (Provider | EnvironmentProviders)[] = [provideSprache()];

export default provider;
