import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { NEVER, of, throwError } from 'rxjs';
import { KategorieAntwort } from '../../core/api/api';
import { Benachrichtigungen } from '../../core/benachrichtigungen/benachrichtigungen';
import { testKategorie } from '../../core/kategorien/kategorie-testdaten';
import { KategorieService } from '../../core/kategorien/kategorie.service';
import { Auswahlkategorie, Kategorieauswahl } from './kategorieauswahl';
import { NeueKategorie } from './kategorie-neu';

const KATEGORIEN: Auswahlkategorie[] = [
  { id: 'z', schluessel: null, name: 'Zoo', art: 'AUSGABE', farbe: 'GELB', ausgeblendet: false },
  { id: 'w', schluessel: 'WOHNEN', name: null, art: 'AUSGABE', farbe: 'BLAU', ausgeblendet: false },
];
/** Der ganze Katalog: dazu eine ausgeblendete und eine Einnahme, die in der Auswahl fehlen. */
const KATALOG: Auswahlkategorie[] = [
  ...KATEGORIEN,
  { id: 'k', schluessel: null, name: 'Kino', art: 'AUSGABE', farbe: 'GRUEN', ausgeblendet: true },
  {
    id: 'g',
    schluessel: 'GEHALT',
    name: null,
    art: 'EINNAHME',
    farbe: 'OLIV',
    ausgeblendet: false,
  },
];
const VERTRAG: NeueKategorie = {
  art: 'AUSGABE',
  fuerBuchungen: false,
  fuerVertraege: true,
  hilfe: 'gemeinsam.kategorieauswahl.hilfeVertrag',
};
const NEU = testKategorie({
  id: 'neu',
  name: 'Haustiere',
  fuerBuchungen: false,
  fuerVertraege: true,
});

describe('Kategorieauswahl: Neue Kategorie anlegen', () => {
  const melden = vi.fn();
  const anlegen = vi.fn();

  async function aufbauen(vorgabe: NeueKategorie | null = VERTRAG) {
    melden.mockReset();
    anlegen.mockReset();
    anlegen.mockReturnValue(of(NEU));
    TestBed.configureTestingModule({
      providers: [
        { provide: Benachrichtigungen, useValue: { melden } },
        { provide: KategorieService, useValue: { anlegen } },
      ],
    });
    const fixture = TestBed.createComponent(Kategorieauswahl);
    fixture.componentRef.setInput('feldId', 'vertrag-kategorie');
    fixture.componentRef.setInput('beschriftung', 'Kategorie');
    fixture.componentRef.setInput('kategorien', KATEGORIEN);
    fixture.componentRef.setInput('katalog', KATALOG);
    fixture.componentRef.setInput('wert', 'z');
    fixture.componentRef.setInput('anlegen', vorgabe);
    const ereignisse: string[] = [];
    fixture.componentInstance.gewaehlt.subscribe((id) => ereignisse.push(`gewaehlt:${id}`));
    fixture.componentInstance.angelegt.subscribe((k: KategorieAntwort) =>
      ereignisse.push(`angelegt:${k.id}`),
    );
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const select = element.querySelector('select')!;
    const name = () => element.querySelector<HTMLInputElement>('#vertrag-kategorie-neu-name');
    const oeffnen = async () => {
      select.value = '__neu';
      select.dispatchEvent(new Event('change'));
      await fixture.whenStable();
    };
    const eingeben = async (text: string) => {
      name()!.value = text;
      name()!.dispatchEvent(new Event('input'));
      await fixture.whenStable();
    };
    const taste = async (key: string) => {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      name()!.dispatchEvent(event);
      await fixture.whenStable();
      return event;
    };
    const knopf = (text: string) =>
      [...element.querySelectorAll<HTMLButtonElement>('app-kategorie-neu button')].find(
        (b) => b.textContent?.trim() === text,
      )!;
    const fehler = () => element.querySelector('app-kategorie-neu .feldfehler')?.textContent;
    return { fixture, element, select, name, oeffnen, eingeben, taste, knopf, fehler, ereignisse };
  }

  afterEach(() => document.body.replaceChildren());

  it('fehlt ohne Vorgabe', async () => {
    const { select } = await aufbauen(null);
    expect([...select.options].map((o) => o.value)).not.toContain('__neu');
  });

  it('steht am Ende, öffnet darunter Name und Farbe, die Auswahl bleibt', async () => {
    const { select, name, oeffnen, element, ereignisse } = await aufbauen();
    expect(select.options[select.options.length - 1].text.trim()).toBe('Neue Kategorie anlegen …');
    // Mit Wert fehlt „Bitte wählen“ ganz.
    expect([...select.options].map((o) => o.value)).not.toContain('');
    await oeffnen();
    expect(select.value).toBe('z');
    expect(ereignisse).toEqual([]);
    expect(document.activeElement).toBe(name());
    expect(element.querySelector('app-kategorie-neu')?.textContent).toContain(
      'Als Ausgabe für Verträge.',
    );
    // Die erste Farbe, die bei den Ausgaben frei ist (GELB, BLAU und das ausgeblendete GRUEN sind belegt).
    expect(
      element.querySelector<HTMLInputElement>('app-kategorie-neu input[type="radio"]:checked')
        ?.value,
    ).toBe('OLIV');
  });

  it('ohne Wert bleibt die Auswahl leer, ohne Katalog zählen die Kategorien der Auswahl', async () => {
    const { fixture, select, oeffnen, element } = await aufbauen();
    fixture.componentRef.setInput('wert', null);
    fixture.componentRef.setInput('katalog', null);
    await fixture.whenStable();
    // „Bitte wählen“ nur als leerer Zustand im Feld, nicht zur Wahl.
    expect(select.options[0].value).toBe('');
    expect(select.options[0].hidden).toBe(true);
    await oeffnen();
    expect(select.value).toBe('');
    // GELB und BLAU belegt, das ausgeblendete GRUEN zählt ohne Katalog nicht.
    expect(
      element.querySelector<HTMLInputElement>('app-kategorie-neu input[type="radio"]:checked')
        ?.value,
    ).toBe('GRUEN');
  });

  it('prüft den Namen, auch gegen Standardnamen und ausgeblendete, ohne zu senden', async () => {
    const { oeffnen, eingeben, knopf, fehler, fixture } = await aufbauen();
    await oeffnen();
    knopf('Anlegen').click();
    await fixture.whenStable();
    expect(fehler()).toBe('Bitte gib einen Namen ein.');
    for (const name of ['wohnen', ' Kino ']) {
      await eingeben(name);
      knopf('Anlegen').click();
      await fixture.whenStable();
      expect(fehler()).toBe('Diese Kategorie gibt es schon, vielleicht ist sie ausgeblendet.');
    }
    expect(anlegen).not.toHaveBeenCalled();
  });

  it('Enter legt mit Art und Verwendung der Stelle an, meldet und wählt sie', async () => {
    const { oeffnen, eingeben, taste, element, select, ereignisse } = await aufbauen();
    await oeffnen();
    await eingeben(' Haustiere ');
    element.querySelectorAll<HTMLInputElement>('app-kategorie-neu input[type="radio"]')[3].click();
    const event = await taste('Enter');
    expect(event.defaultPrevented).toBe(true);
    expect(anlegen).toHaveBeenCalledWith({
      name: 'Haustiere',
      art: 'AUSGABE',
      fuerBuchungen: false,
      fuerVertraege: true,
      farbe: 'BLAU',
    });
    expect(ereignisse).toEqual(['angelegt:neu', 'gewaehlt:neu']);
    expect(melden).toHaveBeenCalledWith(
      expect.objectContaining({
        art: 'erfolg',
        titel: {
          schluessel: 'gemeinsam.meldung.kategorie.angelegt',
          parameter: { name: 'Haustiere' },
        },
      }),
    );
    expect(element.querySelector('app-kategorie-neu')).toBeNull();
    expect(document.activeElement).toBe(select);
  });

  it('Esc schließt ohne Folgen und gibt Esc nicht weiter', async () => {
    const { oeffnen, eingeben, taste, element, select, ereignisse } = await aufbauen();
    const weiter = vi.fn();
    document.body.addEventListener('keydown', weiter);
    await oeffnen();
    await eingeben('Haustiere');
    const event = await taste('Escape');
    expect(event.defaultPrevented).toBe(true);
    expect(weiter).not.toHaveBeenCalled();
    expect(element.querySelector('app-kategorie-neu')).toBeNull();
    expect(document.activeElement).toBe(select);
    expect(anlegen).not.toHaveBeenCalled();
    expect(ereignisse).toEqual([]);
    document.body.removeEventListener('keydown', weiter);
  });

  it('sperrt „Anlegen“, solange gesendet wird', async () => {
    const { oeffnen, eingeben, knopf, fixture } = await aufbauen();
    anlegen.mockReturnValue(NEVER);
    await oeffnen();
    await eingeben('Haustiere');
    knopf('Anlegen').click();
    fixture.detectChanges();
    expect(knopf('Wird gespeichert …').disabled).toBe(true);
    expect(knopf('Abbrechen').disabled).toBe(true);
  });

  it('Enter und Esc ändern nichts, solange gesendet wird', async () => {
    const { oeffnen, eingeben, taste, element, fixture } = await aufbauen();
    anlegen.mockReturnValue(NEVER);
    await oeffnen();
    await eingeben('Haustiere');
    await taste('Enter');
    fixture.detectChanges();
    await taste('Enter');
    const esc = await taste('Escape');
    fixture.detectChanges();
    expect(anlegen).toHaveBeenCalledTimes(1);
    expect(esc.defaultPrevented).toBe(true);
    expect(element.querySelector('app-kategorie-neu')).not.toBeNull();
  });

  it('Enter außerhalb des Namens sendet nicht', async () => {
    const { oeffnen, eingeben, element, fixture } = await aufbauen();
    await oeffnen();
    await eingeben('Haustiere');
    const radio = element.querySelector<HTMLInputElement>('app-kategorie-neu input[type="radio"]')!;
    const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    radio.dispatchEvent(event);
    await fixture.whenStable();
    expect(event.defaultPrevented).toBe(false);
    expect(anlegen).not.toHaveBeenCalled();
  });

  it('zeigt die Länge mit dem allgemeinen Text', async () => {
    const { oeffnen, eingeben, knopf, fehler, fixture } = await aufbauen();
    await oeffnen();
    await eingeben('x'.repeat(101));
    knopf('Anlegen').click();
    await fixture.whenStable();
    expect(fehler()).toBeTruthy();
    expect(anlegen).not.toHaveBeenCalled();
  });

  it('meldet einen Fehler zur Farbe allgemein', async () => {
    const { oeffnen, eingeben, knopf } = await aufbauen();
    anlegen.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 400,
            error: {
              code: 'UNGUELTIGE_EINGABE',
              felder: [{ feld: 'farbe', code: 'NotNull', parameter: {} }],
            },
          }),
      ),
    );
    await oeffnen();
    await eingeben('Haustiere');
    knopf('Anlegen').click();
    expect(melden).toHaveBeenCalledWith(
      expect.objectContaining({
        art: 'fehler',
        titel: { schluessel: 'gemeinsam.meldung.kategorie.speichernFehler' },
      }),
    );
  });

  it('meldet andere Fehler allgemein, die Eingaben bleiben', async () => {
    const { oeffnen, eingeben, knopf, name, ereignisse } = await aufbauen();
    anlegen.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
    await oeffnen();
    await eingeben('Haustiere');
    knopf('Anlegen').click();
    expect(melden).toHaveBeenCalledWith(
      expect.objectContaining({
        art: 'fehler',
        titel: { schluessel: 'gemeinsam.meldung.kategorie.speichernFehler' },
      }),
    );
    expect(name()?.value).toBe('Haustiere');
    expect(ereignisse).toEqual([]);
  });

  it('409 ZU_VIELE_KATEGORIEN: Fehler-Toast, die Eingaben bleiben', async () => {
    const { oeffnen, eingeben, knopf, name, ereignisse } = await aufbauen();
    anlegen.mockReturnValue(
      throwError(
        () => new HttpErrorResponse({ status: 409, error: { code: 'ZU_VIELE_KATEGORIEN' } }),
      ),
    );
    await oeffnen();
    await eingeben('Haustiere');
    knopf('Anlegen').click();
    expect(melden).toHaveBeenCalledWith({
      art: 'fehler',
      titel: { schluessel: 'gemeinsam.meldung.kategorie.zuViele' },
      text: { schluessel: 'gemeinsam.meldung.kategorie.zuVieleText' },
    });
    expect(name()?.value).toBe('Haustiere');
    expect(ereignisse).toEqual([]);
  });

  it('zeigt Feldfehler des Backends am Namen, auch zum Schlüssel', async () => {
    const { oeffnen, eingeben, knopf, fehler, fixture } = await aufbauen();
    anlegen.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 400,
            error: {
              code: 'UNGUELTIGE_EINGABE',
              felder: [{ feld: 'schluessel', code: 'NameVergeben', parameter: {} }],
            },
          }),
      ),
    );
    await oeffnen();
    await eingeben('Haustiere');
    knopf('Anlegen').click();
    await fixture.whenStable();
    expect(fehler()).toBe('Diese Kategorie gibt es schon, vielleicht ist sie ausgeblendet.');
    expect(melden).not.toHaveBeenCalled();
  });
});
