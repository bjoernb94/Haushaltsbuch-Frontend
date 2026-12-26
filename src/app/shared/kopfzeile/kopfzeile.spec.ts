import { Location } from '@angular/common';
import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { ProfilAntwort } from '../../core/api/api';
import { AuthService } from '../../core/auth/auth.service';
import { HaushaltZustand } from '../../core/haushalt/haushalt-zustand';
import { Aktionen, Seitenaktionen } from '../seitenaktionen/seitenaktionen';
import { kopfAusrichten, Kopfzeile } from './kopfzeile';

const MAX: ProfilAntwort = {
  vorname: 'Max',
  name: 'Muster',
  email: 'max@beispiel.de',
  sprache: 'de',
  format: 'de-DE',
  version: 0,
};

describe('Kopfzeile', () => {
  const nutzer = signal<ProfilAntwort | null>(MAX);
  const sitzungBekannt = signal(true);

  beforeEach(async () => {
    nutzer.set(MAX);
    sitzungBekannt.set(true);
    await TestBed.configureTestingModule({
      imports: [Kopfzeile],
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            nutzer,
            angemeldet: computed(() => !!nutzer()),
            sitzungBekannt,
          },
        },
        { provide: HaushaltZustand, useValue: { ohneHaushalt: signal(false) } },
      ],
    }).compileComponents();
  });

  async function kopfzeile(aktionen?: Aktionen, variante: 'app' | 'einfach' = 'einfach') {
    if (aktionen) {
      TestBed.inject(Seitenaktionen).melden(signal(aktionen));
    }
    const fixture = TestBed.createComponent(Kopfzeile);
    fixture.componentRef.setInput('variante', variante);
    await fixture.whenStable();
    return { fixture, element: fixture.nativeElement as HTMLElement };
  }

  it('zeigt ohne gemeldete Aktionen nur Logo, Glocke und Nutzermenü', async () => {
    const { element } = await kopfzeile();
    expect(element.querySelector('.logo')?.textContent).toContain('Haushaltsbuch');
    expect(element.querySelector('app-glocke')?.nextElementSibling?.tagName).toBe(
      'APP-NUTZERMENUE',
    );
    expect(element.querySelector('.nutzer-knopf')).not.toBeNull();
    expect(element.querySelector('a')).toBeNull();
    expect(element.querySelector('h1')).toBeNull();
  });

  it('zeigt in der Shell den Titel als h1 statt des Logos', async () => {
    const { element } = await kopfzeile({ titel: 'Verträge' }, 'app');
    expect(element.querySelector('.logo')).toBeNull();
    expect(element.querySelector('h1')?.textContent).toBe('Verträge');
    expect(element.querySelector('.pfad')).toBeNull();
  });

  it('zeigt den Pfad vor dem Titel und geht auf Wunsch im Verlauf zurück', async () => {
    const back = vi.spyOn(TestBed.inject(Location), 'back').mockImplementation(() => undefined);
    const { element } = await kopfzeile(
      {
        titel: 'Profil',
        pfad: { ziel: '/einstellungen', label: null, text: 'Einstellungen', verlauf: true },
      },
      'app',
    );
    const pfad = element.querySelector<HTMLAnchorElement>('a.pfad')!;
    expect(pfad.textContent).toBe('Einstellungen');
    expect(pfad.getAttribute('href')).toBe('/einstellungen');
    expect(element.querySelector('.titel')?.textContent?.trim()).toBe('EinstellungenProfil');

    pfad.click();
    expect(back).toHaveBeenCalledOnce();
  });

  it('richtet den Titel auf schmalen Seiten an der schmalen Spalte aus', async () => {
    const breit = await kopfzeile({ titel: 'Verträge' }, 'app');
    expect(breit.element.style.getPropertyValue('--kopf-halbe-breite')).toBe('576px');
    breit.fixture.destroy();

    const { element } = await kopfzeile({ titel: 'Einstellungen', schmal: true }, 'app');
    expect(element.style.getPropertyValue('--kopf-halbe-breite')).toBe('384px');
  });

  it('zeigt auf Impressum und Datenschutz keinen Titel', async () => {
    const { element } = await kopfzeile({ titel: 'Impressum' });
    expect(element.querySelector('h1')).toBeNull();
  });

  it('zeigt „Zurück“ zur gemeldeten Seite mit Beschriftung', async () => {
    const { element } = await kopfzeile({
      zurueck: { ziel: '/vertraege', label: 'Zurück zu Verträge' },
    });
    const zurueck = element.querySelector('a.zurueck')!;
    expect(zurueck.textContent?.trim()).toBe('Zurück');
    expect(zurueck.getAttribute('href')).toBe('/vertraege');
    expect(zurueck.getAttribute('aria-label')).toBe('Zurück zu Verträge');
  });

  it('zeigt einen eigenen Text und geht auf Wunsch im Verlauf zurück', async () => {
    const back = vi.spyOn(TestBed.inject(Location), 'back').mockImplementation(() => undefined);
    const { element } = await kopfzeile({
      zurueck: {
        ziel: '/einstellungen',
        label: 'Zurück zu Einstellungen',
        text: 'Einstellungen',
        verlauf: true,
      },
    });
    const zurueck = element.querySelector<HTMLAnchorElement>('a.zurueck')!;
    expect(zurueck.textContent?.trim()).toBe('Einstellungen');
    expect(zurueck.getAttribute('href')).toBe('/einstellungen');

    zurueck.click();
    expect(back).toHaveBeenCalledOnce();
  });

  it('zeigt die Hauptaktion als Knopf mit Tastenkürzel und als „+“', async () => {
    const { element } = await kopfzeile(
      { titel: 'Verträge', neu: { ziel: '/vertraege/neu', text: 'Neuer Vertrag', taste: 'n' } },
      'app',
    );
    const plus = element.querySelector('a.plus')!;
    expect(plus.getAttribute('href')).toBe('/vertraege/neu');
    expect(plus.getAttribute('aria-label')).toBe('Neuer Vertrag');

    const knopf = element.querySelector('a.hauptaktion')!;
    expect(knopf.getAttribute('href')).toBe('/vertraege/neu');
    expect(knopf.textContent?.trim()).toBe('Neuer Vertrag');
    expect(knopf.getAttribute('title')).toBe('Neuer Vertrag (N)');
    expect(knopf.getAttribute('aria-keyshortcuts')).toBe('n');
    expect(element.querySelector('.trenner')?.nextElementSibling?.classList).toContain('rechts');
  });

  it('zeigt die zweite Aktion als kleinen Knopf mit Symbol, bis 900 px als Symbol', async () => {
    const zweit = {
      ziel: '/finanzen/importieren',
      text: 'Importieren',
      label: 'Kontoauszüge importieren',
    };
    const { element } = await kopfzeile(
      {
        titel: 'Finanzübersicht',
        zweit,
        neu: { ziel: '/finanzen/konten/neu', text: 'Konto anlegen' },
      },
      'app',
    );
    expect(element.classList).toContain('mit-zweit');
    const knopf = element.querySelector('a.zweitaktion')!;
    expect(knopf.getAttribute('href')).toBe('/finanzen/importieren');
    expect(knopf.textContent?.trim()).toBe('Importieren');
    expect(knopf.getAttribute('aria-label')).toBe('Kontoauszüge importieren');
    const symbole = [...element.querySelectorAll('a.plus')];
    expect(symbole.map((s) => s.getAttribute('aria-label'))).toEqual([
      'Kontoauszüge importieren',
      'Konto anlegen',
    ]);
  });

  it('zeigt die zweite Aktion bis 900 px nicht als Symbol, wenn es „…“ gibt', async () => {
    const zweit = { ziel: '/x', text: 'Importieren', label: 'Kontoauszüge importieren' };
    const { element } = await kopfzeile(
      { titel: 'Konto', zweit, mehr: [{ ziel: '/x', text: 'Kontoauszüge importieren' }] },
      'app',
    );
    expect(element.querySelector('a.plus')).toBeNull();
    expect(element.querySelector('a.zweitaktion')).not.toBeNull();
  });

  it('zeigt den Zusatz hinter dem Titel', async () => {
    const { element } = await kopfzeile({ titel: 'Import', titelZusatz: 'Schritt 1 von 2' }, 'app');
    expect(element.querySelector('h1 + .zusatz')?.textContent).toBe('Schritt 1 von 2');
  });

  it('zeigt die Hauptaktion ohne Tastenkürzel ohne Tooltip', async () => {
    const { element } = await kopfzeile({ neu: { ziel: '/x', text: 'Neu' } }, 'app');
    const knopf = element.querySelector('a.hauptaktion')!;
    expect(knopf.hasAttribute('title')).toBe(false);
    expect(knopf.hasAttribute('aria-keyshortcuts')).toBe(false);
  });

  it('hebt sich, solange das Kontomenü offen ist', async () => {
    const { fixture, element } = await kopfzeile();
    expect(element.classList.contains('menue-offen')).toBe(false);

    element.querySelector<HTMLButtonElement>('.nutzer-knopf')!.click();
    await fixture.whenStable();
    expect(element.classList.contains('menue-offen')).toBe(true);

    element.querySelector<HTMLButtonElement>('.hintergrund')!.click();
    await fixture.whenStable();
    expect(element.classList.contains('menue-offen')).toBe(false);
  });

  it('hebt sich auch, solange das Meldungscenter offen ist', async () => {
    const { fixture, element } = await kopfzeile();
    element.querySelector<HTMLButtonElement>('button.glocke')!.click();
    await fixture.whenStable();
    expect(element.classList.contains('menue-offen')).toBe(true);

    element.querySelector<HTMLButtonElement>('button.glocke')!.click();
    await fixture.whenStable();
    expect(element.classList.contains('menue-offen')).toBe(false);
  });

  it('zeigt weitere Aktionen hinter „…“, hebt sich solange und navigiert zum Eintrag', async () => {
    const { fixture, element } = await kopfzeile(
      {
        titel: 'Haushaltskonto',
        mehr: [{ text: 'Konto bearbeiten', ziel: '/finanzen/konten/a/bearbeiten' }],
      },
      'app',
    );
    const navigieren = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const mehr = element.querySelector<HTMLButtonElement>('app-zeilenmenue.schmal .mehr')!;
    expect(mehr.getAttribute('aria-label')).toBe('Weitere Aktionen');
    mehr.click();
    await fixture.whenStable();
    expect(element.classList.contains('menue-offen')).toBe(true);

    const eintraege = [...element.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')];
    expect(eintraege.map((e) => e.textContent?.trim())).toEqual(['Konto bearbeiten']);
    eintraege[0].click();
    await fixture.whenStable();
    expect(navigieren).toHaveBeenCalledWith('/finanzen/konten/a/bearbeiten');
    expect(element.classList.contains('menue-offen')).toBe(false);
  });

  it('zeigt ohne weitere Aktionen kein „…“', async () => {
    const { element } = await kopfzeile({ titel: 'Konto', mehr: [] }, 'app');
    expect(element.querySelector('app-zeilenmenue')).toBeNull();
  });

  it('zeigt die Hauptaktion außerhalb der Shell nur als „+“', async () => {
    const { element } = await kopfzeile({ neu: { ziel: '/x', text: 'Neu' } });
    expect(element.querySelector('a.plus')).not.toBeNull();
    expect(element.querySelector('a.hauptaktion')).toBeNull();
    expect(element.querySelector('.trenner')).toBeNull();
  });

  it('ein Pfad ohne Angabe zum Verlauf navigiert, statt zurückzugehen', async () => {
    const back = vi.spyOn(TestBed.inject(Location), 'back').mockImplementation(() => undefined);
    const { element } = await kopfzeile(
      { titel: 'Profil', pfad: { ziel: '/einstellungen', label: null, text: 'Einstellungen' } },
      'app',
    );
    const navigiert = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    element.querySelector<HTMLAnchorElement>('a.pfad')!.click();
    expect(back).not.toHaveBeenCalled();
    expect(navigiert).toHaveBeenCalled();
  });

  it('zeigt Aktionen auch ohne Session, z. B. auf dem Impressum', async () => {
    nutzer.set(null);
    const { element } = await kopfzeile({
      zurueck: { ziel: '/login', label: 'Zurück zu Anmeldung' },
    });
    expect(element.querySelector('a.zurueck')).not.toBeNull();
    expect(element.querySelector('.nutzer-knopf')).toBeNull();
    expect(element.querySelector('app-glocke')).toBeNull();
  });

  it('zeigt auf Impressum und Datenschutz ohne Session rechts die Sprachwahl', async () => {
    nutzer.set(null);
    const { element } = await kopfzeile();
    expect(element.querySelector('.rechts app-sprachwahl')).not.toBeNull();
  });

  it('zeigt die Sprachwahl erst, wenn feststeht, dass keine Session besteht', async () => {
    nutzer.set(null);
    sitzungBekannt.set(false);
    const { fixture, element } = await kopfzeile();
    expect(element.querySelector('app-sprachwahl')).toBeNull();
    sitzungBekannt.set(true);
    await fixture.whenStable();
    expect(element.querySelector('app-sprachwahl')).not.toBeNull();
  });

  it('zeigt mit Session und in der Shell keine Sprachwahl', async () => {
    expect((await kopfzeile()).element.querySelector('app-sprachwahl')).toBeNull();
    nutzer.set(null);
    expect((await kopfzeile(undefined, 'app')).element.querySelector('app-sprachwahl')).toBeNull();
  });

  describe('kopfAusrichten', () => {
    it('lässt mit Platz eine Lücke bis zum Inhaltsrand, ohne Trennstrich', () => {
      // 1688 px Spalte: Rand 268 px; Glocke und Nutzermenü 178 px breit.
      expect(kopfAusrichten(1688, 178)).toEqual({ luecke: 268 - 24 - 178 - 8, getrennt: true });
    });

    it('stellt ohne Platz alles nebeneinander, mit Trennstrich', () => {
      expect(kopfAusrichten(1048, 178)).toEqual({ luecke: 0, getrennt: false });
      // Knapp: 24 px Abstand reichen nicht für Abstand, Strich und Abstand (25 px).
      expect(kopfAusrichten(2 * (576 + 24 + 178 + 24), 178)).toEqual({
        luecke: 0,
        getrennt: false,
      });
    });

    it('endet ohne Session am Inhaltsrand', () => {
      expect(kopfAusrichten(1688, null)).toEqual({ luecke: 244, getrennt: true });
      expect(kopfAusrichten(1000, null)).toEqual({ luecke: 0, getrennt: true });
    });

    it('richtet sich auf schmalen Seiten an der Spalte von 768 px aus', () => {
      // 1688 px Spalte, Inhalt 768 px: Rand 460 px statt 268 px.
      expect(kopfAusrichten(1688, 178, 384)).toEqual({
        luecke: 460 - 24 - 178 - 8,
        getrennt: true,
      });
      expect(kopfAusrichten(1688, null, 384)).toEqual({ luecke: 436, getrennt: true });
      // 1000 px: Die Spalte füllt die Breite nicht, Rand 116 px; für Glocke und Menü reicht es nicht.
      expect(kopfAusrichten(1000, 178, 384)).toEqual({ luecke: 0, getrennt: false });
    });
  });
});
