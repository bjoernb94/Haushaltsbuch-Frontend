import { HttpErrorResponse } from '@angular/common/http';
import { Benachrichtigungen } from '../benachrichtigungen/benachrichtigungen';
import { fehlerMelden } from './allgemeiner-fehler';

describe('fehlerMelden', () => {
  const benachrichtigungen = () =>
    ({ melden: vi.fn() }) as unknown as Benachrichtigungen & { melden: ReturnType<typeof vi.fn> };

  it('meldet einen Fehler-Toast mit dem Titel der Seite und dem allgemeinen Text', () => {
    const b = benachrichtigungen();
    fehlerMelden(
      b,
      'Der Vertrag konnte nicht gelöscht werden.',
      new HttpErrorResponse({ status: 0 }),
    );
    expect(b.melden).toHaveBeenCalledWith({
      art: 'fehler',
      titel: 'Der Vertrag konnte nicht gelöscht werden.',
      text: 'Der Server ist gerade nicht erreichbar. Bitte versuche es später erneut.',
    });
  });

  it('meldet nichts bei NICHT_ANGEMELDET', () => {
    const b = benachrichtigungen();
    fehlerMelden(
      b,
      'Titel',
      new HttpErrorResponse({ status: 401, error: { code: 'NICHT_ANGEMELDET' } }),
    );
    expect(b.melden).not.toHaveBeenCalled();
  });
});
