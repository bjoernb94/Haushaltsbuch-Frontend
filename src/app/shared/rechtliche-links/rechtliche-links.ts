import { Location } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter, map } from 'rxjs';
import { HERKUNFT, herkunftAus } from '../herkunft/herkunft';
import { TextPipe } from '../../core/sprache/text.pipe';

export function istRechtlich(url: string): boolean {
  return /^\/(impressum|datenschutz)(?=[?#]|$)/.test(url);
}

/**
 * Links zu Impressum und Datenschutz. Sie geben die aktuelle Seite als Herkunft mit; zwischen
 * Impressum und Datenschutz bleibt die ursprüngliche Herkunft erhalten.
 */
@Component({
  selector: 'app-rechtliche-links',
  imports: [TextPipe, RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<nav [attr.aria-label]="'navigation.rechtliches' | text">
    <a
      routerLink="/impressum"
      [state]="state()"
      routerLinkActive="aktiv"
      ariaCurrentWhenActive="page"
      >{{ 'seite.impressum' | text }}</a
    >
    <a
      routerLink="/datenschutz"
      [state]="state()"
      routerLinkActive="aktiv"
      ariaCurrentWhenActive="page"
      >{{ 'seite.datenschutz' | text }}</a
    >
  </nav>`,
  styleUrl: './rechtliche-links.scss',
})
export class RechtlicheLinks {
  private readonly router = inject(Router);
  private readonly location = inject(Location);

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map(() => this.router.url),
    ),
    { initialValue: this.router.url },
  );

  protected readonly state = computed(() => {
    const url = this.url();
    return {
      [HERKUNFT]: istRechtlich(url) ? herkunftAus(this.location.getState(), istRechtlich) : url,
    };
  });
}
