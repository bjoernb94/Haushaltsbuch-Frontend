import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Preiszeilenart, VertragVorschauPreisAntwort, Waehrung } from '../../../../core/api/api';
import { Chip, ChipTon } from '../../../../shared/chip/chip';
import { geldText } from '../../../../shared/format/betrag.pipe';
import { datumText } from '../../../../shared/format/datum.pipe';
import { Zahleingabe, zahlEingabeText } from '../../../../shared/format/zahl-eingabe';
import { ZahlFeld } from '../../../../shared/formular/zahl-feld';
import { waehrungStellen } from '../../../../core/waehrung/waehrung';
import {
  Abschnitt,
  gruppenText,
  gruppieren,
  MitIndex,
  neuHinweisText,
} from '../../automatische-preise';
import { Schluessel } from '../../../../core/sprache/schluessel';
import { aktuelleDarstellung, AUTOMATISCH_TEXT, PREISZEILE_ETIKETT } from '../../vertrag-texte';
import { preisFeld, PreisEingabeFeld, PreisWerte, VertragFeld } from '../vertrag-werte';
import { TextPipe } from '../../../../core/sprache/text.pipe';

export type PreisZeile = FormGroup<{
  gueltigAb: FormControl<string>;
  betrag: FormControl<Zahleingabe>;
  automatisch: FormControl<boolean>;
}>;

/** Ton des Etiketts je Art aus der Vorschau, wie im Canvas: „aktuell“ grün, künftige gelb. */
const ETIKETT_TON: Record<Preiszeilenart, ChipTon> = {
  FRUEHER: 'neutral',
  AKTUELL: 'erfolg',
  ANGEKUENDIGT: 'warnung',
};

/** Schlüssel eines geladenen Preises, um Änderungen an automatischen Preisen zu erkennen. */
export function preisSchluessel({ gueltigAb, betrag }: Pick<PreisWerte, 'gueltigAb' | 'betrag'>) {
  return `${gueltigAb}|${betrag}`;
}

/**
 * Liste „Preise“ im Tab Preisverlauf des Vertragsformulars. Die erste Zeile ist der Betrag aus dem Tab Kosten (derselbe Wert), ihr Datum der Vertragsbeginn;
 * sie lässt sich nicht entfernen. Zeilen und Fehler gehören dem Formular, das auch hinzufügt und
 * entfernt; IDs: {@code <idPrefix>-preise-erster-<feld>}, sonst {@code <idPrefix>-preise-<i>-<feld>}.
 * <p>
 * Automatische Preise (ADR 0022) tragen ein Kennzeichen, solange sie dem geladenen Stand entsprechen;
 * ob das Kennzeichen nach einer Änderung bleibt, entscheidet erst das Backend beim Speichern. Viele
 * hintereinander sind zusammengeklappt, außer eine von ihnen hat einen Fehler.
 * <p>
 * Aus der Vorschau kommen die Etiketten „aktuell“ und „angekündigt“ (an der Zeile
 * mit demselben Datum, bei eingeklappter Gruppe an der Gruppe) und die Stufen, die erst das Speichern
 * anlegt ({@code neu}): ein Hinweis an der Stelle, an der danach ihre Gruppe steht, die aktuelle von
 * ihnen darunter als Zeile, die sich nicht ändern lässt. Sie gehören nicht zu den Zeilen des Formulars.
 */
@Component({
  selector: 'app-vertrag-preisliste',
  imports: [NgTemplateOutlet, ReactiveFormsModule, Chip, ZahlFeld, TextPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './vertrag-preisliste.html',
  styleUrl: './vertrag-preisliste.scss',
})
export class VertragPreisliste {
  /** Der Betrag ab Vertragsbeginn: dasselbe Control wie im Tab Kosten, beide Felder zeigen jede Eingabe. */
  readonly betrag = input.required<FormControl<Zahleingabe>>();
  /** ISO-Datum, leer solange kein Vertragsbeginn eingegeben ist. */
  readonly beginn = input.required<string>();
  readonly zeilen = input.required<FormArray<PreisZeile>>();
  /** Die Werte der Zeilen, damit Kennzeichen und Gruppen den Eingaben folgen. */
  readonly werte = input.required<PreisWerte[]>();
  /** Die automatischen Preise des gespeicherten Stands, siehe {@link preisSchluessel}. */
  readonly geladen = input<ReadonlySet<string>>(new Set());
  /** Zeichen der Währung des Vertrags rechts in den Betragsfeldern, z. B. „€“. */
  readonly einheit = input.required<string>();
  /** Die gewählte Währung (Code), für die Betragsfelder und die Beträge aus der Vorschau. */
  readonly waehrung = input.required<Waehrung | ''>();
  /** Die Preise der Vorschau, samt der Stufen, die erst das Speichern anlegt. */
  readonly vorschau = input<VertragVorschauPreisAntwort[]>([]);
  readonly fehler = input.required<ReadonlyMap<VertragFeld, string>>();
  readonly idPrefix = input.required<string>();

  readonly hinzufuegen = output();
  readonly entfernen = output<number>();
  readonly geaendert = output<{ index: number; feld: PreisEingabeFeld }>();

  private readonly darstellung = aktuelleDarstellung();

  protected readonly automatischText = AUTOMATISCH_TEXT;

  protected readonly beginnText = computed(() =>
    datumText(this.beginn(), this.darstellung().format),
  );

  protected readonly abschnitte = computed<Abschnitt<PreisWerte>[]>(() =>
    gruppieren(this.werte(), (zeile) => zeile.automatisch),
  );

  /**
   * Die gespeicherten bzw. eingetragenen Preise der Vorschau nach Datum, für ihre Etiketten. Wie zuvor
   * der Preisverlauf erst ab zwei Preisen: Ein einzelner ist immer der aktuelle.
   */
  private readonly vorschauNachDatum = computed(() => {
    const preise = this.vorschau();
    const nachDatum = new Map<string, VertragVorschauPreisAntwort>();
    if (preise.length > 1) {
      preise
        .filter((preis) => !preis.neu && !nachDatum.has(preis.gueltigAb))
        .forEach((preis) => nachDatum.set(preis.gueltigAb, preis));
    }
    return nachDatum;
  });

  /** Die Stufen, die erst das Speichern anlegt. */
  protected readonly neueStufen = computed(() => this.vorschau().filter(({ neu }) => neu));

  protected readonly neuHinweis = computed(() => {
    const stufen = this.neueStufen();
    return stufen.length
      ? neuHinweisText(
          stufen.length,
          stufen[0].gueltigAb,
          stufen.at(-1)!.gueltigAb,
          this.darstellung().text,
        )
      : null;
  });

  /** Die aktuelle unter den neuen Stufen, als Zeile unter dem Hinweis. */
  protected readonly neuAktuell = computed(() => {
    const preis = this.neueStufen().find(({ art }) => art === 'AKTUELL');
    const waehrung = this.waehrung();
    return preis && waehrung
      ? {
          gueltigAb: datumText(preis.gueltigAb, this.darstellung().format),
          betrag: zahlEingabeText(
            preis.betrag,
            this.darstellung().format,
            'betrag',
            waehrungStellen(waehrung),
          ),
        }
      : null;
  });

  /**
   * Vor welchem Abschnitt der Hinweis steht: vor dem ersten, der nach der ersten neuen Stufe beginnt
   * (oder noch kein Datum hat), sonst am Ende. -1 ohne neue Stufen.
   */
  protected readonly neuStelle = computed(() => {
    const erste = this.neueStufen()[0]?.gueltigAb;
    if (!erste) {
      return -1;
    }
    const abschnitte = this.abschnitte();
    const stelle = abschnitte.findIndex((abschnitt) => {
      const ab =
        abschnitt.art === 'einzeln'
          ? abschnitt.eintrag.gueltigAb
          : abschnitt.eintraege[0].eintrag.gueltigAb;
      return !ab || ab > erste;
    });
    return stelle === -1 ? abschnitte.length : stelle;
  });

  /** Etikett aus der Vorschau für den Preis ab diesem Datum, z. B. „aktuell“, mit seinem Ton. */
  protected etikett(gueltigAb: string | undefined): { text: Schluessel; ton: ChipTon } | null {
    const preis = gueltigAb ? this.vorschauNachDatum().get(gueltigAb) : undefined;
    const text = preis && PREISZEILE_ETIKETT[preis.art];
    return text ? { text, ton: ETIKETT_TON[preis.art] } : null;
  }

  /** Schlüssel (erster Index) der aufgeklappten Gruppen. */
  private readonly aufgeklappt = signal<ReadonlySet<number>>(new Set());

  protected erstId(feld: PreisEingabeFeld | 'fehler' | 'hinweis'): string {
    return `${this.idPrefix()}-preise-erster-${feld}`;
  }

  /** Fehler am Betrag zeigt auch die erste Zeile; gezählt wird er im Tab Kosten. */
  protected readonly ersterFehler = computed(() => this.fehler().get('betrag') ?? null);

  protected id(index: number, feld: PreisEingabeFeld | 'hinweis'): string {
    return `${this.idPrefix()}-preise-${index}-${feld}`;
  }

  protected fehlerText(index: number, feld: PreisEingabeFeld): string | null {
    return this.fehler().get(preisFeld(index, feld)) ?? null;
  }

  /** Ein Fehler je Zeile: zuerst der zum Datum, dann der zum Betrag. */
  protected zeilenFehler(index: number): string | null {
    return this.fehlerText(index, 'gueltigAb') ?? this.fehlerText(index, 'betrag');
  }

  /** Text für „Entfernen“, damit Screenreader wissen, welche Zeile gemeint ist. */
  protected entfernenLabel(index: number): string {
    const ab = this.zeilen().at(index).controls.gueltigAb.value;
    const { text, format } = this.darstellung();
    return ab
      ? text('vertrag.preis.entfernenAb', { datum: datumText(ab, format) })
      : text('vertrag.preis.entfernen');
  }

  /** Automatisch und so wie geladen: nur dann steht das Kennzeichen. */
  protected unveraendertAutomatisch(index: number): boolean {
    const zeile = this.werte()[index];
    return !!zeile?.automatisch && this.geladen().has(preisSchluessel(zeile));
  }

  /** Eine geänderte automatische Stufe, nach der weitere automatische kommen. */
  protected spaetereBleiben(index: number): boolean {
    const werte = this.werte();
    return (
      !!werte[index]?.automatisch &&
      !this.unveraendertAutomatisch(index) &&
      werte.slice(index + 1).some((zeile) => zeile.automatisch)
    );
  }

  /** Für {@code aria-describedby}: Fehler und Hinweis der Zeile. */
  protected beschreibung(index: number): string | null {
    const ids = [
      this.zeilenFehler(index) ? `${this.id(index, 'gueltigAb')}-fehler` : null,
      this.spaetereBleiben(index) ? this.id(index, 'hinweis') : null,
    ].filter(Boolean);
    return ids.join(' ') || null;
  }

  /** Eine Zeile behält ihr Element, solange es ihr FormGroup gibt (Fokus beim Entfernen anderer). */
  protected spur(abschnitt: Abschnitt<PreisWerte>): unknown {
    return abschnitt.art === 'einzeln'
      ? this.zeilen().at(abschnitt.index)
      : `gruppe-${abschnitt.schluessel}`;
  }

  protected offen(abschnitt: { schluessel: number; eintraege: MitIndex<PreisWerte>[] }): boolean {
    return (
      this.aufgeklappt().has(abschnitt.schluessel) ||
      abschnitt.eintraege.some(({ index }) => !!this.zeilenFehler(index))
    );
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

  /** Eingeklappt mit dem Etikett eines ihrer Preise: „5 automatische Preise, 2022–2026 · aktuell 165,61 €“. */
  protected gruppenText(abschnitt: {
    schluessel: number;
    eintraege: MitIndex<PreisWerte>[];
  }): string {
    const { eintraege } = abschnitt;
    const { text, format } = this.darstellung();
    const gruppe = gruppenText(
      eintraege.length,
      eintraege[0].eintrag.gueltigAb,
      eintraege.at(-1)!.eintrag.gueltigAb,
      text,
    );
    if (this.offen(abschnitt)) {
      return gruppe;
    }
    const zusaetze = eintraege.flatMap(({ eintrag }) => {
      const preis = this.vorschauNachDatum().get(eintrag.gueltigAb);
      const etikett = preis && PREISZEILE_ETIKETT[preis.art];
      return etikett && this.waehrung()
        ? [`${text(etikett)} ${geldText(preis.betrag, this.waehrung(), format)}`]
        : [];
    });
    return [gruppe, ...zusaetze].join(' · ');
  }
}
