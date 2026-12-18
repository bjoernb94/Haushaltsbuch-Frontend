import { EnvironmentProviders, Provider } from '@angular/core';
import { provideSprache } from './app/core/sprache/sprache.providers';

// jsdom meldet en-US, und die App startet mit der Sprache des Browsers (#323): wie in den E2E-Tests (locale de-DE)
// ein deutscher Browser. Als Getter, damit einzelne Tests ihn mit vi.spyOn(navigator, 'languages', 'get') ändern.
Object.defineProperty(navigator, 'languages', { configurable: true, get: () => ['de-DE', 'de'] });

/**
 * Provider für jeden Unit-Test (`providersFile` in `angular.json`): was jede Komponente braucht, unabhängig davon, was
 * sie tut. Hier nur die Übersetzung, damit Templates mit `TextPipe` ohne eigenen Provider laufen (Quellsprache Deutsch).
 */
const provider: (Provider | EnvironmentProviders)[] = [provideSprache()];

export default provider;
