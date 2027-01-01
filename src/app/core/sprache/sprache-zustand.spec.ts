import { TestBed } from '@angular/core/testing';
import { SPRACHE_SPEICHER, SpracheZustand } from './sprache-zustand';
import { Sprache } from './sprachen';
import { QUELLTEXTE, Texte, TEXTE_LADEN, texteLaden } from './texte-laden';

describe('SpracheZustand', () => {
  afterEach(() => {
    localStorage.clear();
    document.documentElement.lang = 'de';
    vi.restoreAllMocks();
  });

  function zustand(laden?: (sprache: Sprache) => Promise<Texte>): SpracheZustand {
    TestBed.configureTestingModule({
      providers: laden ? [{ provide: TEXTE_LADEN, useValue: laden }] : [],
    });
    return TestBed.inject(SpracheZustand);
  }

  it('beginnt sofort mit der Quellsprache, ohne zu laden', () => {
    const sprache = zustand();
    expect(sprache.aktuell()).toBe('de');
    expect(sprache.text('aktion.abmelden')).toBe('Abmelden');
  });

  it('wechselt ohne Neuladen, setzt <html lang> und merkt sich die Wahl', async () => {
    const sprache = zustand();
    await sprache.wechseln('en');
    expect(sprache.aktuell()).toBe('en');
    expect(sprache.text('aktion.abmelden')).toBe('Sign out');
    expect(document.documentElement.lang).toBe('en');
    expect(localStorage.getItem(SPRACHE_SPEICHER)).toBe('en');

    await sprache.wechseln('de');
    expect(sprache.text('aktion.abmelden')).toBe('Abmelden');
    expect(document.documentElement.lang).toBe('de');
  });

  it('lädt vor, ohne umzuschalten; der Wechsel danach lädt nicht noch einmal', async () => {
    const laden = vi.fn(texteLaden);
    const sprache = zustand(laden);
    await sprache.vorladen('en');
    expect(sprache.aktuell()).toBe('de');
    expect(localStorage.getItem(SPRACHE_SPEICHER)).toBeNull();

    laden.mockRejectedValue(new Error('offline'));
    await sprache.wechseln('en');
    expect(sprache.aktuell()).toBe('en');
    expect(laden).toHaveBeenCalledTimes(1);
  });

  it('vorladen schlägt fehl, wenn die Texte nicht laden, und versucht es beim nächsten Mal erneut', async () => {
    const laden = vi.fn<(s: Sprache) => Promise<Texte>>().mockRejectedValue(new Error('offline'));
    const sprache = zustand(laden);
    await expect(sprache.vorladen('en')).rejects.toThrow('offline');
    laden.mockImplementation(texteLaden);
    await sprache.vorladen('en');
    expect(laden).toHaveBeenCalledTimes(2);
  });

  it('liest aus allen Sprachen, die laden, ohne umzuschalten', async () => {
    let offline = true;
    const sprache = zustand((s) =>
      offline ? Promise.reject(new Error('offline')) : texteLaden(s),
    );
    // Was nicht lädt, fehlt; das nächste Mal versucht es erneut.
    expect(await sprache.ausAllenSprachen((t) => t.gemeinsam.kategorie.WOHNEN)).toEqual(['Wohnen']);

    offline = false;
    expect(await sprache.ausAllenSprachen((t) => t.gemeinsam.kategorie.WOHNEN)).toEqual([
      'Wohnen',
      'Housing',
    ]);
    expect(sprache.aktuell()).toBe('de');
  });

  it('startet mit der gemerkten Sprache', async () => {
    localStorage.setItem(SPRACHE_SPEICHER, 'en');
    const sprache = zustand();
    await sprache.starten();
    expect(sprache.aktuell()).toBe('en');
    expect(document.documentElement.lang).toBe('en');
  });

  it('startet ohne gemerkte Sprache mit der des Browsers, ohne sie zu merken', async () => {
    const browser = vi.spyOn(navigator, 'languages', 'get');
    const start = async (sprachen: string[]) => {
      browser.mockReturnValue(sprachen);
      const sprache = TestBed.inject(SpracheZustand);
      await sprache.starten();
      return sprache.aktuell();
    };
    zustand();
    expect(await start(['de-AT', 'en'])).toBe('de');
    expect(await start(['en-US', 'de'])).toBe('en');
    expect(await start(['fr-FR'])).toBe('en');
    expect(await start(['DE'])).toBe('de');
    expect(await start(['dev'])).toBe('en');
    expect(await start([])).toBe('de');
    expect(localStorage.getItem(SPRACHE_SPEICHER)).toBeNull();
  });

  it('nimmt navigator.language, wenn der Browser keine Liste kennt', async () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(undefined as unknown as string[]);
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('en-GB');
    const sprache = zustand();
    await sprache.starten();
    expect(sprache.aktuell()).toBe('en');
  });

  it('die gemerkte Sprache geht der des Browsers vor', async () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-US']);
    localStorage.setItem(SPRACHE_SPEICHER, 'de');
    const sprache = zustand();
    await sprache.starten();
    expect(sprache.aktuell()).toBe('de');
  });

  it('startet mit der Sprache des Browsers bei unbekanntem gemerktem Wert', async () => {
    localStorage.setItem(SPRACHE_SPEICHER, 'fr');
    const sprache = zustand();
    await sprache.starten();
    expect(sprache.aktuell()).toBe('de');
  });

  it('merkt eine Sprache, die schon gilt, sofort und ohne zu laden', () => {
    const laden = vi.fn(() => Promise.resolve(QUELLTEXTE));
    const sprache = zustand(laden);
    void sprache.wechseln('de');
    expect(localStorage.getItem(SPRACHE_SPEICHER)).toBe('de');
    expect(laden).not.toHaveBeenCalled();
  });

  it('startet mit der Quellsprache, wenn die gemerkte nicht lädt', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    localStorage.setItem(SPRACHE_SPEICHER, 'en');
    const sprache = zustand((s) =>
      s === 'de' ? Promise.resolve(QUELLTEXTE) : Promise.reject(new Error('offline')),
    );
    await sprache.starten();
    expect(sprache.aktuell()).toBe('de');
    expect(console.error).toHaveBeenCalled();
  });

  it('bleibt bei der alten Sprache, wenn ein Wechsel nicht lädt', async () => {
    const sprache = zustand(() => Promise.reject(new Error('offline')));
    await expect(sprache.wechseln('en')).rejects.toThrow('offline');
    expect(sprache.aktuell()).toBe('de');
    expect(localStorage.getItem(SPRACHE_SPEICHER)).toBeNull();
  });

  it('ein langsames Laden überholt einen späteren Wechsel nicht', async () => {
    let englischFertig: (texte: Texte) => void = () => undefined;
    const sprache = zustand((s) =>
      s === 'en'
        ? new Promise<Texte>((fertig) => (englischFertig = fertig))
        : Promise.resolve(QUELLTEXTE),
    );
    const englisch = sprache.wechseln('en');
    await sprache.wechseln('de');
    englischFertig(await texteLaden('en'));
    await englisch;
    expect(sprache.aktuell()).toBe('de');
    expect(localStorage.getItem(SPRACHE_SPEICHER)).toBe('de');
  });

  it('folgt einem Wechsel in einem anderen Tab', async () => {
    const sprache = zustand();
    window.dispatchEvent(new StorageEvent('storage', { key: SPRACHE_SPEICHER, newValue: 'en' }));
    await vi.waitFor(() => expect(sprache.aktuell()).toBe('en'));
  });

  it('übergeht fremde Schlüssel und unbekannte Werte im storage-Ereignis', async () => {
    const sprache = zustand();
    window.dispatchEvent(new StorageEvent('storage', { key: 'anderes', newValue: 'en' }));
    window.dispatchEvent(new StorageEvent('storage', { key: SPRACHE_SPEICHER, newValue: 'fr' }));
    window.dispatchEvent(new StorageEvent('storage', { key: SPRACHE_SPEICHER, newValue: null }));
    await Promise.resolve();
    expect(sprache.aktuell()).toBe('de');
  });

  it('meldet ein gescheitertes Laden nach dem storage-Ereignis in der Konsole', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const sprache = zustand(() => Promise.reject(new Error('offline')));
    window.dispatchEvent(new StorageEvent('storage', { key: SPRACHE_SPEICHER, newValue: 'en' }));
    await vi.waitFor(() => expect(console.error).toHaveBeenCalled());
    expect(sprache.aktuell()).toBe('de');
  });

  it('kommt ohne Zugriff auf den Speicher aus', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('gesperrt');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('gesperrt');
    });
    const sprache = zustand();
    await sprache.starten();
    expect(sprache.aktuell()).toBe('de');
    await sprache.wechseln('en');
    expect(sprache.aktuell()).toBe('en');
  });
});
