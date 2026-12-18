import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { VertragAntwort } from '../../../../core/api/api';
import { dezimalVergleichen } from '../../../../core/dezimal/dezimal';
import { FormatZustand } from '../../../../core/sprache/format-zustand';
import { BetragPipe, geldText } from '../../../../shared/format/betrag.pipe';
import { datumText } from '../../../../shared/format/datum.pipe';
import { Chip } from '../../../../shared/chip/chip';
import { VertragChip, VertragChips } from '../vertrag-chips/vertrag-chips';
import {
  kategorieText,
  kuendigungAnzeige,
  laufzeitZeile,
  prozentText,
  vertragName,
  vorbei,
  ZAHLWEISE_TEXT,
} from '../../vertrag-texte';

/** Ab hier gibt es „…“ und Rechtsklick; darunter öffnet ein Tippen die Details mit allen Aktionen. */
const DESKTOP = '(min-width: 901px)';

let letzteZeile = 0;

/**
 * Eine Zeile der Vertragsliste; Werte kommen vom Backend. Ein Klick auf die Zeile öffnet die Details.
 * Am Desktop gibt es dazu ein Kontextmenü über „…“ oder Rechtsklick.
 */
@Component({
  selector: 'app-vertrag-zeile',
  imports: [BetragPipe, Chip, VertragChips],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './vertrag-zeile.html',
  styleUrl: './vertrag-zeile.scss',
})
export class VertragZeile {
  private readonly format = inject(FormatZustand).aktuell;
  private readonly injector = inject(Injector);

  readonly vertrag = input.required<VertragAntwort>();
  /** Die Details dieses Vertrags sind offen. */
  readonly offen = input(false);
  /** Die Anfrage zum Löschen läuft. */
  readonly loescht = input(false);

  readonly details = output();
  readonly bearbeiten = output();
  readonly wiederaufnehmen = output();
  readonly loeschen = output();

  protected readonly menueId = `zeilenmenue-${++letzteZeile}`;
  protected readonly menueOffen = signal(false);

  private readonly menue = viewChild<ElementRef<HTMLElement>>('menue');
  private readonly mehrKnopf = viewChild.required<ElementRef<HTMLButtonElement>>('mehrKnopf');

  protected readonly name = computed(() => vertragName(this.vertrag()));
  protected readonly beendet = computed(() => vorbei(this.vertrag().berechnet));
  protected readonly wiederaufnehmbar = computed(() => !!this.vertrag().berechnet.wiederaufnahme);
  protected readonly kuendigung = computed(() =>
    kuendigungAnzeige(this.vertrag().berechnet.kuendigung, this.format()),
  );

  protected readonly meta = computed(() => {
    const v = this.vertrag();
    return [
      v.bezeichnung ? v.anbieter : '',
      kategorieText(v.kategorie),
      v.vertragsnummer ? `Nr. ${v.vertragsnummer}` : '',
    ]
      .filter(Boolean)
      .join(' · ');
  });

  /** „jährlich · 48,90 €/Monat“; bei monatlicher Zahlung ohne Umrechnung. */
  protected readonly zahlweise = computed(() => {
    const { zahlweise, berechnet, waehrung } = this.vertrag();
    const text = ZAHLWEISE_TEXT[zahlweise];
    return zahlweise === 'MONATLICH'
      ? text
      : `${text} · ${geldText(berechnet.kostenProMonat, waehrung, this.format())}/Monat`;
  });

  protected readonly laufzeit = computed(() => laufzeitZeile(this.vertrag(), this.format()));

  /**
   * „Preis ↑ ab 01.01.2027“ (der Pfeil vergleicht nur die beiden Beträge des Backends) und bei
   * geteilten Verträgen „Anteil 50 %“, wie das Backend nur unter 100 %.
   */
  protected readonly chips = computed(() => {
    const { betrag, anteilProzent, berechnet } = this.vertrag();
    const chips: VertragChip[] = [];
    const aenderung = berechnet.naechstePreisaenderung;
    if (aenderung) {
      const pfeil = dezimalVergleichen(aenderung.betrag, betrag) < 0 ? '↓' : '↑';
      const prognose = aenderung.art === 'PROGNOSE' ? ' (Prognose)' : '';
      chips.push({
        text: `Preis ${pfeil} ab ${datumText(aenderung.ab, this.format())}${prognose}`,
        ton: 'warnung',
      });
    }
    if (berechnet.eigenerAnteil && anteilProzent !== null) {
      chips.push({ text: `Anteil ${prozentText(anteilProzent, this.format())} %`, ton: 'info' });
    }
    return chips;
  });

  protected menueUmschalten(): void {
    if (this.menueOffen()) {
      this.menueSchliessen();
    } else {
      this.menueOeffnen();
    }
  }

  /** Rechtsklick wie „…“; bis 900 px bleibt das Menü des Browsers. */
  protected kontextmenue(event: MouseEvent): void {
    if (!matchMedia(DESKTOP).matches) {
      return;
    }
    event.preventDefault();
    this.menueOeffnen();
  }

  protected menueSchliessen(fokus = true): void {
    this.menueOffen.set(false);
    if (fokus) {
      this.mehrKnopf().nativeElement.focus();
    }
  }

  protected waehlen(aktion: 'details' | 'bearbeiten' | 'wiederaufnehmen' | 'loeschen'): void {
    this.menueSchliessen();
    this[aktion].emit();
  }

  /** Pfeiltasten, Pos1 und Ende wandern durch die Einträge, Esc schließt, Tab verlässt das Menü. */
  protected menueTaste(event: KeyboardEvent): void {
    const eintraege = [
      ...(this.menue()?.nativeElement.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []),
    ];
    const aktuell = eintraege.indexOf(document.activeElement as HTMLElement);
    const ziel: Record<string, number> = {
      ArrowDown: (aktuell + 1) % eintraege.length,
      ArrowUp: (aktuell - 1 + eintraege.length) % eintraege.length,
      Home: 0,
      End: eintraege.length - 1,
    };
    if (event.key in ziel) {
      event.preventDefault();
      eintraege[ziel[event.key]]?.focus();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      this.menueSchliessen();
    } else if (event.key === 'Tab') {
      this.menueSchliessen(false);
    }
  }

  private menueOeffnen(): void {
    this.menueOffen.set(true);
    afterNextRender(
      () => this.menue()?.nativeElement.querySelector<HTMLElement>('[role="menuitem"]')?.focus(),
      { injector: this.injector },
    );
  }
}
