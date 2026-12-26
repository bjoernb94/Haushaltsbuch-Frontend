import { TestBed } from '@angular/core/testing';
import { UploadFeld, UploadZeile } from './upload-feld';

const ZEILEN: UploadZeile[] = [
  {
    id: '1',
    name: 'Zinsen.docx',
    info: null,
    grund: 'Format nicht unterstützt, wird übersprungen.',
  },
  { id: '2', name: 'Kontoauszug.pdf', info: 'PDF · 184 KB', grund: null },
];

async function feld(eingaben: Record<string, unknown> = {}) {
  const fixture = TestBed.createComponent(UploadFeld);
  const setzen = async (werte: Record<string, unknown>) => {
    for (const [name, wert] of Object.entries(werte)) {
      fixture.componentRef.setInput(name, wert);
    }
    await fixture.whenStable();
  };
  await setzen({
    feldId: 'import',
    beschriftung: 'Kontoauszüge',
    formateText: 'CSV oder PDF, beliebig viele Dateien, je höchstens 10 MB',
    accept: '.csv,.pdf',
    ...eingaben,
  });
  const el: HTMLElement = fixture.nativeElement;
  const gemeldet: File[][] = [];
  const entfernt: string[] = [];
  fixture.componentInstance.dateien.subscribe((d) => gemeldet.push(d));
  fixture.componentInstance.entfernen.subscribe((id) => entfernt.push(id));
  const text = (e: Element | null) => e?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  return { fixture, el, setzen, gemeldet, entfernt, text };
}

/** Ein Ereignis zum Ziehen; jsdom kennt kein DragEvent mit Dateien. */
function ziehen(art: string, dateien: File[] = []) {
  const event = new Event(art, { bubbles: true, cancelable: true });
  Object.assign(event, { dataTransfer: { files: dateien }, relatedTarget: null });
  return event;
}

describe('UploadFeld', () => {
  it('beschriftet Ablage, Knopf und Eingabe und filtert den Dialog vor', async () => {
    const { el, text } = await feld();
    const ablage = el.querySelector('.ablage')!;
    expect(ablage.getAttribute('aria-labelledby')).toBe('import-titel');
    expect(text(el.querySelector('#import-titel'))).toBe('Kontoauszüge');
    expect(ablage.getAttribute('aria-describedby')).toBe('import-formate');
    expect(text(el.querySelector('#import-waehlen'))).toBe('Dateien auswählen');
    const eingabe = el.querySelector<HTMLInputElement>('#import-dateien')!;
    expect(eingabe.multiple).toBe(true);
    expect(eingabe.accept).toBe('.csv,.pdf');
    expect(el.querySelector('.dateien')).toBeNull();
  });

  it('öffnet mit „Dateien auswählen“ den Dialog des Systems', async () => {
    const { el } = await feld();
    const klick = vi.spyOn(el.querySelector<HTMLInputElement>('#import-dateien')!, 'click');
    el.querySelector<HTMLButtonElement>('#import-waehlen')!.click();
    expect(klick).toHaveBeenCalled();
  });

  it('meldet gezogene Dateien und zeigt solange den Zustand „Ziehen“', async () => {
    const { el, fixture, gemeldet } = await feld();
    const ablage = el.querySelector('.ablage')!;
    const pdf = new File(['1'], 'a.pdf');
    const ueber = ziehen('dragover');
    ablage.dispatchEvent(ueber);
    await fixture.whenStable();
    expect(ueber.defaultPrevented).toBe(true);
    expect(ablage.classList).toContain('aktiv');
    ablage.dispatchEvent(ziehen('drop', [pdf]));
    await fixture.whenStable();
    expect(ablage.classList).not.toContain('aktiv');
    expect(gemeldet).toEqual([[pdf]]);
  });

  it('nimmt gesperrt nichts an und sperrt Auswählen und Entfernen', async () => {
    const { el, fixture, gemeldet } = await feld({
      gesperrt: true,
      zeilen: ZEILEN,
      anzahl: '1 Datei bereit',
    });
    const ablage = el.querySelector('.ablage')!;
    expect(ablage.getAttribute('aria-busy')).toBe('true');
    ablage.dispatchEvent(ziehen('drop', [new File(['1'], 'a.pdf')]));
    await fixture.whenStable();
    expect(gemeldet).toEqual([]);
    expect(el.querySelector<HTMLButtonElement>('#import-waehlen')!.disabled).toBe(true);
    el.querySelector<HTMLButtonElement>('.umschalten')!.click();
    await fixture.whenStable();
    expect([...el.querySelectorAll<HTMLButtonElement>('.weg')].every((k) => k.disabled)).toBe(true);
  });

  it('zeigt Anzahl, Arten und Übersprungene; die Liste klappt auf Wunsch auf', async () => {
    const { el, fixture, text, entfernt } = await feld({
      zeilen: ZEILEN,
      anzahl: '1 Datei bereit',
      arten: '1 PDF · 184 KB',
      uebersprungen: '1 Datei wird übersprungen: Zinsen.docx. Möglich sind CSV und PDF bis 10 MB.',
    });
    expect(text(el.querySelector('[role="status"]'))).toBe('1 Datei bereit 1 PDF · 184 KB');
    expect(text(el.querySelector('.dateien > .grund'))).toContain('Zinsen.docx');
    const umschalten = el.querySelector<HTMLButtonElement>('.umschalten')!;
    expect(umschalten.getAttribute('aria-expanded')).toBe('false');
    expect(umschalten.getAttribute('aria-label')).toBe('Dateien anzeigen');
    expect(el.querySelector('#import-liste')).toBeNull();

    umschalten.click();
    await fixture.whenStable();
    expect(umschalten.getAttribute('aria-expanded')).toBe('true');
    expect(umschalten.getAttribute('aria-controls')).toBe('import-liste');
    const zeilen = [...el.querySelectorAll('#import-liste li')];
    expect(zeilen.map((z) => text(z.querySelector('.text')))).toEqual([
      'Zinsen.docx Format nicht unterstützt, wird übersprungen.',
      'Kontoauszug.pdf PDF · 184 KB',
    ]);
    const weg = zeilen[1].querySelector<HTMLButtonElement>('.weg')!;
    expect(weg.getAttribute('aria-label')).toBe('Kontoauszug.pdf entfernen');
    weg.click();
    expect(entfernt).toEqual(['2']);
  });

  it('klappt die Liste auf, wenn die Seite es verlangt, und bleibt danach offen', async () => {
    const { el, setzen } = await feld({ zeilen: ZEILEN, anzahl: '1 Datei bereit' });
    const umschalten = el.querySelector<HTMLButtonElement>('.umschalten')!;
    expect(umschalten.getAttribute('aria-expanded')).toBe('false');
    await setzen({ aufklappen: true });
    expect(umschalten.getAttribute('aria-expanded')).toBe('true');
    expect(el.querySelector('#import-liste')).not.toBeNull();
    // Ist der Fehler behoben, bleibt sie offen; zu nur mit „Ausblenden“.
    await setzen({ aufklappen: false });
    expect(umschalten.getAttribute('aria-expanded')).toBe('true');
  });

  it('zeigt den Fehler am Feld und fokussiert auf Wunsch „Dateien auswählen“', async () => {
    const { el, fixture, text } = await feld({ fehler: 'Bitte wähle mindestens eine Datei aus.' });
    expect(el.querySelector('.ablage')!.classList).toContain('fehler');
    expect(text(el.querySelector('[role="alert"]'))).toBe('Bitte wähle mindestens eine Datei aus.');
    fixture.componentInstance.fokussieren();
    expect(document.activeElement).toBe(el.querySelector('#import-waehlen'));
  });
  it('meldet im Dialog gewählte Dateien und leert die Eingabe danach', async () => {
    const { el, gemeldet } = await feld();
    const eingabe = el.querySelector<HTMLInputElement>('#import-dateien')!;
    const pdf = new File(['1'], 'a.pdf');
    Object.defineProperty(eingabe, 'files', { value: [pdf], configurable: true });
    eingabe.dispatchEvent(new Event('change'));
    expect(gemeldet).toEqual([[pdf]]);
    Object.defineProperty(eingabe, 'files', { value: [], configurable: true });
    eingabe.dispatchEvent(new Event('change'));
    expect(gemeldet).toHaveLength(1);
  });

  it('bleibt beim Ziehen über Kindelementen aktiv und endet beim Verlassen', async () => {
    const { el, fixture } = await feld();
    const ablage = el.querySelector('.ablage')!;
    ablage.dispatchEvent(ziehen('dragover'));
    const innen = ziehen('dragleave');
    Object.assign(innen, { relatedTarget: el.querySelector('#import-waehlen') });
    ablage.dispatchEvent(innen);
    await fixture.whenStable();
    expect(ablage.classList).toContain('aktiv');
    ablage.dispatchEvent(ziehen('dragleave'));
    await fixture.whenStable();
    expect(ablage.classList).not.toContain('aktiv');
  });

  it('wird gesperrt beim Ziehen nicht aktiv', async () => {
    const { el, fixture } = await feld({ gesperrt: true });
    const ablage = el.querySelector('.ablage')!;
    ablage.dispatchEvent(ziehen('dragover'));
    await fixture.whenStable();
    expect(ablage.classList).not.toContain('aktiv');
    const ohneDaten = new Event('drop', { cancelable: true });
    ablage.dispatchEvent(ohneDaten);
    expect(ohneDaten.defaultPrevented).toBe(true);
  });
});
