import { booleanAttribute, ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Logo } from '../../../shared/logo/logo';
import { Sprachwahl } from '../../../shared/sprachwahl/sprachwahl';
import { RechtlicheLinks } from '../../../shared/rechtliche-links/rechtliche-links';
import { VersionAnzeige } from '../../../shared/version-anzeige/version-anzeige';

/**
 * Seitenrahmen für Login und Registrierung: links die Markenfläche mit Überschrift, rechts
 * der projizierte Inhalt (das Formular). Auf schmalen Bildschirmen untereinander, auf dem Handy
 * bleibt von der Markenfläche nur das Logo. Oben rechts die Sprachwahl: nebeneinander über dem Inhalt,
 * untereinander in der Markenfläche auf Höhe des Logos.
 */
@Component({
  selector: 'app-anmelde-rahmen',
  imports: [Logo, RechtlicheLinks, Sprachwahl, VersionAnzeige],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './anmelde-rahmen.html',
  styleUrl: './anmelde-rahmen.scss',
})
export class AnmeldeRahmen {
  readonly ueberschrift = input.required<string>();
  readonly text = input.required<string>();

  /** Breitere Inhaltsspalte (Registrierung); bricht entsprechend früher um. */
  readonly breit = input(false, { transform: booleanAttribute });
}
