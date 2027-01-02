import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ProfilAntwort } from '../../core/api/api';
import { AuthService } from '../../core/auth/auth.service';
import { Benachrichtigungen } from '../../core/benachrichtigungen/benachrichtigungen';
import { Nachricht } from '../../core/benachrichtigungen/nachricht';
import { FormatZustand } from '../../core/sprache/format-zustand';
import { SpracheZustand } from '../../core/sprache/sprache-zustand';
import { Toasts } from './toasts';

const MAX: ProfilAntwort = {
  vorname: 'Max',
  name: 'Muster',
  email: 'max@beispiel.de',
  sprache: 'de',
  format: 'de-DE',
  version: 0,
};

/** Meldung mit einem Namen als Parameter, um sie im Test zu unterscheiden. */
const n = (name: string): Nachricht => ({
  schluessel: 'gemeinsam.meldung.vertrag.geloescht',
  parameter: { name },
});

describe('Toasts', () => {
  const nutzer = signal<ProfilAntwort | null>(MAX);

  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    nutzer.set(MAX);
    TestBed.configureTestingModule({
      imports: [Toasts],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { nutzer, angemeldet: computed(() => !!nutzer()) } },
      ],
    });
  });

  async function toasts() {
    const fixture = TestBed.createComponent(Toasts);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const b = TestBed.inject(Benachrichtigungen);
    return {
      fixture,
      element,
      b,
      melden: async (...args: Parameters<Benachrichtigungen['melden']>) => {
        b.melden(...args);
        await fixture.whenStable();
      },
    };
  }

  it('hat die Live-Region schon ohne Meldung', async () => {
    const { element } = await toasts();
    expect(
      element.querySelector('section[aria-label="Meldungen"] [aria-live="polite"]'),
    ).not.toBeNull();
    expect(element.querySelector('.toast')).toBeNull();
  });

  it('zeigt Titel mit der Art für Screenreader, Text und Zeitbalken; neueste zuletzt im DOM', async () => {
    const { element, melden } = await toasts();
    await melden({ art: 'erfolg', titel: n('Gespeichert.') });
    await melden({ art: 'info', titel: n('Hinweis'), text: n('Mehr dazu') });
    const alle = element.querySelectorAll('.toast');
    expect(alle).toHaveLength(2);
    expect(alle[0].getAttribute('role')).toBe('status');
    expect(alle[0].querySelector('.titel')?.textContent?.trim()).toBe(
      'Erfolg: „Gespeichert.“ wurde gelöscht.',
    );
    expect(alle[1].querySelector('.text')?.textContent).toBe('„Mehr dazu“ wurde gelöscht.');
    expect(alle[0].querySelector<HTMLElement>('.zeit')?.style.animationDuration).toBe('5000ms');
  });

  it('zeigt Fehler als alert, ohne Zeitbalken', async () => {
    const { element, melden } = await toasts();
    await melden({ art: 'fehler', titel: n('Ging nicht.') });
    const toast = element.querySelector('.toast')!;
    expect(toast.getAttribute('role')).toBe('alert');
    expect(toast.querySelector('.zeit')).toBeNull();
  });

  it('zeigt bei einem unerwarteten Fehler die Fehler-ID, sonst nicht', async () => {
    const { element, melden } = await toasts();
    await melden({ art: 'fehler', titel: n('Ging nicht.') });
    await melden({
      art: 'fehler',
      titel: n('Auch nicht.'),
      fehlerId: '4bf92f3577b34da6a3ce929d0e0e4736',
    });
    const [ohne, mit] = element.querySelectorAll('.toast');
    expect(ohne.querySelector('app-fehler-id')).toBeNull();
    expect(mit.querySelector('app-fehler-id .id')?.textContent).toBe(
      '4bf92f3577b34da6a3ce929d0e0e4736',
    );
  });

  it('folgt einem Wechsel von Sprache und Format, auch in offenen Toasts', async () => {
    const { element, fixture, melden } = await toasts();
    const sprache = TestBed.inject(SpracheZustand);
    const format = TestBed.inject(FormatZustand);
    await melden({
      art: 'fehler',
      titel: {
        schluessel: 'gemeinsam.meldung.vertrag.wiederAufgenommen',
        parameter: { name: 'Kfz', datum: { typ: 'datum', wert: '2026-12-17' } },
      },
      text: {
        schluessel: 'gemeinsam.meldung.komponente.eingeschaltet',
        parameter: { name: { typ: 'text', schluessel: 'gemeinsam.komponente.VERTRAGSUEBERSICHT' } },
      },
    });
    await melden({
      art: 'fehler',
      titel: {
        schluessel: 'gemeinsam.meldung.sitzung.ende',
        parameter: {
          uhrzeit: { typ: 'uhrzeit', wert: new Date(2026, 11, 17, 15, 26).toISOString() },
        },
      },
      // Noch meldet niemand einen Betrag; das Modell kennt ihn für die Benachrichtigungen des Backends.
      text: {
        schluessel: 'gemeinsam.meldung.vertrag.geloescht',
        parameter: { name: { typ: 'betrag', wert: '1234.50', waehrung: 'EUR' } },
      },
    });
    const texte = () =>
      [...element.querySelectorAll('.titel, .text')].map((t) =>
        t.textContent?.replace(/\s+/g, ' ').trim(),
      );
    expect(texte()).toEqual([
      'Fehler: „Kfz“ wird ab 17.12.2026 wieder aufgenommen.',
      'Verträge eingeschaltet.',
      'Fehler: Deine Sitzung endet um 15:26.',
      '„1.234,50 €“ wurde gelöscht.',
    ]);

    format.uebernehmen('en-US');
    await fixture.whenStable();
    expect(texte()).toEqual([
      'Fehler: „Kfz“ wird ab 12/17/2026 wieder aufgenommen.',
      'Verträge eingeschaltet.',
      'Fehler: Deine Sitzung endet um 3:26 PM.',
      '„€1,234.50“ wurde gelöscht.',
    ]);

    await sprache.wechseln('en');
    await fixture.whenStable();
    expect(texte()).toEqual([
      'Error: “Kfz” will resume on 12/17/2026.',
      'Contracts turned on.',
      'Error: Your session ends at 3:26 PM.',
      '“€1,234.50” has been deleted.',
    ]);
    expect(element.querySelector('button[aria-label="Close message"]')).not.toBeNull();
  });

  it('schließt mit ×, gelesen ins Center', async () => {
    const { element, fixture, b, melden } = await toasts();
    await melden({ art: 'fehler', titel: n('Ging nicht.') });
    element.querySelector<HTMLButtonElement>('button[aria-label="Meldung schließen"]')!.click();
    await fixture.whenStable();
    expect(element.querySelector('.toast')).toBeNull();
    expect(b.eintraege()).toMatchObject([{ titel: n('Ging nicht.'), gelesen: true }]);
  });

  it('führt die Aktion über ihren Knopf aus, der Toast geht ohne Center', async () => {
    const { element, fixture, b, melden } = await toasts();
    const ausfuehren = vi.fn();
    await melden({
      art: 'erfolg',
      titel: n('Zugeordnet'),
      aktion: { text: { schluessel: 'gemeinsam.meldung.buchungen.rueckgaengig' }, ausfuehren },
    });
    const knopf = element.querySelector<HTMLButtonElement>('.toast button.aktion')!;
    expect(knopf.textContent?.trim()).toBe('Rückgängig');
    knopf.click();
    await fixture.whenStable();
    expect(ausfuehren).toHaveBeenCalledTimes(1);
    expect(element.querySelector('.toast')).toBeNull();
    expect(b.eintraege()).toEqual([]);
  });

  it('steht unten, solange oben eine Leiste steht (data-toasts-unten)', async () => {
    const leiste = document.body.appendChild(document.createElement('div'));
    leiste.setAttribute('data-toasts-unten', '');
    const { element, fixture, melden } = await toasts();
    await melden({ art: 'erfolg', titel: n('x') });
    fixture.detectChanges();
    expect(element.classList.contains('unten')).toBe(true);
    leiste.remove();
    await melden({ art: 'erfolg', titel: n('y') });
    fixture.detectChanges();
    expect(element.classList.contains('unten')).toBe(false);
  });

  describe('über modalen Dialogen', () => {
    // jsdom kennt keine Popover: offen ist, was gezeigt wurde.
    const gezeigt = new Set<Element>();
    const proto = HTMLElement.prototype as Partial<HTMLElement>;
    const passt = Element.prototype.matches;
    let dialoge: HTMLDialogElement[] = [];

    beforeEach(() => {
      gezeigt.clear();
      proto.showPopover = function (this: HTMLElement) {
        gezeigt.add(this);
      };
      proto.hidePopover = function (this: HTMLElement) {
        gezeigt.delete(this);
      };
      Element.prototype.matches = function (this: Element, selektor: string) {
        return selektor === ':popover-open' ? gezeigt.has(this) : passt.call(this, selektor);
      } as Element['matches'];
    });

    afterEach(() => {
      dialoge.forEach((dialog) => dialog.remove());
      dialoge = [];
      delete proto.showPopover;
      delete proto.hidePopover;
      delete proto.getAnimations;
      Element.prototype.matches = passt;
    });

    function oeffnen(): HTMLDialogElement {
      const dialog = document.body.appendChild(document.createElement('dialog'));
      dialog.setAttribute('open', '');
      dialoge.push(dialog);
      return dialog;
    }

    it('stehen als Popover im Dialog, ohne Toasts wieder an ihrem Platz', async () => {
      const { element, fixture, b, melden } = await toasts();
      const platz = element.parentNode;
      const dialog = oeffnen();
      await melden({ art: 'fehler', titel: n('Ging nicht.') });
      expect(element.parentNode).toBe(dialog);
      expect(element.getAttribute('popover')).toBe('manual');
      expect(gezeigt.has(element)).toBe(true);

      b.schliessen(b.toasts()[0].id);
      await fixture.whenStable();
      expect(element.parentNode).toBe(platz);
      expect(element.hasAttribute('popover')).toBe(false);
      expect(gezeigt.has(element)).toBe(false);
      expect(dialog.childNodes).toHaveLength(0);
    });

    it('folgen dem obersten Dialog, auch wenn einer samt ihnen aus dem DOM verschwindet', async () => {
      const { element, b, melden } = await toasts();
      const platz = element.parentNode;
      const unten = oeffnen();
      await melden({ art: 'fehler', titel: n('Eins') });
      expect(element.parentNode).toBe(unten);

      // Der zweite liegt oben, obwohl er im DOM vor dem ersten steht.
      const oben = document.createElement('dialog');
      oben.setAttribute('open', '');
      document.body.prepend(oben);
      dialoge.push(oben);
      await melden({ art: 'fehler', titel: n('Zwei') });
      expect(element.parentNode).toBe(oben);
      expect(gezeigt.has(element)).toBe(true);

      oben.remove();
      await melden({ art: 'fehler', titel: n('Drei') });
      expect(element.parentNode).toBe(unten);

      unten.remove();
      for (const toast of b.toasts()) {
        b.schliessen(toast.id);
      }
      await melden({ art: 'info', titel: n('Vier') });
      expect(element.parentNode).toBe(platz);
    });

    it('lassen Einblenden und Zeitbalken beim Umhängen weiterlaufen', async () => {
      const { element, melden } = await toasts();
      let runde = 0;
      const neue: { currentTime: number | null }[] = [];
      proto.getAnimations = function (this: HTMLElement) {
        runde++;
        const ziel = this.querySelector('.toast');
        // Vorher laufen sie seit 1,5 s; umgehängt fängt der Browser neu an.
        const animationen = [
          { effect: { target: ziel }, animationName: 'rein', currentTime: runde === 1 ? 1500 : 0 },
          {
            effect: { target: ziel },
            animationName: 'ablaufen',
            currentTime: runde === 1 ? null : 0,
          },
          { effect: null, animationName: 'ohne', currentTime: 0 },
        ];
        if (runde === 2) {
          neue.push(...animationen);
        }
        return animationen as unknown as Animation[];
      };
      await melden({ art: 'erfolg', titel: n('Gespeichert.') });
      oeffnen();
      await melden({ art: 'erfolg', titel: n('Noch eins.') });
      expect(element.parentElement?.tagName).toBe('DIALOG');
      expect(neue.map((animation) => animation.currentTime)).toEqual([1500, 0, 0]);
    });
  });

  it('bleibt ohne offenen Dialog an seinem Platz und ohne Popover', async () => {
    const { element, melden } = await toasts();
    const platz = element.parentNode;
    const zu = document.body.appendChild(document.createElement('dialog'));
    try {
      await melden({ art: 'fehler', titel: n('Ging nicht.') });
      expect(element.parentNode).toBe(platz);
      expect(element.hasAttribute('popover')).toBe(false);
    } finally {
      zu.remove();
    }
  });

  it('hält die Zeit bei Maus und Fokus an', async () => {
    const { element, b, melden } = await toasts();
    const anhalten = vi.spyOn(b, 'anhalten');
    const fortsetzen = vi.spyOn(b, 'fortsetzen');
    await melden({ art: 'erfolg', titel: n('x') });
    const toast = element.querySelector('.toast')!;
    toast.dispatchEvent(new MouseEvent('mouseenter'));
    toast.dispatchEvent(new MouseEvent('mouseleave'));
    toast.dispatchEvent(new FocusEvent('focusin'));
    // Fokus wandert innerhalb des Toasts: weiter angehalten.
    toast.dispatchEvent(
      new FocusEvent('focusout', { relatedTarget: toast.querySelector('button') }),
    );
    expect(anhalten).toHaveBeenCalledTimes(2);
    expect(fortsetzen).toHaveBeenCalledTimes(2); // mouseleave und der Start beim Melden
    toast.dispatchEvent(new FocusEvent('focusout'));
    expect(fortsetzen).toHaveBeenCalledTimes(3);
  });

  describe('Kante unter dem, was oben steht', () => {
    // Frames und das Rendern (zoneless: setTimeout/requestAnimationFrame) laufen auf der Fake-Uhr;
    // der Test schaltet sie selbst weiter, statt real auf sie zu warten (#209).
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    /** Ein Frame (Messung) und das Rendern danach. */
    const frame = () => vi.advanceTimersByTimeAsync(20);

    it('steht unter dem, was oben steht (data-kopf), und folgt ihm, solange Toasts stehen', async () => {
      const kopf = document.createElement('header');
      kopf.setAttribute('data-kopf', '');
      let unten = 84;
      kopf.getBoundingClientRect = () => ({ height: 60, bottom: unten }) as DOMRect;
      const fixture = TestBed.createComponent(Toasts);
      const element = fixture.nativeElement as HTMLElement;
      await frame();
      expect(element.classList.contains('mit-kopfzeile')).toBe(false);

      document.body.appendChild(kopf);
      TestBed.inject(Benachrichtigungen).melden({ art: 'fehler', titel: n('x') });
      await frame();
      expect(element.style.getPropertyValue('--toasts-kante')).toBe('84px');
      expect(element.classList.contains('mit-kopfzeile')).toBe(true);

      // Gescrollt: Die Kopfzeile klebt oben, der Toast geht mit.
      unten = 60;
      await frame();
      expect(element.style.getPropertyValue('--toasts-kante')).toBe('60px');

      // Ausgeblendet zählt nicht.
      kopf.getBoundingClientRect = () => ({ height: 0, bottom: 0 }) as DOMRect;
      await frame();
      expect(element.classList.contains('mit-kopfzeile')).toBe(false);
      kopf.remove();
    });

    it('steht über dem, was unten bis an den Rand reicht (data-fuss), und über der Tastatur', async () => {
      const wurzel = document.documentElement;
      const hoehe = Object.getOwnPropertyDescriptor(wurzel, 'clientHeight');
      const sichtbar = Object.getOwnPropertyDescriptor(window, 'visualViewport');
      Object.defineProperty(wurzel, 'clientHeight', { configurable: true, value: 800 });
      const leiste = document.createElement('nav');
      leiste.setAttribute('data-fuss', '');
      leiste.getBoundingClientRect = () => ({ top: 731, bottom: 800, height: 69 }) as DOMRect;
      // Dasselbe Panel ab 641 px als Menü oben: reicht nicht bis an den Rand, zählt nicht.
      const menue = document.createElement('div');
      menue.setAttribute('data-fuss', '');
      menue.getBoundingClientRect = () => ({ top: 70, bottom: 400, height: 330 }) as DOMRect;
      document.body.append(leiste, menue);
      const fixture = TestBed.createComponent(Toasts);
      const element = fixture.nativeElement as HTMLElement;
      TestBed.inject(Benachrichtigungen).melden({ art: 'fehler', titel: n('x') });
      await frame();
      expect(element.style.getPropertyValue('--toasts-fuss')).toBe('69px');
      expect(element.classList.contains('mit-fuss')).toBe(true);

      // Die Tastatur ragt höher als die Leiste.
      Object.defineProperty(window, 'visualViewport', {
        configurable: true,
        value: { offsetTop: 0, height: 480 },
      });
      await frame();
      expect(element.style.getPropertyValue('--toasts-fuss')).toBe('320px');

      // Ohne beides: über dem sicheren Rand.
      Object.defineProperty(window, 'visualViewport', { configurable: true, value: undefined });
      leiste.remove();
      await frame();
      expect(element.classList.contains('mit-fuss')).toBe(false);

      // Zurück, damit keine andere Spec in derselben Umgebung davon etwas merkt.
      menue.remove();
      if (sichtbar) {
        Object.defineProperty(window, 'visualViewport', sichtbar);
      } else {
        delete (window as { visualViewport?: unknown }).visualViewport;
      }
      if (hoehe) {
        Object.defineProperty(wurzel, 'clientHeight', hoehe);
      } else {
        delete (wurzel as { clientHeight?: number }).clientHeight;
      }
    });
  });
});
