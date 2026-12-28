import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Waehrung } from '../../core/api/api';
import { FormatZustand } from '../../core/sprache/format-zustand';
import { SpracheZustand } from '../../core/sprache/sprache-zustand';
import { waehrungName } from '../../core/waehrung/waehrung';
import { anzahlText } from './anzahl';
import { BetragPipe, geldText, waehrungZeichen } from './betrag.pipe';
import { datumText, DatumPipe, tagMonatText } from './datum.pipe';
import { monatText, monatZiffernText } from './monat';
import { vergangenText } from './vergangen';
import { tagIso, tagText, zeitpunktText } from './zeitpunkt';

/** Zwischen Betrag und Währung steht je nach Format ein geschütztes Leerzeichen. */
const text = (wert: string) => wert.replaceAll(/[\u00a0\u202f]/g, ' ');

@Component({
  imports: [BetragPipe, DatumPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span>{{ { wert: '1234.5', waehrung: 'EUR' } | betrag }}</span
    ><time>{{ '2026-12-17' | datum }}</time>`,
})
class Gastgeber {}

describe('Formatierung', () => {
  afterEach(() => localStorage.clear());

  describe('Beträge', () => {
    it('folgen dem Format: Trennzeichen und Stellung des Zeichens', () => {
      expect(text(geldText('1234.5', 'EUR', 'de-DE'))).toBe('1.234,50 €');
      expect(text(geldText('1234.5', 'EUR', 'en-GB'))).toBe('€1,234.50');
      expect(text(geldText('1234.5', 'EUR', 'en-US'))).toBe('€1,234.50');
    });

    it('nehmen die Währung des Betrags statt EUR anzunehmen', () => {
      expect(text(geldText('12', 'USD', 'de-DE'))).toBe('12,00 $');
      expect(text(geldText('12', 'CHF', 'de-DE'))).toBe('12,00 CHF');
      expect(text(geldText('12', 'USD', 'en-US'))).toBe('$12.00');
    });

    it('nutzen die Nachkommastellen der Währung', () => {
      expect(text(geldText('12500', 'ISK', 'de-DE'))).toBe('12.500 ISK');
      expect(text(geldText('12500', 'ISK', 'en-GB'))).toBe('ISK 12,500');
    });

    it('nennen das Zeichen der Währung im Format', () => {
      expect(waehrungZeichen('EUR', 'de-DE')).toBe('€');
      expect(waehrungZeichen('USD', 'en-US')).toBe('$');
    });

    it('BetragPipe nimmt das aktuelle Format, auch einen Dezimalwert mit Währung als Argument', () => {
      const pipe = TestBed.runInInjectionContext(() => new BetragPipe());
      const betrag = (wert: string, waehrung: Waehrung) => text(pipe.transform({ wert, waehrung }));
      expect(betrag('586.80', 'EUR')).toBe('586,80 €');
      expect(text(pipe.transform('9.50', 'USD'))).toBe('9,50 $');

      TestBed.inject(FormatZustand).uebernehmen('en-US');
      expect(betrag('586.80', 'EUR')).toBe('€586.80');
    });
  });

  describe('anzahlText', () => {
    it('setzt Tausendertrenner nach dem Format, nicht nach der Sprache', () => {
      expect(anzahlText(1213, 'de-DE')).toBe('1.213');
      expect(anzahlText(1213, 'en-US')).toBe('1,213');
      expect(anzahlText(7, 'de-DE')).toBe('7');
    });
  });

  describe('Datum', () => {
    it('in Ziffern nach dem Format', () => {
      expect(datumText('2026-12-17', 'de-DE')).toBe('17.12.2026');
      expect(datumText('2026-12-17', 'en-GB')).toBe('17/12/2026');
      expect(datumText('2026-12-17', 'en-US')).toBe('12/17/2026');
    });

    it('verschiebt sich um keinen Tag, auch am Monats- und Jahreswechsel', () => {
      expect(datumText('2026-01-01', 'de-DE')).toBe('01.01.2026');
      expect(datumText('2026-12-31', 'en-US')).toBe('12/31/2026');
    });

    it('zeigt Tag und Monat ohne Jahr im Format', () => {
      expect(tagMonatText('2026-10-28', 'de-DE')).toBe('28.10.');
      expect(tagMonatText('2026-10-28', 'en-GB')).toBe('28/10');
      expect(tagMonatText('2026-10-28', 'en-US')).toBe('10/28');
    });

    it('lässt ein fehlendes Datum leer', () => {
      expect(datumText(null, 'de-DE')).toBe('');
    });
  });

  describe('zeitpunktText', () => {
    // Mittags UTC: in jeder Zeitzone des Rechners derselbe Tag.
    const iso = '2026-11-08T12:26:00Z';

    it('zeigt Datum und Uhrzeit des Browsers im Format', () => {
      expect(text(zeitpunktText(iso, 'de-DE'))).toMatch(/^08\.11\.2026, \d{2}:26$/);
      expect(text(zeitpunktText(iso, 'en-GB'))).toMatch(/^08\/11\/2026, \d{2}:26$/);
      expect(text(zeitpunktText(iso, 'en-US'))).toMatch(/^11\/08\/2026, \d{1,2}:26 (AM|PM)$/);
    });

    it('schreibt einstellige Stunden wie im Format üblich', () => {
      // Ortszeit, damit es in jeder Zeitzone des Rechners früher Morgen ist.
      const morgens = new Date(2026, 10, 8, 4, 26).toISOString();
      expect(text(zeitpunktText(morgens, 'de-DE'))).toBe('08.11.2026, 04:26');
      expect(text(zeitpunktText(morgens, 'en-GB'))).toBe('08/11/2026, 04:26');
      expect(text(zeitpunktText(morgens, 'en-US'))).toBe('11/08/2026, 4:26 AM');
    });

    it('zeigt mit tagText nur den Tag', () => {
      expect(tagText(iso, 'de-DE')).toBe('08.11.2026');
      expect(tagText(iso, 'en-US')).toBe('11/08/2026');
    });

    it('gibt einen ungültigen Wert unverändert zurück', () => {
      expect(zeitpunktText('kein Datum', 'de-DE')).toBe('kein Datum');
    });

    it('macht mit tagIso daraus den Tag des Browsers, wie ihn tagText zeigt', () => {
      // Kurz nach Mitternacht Ortszeit: in UTC wäre es in Zeitzonen östlich von Greenwich noch der Vortag.
      const nachts = new Date(2026, 11, 20, 0, 30).toISOString();
      expect(tagIso(nachts)).toBe('2026-12-20');
      expect(datumText(tagIso(nachts), 'de-DE')).toBe(tagText(nachts, 'de-DE'));
    });
  });

  describe('monatZiffernText', () => {
    it('zeigt Monat und Jahr eines Tags in Ziffern', () => {
      expect(monatZiffernText('2026-12-31', 'de-DE')).toBe('12/2026');
      expect(monatZiffernText('2022-01-01', 'en-US')).toBe('01/2022');
    });
  });

  describe('vergangenText', () => {
    const jetzt = new Date(2026, 10, 27, 12, 0).getTime();
    const minuten = (n: number) => jetzt - n * 60_000;
    const vergangen = (zeit: number, format = 'de-DE') => {
      const sprache = TestBed.inject(SpracheZustand);
      return vergangenText(zeit, jetzt, format, (s, p) => sprache.text(s, p));
    };

    it('nennt auf Deutsch, wie lange etwas her ist', () => {
      expect(vergangen(minuten(0.5))).toBe('Gerade eben');
      expect(vergangen(minuten(5))).toBe('Vor 5 Min.');
      expect(vergangen(minuten(59))).toBe('Vor 59 Min.');
      expect(vergangen(minuten(60))).toBe('Vor 1 Std.');
      expect(vergangen(minuten(23 * 60 + 59))).toBe('Vor 23 Std.');
      expect(vergangen(minuten(30 * 60))).toBe('Gestern');
      expect(vergangen(minuten(3 * 24 * 60))).toBe('24.11.2026');
    });

    it('nimmt die Wörter aus der Sprache und das Datum aus dem Format', async () => {
      await TestBed.inject(SpracheZustand).wechseln('en');
      expect(vergangen(minuten(0.5))).toBe('Just now');
      expect(vergangen(minuten(5))).toBe('5 min ago');
      expect(vergangen(minuten(60))).toBe('1 hr ago');
      expect(vergangen(minuten(30 * 60))).toBe('Yesterday');
      expect(vergangen(minuten(3 * 24 * 60), 'en-US')).toBe('11/24/2026');
    });
  });

  it('Namen folgen der Sprache, Ziffern dem Format (Deutsch mit Format USA)', async () => {
    const sprache = TestBed.inject(SpracheZustand);
    const format = TestBed.inject(FormatZustand);
    format.uebernehmen('en-US');
    const dezember = new Date(2026, 11, 17);

    expect(datumText('2026-12-17', format.aktuell())).toBe('12/17/2026');
    expect(monatText(dezember, sprache.aktuell())).toBe('Dezember 2026');
    expect(waehrungName('GBP', sprache)).toBe('Pfund Sterling');

    await sprache.wechseln('en');
    expect(format.aktuell()).toBe('en-US');
    expect(monatText(dezember, sprache.aktuell())).toBe('December 2026');
    expect(waehrungName('GBP', sprache)).toBe('Pound sterling');
  });

  it('ein Formatwechsel zeichnet Beträge und Daten neu, ohne Neuaufbau', async () => {
    const fixture = TestBed.createComponent(Gastgeber);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const betrag = element.querySelector('span')!;
    expect(text(betrag.textContent!)).toBe('1.234,50 €');
    expect(element.querySelector('time')!.textContent).toBe('17.12.2026');

    TestBed.inject(FormatZustand).uebernehmen('en-US');
    await fixture.whenStable();

    expect(text(betrag.textContent!)).toBe('€1,234.50');
    expect(element.querySelector('time')!.textContent).toBe('12/17/2026');
    expect(element.querySelector('span')).toBe(betrag);
  });
});
