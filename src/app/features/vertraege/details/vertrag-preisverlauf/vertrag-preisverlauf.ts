import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Preispunkt, VertragUnterbrechungAntwort } from '../../../../core/api/api';
import { achsenGrenzen, Dezimal, dezimalLage } from '../../../../core/dezimal/dezimal';
import { geldText } from '../../../../shared/format/betrag.pipe';
import { datumText } from '../../../../shared/format/datum.pipe';
import { Schluessel } from '../../../../core/sprache/schluessel';
import { aktuelleDarstellung } from '../../vertrag-texte';
import { TextPipe } from '../../../../core/sprache/text.pipe';

type Preispunktart = Preispunkt['art'];

/** Höhe der Zeichenfläche in px; die Breite folgt dem Platz (viewBox 0–100). */
const HOEHE = 150;
/** Oben und unten bleibt Platz für die Punkte. */
const OBEN = 20;
const UNTEN = 135;
/** Abstand der Zeichenfläche vom oberen Rand des Kastens, für die Beträge an der Achse. */
const RAND = 20;

const HOECHSTENS_JAHRE = 6;

/** Heute im Browser als ISO-Datum; nur für die Lage der Linie „heute“ (Darstellung). */
function heuteIso(): string {
  const jetzt = new Date();
  return new Date(Date.UTC(jetzt.getFullYear(), jetzt.getMonth(), jetzt.getDate()))
    .toISOString()
    .slice(0, 10);
}

function tag(iso: string): number {
  return Date.parse(`${iso}T00:00:00Z`);
}

function plusMonate(zeit: number, monate: number): number {
  const d = new Date(zeit);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + monate, d.getUTCDate());
}

/** Ein Tag in ms; die Fläche einer Unterbrechung reicht bis zum Ende ihres letzten Tages. */
const TAG = 24 * 60 * 60 * 1000;

const runden = (n: number) => Math.round(n * 100) / 100;

/** Bis heute: gezahlt oder errechnet; die Linie ist dort durchgezogen. */
const bisHeute = (art: Preispunktart) => art === 'GEZAHLT' || art === 'ERRECHNET';

const ZUSATZ: Record<Preispunktart, Schluessel | null> = {
  GEZAHLT: null,
  ERRECHNET: 'gemeinsam.preisart.ERRECHNET',
  ANGEKUENDIGT: 'gemeinsam.preisart.ANGEKUENDIGT',
  PROGNOSE: 'gemeinsam.preisart.PROGNOSE',
};

interface Zeichnung {
  gitter: string;
  heute: string;
  heuteX: number;
  gezahlt: string;
  zukunft: string;
  punkte: { x: number; y: number; gezahlt: boolean; errechnet: boolean }[];
  /** Ob es Punkte {@code ERRECHNET} gibt; dann erklärt die Legende sie. */
  mitErrechneten: boolean;
  /** Unterbrechungen als Fläche, Lage und Breite in Prozent der Breite. */
  pausen: { x: number; breite: number }[];
  jahre: { x: number; text: string }[];
  achse: { y: number; text: string }[];
}

/**
 * Preisverlauf als Treppe (Details, Tab Preisverlauf): bis heute durchgezogen, danach angekündigt und
 * Prognose gestrichelt. Errechnete Stufen (seit dem letzten Speichern fällig) liegen auf der
 * durchgezogenen Linie, ihr Punkt ist offen. Die Punkte und ihre Art kommen vom Backend (ADR 0010), hier wird nur
 * gezeichnet. Die Linie „heute“ steht nach dem Datum des Browsers, liegt aber nie vor dem letzten
 * gezahlten oder hinter dem ersten künftigen Punkt. Unterbrechungen liegen als schraffierte Fläche
 * darüber; die Linie läuft durch, denn Preise gelten nach Kalender weiter.
 */
@Component({
  selector: 'app-vertrag-preisverlauf',
  imports: [TextPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './vertrag-preisverlauf.html',
  styleUrl: './vertrag-preisverlauf.scss',
})
export class VertragPreisverlauf {
  private readonly darstellung = aktuelleDarstellung();

  /** Mindestens zwei, sortiert nach {@code ab}. */
  readonly punkte = input.required<Preispunkt[]>();
  /** Die des Vertrags; die Beträge der Punkte sind Dezimal-Strings darin. */
  readonly waehrung = input.required<string>();
  readonly heute = input<string>(heuteIso());
  readonly unterbrechungen = input<Pick<VertragUnterbrechungAntwort, 'von' | 'bis'>[]>([]);

  protected readonly hoehe = HOEHE;

  /** Textalternative: alle Punkte mit Datum, Betrag und Art. */
  protected readonly beschreibung = computed(() => {
    const { text, format } = this.darstellung();
    const punkte = this.punkte().map(({ ab, betrag, art }) => {
      const punkt = text('vertrag.preisverlauf.punkt', {
        datum: datumText(ab, format),
        betrag: geldText(betrag, this.waehrung(), format),
      });
      const zusatz = ZUSATZ[art];
      return zusatz ? `${punkt} (${text(zusatz)})` : punkt;
    });
    return text('vertrag.preisverlauf.beschreibung', { punkte: punkte.join(', ') });
  });

  protected readonly zeichnung = computed<Zeichnung>(() => {
    const punkte = this.punkte().map((p) => ({ ...p, zeit: tag(p.ab) }));
    const heute = tag(this.heute());
    const t0 = punkte[0].zeit;
    // Mindestens sechs Monate nach dem ersten Punkt, die Spanne ist nie 0.
    const t1 = plusMonate(Math.max(punkte[punkte.length - 1].zeit, heute), 6);
    const spanne = t1 - t0;

    // Beträge bleiben Dezimal-Strings; nur die Lage auf der Achse ist eine Zahl (#325).
    const { min, max } = achsenGrenzen(punkte.map(({ betrag }) => betrag));
    const x = (zeit: number) => runden(Math.max(0, Math.min(100, ((zeit - t0) / spanne) * 100)));
    const y = (wert: Dezimal) => runden(UNTEN - dezimalLage(wert, min, max) * (UNTEN - OBEN));

    // Grenze zwischen durchgezogen und gestrichelt: heute, aber passend zur Art der Punkte.
    const letzterGezahlt = punkte.filter(({ art }) => bisHeute(art)).at(-1)?.zeit ?? t0;
    const ersterKuenftig = punkte.find(({ art }) => !bisHeute(art))?.zeit ?? t1;
    const grenze = Math.min(Math.max(heute, letzterGezahlt), ersterKuenftig);

    const preisAm = (zeit: number) =>
      punkte.reduce((wert, p) => (p.zeit <= zeit ? p.betrag : wert), punkte[0].betrag);
    const treppe = (von: number, bis: number) => {
      if (bis <= von) {
        return '';
      }
      let wert = preisAm(von);
      let pfad = `M${x(von)} ${y(wert)}`;
      for (const p of punkte) {
        if (p.zeit > von && p.zeit <= bis) {
          pfad += ` L${x(p.zeit)} ${y(wert)} L${x(p.zeit)} ${y(p.betrag)}`;
          wert = p.betrag;
        }
      }
      return `${pfad} L${x(bis)} ${y(wert)}`;
    };

    const ersteJahr = new Date(t0).getUTCFullYear() + 1;
    const letzteJahr = new Date(t1).getUTCFullYear();
    const schritt = Math.max(1, Math.ceil((letzteJahr - ersteJahr + 1) / HOECHSTENS_JAHRE));
    const jahre = [];
    for (let jahr = ersteJahr; jahr <= letzteJahr; jahr += schritt) {
      const lage = x(Date.UTC(jahr, 0, 1));
      if (lage > 3 && lage < 97) {
        jahre.push({ x: lage, text: String(jahr) });
      }
    }

    const pausen = this.unterbrechungen().map(({ von, bis }) => {
      const links = x(tag(von));
      // Mindestens ein halbes Prozent, damit auch eine kurze sichtbar bleibt.
      return { x: links, breite: runden(Math.max(x(tag(bis) + TAG) - links, 0.5)) };
    });

    const heuteX = x(grenze);
    return {
      gitter: `M0 ${y(min)} H100 M0 ${y(max)} H100`,
      heute: `M${heuteX} 6 V${HOEHE - 5}`,
      heuteX,
      gezahlt: treppe(t0, grenze),
      zukunft: treppe(grenze, t1),
      punkte: punkte.map((p) => ({
        x: x(p.zeit),
        y: y(p.betrag),
        gezahlt: p.art === 'GEZAHLT',
        errechnet: p.art === 'ERRECHNET',
      })),
      mitErrechneten: punkte.some(({ art }) => art === 'ERRECHNET'),
      pausen,
      jahre,
      achse: [max, min].map((wert) => ({
        y: runden(RAND + y(wert)),
        text: geldText(wert, this.waehrung(), this.darstellung().format),
      })),
    };
  });
}
