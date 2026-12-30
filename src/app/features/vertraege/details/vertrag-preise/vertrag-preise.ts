import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { Preiszeilenart, VertragAntwort } from '../../../../core/api/api';
import { InfoKnopf } from '../../../../shared/info-knopf/info-knopf';
import { VertragPreisverlauf } from '../vertrag-preisverlauf/vertrag-preisverlauf';
import { Abschnitt, gruppenText, gruppieren } from '../../automatische-preise';
import {
  aktuelleDarstellung,
  INFO_RUNDUNG_PROGNOSE,
  preisText,
  prognoseText,
} from '../../vertrag-texte';
import { TextPipe } from '../../../../core/sprache/text.pipe';

interface Zeile {
  ab: string;
  text: string;
  art: 'aktuell' | 'frueher' | 'prognose' | '';
  automatisch: boolean;
}

/** Klasse der Zeile nach der Art aus dem Backend; angekündigte haben keine. */
const ZEILENART: Record<Preiszeilenart, Zeile['art']> = {
  FRUEHER: 'frueher',
  AKTUELL: 'aktuell',
  ANGEKUENDIGT: '',
};

/**
 * Tab Preisverlauf der Details: Diagramm des Preisverlaufs (ab zwei Punkten), alle Preise und die
 * Prognose, sobald es mehr als den einen Preis gibt; sonst ein Hinweis mit „Preis hinzufügen“. Die
 * Preise sind {@code berechnet.preiszeilen}, so wie das Backend sie liefert: Reihenfolge und was
 * aktuell, angekündigt, automatisch oder errechnet ist, kommen von dort (ADR 0010). Viele
 * automatische Preise hintereinander sind zusammengeklappt.
 */
@Component({
  selector: 'app-vertrag-preise',
  imports: [InfoKnopf, VertragPreisverlauf, TextPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './vertrag-preise.html',
  styleUrl: './vertrag-preise.scss',
})
export class VertragPreise {
  private readonly darstellung = aktuelleDarstellung();

  readonly vertrag = input.required<VertragAntwort>();

  readonly hinzufuegen = output();

  protected readonly info = computed(() =>
    this.vertrag().berechnet.prognose.length
      ? [this.darstellung().text(INFO_RUNDUNG_PROGNOSE)]
      : [],
  );

  /** Schlüssel der aufgeklappten Gruppen automatischer Preise. */
  private readonly aufgeklappt = signal<ReadonlySet<number>>(new Set());

  private readonly zeilen = computed<Zeile[]>(() => {
    const { berechnet, waehrung } = this.vertrag();
    const { preiszeilen, prognose } = berechnet;
    if (preiszeilen.length < 2 && !prognose.length) {
      return [];
    }
    return [
      ...preiszeilen.map<Zeile>((zeile) => ({
        ab: zeile.ab,
        text: preisText(zeile, waehrung, this.darstellung()),
        art: ZEILENART[zeile.art],
        automatisch: zeile.automatisch,
      })),
      ...prognose.map<Zeile>((preis) => ({
        ab: preis.ab,
        text: prognoseText(preis, waehrung, this.darstellung()),
        art: 'prognose',
        automatisch: false,
      })),
    ];
  });

  protected readonly abschnitte = computed<Abschnitt<Zeile>[]>(() =>
    gruppieren(this.zeilen(), (zeile) => zeile.automatisch),
  );

  protected istAufgeklappt(schluessel: number): boolean {
    return this.aufgeklappt().has(schluessel);
  }

  protected umschalten(schluessel: number): void {
    this.aufgeklappt.update((offen) => {
      const neu = new Set(offen);
      if (!neu.delete(schluessel)) {
        neu.add(schluessel);
      }
      return neu;
    });
  }

  protected gruppenText(eintraege: { eintrag: Zeile }[]): string {
    return gruppenText(
      eintraege.length,
      eintraege[0].eintrag.ab,
      eintraege.at(-1)!.eintrag.ab,
      this.darstellung().text,
    );
  }
}
