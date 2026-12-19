import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  InjectionToken,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter, map } from 'rxjs';
import { Komponente } from '../../core/api/api';
import { HaushaltZustand } from '../../core/haushalt/haushalt-zustand';
import { istVerfuegbar, KOMPONENTE_ICON, komponenteTitel } from '../../core/komponenten/komponente';
import { Logo } from '../../shared/logo/logo';
import { EINSTELLUNGEN, einstellungenStateBeobachten } from '../../shared/nutzermenue/nutzermenue';
import { Schluessel } from '../../core/sprache/schluessel';
import { TextPipe } from '../../core/sprache/text.pipe';

interface NavEintrag {
  pfad: string;
  label: Schluessel;
  /** Für die Leiste auf dem Handy, falls {@code label} dort zu lang ist. */
  kurz?: Schluessel;
  /** Pfade des Icons, wie im Design. */
  icon: readonly string[];
}

const UEBERSICHT: NavEintrag = {
  pfad: '/start',
  label: 'seite.uebersicht',
  icon: ['M4 11l8-7 8 7', 'M6 10v10h12V10'],
};

/** Zahnrad wie im Nutzermenü. */
const EINSTELLUNGEN_ICON = [
  'M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6z',
  'M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
] as const;

export type Bereich = NavEintrag & { komponente: Komponente };

const BEREICHE: readonly Bereich[] = [
  {
    komponente: 'FINANZUEBERSICHT',
    pfad: '/finanzen',
    label: komponenteTitel('FINANZUEBERSICHT'),
    kurz: 'navigation.finanzenKurz',
    icon: KOMPONENTE_ICON.FINANZUEBERSICHT,
  },
  {
    komponente: 'VERTRAGSUEBERSICHT',
    pfad: '/vertraege',
    label: komponenteTitel('VERTRAGSUEBERSICHT'),
    icon: KOMPONENTE_ICON.VERTRAGSUEBERSICHT,
  },
  {
    komponente: 'VERSORGUNGSVERTRAEGE',
    pfad: '/versorgung',
    label: komponenteTitel('VERSORGUNGSVERTRAEGE'),
    kurz: 'navigation.versorgungKurz',
    icon: KOMPONENTE_ICON.VERSORGUNGSVERTRAEGE,
  },
  {
    komponente: 'PORTFOLIO',
    pfad: '/portfolio',
    label: komponenteTitel('PORTFOLIO'),
    icon: KOMPONENTE_ICON.PORTFOLIO,
  },
];

/**
 * Die Bereiche im Menü, in fester Reihenfolge. Als Token, damit Tests „Mehr“ mit mehr Einträgen prüfen
 * können, als es Komponenten gibt.
 */
export const HAUPTMENUE_BEREICHE = new InjectionToken<readonly Bereich[]>('HAUPTMENUE_BEREICHE', {
  providedIn: 'root',
  factory: () => BEREICHE,
});

/** Höchstens so viele Einträge (mit Übersicht) passen in die Tab-Leiste; sonst vier und „Mehr“. */
const TABS = 5;

/** Warum ein Bereich ohne Link dasteht. */
type Inaktiv = Extract<Schluessel, 'navigation.ausgeschaltet' | 'gemeinsam.demnaechst'>;

/**
 * Seitenleiste mit Logo und allen Bereichen, unten „Einstellungen“ und Copyright; bis 900 px als
 * Tab-Leiste unten, die Einstellungen dann über das Nutzermenü. Noch nicht verfügbare und
 * ausgeschaltete (nicht gebuchte) verfügbare Bereiche stehen gedimmt ohne Link da. Mehr als fünf Einträge: Die Tab-Leiste
 * zeigt vier und „Mehr“, der Rest öffnet sich als Blatt von unten.
 */
@Component({
  selector: 'app-hauptmenue',
  imports: [TextPipe, Logo, NgTemplateOutlet, RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './hauptmenue.html',
  styleUrl: './hauptmenue.scss',
})
export class Hauptmenue {
  private readonly haushalt = inject(HaushaltZustand);
  private readonly router = inject(Router);
  private readonly alleBereiche = inject(HAUPTMENUE_BEREICHE);

  private readonly mehrKnopf = viewChild<ElementRef<HTMLButtonElement>>('mehrKnopf');
  private readonly blatt = viewChild<ElementRef<HTMLElement>>('blatt');
  private readonly hintergrund = viewChild<ElementRef<HTMLButtonElement>>('hintergrund');

  protected readonly uebersicht = UEBERSICHT;
  protected readonly einstellungen = EINSTELLUNGEN;
  protected readonly einstellungenState = einstellungenStateBeobachten();
  protected readonly einstellungenIcon = EINSTELLUNGEN_ICON;

  /** Ohne geladene Komponenten keine Bereiche: Die Shell zeigt dann einen Hinweis. */
  protected readonly bereiche = computed(() => {
    if (this.haushalt.komponentenFehler()) {
      return [];
    }
    const mitMehr = this.alleBereiche.length + 1 > TABS;
    return this.alleBereiche.map((b, i) => ({
      ...b,
      inaktiv: this.inaktiv(b.komponente),
      // Mit der Übersicht davor bleiben drei Bereiche in der Leiste, der Rest kommt ins Blatt.
      ueberzaehlig: mitMehr && i + 1 >= TABS - 1,
    }));
  });

  protected readonly imBlatt = computed(() => this.bereiche().filter((b) => b.ueberzaehlig));
  protected readonly mehrOffen = signal(false);

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map(() => this.router.url),
    ),
    { initialValue: this.router.url },
  );

  /** Liegt die aktuelle Seite im Blatt, ist „Mehr“ der aktive Tab. */
  protected readonly mehrAktuell = computed(() => {
    this.url();
    return this.imBlatt().some(
      (b) =>
        !b.inaktiv &&
        this.router.isActive(b.pfad, {
          paths: 'subset',
          queryParams: 'ignored',
          fragment: 'ignored',
          matrixParams: 'ignored',
        }),
    );
  });

  constructor() {
    effect(() => this.blatt()?.nativeElement.focus());
    this.router.events
      .pipe(
        filter((e) => e instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.mehrOffen.set(false));
  }

  protected mehrUmschalten(): void {
    this.mehrOffen.update((offen) => !offen);
  }

  protected mehrSchliessen(): void {
    this.mehrOffen.set(false);
    this.mehrKnopf()?.nativeElement.focus();
  }

  /** Wie beim Nutzermenü: Verlässt der Fokus das Blatt (nicht zum Hintergrund), schließt es. */
  protected fokusVerlassen(event: FocusEvent): void {
    const ziel = event.relatedTarget;
    if (
      ziel instanceof Node &&
      !this.blatt()?.nativeElement.contains(ziel) &&
      ziel !== this.hintergrund()?.nativeElement
    ) {
      this.mehrOffen.set(false);
    }
  }

  /** Noch nicht verfügbare Bereiche bleiben „Demnächst verfügbar“, auch wenn sie ausgeschaltet sind. */
  private inaktiv(komponente: Komponente): Inaktiv | null {
    if (!istVerfuegbar(komponente)) {
      return 'gemeinsam.demnaechst';
    }
    return this.haushalt.komponenten().includes(komponente) ? null : 'navigation.ausgeschaltet';
  }
}
