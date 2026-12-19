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
import { BetragPipe, geldText } from '../../../../shared/format/betrag.pipe';
import { datumText } from '../../../../shared/format/datum.pipe';
import { Chip } from '../../../../shared/chip/chip';
import { VertragChip, VertragChips } from '../vertrag-chips/vertrag-chips';
import {
  aktuelleDarstellung,
  kategorieText,
  kuendigungAnzeige,
  laufzeitZeile,
  PREISAENDERUNG_ART_TEXT,
  prozentText,
  vertragName,
  vorbei,
  ZAHLWEISE_EINHEIT,
  ZAHLWEISE_TEXT,
} from '../../vertrag-texte';
import { TextPipe } from '../../../../core/sprache/text.pipe';

/** Ab hier gibt es „…“ und Rechtsklick; darunter öffnet ein Tippen die Details mit allen Aktionen. */
const DESKTOP = '(min-width: 901px)';

let letzteZeile = 0;

/**
 * Eine Zeile der Vertragsliste; Werte kommen vom Backend. Ein Klick auf die Zeile öffnet die Details.
 * Am Desktop gibt es dazu ein Kontextmenü über „…“ oder Rechtsklick.
 */
@Component({
  selector: 'app-vertrag-zeile',
  imports: [BetragPipe, Chip, VertragChips, TextPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './vertrag-zeile.html',
  styleUrl: './vertrag-zeile.scss',
})
export class VertragZeile {
  private readonly darstellung = aktuelleDarstellung();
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
    kuendigungAnzeige(this.vertrag().berechnet.kuendigung, this.darstellung()),
  );

  protected readonly meta = computed(() => {
    const v = this.vertrag();
    const { text } = this.darstellung();
    return [
      v.bezeichnung ? v.anbieter : '',
      kategorieText(v.kategorie, text),
      v.vertragsnummer ? text('vertrag.liste.nummer', { nummer: v.vertragsnummer }) : '',
    ]
      .filter(Boolean)
      .join(' · ');
  });

  /** „jährlich · 48,90 €/Monat“; bei monatlicher Zahlung ohne Umrechnung. */
  protected readonly zahlweise = computed(() => {
    const { zahlweise, berechnet, waehrung } = this.vertrag();
    const { text, format } = this.darstellung();
    const name = text(ZAHLWEISE_TEXT[zahlweise]);
    return zahlweise === 'MONATLICH'
      ? name
      : `${name} · ${geldText(berechnet.kostenProMonat, waehrung, format)}/${text(ZAHLWEISE_EINHEIT.MONATLICH)}`;
  });

  protected readonly laufzeit = computed(() => laufzeitZeile(this.vertrag(), this.darstellung()));

  /**
   * „Preis ↑ ab 01.01.2027“ (der Pfeil vergleicht nur die beiden Beträge des Backends) und bei
   * geteilten Verträgen „Anteil 50 %“, wie das Backend nur unter 100 %.
   */
  protected readonly chips = computed(() => {
    const { betrag, anteilProzent, berechnet } = this.vertrag();
    const { text, format } = this.darstellung();
    const chips: VertragChip[] = [];
    const aenderung = berechnet.naechstePreisaenderung;
    if (aenderung) {
      const preis = text(
        dezimalVergleichen(aenderung.betrag, betrag) < 0
          ? 'vertrag.liste.preisSinkt'
          : 'vertrag.liste.preisSteigt',
        { datum: datumText(aenderung.ab, format) },
      );
      const prognose =
        aenderung.art === 'PROGNOSE' ? ` (${text(PREISAENDERUNG_ART_TEXT.PROGNOSE)})` : '';
      chips.push({
        text: preis + prognose,
        ton: 'warnung',
      });
    }
    if (berechnet.eigenerAnteil && anteilProzent !== null) {
      chips.push({
        text: text('vertrag.liste.anteil', { prozent: prozentText(anteilProzent, format) }),
        ton: 'info',
      });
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
