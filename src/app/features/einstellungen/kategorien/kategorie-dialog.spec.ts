import { TestBed } from '@angular/core/testing';
import { NEVER, throwError } from 'rxjs';
import { UngespeicherteEingaben } from '../../../core/ungespeichert/ungespeicherte-eingaben';
import { dialogeSimulieren, kategorienAufbauen, problem } from './kategorien-seite-testdaten';
import { testKategorie, TEST_KATALOG } from './kategorien-testdaten';

beforeEach(dialogeSimulieren);

async function formular(optionen: Parameters<typeof kategorienAufbauen>[0] = {}) {
  const s = await kategorienAufbauen({ url: '/einstellungen/kategorien/neu', ...optionen });
  await s.stabil();
  const el = s.harness.routeNativeElement!;
  const dialog = () => el.querySelector<HTMLDialogElement>('app-kategorie-dialog dialog')!;
  const feld = <T extends HTMLElement = HTMLInputElement>(id: string) =>
    el.querySelector<T>(`#kategorie-${id}`);
  const setzen = async (id: string, wert: string) => {
    const input = feld<HTMLInputElement | HTMLSelectElement>(id)!;
    input.value = wert;
    input.dispatchEvent(new Event(input instanceof HTMLSelectElement ? 'change' : 'input'));
    await s.stabil();
  };
  const schalten = async (id: string) => {
    feld(id)!.click();
    await s.stabil();
  };
  const absenden = async () => {
    dialog().querySelector('form')!.dispatchEvent(new Event('submit'));
    await s.stabil();
  };
  const fehler = (id: string) => el.querySelector(`#kategorie-${id}-fehler`)?.textContent?.trim();
  const text = (selektor: string) => dialog().querySelector(selektor)?.textContent?.trim();
  return { ...s, el, dialog, feld, setzen, schalten, absenden, fehler, text };
}

describe('KategorieDialog: anlegen', () => {
  it('belegt Ausgabe für Buchungen und die erste freie Farbe vor, Fokus im Namen', async () => {
    const { dialog, feld, text } = await formular();
    expect(dialog().open).toBe(true);
    expect(text('h2')).toBe('Neue Kategorie');
    expect(feld('name')!.value).toBe('');
    expect(feld<HTMLSelectElement>('art')!.value).toBe('AUSGABE');
    expect(feld('fuer-buchungen')!.checked).toBe(true);
    expect(feld('fuer-vertraege')!.checked).toBe(false);
    expect(dialog().querySelector<HTMLInputElement>('input[value=OLIV]')!.checked).toBe(true);
    expect(document.activeElement).toBe(feld('name'));
    expect(text('.extra')).toBeUndefined();
  });

  it('prüft Name und Verwendung, auch gegen Standardnamen anderer Sprachen', async () => {
    const { setzen, schalten, absenden, fehler, dienst } = await formular();
    await absenden();
    expect(fehler('name')).toBe('Bitte gib einen Namen ein.');

    await setzen('name', 'Housing');
    await absenden();
    expect(fehler('name')).toBe('Diese Kategorie gibt es schon, vielleicht ist sie ausgeblendet.');

    await setzen('name', 'Garten');
    await schalten('fuer-buchungen');
    await absenden();
    expect(fehler('verwendung')).toBe('Bitte wähle mindestens eine Verwendung.');
    expect(dienst.anlegen).not.toHaveBeenCalled();
  });

  it('legt an, meldet und schließt', async () => {
    const { setzen, schalten, absenden, dienst, melden, router } = await formular();
    await setzen('name', ' Garten ');
    await schalten('fuer-vertraege');
    await absenden();
    expect(dienst.anlegen).toHaveBeenCalledWith({
      name: 'Garten',
      art: 'AUSGABE',
      fuerBuchungen: true,
      fuerVertraege: true,
      farbe: 'OLIV',
    });
    expect(melden).toHaveBeenCalledWith(
      expect.objectContaining({
        art: 'erfolg',
        titel: expect.objectContaining({ schluessel: 'gemeinsam.meldung.kategorie.angelegt' }),
      }),
    );
    expect(router.url).toBe('/einstellungen/kategorien');
    expect(TestBed.inject(UngespeicherteEingaben).vorhanden()).toBe(false);
  });

  it('sperrt Verträge bei anderer Art als Ausgabe', async () => {
    const { setzen, feld, text } = await formular();
    await setzen('art', 'EINNAHME');
    expect(feld('fuer-vertraege')!.getAttribute('aria-disabled')).toBe('true');
    expect(text('#kategorie-fuer-vertraege-hilfe')).toBe('Nur bei Ausgaben.');
    expect(text('#kategorie-art-hilfe')).toBe('Zählt in den Einnahmen.');
  });

  it('zeigt mit nur Verträgen weder Art noch Verwendung', async () => {
    const { feld, text, setzen, absenden, dienst } = await formular({
      komponenten: ['VERTRAGSUEBERSICHT'],
    });
    expect(feld('art')).toBeNull();
    expect(feld('fuer-buchungen')).toBeNull();
    expect(text('.unter')).toBe('Ausgabe für Verträge');
    await setzen('name', 'Garten');
    await absenden();
    expect(dienst.anlegen).toHaveBeenCalledWith(
      expect.objectContaining({ fuerBuchungen: false, fuerVertraege: true }),
    );
  });

  it('behält bei zu vielen Kategorien die Eingaben und meldet den Grund', async () => {
    const { setzen, absenden, dienst, melden, dialog, feld } = await formular();
    dienst.anlegen.mockReturnValueOnce(throwError(() => problem(409, 'ZU_VIELE_KATEGORIEN')));
    await setzen('name', 'Garten');
    await absenden();
    expect(melden).toHaveBeenCalledWith({
      art: 'fehler',
      titel: { schluessel: 'gemeinsam.meldung.kategorie.zuViele' },
      text: { schluessel: 'gemeinsam.meldung.kategorie.zuVieleText' },
    });
    expect(dialog().open).toBe(true);
    expect(feld('name')!.value).toBe('Garten');
  });

  it('zeigt Feldfehler des Backends am Feld', async () => {
    const { setzen, absenden, dienst, fehler } = await formular();
    dienst.anlegen.mockReturnValueOnce(
      throwError(() =>
        problem(400, 'VALIDIERUNG', [{ feld: 'name', code: 'NameVergeben', parameter: {} }]),
      ),
    );
    await setzen('name', 'Garten');
    await absenden();
    expect(fehler('name')).toContain('gibt es schon');
  });
});

describe('KategorieDialog: bearbeiten', () => {
  const bearbeiten = (id: string, optionen: Parameters<typeof kategorienAufbauen>[0] = {}) =>
    formular({ url: `/einstellungen/kategorien/${id}`, ...optionen });

  it('zeigt Nutzung, Standardnamen und gesperrte Verwendungen (KT-5)', async () => {
    const { text, feld } = await bearbeiten('wohnen');
    expect(text('h2')).toBe('Kategorie bearbeiten');
    expect(text('.unter')).toBe('48 Buchungen, 3 Verträge und 1 Regel');
    expect(feld('name')!.value).toBe('Wohnen');
    expect(text('#kategorie-name-hilfe')).toContain('Standardname');
    expect(feld('art')!.readOnly).toBe(true);
    expect(text('#kategorie-fuer-buchungen-hilfe')).toBe('Verwendet von 48 Buchungen und 1 Regel.');
    expect(text('#kategorie-fuer-vertraege-hilfe')).toBe('Verwendet von 3 Verträgen.');
    feld('fuer-vertraege')!.click();
    expect(feld('fuer-vertraege')!.checked).toBe(true);
  });

  it('schickt bei unverändertem Standardnamen den Schlüssel (KT-2)', async () => {
    const { absenden, dienst, melden } = await bearbeiten('wohnen');
    const farbe = document.querySelector<HTMLInputElement>('input[value=BRAUN]')!;
    farbe.click();
    await absenden();
    expect(dienst.aendern).toHaveBeenCalledWith('wohnen', {
      version: 0,
      schluessel: 'WOHNEN',
      name: null,
      art: 'AUSGABE',
      fuerBuchungen: true,
      fuerVertraege: true,
      farbe: 'BRAUN',
      ausgeblendet: false,
    });
    expect(melden).toHaveBeenCalledWith(
      expect.objectContaining({
        titel: {
          schluessel: 'gemeinsam.meldung.kategorie.gespeichert',
          parameter: { name: { typ: 'text', schluessel: 'gemeinsam.kategorie.WOHNEN' } },
        },
      }),
    );
  });

  it('fragt beim Ändern der Art einer Kategorie mit Buchungen nach (KT-4)', async () => {
    const { setzen, absenden, dienst, offeneDialoge, knopf, stabil } =
      await bearbeiten('lebensmittel');
    await setzen('art', 'UMBUCHUNG');
    await absenden();
    expect(dienst.aendern).not.toHaveBeenCalled();
    const frage = offeneDialoge().findLast((d) => d.textContent?.includes('Art ändern?'))!;
    expect(frage.textContent).toContain(
      '212 Buchungen zählen dann weder als Einnahme noch als Ausgabe, auch in vergangenen Monaten.',
    );
    knopf('Art ändern', frage)!.click();
    await stabil();
    expect(dienst.aendern).toHaveBeenCalledWith(
      'lebensmittel',
      expect.objectContaining({ art: 'UMBUCHUNG' }),
    );
  });

  it('verwirft bei einem Konflikt die Eingaben und belegt neu vor', async () => {
    const { setzen, absenden, dienst, melden, feld, stand } = await bearbeiten('haustiere');
    dienst.aendern.mockReturnValueOnce(throwError(() => problem(409, 'KONFLIKT')));
    stand.katalog = TEST_KATALOG.map((k) =>
      k.id === 'haustiere' ? { ...k, name: 'Tiere', version: 1 } : k,
    );
    await setzen('name', 'Haustier');
    await absenden();
    expect(melden).toHaveBeenCalledWith({
      art: 'info',
      titel: { schluessel: 'gemeinsam.meldung.kategorie.konfliktBearbeiten' },
    });
    expect(feld('name')!.value).toBe('Tiere');
    expect(TestBed.inject(UngespeicherteEingaben).vorhanden()).toBe(false);
  });

  it('schließt still bei einer unbekannten Kategorie', async () => {
    const { router } = await bearbeiten('gibt-es-nicht');
    expect(router.url).toBe('/einstellungen/kategorien');
  });

  it('blendet mit dem Schalter beim Speichern aus, ohne Regeln ohne Rückfrage', async () => {
    const { element, absenden, stabil, dienst, router, offeneDialoge } =
      await bearbeiten('haustiere');
    const schalter = element.querySelector<HTMLInputElement>('#kategorie-sichtbar')!;
    expect(schalter.checked).toBe(true);
    schalter.click();
    await stabil();
    expect(dienst.aendern).not.toHaveBeenCalled();
    await absenden();
    expect(offeneDialoge().some((d) => d.textContent?.includes('ausblenden?'))).toBe(false);
    expect(dienst.aendern).toHaveBeenCalledWith(
      'haustiere',
      expect.objectContaining({ ausgeblendet: true }),
    );
    expect(router.url).toBe('/einstellungen/kategorien');
  });

  it('fragt beim Speichern nach, wenn Regeln auf die ausgeblendete Kategorie zielen (KT-7)', async () => {
    const { element, absenden, stabil, dienst, offeneDialoge, knopf, setzen, dialog } =
      await bearbeiten('lebensmittel');
    await setzen('name', 'Essen');
    element.querySelector<HTMLInputElement>('#kategorie-sichtbar')!.click();
    await absenden();
    const frage = () =>
      offeneDialoge().find(
        (d) => d !== dialog() && d.textContent?.includes('„Lebensmittel“ ausblenden?'),
      );
    expect(frage()).toBeDefined();
    knopf('Abbrechen', frage()!)!.click();
    await stabil();
    expect(frage()).toBeUndefined();
    expect(dienst.aendern).not.toHaveBeenCalled();
    await absenden();
    knopf('Ausblenden', frage()!)!.click();
    await stabil();
    expect(dienst.aendern).toHaveBeenCalledWith(
      'lebensmittel',
      expect.objectContaining({ name: 'Essen', ausgeblendet: true }),
    );
  });

  it('bietet bei ausgeblendeten den Schalter aus und löscht mit Rückfrage', async () => {
    const kino = testKategorie({ id: 'kino2', name: 'Kino', ausgeblendet: true });
    const { knopf, dialog, stabil, dienst, offeneDialoge, text } = await bearbeiten('kino2', {
      katalog: [kino],
    });
    expect(text('.unter')).toBe('Ausgeblendet · Noch nicht verwendet');
    expect(dialog().querySelector<HTMLInputElement>('#kategorie-sichtbar')!.checked).toBe(false);
    expect(dialog().querySelectorAll('.extra button')).toHaveLength(1);
    knopf('Kategorie löschen', dialog().querySelector('.extra')!)!.click();
    await stabil();
    // Der innerste: Die Rückfrage liegt im Formular-Dialog.
    const frage = offeneDialoge().findLast((d) => d.textContent?.includes('„Kino“ löschen?'))!;
    knopf('Kategorie löschen', frage)!.click();
    await stabil();
    expect(dienst.loeschen).toHaveBeenCalledWith('kino2', 0, null);
  });
});

describe('KategorieDialog: schließen und Fehler', () => {
  it('schließt mit Esc', async () => {
    const { dialog, stabil, router } = await formular();
    const esc = new Event('cancel', { cancelable: true });
    dialog().dispatchEvent(esc);
    await stabil();
    expect(esc.defaultPrevented).toBe(true);
    expect(router.url).toBe('/einstellungen/kategorien');
  });

  it('schließt mit einem Klick neben den Dialog', async () => {
    const { dialog, stabil, router } = await formular();
    dialog().dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await stabil();
    expect(router.url).toBe('/einstellungen/kategorien');
  });

  it('öffnet wieder, wenn der Browser den Dialog selbst schließt, und geht über die Route', async () => {
    const { dialog, stabil, router } = await formular();
    dialog().open = false;
    dialog().dispatchEvent(new Event('close'));
    await stabil();
    expect(router.url).toBe('/einstellungen/kategorien');
  });

  it('meldet eine inzwischen gelöschte Kategorie und schließt', async () => {
    const { setzen, absenden, dienst, melden, stand, router } = await formular({
      url: '/einstellungen/kategorien/haustiere',
    });
    dienst.aendern.mockReturnValueOnce(throwError(() => problem(404, 'NICHT_GEFUNDEN')));
    stand.katalog = TEST_KATALOG.filter((k) => k.id !== 'haustiere');
    await setzen('name', 'Tiere');
    await absenden();
    expect(melden).toHaveBeenCalledWith({
      art: 'info',
      titel: { schluessel: 'gemeinsam.meldung.kategorie.nichtGefunden' },
    });
    expect(router.url).toBe('/einstellungen/kategorien');
  });

  it('meldet andere Fehler beim Speichern allgemein, die Eingaben bleiben', async () => {
    const { setzen, absenden, dienst, melden, feld } = await formular();
    dienst.anlegen.mockReturnValueOnce(throwError(() => problem(500, 'INTERNER_FEHLER')));
    await setzen('name', 'Garten');
    await absenden();
    expect(melden).toHaveBeenCalledWith(
      expect.objectContaining({
        art: 'fehler',
        titel: expect.objectContaining({
          schluessel: 'gemeinsam.meldung.kategorie.speichernFehler',
        }),
      }),
    );
    expect(feld('name')!.value).toBe('Garten');
  });

  it('zeigt Fehler beim Verlassen eines Felds', async () => {
    const { feld, fehler, stabil, setzen } = await formular();
    await setzen('name', 'wohnen');
    feld('name')!.focus();
    feld('name')!.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    await new Promise((fertig) => setTimeout(fertig, 50));
    await stabil();
    expect(fehler('name')).toContain('gibt es schon');
  });

  it('blendet mit dem Schalter beim Speichern ein', async () => {
    const { dialog, stabil, dienst, absenden, offeneDialoge } = await formular({
      url: '/einstellungen/kategorien/kino',
    });
    dialog().querySelector<HTMLInputElement>('#kategorie-sichtbar')!.click();
    await stabil();
    await absenden();
    expect(offeneDialoge()).toHaveLength(0);
    expect(dienst.aendern).toHaveBeenCalledWith(
      'kino',
      expect.objectContaining({ ausgeblendet: false }),
    );
  });

  it('belegt nach einem Konflikt beim Löschen neu vor und bleibt offen', async () => {
    const { knopf, dialog, stabil, dienst, stand, feld, router, offeneDialoge } = await formular({
      url: '/einstellungen/kategorien/haustiere',
    });
    dienst.loeschen.mockReturnValueOnce(throwError(() => problem(409, 'KONFLIKT')));
    stand.katalog = TEST_KATALOG.map((k) =>
      k.id === 'haustiere' ? { ...k, name: 'Tiere', version: 1 } : k,
    );
    knopf('Kategorie löschen', dialog().querySelector('.extra')!)!.click();
    await stabil();
    const frage = offeneDialoge().findLast((d) => d.textContent?.includes('löschen?'))!;
    knopf('Kategorie löschen', frage)!.click();
    await stabil();
    expect(router.url).toBe('/einstellungen/kategorien/haustiere');
    expect(feld('name')!.value).toBe('Tiere');
  });

  it('nimmt nichts an, solange gespeichert wird', async () => {
    const { setzen, absenden, dienst, dialog, stabil, router } = await formular();
    dienst.anlegen.mockReturnValue(NEVER);
    await setzen('name', 'Garten');
    await absenden();
    await absenden();
    expect(dienst.anlegen).toHaveBeenCalledTimes(1);
    const esc = new Event('cancel', { cancelable: true });
    dialog().dispatchEvent(esc);
    dialog().dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await stabil();
    expect(router.url).toBe('/einstellungen/kategorien/neu');
  });
});
