import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { Router, RouterLink, UrlTree } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { Glocke } from '../glocke/glocke';
import { Logo } from '../logo/logo';
import { Nutzermenue } from '../nutzermenue/nutzermenue';
import { Seitenaktionen } from '../seitenaktionen/seitenaktionen';
import { Sprachwahl } from '../sprachwahl/sprachwahl';
import { MenueEintrag, Zeilenmenue } from '../zeilenmenue/zeilenmenue';
import { ZurueckLink } from '../zurueck-link/zurueck-link';
import { TextPipe } from '../../core/sprache/text.pipe';

/** Rand der Kopfzeile und Mindestrand des Inhalts (raender.neben-seitenleiste). */
const RAND = 24;
/** Halbe Breite des Inhalts: höchstens 1152 px, mittig. */
const HALBE_BREITE = 576;
/** Halbe Breite einer schmalen Seite (Seitenaktion {@code schmal}): höchstens 768 px, mittig. */
const HALBE_BREITE_SCHMAL = 384;
/** Abstand zwischen den Teilen der Kopfzeile. */
const ABSTAND = 8;
/** Abstand, Trennstrich und Abstand zwischen Hauptaktion und Glocke. */
const MIT_TRENNER = 25;

/**
 * Wie weit der Seitenteil (Titel, Hauptaktion) vor Glocke und Nutzermenü endet, damit er bündig mit
 * dem Inhalt abschließt. Passt das nicht mit Trennstrich dazwischen, stehen beide direkt nebeneinander,
 * getrennt durch den Strich. Reine Darstellung, ab 901 px.
 * @param breite Breite der Kopfzeile
 * @param rechts Breite von Glocke und Nutzermenü, ohne Session {@code null}
 * @param halbeBreite halbe Breite des Inhalts, an dem sich der Seitenteil ausrichtet
 */
export function kopfAusrichten(
  breite: number,
  rechts: number | null,
  halbeBreite = HALBE_BREITE,
): { luecke: number; getrennt: boolean } {
  const rand = Math.max(RAND, breite / 2 - halbeBreite);
  if (rechts === null) {
    return { luecke: rand - RAND, getrennt: true };
  }
  const abstand = rand - RAND - rechts;
  return abstand >= MIT_TRENNER
    ? { luecke: abstand - ABSTAND, getrennt: true }
    : { luecke: 0, getrennt: false };
}

/**
 * Kopfzeile, sticky und durchscheinend. In der Shell (Variante {@code app}) ab 901 px mit Seitentitel,
 * Pfad und Hauptaktion der Seite (Seitenaktionen), bündig mit dem Inhalt (auch in einer schmalen Spalte,
 * Seitenaktion {@code schmal}); auf Impressum und Datenschutz
 * ({@code einfach}) mit dem Logo am linken Rand. Mit Session am rechten Rand Glocke und Nutzermenü, auf
 * Impressum und Datenschutz ohne Session die Sprachwahl (erst, wenn feststeht, dass keine besteht). Bis
 * 900 px ohne Logo und Titel, dafür mit „Zurück“, „+“ und „…“ für weitere Aktionen der Seite. Eine zweite Aktion
 * (z. B. „Importieren“) steht links neben der Hauptaktion, bis 900 px als Symbol oder, wenn es „…“ gibt, dort.
 */
@Component({
  selector: 'app-kopfzeile',
  imports: [
    TextPipe,
    Glocke,
    Logo,
    MenueEintrag,
    Nutzermenue,
    RouterLink,
    Sprachwahl,
    ZurueckLink,
    Zeilenmenue,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './kopfzeile.html',
  styleUrl: './kopfzeile.scss',
  host: {
    '[class.app]': "variante() === 'app'",
    // Die Toasts stehen darunter (shared/benachrichtigungen).
    'data-kopf': '',
    '[class.menue-offen]': 'menueOffen()',
    '[class.mit-zweit]': '!!aktionen().zweit',
    '[class.getrennt]': 'ausrichtung().getrennt',
    '[style.--kopf-luecke.px]': 'ausrichtung().luecke',
    '[style.--kopf-halbe-breite.px]': 'halbeBreite()',
  },
})
export class Kopfzeile {
  readonly variante = input<'app' | 'einfach'>('einfach');

  protected readonly aktionen = inject(Seitenaktionen).aktionen;
  private readonly auth = inject(AuthService);
  protected readonly angemeldet = this.auth.angemeldet;
  protected readonly mitSprachwahl = computed(
    () => this.variante() === 'einfach' && this.auth.sitzungBekannt(),
  );
  protected readonly glockeOffen = signal(false);
  protected readonly nutzerOffen = signal(false);
  private readonly mehrMenue = viewChild<Zeilenmenue>('mehrMenue');
  private readonly router = inject(Router);
  /** Center, Nutzermenü oder „…“ offen: bis 900 px über die Tab-Leiste heben. */
  protected readonly menueOffen = computed(
    () => this.glockeOffen() || this.nutzerOffen() || !!this.mehrMenue()?.offen(),
  );
  protected readonly ausrichtung = signal({ luecke: 0, getrennt: false });
  protected readonly halbeBreite = computed(() =>
    this.aktionen().schmal ? HALBE_BREITE_SCHMAL : HALBE_BREITE,
  );

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly rechts = viewChild<ElementRef<HTMLElement>>('rechts');

  constructor() {
    // Gemessen, weil das Nutzermenü je nach Vorname unterschiedlich breit ist.
    const beobachter =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => this.messen());
    inject(DestroyRef).onDestroy(() => beobachter?.disconnect());
    afterRenderEffect(() => {
      const rechts = this.rechts()?.nativeElement;
      beobachter?.disconnect();
      beobachter?.observe(this.host.nativeElement);
      if (rechts) {
        beobachter?.observe(rechts);
      }
      this.messen();
    });
  }

  protected oeffnen(ziel: string | UrlTree): void {
    void this.router.navigateByUrl(ziel);
  }

  private messen(): void {
    const rechts = this.rechts()?.nativeElement;
    const neu = kopfAusrichten(
      this.host.nativeElement.getBoundingClientRect().width,
      rechts ? rechts.getBoundingClientRect().width : null,
      this.halbeBreite(),
    );
    const alt = this.ausrichtung();
    if (neu.luecke !== alt.luecke || neu.getrennt !== alt.getrennt) {
      this.ausrichtung.set(neu);
    }
  }
}
