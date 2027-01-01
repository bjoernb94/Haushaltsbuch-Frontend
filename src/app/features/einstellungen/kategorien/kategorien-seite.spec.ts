import { WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NEVER } from 'rxjs';
import { Komponente } from '../../../core/api/api';
import { HaushaltZustand } from '../../../core/haushalt/haushalt-zustand';
import { Seitenaktionen } from '../../../shared/seitenaktionen/seitenaktionen';
import { throwError } from 'rxjs';
import { TEST_KATALOG, testKategorie } from './kategorien-testdaten';
import { dialogeSimulieren, kategorienAufbauen, problem } from './kategorien-seite-testdaten';

beforeEach(dialogeSimulieren);

describe('KategorienSeite', () => {
  it('zeigt je Art eine Karte, alphabetisch nach angezeigtem Namen, ohne Ausgeblendete', async () => {
    const { element, namen } = await kategorienAufbauen();
    const karten = [...element.querySelectorAll('section.karte')].map((k) => ({
      titel: k.querySelector('h2')?.textContent?.trim(),
      anzahl: k.querySelector('.anzahl')?.textContent?.trim(),
    }));
    expect(karten).toEqual([
      { titel: 'Ausgaben', anzahl: '3 Kategorien' },
      { titel: 'Einnahmen', anzahl: '1 Kategorie' },
    ]);
    expect(namen()).toEqual(['Haustiere', 'Lebensmittel', 'Wohnen', 'Gehalt']);
    const wohnen = element.querySelectorAll('app-kategorie-zeile')[2];
    expect(wohnen.querySelector('.meta')?.textContent?.trim()).toBe('Für Buchungen und Verträge');
    expect(wohnen.querySelector('.haupt')?.textContent?.trim()).toBe('48 Buchungen');
    expect(wohnen.querySelector('.rest')?.textContent?.trim()).toBe('3 Verträge · 1 Regel');
    expect(element.querySelector('app-kategorie-zeile .haupt')?.textContent?.trim()).toBe(
      'Nicht verwendet',
    );
  });

  it('filtert nach Verwendung und Ausgeblendeten, leer mit Hinweis', async () => {
    const { element, knopf, namen, stabil } = await kategorienAufbauen();
    knopf('Verträge')!.click();
    await stabil();
    expect(namen()).toEqual(['Wohnen']);

    knopf('Ausgeblendet')!.click();
    await stabil();
    expect(namen()).toEqual(['Kino']);
    expect(element.querySelector('app-chip')?.textContent?.trim()).toBe('Ausgeblendet');
  });

  it('zeigt einen leeren Filter mit Hinweis', async () => {
    const ohne = await kategorienAufbauen({ katalog: TEST_KATALOG.filter((k) => !k.ausgeblendet) });
    ohne.knopf('Ausgeblendet')!.click();
    await ohne.stabil();
    expect(ohne.element.querySelector('.leer b')?.textContent).toBe(
      'Keine ausgeblendeten Kategorien',
    );
  });

  it('zeigt mit nur Verträgen nur deren Kategorien, ohne Filter nach Verwendung', async () => {
    const { knopf, namen, element } = await kategorienAufbauen({
      komponenten: ['VERTRAGSUEBERSICHT'],
    });
    expect(namen()).toEqual(['Wohnen']);
    expect(knopf('Buchungen')).toBeUndefined();
    expect(element.querySelector('.meta')?.textContent?.trim()).toBe('Standardkategorie');
    expect(element.querySelector('.haupt')?.textContent?.trim()).toBe('3 Verträge');
  });

  it('meldet „Neue Kategorie“ als Hauptaktion erst mit geladenem Katalog', async () => {
    await kategorienAufbauen();
    expect(TestBed.inject(Seitenaktionen).aktionen().neu).toMatchObject({
      ziel: '/einstellungen/kategorien/neu',
      text: 'Neue Kategorie',
    });
  });

  it('sperrt das Menü der Zeilen, solange eine Aktion läuft', async () => {
    const { menue, dienst, knopf } = await kategorienAufbauen();
    dienst.aendern.mockReturnValue(NEVER);
    await menue('Haustiere', 'Ausblenden');
    expect(knopf('Aktionen für Wohnen')!.disabled).toBe(true);
  });

  it('fällt auf „Alle“ zurück, wenn ein Filter wegfällt', async () => {
    const { knopf, stabil, namen, harness } = await kategorienAufbauen();
    knopf('Verträge')!.click();
    await stabil();
    const haushalt = TestBed.inject(HaushaltZustand) as unknown as {
      komponenten: WritableSignal<Komponente[]>;
    };
    haushalt.komponenten.set(['FINANZUEBERSICHT']);
    await stabil();
    expect(
      harness
        .routeNativeElement!.querySelector('[role=tab][aria-selected=true]')
        ?.textContent?.trim(),
    ).toBe('Alle');
    expect(namen()).toEqual(['Haustiere', 'Lebensmittel', 'Wohnen', 'Gehalt']);
  });

  it('zeigt ohne Kategorien den Leerzustand mit „Erste Kategorie anlegen“', async () => {
    const { element, knopf, stabil, router } = await kategorienAufbauen({ katalog: [] });
    expect(element.querySelector('.leer b')?.textContent).toBe('Noch keine Kategorien');
    knopf('Erste Kategorie anlegen')!.click();
    await stabil();
    expect(router.url).toBe('/einstellungen/kategorien/neu');
  });

  it('zeigt einen Ladefehler mit „Erneut versuchen“', async () => {
    const s = await kategorienAufbauen({ url: '/einstellungen' });
    s.dienst.abrufen.mockReturnValueOnce(throwError(() => problem(500, 'INTERNER_FEHLER')));
    await s.router.navigateByUrl('/einstellungen/kategorien');
    await s.stabil();
    const element = s.harness.routeNativeElement!;
    expect(element.querySelector('app-hinweis-box')?.textContent).toContain(
      'Die Kategorien konnten nicht geladen werden.',
    );
    s.knopf('Erneut versuchen', element)!.click();
    await s.stabil();
    expect(s.dienst.abrufen).toHaveBeenCalledTimes(2);
    expect(element.querySelectorAll('app-kategorie-zeile').length).toBe(4);
  });

  it('öffnet das Formular über die Zeile', async () => {
    const { knopf, stabil, router } = await kategorienAufbauen();
    knopf('Wohnen bearbeiten')!.click();
    await stabil();
    expect(router.url).toBe('/einstellungen/kategorien/wohnen');
  });

  describe('Ausblenden und Einblenden', () => {
    it('blendet ohne Regeln sofort aus, mit Toast, und lädt neu', async () => {
      const { menue, dienst, melden } = await kategorienAufbauen();
      await menue('Haustiere', 'Ausblenden');
      expect(dienst.aendern).toHaveBeenCalledWith(
        'haustiere',
        expect.objectContaining({ ausgeblendet: true, name: 'Haustiere', version: 0 }),
      );
      expect(melden).toHaveBeenCalledWith({
        art: 'erfolg',
        titel: {
          schluessel: 'gemeinsam.meldung.kategorie.ausgeblendet',
          parameter: { name: 'Haustiere' },
        },
      });
      expect(dienst.abrufen).toHaveBeenCalledTimes(2);
    });

    it('fragt nach, wenn Regeln auf die Kategorie zielen (KT-7)', async () => {
      const { menue, dienst, offeneDialoge, knopf, stabil } = await kategorienAufbauen();
      await menue('Lebensmittel', 'Ausblenden');
      expect(dienst.aendern).not.toHaveBeenCalled();
      const [frage] = offeneDialoge();
      expect(frage.textContent).toContain('„Lebensmittel“ ausblenden?');
      expect(frage.textContent).toContain('2 Regeln ordnen ihr weiter Buchungen zu');
      knopf('Ausblenden', frage)!.click();
      await stabil();
      expect(dienst.aendern).toHaveBeenCalledWith(
        'lebensmittel',
        expect.objectContaining({ schluessel: 'LEBENSMITTEL', name: null, ausgeblendet: true }),
      );
    });

    it('blendet ein und meldet einen Konflikt', async () => {
      const { menue, knopf, stabil, dienst, melden } = await kategorienAufbauen();
      knopf('Ausgeblendet')!.click();
      await stabil();
      dienst.aendern.mockReturnValueOnce(throwError(() => problem(409, 'KONFLIKT')));
      await menue('Kino', 'Einblenden');
      expect(melden).toHaveBeenCalledWith(
        expect.objectContaining({
          art: 'info',
          titel: { schluessel: 'gemeinsam.meldung.kategorie.konfliktBearbeiten' },
        }),
      );
      expect(dienst.abrufen).toHaveBeenCalledTimes(2);
    });
  });

  describe('Löschen', () => {
    it('fragt bei unbenutzten einfach nach und löscht ohne Ersatz', async () => {
      const { menue, offeneDialoge, knopf, stabil, dienst, melden } = await kategorienAufbauen();
      await menue('Haustiere', 'Löschen');
      const [frage] = offeneDialoge();
      expect(frage.textContent).toContain('„Haustiere“ löschen?');
      knopf('Kategorie löschen', frage)!.click();
      await stabil();
      expect(dienst.loeschen).toHaveBeenCalledWith('haustiere', 0, null);
      expect(melden).toHaveBeenCalledWith(
        expect.objectContaining({
          art: 'erfolg',
          titel: expect.objectContaining({ schluessel: 'gemeinsam.meldung.kategorie.geloescht' }),
        }),
      );
      expect(document.activeElement?.id).toBe('kategorien-tab-alle');
    });

    it('verlangt bei benutzten eine passende Ersatzkategorie (KT-9)', async () => {
      const { menue, offeneDialoge, knopf, stabil, dienst, element } = await kategorienAufbauen();
      await menue('Lebensmittel', 'Löschen');
      const [dialog] = offeneDialoge();
      expect(dialog.textContent).toContain('212 Buchungen und 2 Regeln verwenden sie.');
      const auswahl = dialog.querySelector<HTMLSelectElement>('#kategorie-ersatz')!;
      expect(
        [...auswahl.querySelectorAll('option:not([disabled])')].map((o) => o.textContent?.trim()),
      ).toEqual(['Haustiere', 'Wohnen']);

      knopf('Löschen und ersetzen', dialog)!.click();
      await stabil();
      expect(dienst.loeschen).not.toHaveBeenCalled();
      expect(
        element.querySelector('#kategorie-ersatz ~ .feldfehler, .feldfehler')?.textContent,
      ).toContain('Bitte wähle eine Ersatzkategorie');

      auswahl.value = 'wohnen';
      auswahl.dispatchEvent(new Event('change'));
      await stabil();
      knopf('Löschen und ersetzen', dialog)!.click();
      await stabil();
      expect(dienst.loeschen).toHaveBeenCalledWith('lebensmittel', 0, 'wohnen');
    });

    it('bietet „Stattdessen ausblenden“ und den Hinweis auf nicht sichtbare Konten (HK-5)', async () => {
      const unsichtbar = testKategorie({
        id: 'reisen',
        name: 'Reisen',
        nutzung: { weitereNichtSichtbare: true },
      });
      const { menue, offeneDialoge, knopf, stabil, dienst } = await kategorienAufbauen({
        katalog: [...TEST_KATALOG, unsichtbar],
      });
      await menue('Reisen', 'Löschen');
      const [dialog] = offeneDialoge();
      expect(dialog.textContent).toContain(
        'Buchungen in Konten, die du nicht siehst, verwenden sie.',
      );
      expect(dialog.querySelector('app-hinweis-box')?.textContent).toContain(
        'Auch Buchungen in Konten, die du nicht siehst',
      );
      knopf('Stattdessen ausblenden', dialog)!.click();
      await stabil();
      expect(dienst.aendern).toHaveBeenCalledWith(
        'reisen',
        expect.objectContaining({ ausgeblendet: true }),
      );
    });

    it('fragt nach Ersatz, wenn das Backend meldet, dass sie inzwischen verwendet wird', async () => {
      const { menue, offeneDialoge, knopf, stabil, dienst, stand } = await kategorienAufbauen();
      dienst.loeschen.mockReturnValueOnce(throwError(() => problem(409, 'WIRD_VERWENDET')));
      await menue('Haustiere', 'Löschen');
      // Inzwischen hat jemand eine Buchung zugeordnet.
      stand.katalog = TEST_KATALOG.map((k) =>
        k.id === 'haustiere' ? { ...k, nutzung: { ...k.nutzung, buchungen: 1 } } : k,
      );
      knopf('Kategorie löschen', offeneDialoge()[0])!.click();
      await stabil();
      const dialog = offeneDialoge().find((d) => d.querySelector('#kategorie-ersatz'));
      expect(dialog?.textContent).toContain('1 Buchung verwendet sie.');
    });
  });
});
