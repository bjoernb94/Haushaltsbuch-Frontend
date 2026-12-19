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
      { schluessel: 'gemeinsam.meldung.vertrag.loeschenFehler' },
      new HttpErrorResponse({ status: 0 }),
    );
    expect(b.melden).toHaveBeenCalledWith({
      art: 'fehler',
      titel: { schluessel: 'gemeinsam.meldung.vertrag.loeschenFehler' },
      text: { schluessel: 'gemeinsam.fehler.erneut.nichtErreichbar' },
    });
  });

  it('meldet nichts bei NICHT_ANGEMELDET', () => {
    const b = benachrichtigungen();
    fehlerMelden(
      b,
      { schluessel: 'gemeinsam.meldung.vertrag.loeschenFehler' },
      new HttpErrorResponse({ status: 401, error: { code: 'NICHT_ANGEMELDET' } }),
    );
    expect(b.melden).not.toHaveBeenCalled();
  });
});
