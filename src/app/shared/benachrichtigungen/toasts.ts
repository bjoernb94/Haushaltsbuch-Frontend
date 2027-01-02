import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  DOCUMENT,
  effect,
  ElementRef,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { Benachrichtigungen } from '../../core/benachrichtigungen/benachrichtigungen';
import { TextPipe } from '../../core/sprache/text.pipe';
import { FehlerId } from '../fehler-id/fehler-id';
import { ART_TEXT, MeldungSymbol } from './meldung-symbol';
import { NachrichtPipe } from './nachricht.pipe';

/**
 * Was oben steht und nicht überdeckt werden darf: die Kopfzeile bzw. die eigene Leiste einer Seite.
 * Gesucht wird die unterste sichtbare; ohne steht oben nur der Streifen der Umgebung (außerhalb PROD).
 */
const KOPF = '[data-kopf]';
const STREIFEN = 'app-root > .streifen';
/**
 * Was bis 900 px unten liegt und nicht überdeckt werden darf: Tab-Leiste und Blätter von unten. Es zählt nur, was
 * bis an den unteren Rand reicht (dasselbe Panel steht ab 641 px als Menü oben); die Tastatur kommt dazu.
 */
const FUSS = '[data-fuss]';
/** Eine Leiste, die ab 901 px oben steht, solange sie da ist (Auswahlleiste): Dann stehen die Toasts unten. */
const OBEN_BELEGT = '[data-toasts-unten]';

/**
 * Toasts oben rechts unter der Glocke, neueste oben. Sie stehen immer im selben Abstand unter der Kopfzeile, auch
 * wenn die sich bewegt (oben auf der Seite schiebt sie der Streifen der Umgebung nach unten); ohne Kopfzeile (Login,
 * Registrierung) mit etwas mehr Abstand unter dem oberen Rand. Bis 900 px unten über die volle Breite, neueste unten,
 * immer im selben Abstand über dem, was unten liegt (Tab-Leiste, Blatt, Tastatur), sonst über dem sicheren Rand: Oben
 * verdeckten sie, woran man gerade arbeitet (#377). Steht einmal in der App-Wurzel, damit die Live-Region schon vor
 * der ersten Meldung im DOM ist; Fehler als {@code alert}, sonst {@code status}. Während einer Mehrfachauswahl
 * stehen sie ab 901 px unten rechts. Eine Aktion („Rückgängig“) steht als Textknopf unter dem Text. Der Fokus bleibt, wo er ist. Maus
 * oder Fokus auf einem Toast halten seine Zeit an.
 *
 * Ist ein modaler Dialog offen, wäre alles außerhalb verdeckt und inert: Dann hängen die Toasts im obersten Dialog,
 * als Popover in der obersten Ebene, so stehen sie darüber, am Fenster ausgerichtet, und lassen sich bedienen.
 */
@Component({
  selector: 'app-toasts',
  imports: [FehlerId, MeldungSymbol, NachrichtPipe, RouterLink, TextPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './toasts.html',
  styleUrl: './toasts.scss',
  host: {
    '[class.mit-kopfzeile]': 'kante().mitKopf',
    '[style.--toasts-kante.px]': 'kante().px',
    '[class.mit-fuss]': 'fuss().mitFuss',
    '[style.--toasts-fuss.px]': 'fuss().px',
    '[class.unten]': 'unten()',
  },
})
export class Toasts {
  protected readonly benachrichtigungen = inject(Benachrichtigungen);
  protected readonly artText = ART_TEXT;

  /** Unterkante dessen, was oben steht, im Fenster. */
  protected readonly kante = signal({ px: 0, mitKopf: false });
  /** Wie weit das, was unten liegt (oder die Tastatur), in das Fenster hineinragt, vom unteren Rand gemessen. */
  protected readonly fuss = signal({ px: 0, mitFuss: false });
  /** Ab 901 px unten rechts, solange eine Mehrfachauswahl läuft ({@link OBEN_BELEGT}). */
  protected readonly unten = signal(false);

  private readonly document = inject(DOCUMENT);
  private readonly element: HTMLElement = inject(ElementRef<HTMLElement>).nativeElement;
  /** Wo die Toasts ohne Dialog stehen, solange sie in einem hängen. */
  private anker: Comment | null = null;
  /** Offene modale Dialoge in der Reihenfolge, in der sie aufgingen; der letzte liegt oben. */
  private dialoge: HTMLDialogElement[] = [];

  constructor() {
    // Vor dem Zeichnen: So erscheint ein neuer Toast gleich im Dialog, nicht erst dahinter.
    effect(() => {
      this.benachrichtigungen.toasts();
      this.platzieren();
      // Gleich an der richtigen Kante einblenden, nicht erst im nächsten Frame.
      this.unten.set(!!this.document.querySelector(OBEN_BELEGT));
    });
    // Solange Toasts stehen, in jedem Frame: So folgen sie der Kopfzeile beim Scrollen und nach einem
    // Seitenwechsel, ganz gleich, wann der Browser scrollt. Ohne Toasts gibt es nichts zu messen.
    const fenster = this.document.defaultView;
    let frame: number | undefined;
    const schritt = () => {
      this.platzieren();
      this.messen();
      frame = this.benachrichtigungen.toasts().length
        ? fenster?.requestAnimationFrame(schritt)
        : undefined;
    };
    afterRenderEffect(() => {
      if (this.benachrichtigungen.toasts().length && frame === undefined) {
        schritt();
      }
    });
    inject(DestroyRef).onDestroy(() => {
      if (frame !== undefined) {
        fenster?.cancelAnimationFrame(frame);
      }
      this.anker?.remove();
    });
  }

  /**
   * Hängt die Toasts in den obersten offenen Dialog (alle Dialoge der App öffnen mit {@code showModal()}), ohne
   * Toasts oder Dialog zurück an ihren Platz. Läuft vor jedem Zeichnen und, solange Toasts stehen, in jedem Frame:
   * So folgen sie einem Dialog, der auf- oder zugeht, auch einem, den Angular samt den Toasts aus dem DOM nimmt.
   */
  private platzieren(): void {
    const offen = [...this.document.querySelectorAll<HTMLDialogElement>('dialog[open]')];
    this.dialoge = [
      ...this.dialoge.filter((dialog) => offen.includes(dialog)),
      ...offen.filter((dialog) => !this.dialoge.includes(dialog)),
    ];
    const ziel = this.benachrichtigungen.toasts().length ? this.dialoge.at(-1) : undefined;
    const element = this.element;
    if (ziel) {
      if (element.parentNode !== ziel) {
        this.anker ??=
          element.parentNode?.insertBefore(this.document.createComment('toasts'), element) ?? null;
        this.umhaengen(() => ziel.append(element));
      }
      if (!element.matches(':popover-open')) {
        element.setAttribute('popover', 'manual');
        element.showPopover();
      }
    } else if (this.anker) {
      const anker = this.anker;
      this.anker = null;
      this.umhaengen(() => {
        if (element.matches(':popover-open')) {
          element.hidePopover();
        }
        element.removeAttribute('popover');
        anker.parentNode?.insertBefore(element, anker);
        anker.remove();
      });
    }
  }

  /** Hängt um, ohne dass Einblenden und Zeitbalken neu anfangen (umgehängt startet der Browser sie neu). */
  private umhaengen(umhaengen: () => void): void {
    // Die Zeit vorher festhalten: Umgehängt sind die alten Animationen abgebrochen.
    const zeiten = new Map(
      [...this.animationen()].map(([schluessel, animation]) => [schluessel, animation.currentTime]),
    );
    umhaengen();
    for (const [schluessel, animation] of this.animationen()) {
      const zeit = zeiten.get(schluessel);
      if (zeit !== undefined && zeit !== null) {
        animation.currentTime = zeit;
      }
    }
  }

  /** Laufende CSS-Animationen der Toasts nach Element und Name, mit ihrer Zeit. */
  private animationen(): Map<string, Animation> {
    const alle = new Map<string, Animation>();
    if (!this.element.getAnimations) {
      return alle;
    }
    const elemente = [...this.element.querySelectorAll('*')];
    for (const animation of this.element.getAnimations({ subtree: true })) {
      const ziel = (animation.effect as KeyframeEffect | null)?.target;
      const name = (animation as CSSAnimation).animationName;
      if (ziel && name) {
        alle.set(`${elemente.indexOf(ziel)}:${name}`, animation);
      }
    }
    return alle;
  }

  protected fokusRaus(event: FocusEvent, id: string): void {
    const toast = event.currentTarget as HTMLElement;
    if (!(event.relatedTarget instanceof Node && toast.contains(event.relatedTarget))) {
      this.benachrichtigungen.fortsetzen(id);
    }
  }

  private messen(): void {
    const unten = (elemente: Element[]) =>
      elemente
        .map((e) => e.getBoundingClientRect())
        .filter((r) => r.height > 0)
        .reduce((max, r) => Math.max(max, r.bottom), 0);
    const kopf = unten([...this.document.querySelectorAll(KOPF)]);
    const streifen = unten([...this.document.querySelectorAll(STREIFEN)]);
    const neu = { px: Math.round(Math.max(0, kopf, streifen)), mitKopf: kopf > 0 };
    const alt = this.kante();
    if (neu.px !== alt.px || neu.mitKopf !== alt.mitKopf) {
      this.kante.set(neu);
    }
    this.unten.set(!!this.document.querySelector(OBEN_BELEGT));
    const fuss = this.fussMessen();
    const vorher = this.fuss();
    if (fuss.px !== vorher.px || fuss.mitFuss !== vorher.mitFuss) {
      this.fuss.set(fuss);
    }
  }

  /**
   * Unten im Fenster (Layout-Viewport, an dem {@code position: fixed} hängt): die oberste Kante dessen, was bis an
   * den Rand reicht, und die der Tastatur, die {@code visualViewport} kleiner macht.
   */
  private fussMessen(): { px: number; mitFuss: boolean } {
    const fenster = this.document.defaultView;
    const hoehe = this.document.documentElement.clientHeight;
    let oben = hoehe;
    for (const element of this.document.querySelectorAll(FUSS)) {
      const r = element.getBoundingClientRect();
      if (r.height > 0 && r.bottom >= hoehe - 1) {
        oben = Math.min(oben, r.top);
      }
    }
    const sichtbar = fenster?.visualViewport;
    if (sichtbar) {
      oben = Math.min(oben, sichtbar.offsetTop + sichtbar.height);
    }
    // Ein Pixel Rundung (Bildlaufleiste, Zoom) ist noch keine Leiste.
    const px = Math.round(hoehe - oben) > 1 ? Math.round(hoehe - oben) : 0;
    return { px, mitFuss: px > 0 };
  }
}
