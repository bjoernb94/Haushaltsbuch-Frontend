import { TestBed } from '@angular/core/testing';
import { MonatsbuchungAntwort } from '../../../core/api/api';
import { ANFANGSBESTAND, AUSGABE, EINNAHME, NICHT_IM_AUSZUG } from './buchung-testdaten';
import { BuchungZeile } from './buchung-zeile';

async function zeile(buchung: MonatsbuchungAntwort, waehrung = 'EUR', mitStift = false) {
  const fixture = TestBed.createComponent(BuchungZeile);
  fixture.componentRef.setInput('buchung', buchung);
  fixture.componentRef.setInput('waehrung', waehrung);
  fixture.componentRef.setInput('mitStift', mitStift);
  await fixture.whenStable();
  const el: HTMLElement = fixture.nativeElement;
  const text = (selektor: string) =>
    el.querySelector(selektor)?.textContent?.replace(/\s+/g, ' ').trim();
  return { el, text, fixture };
}

describe('BuchungZeile', () => {
  it('zeigt Name, Datum mit Verwendungszweck und die Ausgabe rot mit Vorzeichen (KO-3)', async () => {
    const { el, text } = await zeile(AUSGABE);
    expect(text('b')).toBe('Wocheneinkauf');
    expect(text('.text > span')).toBe('14.12.2026 · Supermarkt Musterstadt');
    expect(text('.betrag')).toBe('-86,40 €');
    expect(el.querySelector('.betrag.ausgabe')).not.toBeNull();
    expect(el.querySelector('app-chip')).toBeNull();
  });

  it('zeigt Einnahmen grün mit „+“, in der Währung des Kontos', async () => {
    const { el, text } = await zeile(EINNAHME, 'CHF');
    expect(text('.betrag')).toBe('+3.450,00 CHF');
    expect(el.querySelector('.betrag.einnahme')).not.toBeNull();
  });

  it('zeigt ohne Verwendungszweck nur das Datum', async () => {
    const { text } = await zeile({ ...AUSGABE, verwendungszweck: null });
    expect(text('.text > span')).toBe('14.12.2026');
  });

  it.each([
    [NICHT_IM_AUSZUG, 'noch nicht im Auszug', 'warnung'],
    [
      { ...NICHT_IM_AUSZUG, kennzeichen: 'VON_HAND_ERFASST' as const },
      'von Hand erfasst',
      'neutral',
    ],
  ])('zeigt das Label je Kennzeichen (KO-4): %#', async (buchung, label, ton) => {
    const { el, text } = await zeile(buchung);
    expect(text('app-chip')).toBe(label);
    expect(el.querySelector('app-chip')!.getAttribute('data-ton')).toBe(ton);
    // Info-Knöpfe gibt es nur an automatisch berechneten.
    expect(el.querySelector('app-info-knopf button')).toBeNull();
  });

  it('benennt den Anfangsbestand, ohne Farbe und „+“, mit Info zum eingegebenen Kontostand', async () => {
    const { el, text, fixture } = await zeile(ANFANGSBESTAND);
    expect(text('b')).toBe('Anfangsbestand');
    expect(text('.betrag')).toBe('1.000,00 €');
    expect(el.querySelector('.betrag.einnahme, .betrag.ausgabe')).toBeNull();
    expect(text('app-chip')).toBe('automatisch berechnet');
    expect(el.querySelector('app-chip')!.getAttribute('data-ton')).toBe('info');
    const info = el.querySelector<HTMLButtonElement>('app-info-knopf button')!;
    expect(info.getAttribute('aria-label')).toBe('Info zu Anfangsbestand');
    info.click();
    await fixture.whenStable();
    expect([...el.querySelectorAll('.blase li')].map((li) => li.textContent)).toEqual([
      'Berechnet aus dem Kontostand, den du eingegeben hast. So viel war vor der ersten Buchung auf dem Konto.',
      'Importierst du ältere Auszüge, passt sich der Betrag an. Den Kontostand korrigierst du unter „Konto bearbeiten“.',
    ]);
  });

  it('benennt einen Ausgleich nach seinem Monat, mit Vorzeichen und Info zum Grund (BU-6)', async () => {
    const { el, text, fixture } = await zeile({
      ...ANFANGSBESTAND,
      herkunft: 'AUSGLEICH',
      betragMitVorzeichen: '-120.00',
      datum: '2026-11-30',
      berechnung: {
        ...ANFANGSBESTAND.berechnung!,
        grund: 'UNVOLLSTAENDIGER_AUSZUG',
        datei: 'Kontoauszug_2024-08.pdf',
      },
    });
    expect(text('b')).toBe('Ausgleich November 2026');
    expect(text('.betrag')).toBe('-120,00 €');
    const info = el.querySelector<HTMLButtonElement>('app-info-knopf button')!;
    expect(info.getAttribute('aria-label')).toBe('Info zu Ausgleich November 2026');
    info.click();
    await fixture.whenStable();
    expect(text('.blase')).toBe(
      'In Kontoauszug_2024-08.pdf konnten nicht alle Buchungen gelesen werden. Dieser Betrag gleicht den Unterschied aus. Als Einnahme oder Ausgabe zählt er nicht.',
    );
  });

  it('hat ohne Bearbeiten keinen Stift', async () => {
    const { el } = await zeile(NICHT_IM_AUSZUG);
    expect(el.querySelector('.stift')).toBeNull();
  });

  it('bietet von Hand „Bearbeiten“, aus dem Auszug „Name ändern“ und meldet den Klick (BU-1)', async () => {
    const { el, fixture } = await zeile(NICHT_IM_AUSZUG, 'EUR', true);
    const bearbeiten = vi.fn();
    fixture.componentInstance.bearbeiten.subscribe(bearbeiten);
    const stift = el.querySelector<HTMLButtonElement>('button.stift')!;
    expect(stift.id).toBe('stift-b-3');
    expect(stift.getAttribute('aria-label')).toBe('Bearbeiten: Weihnachtsbaum vom 19.12.2026');
    expect(stift.title).toBe('Bearbeiten');
    stift.click();
    expect(bearbeiten).toHaveBeenCalledOnce();

    const auszug = await zeile(AUSGABE, 'EUR', true);
    expect(auszug.el.querySelector('button.stift')!.getAttribute('aria-label')).toBe(
      'Name ändern: Wocheneinkauf vom 14.12.2026',
    );
  });

  it('bietet ab 901 px „…“ mit „Bearbeiten“ und abgesetzt „Löschen“, auch per Rechtsklick', async () => {
    const { el, fixture } = await zeile(NICHT_IM_AUSZUG, 'EUR', true);
    const bearbeiten = vi.fn();
    const loeschen = vi.fn();
    fixture.componentInstance.bearbeiten.subscribe(bearbeiten);
    fixture.componentInstance.loeschen.subscribe(loeschen);
    const mehr = el.querySelector<HTMLButtonElement>('app-zeilenmenue .mehr')!;
    expect(mehr.getAttribute('aria-label')).toBe('Aktionen für Weihnachtsbaum vom 19.12.2026');

    // Rechtsklick öffnet das Menü nur ab 901 px.
    window.matchMedia = vi.fn().mockReturnValue({ matches: true });
    el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
    await fixture.whenStable();
    const eintraege = () => [...el.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')];
    expect(eintraege().map((e) => e.textContent?.trim())).toEqual(['Bearbeiten', 'Löschen']);
    expect(el.querySelector('[role="separator"]')).not.toBeNull();
    eintraege()[1].click();
    expect(loeschen).toHaveBeenCalledOnce();

    mehr.click();
    await fixture.whenStable();
    eintraege()[0].click();
    expect(bearbeiten).toHaveBeenCalledOnce();
  });

  it('bietet aus dem Auszug im Menü nur „Name ändern“', async () => {
    const { el, fixture } = await zeile(AUSGABE, 'EUR', true);
    el.querySelector<HTMLButtonElement>('app-zeilenmenue .mehr')!.click();
    await fixture.whenStable();
    expect([...el.querySelectorAll('[role="menuitem"]')].map((e) => e.textContent?.trim())).toEqual(
      ['Name ändern'],
    );
  });

  it('hält beim Anfangsbestand die Stelle des Stifts frei, ohne Knopf und Menü', async () => {
    const { el } = await zeile(ANFANGSBESTAND, 'EUR', true);
    expect(el.querySelector('button.stift')).toBeNull();
    expect(el.querySelector('app-zeilenmenue')).toBeNull();
    expect(el.querySelector('[aria-hidden="true"].stift')).not.toBeNull();
  });
});
