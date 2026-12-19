import { Location } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { STARTSEITE } from '../../../core/auth/auth.guards';
import { AuthService } from '../../../core/auth/auth.service';
import { InstanzService } from '../../../core/instanz/instanz.service';
import { SpracheZustand } from '../../../core/sprache/sprache-zustand';
import { TextPipe } from '../../../core/sprache/text.pipe';
import { Fusszeile } from '../../../shared/fusszeile/fusszeile';
import { herkunftAus, zurueckLabel } from '../../../shared/herkunft/herkunft';
import { Kopfzeile } from '../../../shared/kopfzeile/kopfzeile';
import { seitenaktionenMelden } from '../../../shared/seitenaktionen/seitenaktionen';
import { istRechtlich } from '../../../shared/rechtliche-links/rechtliche-links';

/**
 * Rahmen für Impressum und Datenschutz: erreichbar mit und ohne Session. Mit Session zeigt die
 * Kopfzeile Glocke und Nutzermenü. „Zurück“ führt zur Herkunft, ohne sie zum Login bzw. zur Startseite.
 */
@Component({
  selector: 'app-rechtlicher-rahmen',
  imports: [Fusszeile, Kopfzeile, RouterLink, TextPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './rechtlicher-rahmen.html',
  styleUrl: './rechtlicher-rahmen.scss',
})
export class RechtlicherRahmen {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly sprache = inject(SpracheZustand);

  /** Ohne Session zeigt die Fußzeile den Systemstatus; mit Session steht er in den Einstellungen. */
  protected readonly angemeldet = this.auth.angemeldet;

  /** Bleibt auch beim Neuladen im Verlauf des Browsers erhalten. */
  private readonly herkunft = herkunftAus(inject(Location).getState(), istRechtlich);

  protected readonly zurueck = computed(() =>
    this.router.parseUrl(this.herkunft ?? (this.auth.angemeldet() ? STARTSEITE : '/login')),
  );

  protected readonly zurueckLabel = computed(() =>
    zurueckLabel(this.router.serializeUrl(this.zurueck()), (schluessel, platzhalter) =>
      this.sprache.text(schluessel, platzhalter),
    ),
  );

  constructor() {
    // Ohne Guard: Die Session entscheidet nur über Nutzermenü und Ziel von „Zurück“.
    this.auth.sitzungPruefen().subscribe();
    seitenaktionenMelden(() => ({
      zurueck: { ziel: this.zurueck(), label: this.zurueckLabel() },
    }));
    inject(InstanzService).laden();
  }
}
