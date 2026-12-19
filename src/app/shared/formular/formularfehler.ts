import { computed, signal } from '@angular/core';
import { Feldfehler } from '../../core/api/api';
import { feldfehlerText } from '../../core/fehler/feldfehler-texte';
import { problemFelder } from '../../core/fehler/problem';
import { TextFunktion } from '../../core/sprache/schluessel';

export interface FormularfehlerOptionen<F extends string> {
  /**
   * Prüft die aktuellen Eingaben, meist {@code anfragePruefen()} mit der Anfrage, die das Formular senden würde,
   * dazu Eingaben, die sich nicht lesen lassen (z. B. „abc“ als Betrag). Pfade wie im Feldfehler des Backends.
   */
  pruefen: () => readonly Feldfehler[];
  /** Das Formularfeld zum Pfad eines Feldfehlers ({@code preise[2].gueltigAb}); ohne Feld {@code undefined}. */
  feld: (pfad: string) => F | undefined;
  /** Eigener Text des Formulars für einen Fehler an diesem Feld; sonst der allgemeine aus {@code core/fehler}. */
  text?: (feld: F, fehler: Feldfehler) => string | null | undefined;
  /**
   * Format für Zahlen und Daten in den allgemeinen Texten (Grenzen), meist {@code FormatZustand.aktuell}; ein
   * Signal, damit ein Wechsel die Texte neu schreibt. Ohne {@code de-DE}.
   */
  format?: () => string;
  /** Texte der Übersetzung, meist {@code SpracheZustand.text}; ein Wechsel der Sprache schreibt die Fehler neu. */
  uebersetzen: TextFunktion;
}

/**
 * Fehler eines Formulars, für alle Formulare gleich (ADR 0025 im Backend):
 * <ul>
 *   <li>Ein Feld wird geprüft, wenn man es nach einer Änderung verlässt; Felder, die man nur durchläuft,
 *   bleiben ohne Fehler.</li>
 *   <li>Hat ein Feld einen Fehler, prüft jede Änderung es sofort neu: Der Fehler verschwindet, sobald das Feld
 *   passt, und wechselt den Text bei einer anderen Regel.</li>
 *   <li>Beim Absenden werden alle Felder geprüft. Die Fehlerbox ({@link hinweis}) erscheint erst dann, mit einem
 *   Satz; die Texte stehen an den Feldern, den Fokus setzt {@link fehlerFokussieren}.</li>
 *   <li>Fehler des Backends ({@link antwort}) werden über ihren Pfad den Feldern zugeordnet, auch Regeln über
 *   mehrere Felder; sie verschwinden, wenn man das Feld ändert.</li>
 *   <li>Fehler einer Vorschau beim Tippen ({@link vorschau}) stehen ebenso an den Feldern, aber ohne Fehlerbox; tippt
 *   man gerade in einem Feld, kommen neue erst, wenn man es verlässt.</li>
 *   <li>Ein Fehler ohne Feld (z. B. Server nicht erreichbar) kommt nicht ins Formular: Die Seite meldet ihn als
 *   Fehler-Toast mit {@code fehlerText()} aus {@code core/fehler}.</li>
 * </ul>
 * Geprüft werden nur Feldregeln aus der OpenAPI und was das Formular selbst nicht lesen kann; Regeln über mehrere
 * Felder meldet nur das Backend.
 */
export class Formularfehler<F extends string> {
  /** Felder, die seit dem Öffnen geändert wurden; nur sie prüft {@link verlassen}. */
  private readonly bearbeitet = new Set<F>();
  private readonly eigene = signal<ReadonlyMap<F, Feldfehler>>(new Map());
  private readonly vomServer = signal<ReadonlyMap<F, Feldfehler>>(new Map());
  private readonly ausVorschau = signal<ReadonlyMap<F, Feldfehler>>(new Map());
  /** Fehler der letzten Vorschau, die noch warten, bis man das Feld verlässt, in dem man tippt. */
  private vorschauWartend: ReadonlyMap<F, Feldfehler> | null = null;
  /** Felder, die seit dem letzten Verlassen geändert wurden. */
  private readonly offen = new Set<F>();
  private readonly abgesendet = signal(false);

  constructor(private readonly optionen: FormularfehlerOptionen<F>) {}

  /** Text je Feld mit Fehler; der des Backends (Speichern vor Vorschau) vor dem eigenen. */
  readonly texte = computed<ReadonlyMap<F, string>>(() => {
    const texte = new Map<F, string>();
    for (const quelle of [this.vomServer(), this.ausVorschau(), this.eigene()]) {
      for (const [feld, fehler] of quelle) {
        if (!texte.has(feld)) {
          texte.set(
            feld,
            this.optionen.text?.(feld, fehler) ??
              feldfehlerText(fehler, this.optionen.uebersetzen, this.optionen.format?.()),
          );
        }
      }
    }
    return texte;
  });

  /** Text der Fehlerbox: nach dem Absenden, solange Felder Fehler haben (die Texte stehen dort), sonst {@code null}. */
  readonly hinweis = computed(() =>
    this.abgesendet() && this.texte().size
      ? this.optionen.uebersetzen('gemeinsam.fehler.markierteFelder')
      : null,
  );

  text(feld: F): string | null {
    return this.texte().get(feld) ?? null;
  }

  /** Das Feld hat sich geändert: Fehler des Backends daran verschwindet, ein eigener wird neu geprüft. */
  geaendert(feld: F): void {
    this.bearbeitet.add(feld);
    this.offen.add(feld);
    if (this.vomServer().has(feld)) {
      this.vomServer.update((fehler) => ohne(fehler, [feld]));
    }
    if (this.ausVorschau().has(feld)) {
      this.ausVorschau.update((fehler) => ohne(fehler, [feld]));
    }
    // Galt dem Wert vor dieser Änderung; die nächste Vorschau meldet ihn neu.
    if (this.vorschauWartend?.has(feld)) {
      this.vorschauWartend = ohne(this.vorschauWartend, [feld]);
    }
    if (this.eigene().has(feld)) {
      this.feldPruefen(feld);
    }
  }

  /** Das Feld verliert den Fokus: geprüft, wenn es seit dem Öffnen geändert wurde. */
  verlassen(feld: F): void {
    this.offen.delete(feld);
    if (this.bearbeitet.has(feld)) {
      this.feldPruefen(feld);
    }
    if (this.vorschauWartend) {
      this.ausVorschau.set(this.vorschauWartend);
      this.vorschauWartend = null;
    }
  }

  /** Prüft alle Felder; {@code true}, wenn keines einen Fehler hat und das Formular senden darf. */
  absenden(): boolean {
    this.abgesendet.set(true);
    const fehler = this.zuordnen(this.optionen.pruefen());
    this.eigene.set(fehler);
    return fehler.size === 0;
  }

  /**
   * Fehlerantwort des Backends: {@code felder} an die Felder. {@code false}, wenn kein Fehler zu einem Feld passt;
   * dann meldet die Seite ihn als Fehler-Toast. Einen Code ohne {@code felder}, der zu einem Feld gehört (z. B.
   * {@code EMAIL_BEREITS_VERGEBEN}), gibt die Seite selbst als {@code felder} an.
   */
  antwort(error: unknown, felder: readonly Feldfehler[] = problemFelder(error)): boolean {
    const fehler = this.zuordnen(felder);
    this.abgesendet.set(true);
    this.vomServer.set(fehler);
    return fehler.size > 0;
  }

  /**
   * Feldfehler einer Vorschau, die das Backend beim Tippen prüft (leer, wenn sie passt); sie ersetzen die der
   * vorigen. Ohne Fehlerbox, die kommt erst beim Absenden. Tippt man gerade in {@code fokus} (seit dem letzten
   * Verlassen geändert), warten neue Fehler, bis man es verlässt; Fehler, die nicht mehr gemeldet werden,
   * verschwinden sofort.
   */
  vorschau(felder: readonly Feldfehler[], fokus?: F): void {
    const fehler = this.zuordnen(felder);
    if (fokus === undefined || !this.offen.has(fokus)) {
      this.vorschauWartend = null;
      this.ausVorschau.set(fehler);
      return;
    }
    this.vorschauWartend = fehler;
    this.ausVorschau.update((bisher) => new Map([...bisher].filter(([feld]) => fehler.has(feld))));
  }

  /** Felder, die nicht mehr zu sehen sind, verlieren ihre Fehler. */
  entfernen(felder: readonly F[]): void {
    for (const feld of felder) {
      this.bearbeitet.delete(feld);
      this.offen.delete(feld);
    }
    this.eigene.update((fehler) => ohne(fehler, felder));
    this.vomServer.update((fehler) => ohne(fehler, felder));
    this.ausVorschau.update((fehler) => ohne(fehler, felder));
    if (this.vorschauWartend) {
      this.vorschauWartend = ohne(this.vorschauWartend, felder);
    }
  }

  /**
   * Felder umbenennen, z. B. wenn eine Zeile einer Liste entfernt wird und die übrigen nachrücken;
   * {@code null} entfernt das Feld.
   */
  umbenennen(neu: (feld: F) => F | null): void {
    for (const menge of [this.bearbeitet, this.offen]) {
      const alt = [...menge];
      menge.clear();
      for (const feld of alt) {
        const name = neu(feld);
        if (name) {
          menge.add(name);
        }
      }
    }
    this.eigene.update((fehler) => umbenannt(fehler, neu));
    this.vomServer.update((fehler) => umbenannt(fehler, neu));
    this.ausVorschau.update((fehler) => umbenannt(fehler, neu));
    if (this.vorschauWartend) {
      this.vorschauWartend = umbenannt(this.vorschauWartend, neu);
    }
  }

  private feldPruefen(feld: F): void {
    const fehler = this.zuordnen(this.optionen.pruefen()).get(feld);
    this.eigene.update((alle) => {
      const neu = new Map(alle);
      if (fehler) {
        neu.set(feld, fehler);
      } else {
        neu.delete(feld);
      }
      return neu;
    });
  }

  /** Je Feld der erste Fehler, in der Reihenfolge der Liste; Fehler ohne Feld fehlen. */
  private zuordnen(felder: readonly Feldfehler[]): ReadonlyMap<F, Feldfehler> {
    const fehler = new Map<F, Feldfehler>();
    for (const eintrag of felder) {
      const feld = eintrag.feld ? this.optionen.feld(eintrag.feld) : undefined;
      if (feld && !fehler.has(feld)) {
        fehler.set(feld, eintrag);
      }
    }
    return fehler;
  }
}

function ohne<F, W>(fehler: ReadonlyMap<F, W>, felder: readonly F[]): ReadonlyMap<F, W> {
  return new Map([...fehler].filter(([feld]) => !felder.includes(feld)));
}

function umbenannt<F, W>(fehler: ReadonlyMap<F, W>, neu: (feld: F) => F | null): ReadonlyMap<F, W> {
  const ergebnis = new Map<F, W>();
  for (const [feld, wert] of fehler) {
    const name = neu(feld);
    if (name && !ergebnis.has(name)) {
      ergebnis.set(name, wert);
    }
  }
  return ergebnis;
}

/**
 * Fokus aufs erste Feld mit Fehler ({@code aria-invalid="true"}) in {@code wurzel}; gibt es keines (z. B. ein Fehler
 * an einem Feld, das ausgeblendet ist), auf die Fehlerbox ({@code data-fehlerbox}, mit {@code tabindex="-1"}).
 */
export function fehlerFokussieren(wurzel: HTMLElement): void {
  const ziel =
    wurzel.querySelector<HTMLElement>('[aria-invalid="true"]') ??
    wurzel.querySelector<HTMLElement>('[data-fehlerbox]');
  ziel?.focus();
}

let gedrueckt = false;
let wartend: (() => void)[] = [];
const verfolgt = new WeakSet<Document>();

/**
 * Merkt sich, ob eine Maus- oder Fingertaste gedrückt ist. Muss vor dem ersten Drücken laufen: Verlässt man das erste
 * Feld gerade mit dem Klick auf „Speichern“, wäre {@code pointerdown} sonst schon vorbei (in Safari ging der Klick
 * dann daneben). Darum beim Laden des Moduls für {@code document}.
 */
export function klicksVerfolgen(dokument: Document): void {
  if (verfolgt.has(dokument)) {
    return;
  }
  verfolgt.add(dokument);
  dokument.addEventListener('pointerdown', () => (gedrueckt = true), true);
  const loslassen = () =>
    // Erst nach click, das im selben Task auf pointerup folgt.
    setTimeout(() => {
      gedrueckt = false;
      const aufrufe = wartend;
      wartend = [];
      aufrufe.forEach((a) => a());
    });
  dokument.addEventListener('pointerup', loslassen, true);
  dokument.addEventListener('pointercancel', loslassen, true);
}

if (typeof document !== 'undefined') {
  klicksVerfolgen(document);
}

/**
 * Ruft {@code aufruf} auf, wenn ein Feld verlassen wird; während eine Maus- oder Fingertaste gedrückt ist erst nach
 * dem Klick. Sonst verschiebt ein Fehlertext, der beim Verlassen erscheint, das Layout zwischen Drücken und Loslassen,
 * und der Klick (z. B. auf „Speichern“) geht daneben.
 */
export function nachDemKlick(aufruf: () => void, dokument: Document = document): void {
  klicksVerfolgen(dokument);
  if (gedrueckt) {
    wartend.push(aufruf);
  } else {
    aufruf();
  }
}
