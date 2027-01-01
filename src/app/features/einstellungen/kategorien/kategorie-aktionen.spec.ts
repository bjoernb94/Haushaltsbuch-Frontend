import { throwError } from 'rxjs';
import { dialogeSimulieren, kategorienAufbauen, problem } from './kategorien-seite-testdaten';
import { TEST_KATALOG } from './kategorien-testdaten';

// Fehlerwege von Ausblenden, Einblenden und Löschen; die Erfolgswege prüft kategorien-seite.spec.ts.

beforeEach(dialogeSimulieren);

const fehlerToast = (schluessel: string) =>
  expect.objectContaining({ art: 'fehler', titel: expect.objectContaining({ schluessel }) });

describe('KategorieAktionen: Fehler', () => {
  it('meldet ein gescheitertes Ausblenden und Einblenden als Fehler', async () => {
    const { menue, dienst, melden, knopf, stabil } = await kategorienAufbauen();
    dienst.aendern.mockReturnValue(throwError(() => problem(500, 'INTERNER_FEHLER')));
    await menue('Haustiere', 'Ausblenden');
    expect(melden).toHaveBeenCalledWith(
      fehlerToast('gemeinsam.meldung.kategorie.ausblendenFehler'),
    );

    knopf('Ausgeblendet')!.click();
    await stabil();
    await menue('Kino', 'Einblenden');
    expect(melden).toHaveBeenCalledWith(
      fehlerToast('gemeinsam.meldung.kategorie.einblendenFehler'),
    );
  });

  it('schließt die Rückfragen mit „Abbrechen“, ohne zu senden', async () => {
    const { menue, offeneDialoge, knopf, stabil, dienst } = await kategorienAufbauen();
    await menue('Lebensmittel', 'Ausblenden');
    knopf('Abbrechen', offeneDialoge()[0])!.click();
    await stabil();
    expect(offeneDialoge()).toEqual([]);

    await menue('Haustiere', 'Löschen');
    knopf('Abbrechen', offeneDialoge()[0])!.click();
    await stabil();
    expect(offeneDialoge()).toEqual([]);

    await menue('Lebensmittel', 'Löschen');
    const ersatz = offeneDialoge()[0];
    ersatz.dispatchEvent(new Event('cancel'));
    await stabil();
    expect(offeneDialoge()).toEqual([]);
    expect(dienst.aendern).not.toHaveBeenCalled();
    expect(dienst.loeschen).not.toHaveBeenCalled();
  });

  it('meldet einen Konflikt und eine inzwischen gelöschte Kategorie beim Löschen als Info', async () => {
    const { menue, offeneDialoge, knopf, stabil, dienst, melden } = await kategorienAufbauen();
    dienst.loeschen.mockReturnValueOnce(throwError(() => problem(409, 'KONFLIKT')));
    await menue('Haustiere', 'Löschen');
    knopf('Kategorie löschen', offeneDialoge()[0])!.click();
    await stabil();
    expect(melden).toHaveBeenCalledWith({
      art: 'info',
      titel: { schluessel: 'gemeinsam.meldung.kategorie.konfliktLoeschen' },
    });
    expect(offeneDialoge()).toEqual([]);

    dienst.loeschen.mockReturnValueOnce(throwError(() => problem(404, 'NICHT_GEFUNDEN')));
    await menue('Haustiere', 'Löschen');
    knopf('Kategorie löschen', offeneDialoge()[0])!.click();
    await stabil();
    expect(melden).toHaveBeenCalledWith({
      art: 'info',
      titel: { schluessel: 'gemeinsam.meldung.kategorie.nichtGefunden' },
    });
  });

  it('meldet andere Fehler beim Löschen allgemein', async () => {
    const { menue, offeneDialoge, knopf, stabil, dienst, melden } = await kategorienAufbauen();
    dienst.loeschen.mockReturnValueOnce(throwError(() => problem(500, 'INTERNER_FEHLER')));
    await menue('Haustiere', 'Löschen');
    knopf('Kategorie löschen', offeneDialoge()[0])!.click();
    await stabil();
    expect(melden).toHaveBeenCalledWith(fehlerToast('gemeinsam.meldung.kategorie.loeschenFehler'));
  });

  for (const [code, text] of [
    ['Unbekannt', 'Diese Kategorie gibt es nicht mehr. Bitte wähle eine andere.'],
    ['ErsatzPasstNicht', 'Diese Kategorie passt nicht mehr als Ersatz. Bitte wähle eine andere.'],
  ]) {
    it(`zeigt ${code} an der Ersatzkategorie und lässt den Dialog offen`, async () => {
      const { menue, offeneDialoge, knopf, stabil, dienst } = await kategorienAufbauen();
      dienst.loeschen.mockReturnValueOnce(
        throwError(() => problem(400, 'VALIDIERUNG', [{ feld: 'ersatzId', code, parameter: {} }])),
      );
      await menue('Lebensmittel', 'Löschen');
      const dialog = offeneDialoge()[0];
      const auswahl = dialog.querySelector<HTMLSelectElement>('#kategorie-ersatz')!;
      auswahl.value = 'haustiere';
      auswahl.dispatchEvent(new Event('change'));
      await stabil();
      knopf('Löschen und ersetzen', dialog)!.click();
      await stabil();
      expect(dialog.open).toBe(true);
      expect(dialog.querySelector('.feldfehler')?.textContent?.trim()).toBe(text);
      expect(dienst.abrufen).toHaveBeenCalledTimes(2);
    });
  }

  it('schließt still, wenn die Kategorie nach WIRD_VERWENDET fehlt', async () => {
    const { menue, offeneDialoge, knopf, stabil, dienst, stand } = await kategorienAufbauen();
    dienst.loeschen.mockReturnValue(throwError(() => problem(409, 'WIRD_VERWENDET')));
    await menue('Haustiere', 'Löschen');
    stand.katalog = TEST_KATALOG.filter((k) => k.id !== 'haustiere');
    knopf('Kategorie löschen', offeneDialoge()[0])!.click();
    await stabil();
    expect(offeneDialoge()).toEqual([]);
  });

  it('meldet ein gescheitertes Neuladen nach WIRD_VERWENDET', async () => {
    const { menue, offeneDialoge, knopf, stabil, dienst, melden } = await kategorienAufbauen();
    dienst.loeschen.mockReturnValue(throwError(() => problem(409, 'WIRD_VERWENDET')));
    await menue('Haustiere', 'Löschen');
    dienst.abrufen.mockReturnValueOnce(throwError(() => problem(500, 'INTERNER_FEHLER')));
    knopf('Kategorie löschen', offeneDialoge()[0])!.click();
    await stabil();
    expect(offeneDialoge()).toEqual([]);
    expect(melden).toHaveBeenCalledWith(fehlerToast('gemeinsam.meldung.kategorie.loeschenFehler'));
  });
});
