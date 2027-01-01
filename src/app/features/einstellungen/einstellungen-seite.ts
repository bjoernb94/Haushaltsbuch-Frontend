import { Location, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { STARTSEITE } from '../../core/auth/auth.guards';
import { HaushaltZustand } from '../../core/haushalt/haushalt-zustand';
import { FormatZustand } from '../../core/sprache/format-zustand';
import { TextPipe } from '../../core/sprache/text.pipe';
import { systemstatusBeobachten } from '../../core/systemstatus/systemstatus.service';
import {
  Wechselkursstand,
  WechselkurseService,
} from '../../core/systemstatus/wechselkurse.service';
import { VersionService } from '../../core/version/version.service';
import { datumText } from '../../shared/format/datum.pipe';
import { zeitpunktText } from '../../shared/format/zeitpunkt';
import { HERKUNFT, herkunftAus, zurueckLabel } from '../../shared/herkunft/herkunft';
import { seitenaktionenMelden } from '../../shared/seitenaktionen/seitenaktionen';
import { EINSTELLUNGEN, istEinstellungen } from '../../shared/nutzermenue/nutzermenue';
import { UNTERSEITE_STATE } from './unterseite';
import { SpracheZustand } from '../../core/sprache/sprache-zustand';

/**
 * Einstellungen: Konto (Profil, Sprache und Format), Haushalt (Währung, Komponenten, Kategorien), Systemstatus mit dem Stand der Wechselkurse, Version und
 * Umgebung, rechtliche Links. Der Systemstatus steht in der Shell nur hier. „Zurück“ (bis 900 px in der Kopfzeile; darüber führt die
 * Seitenleiste weiter) führt zur Herkunft, ohne sie zur Startseite; die Unterseiten kehren im Verlauf
 * hierher zurück, damit sie erhalten bleibt.
 */
@Component({
  selector: 'app-einstellungen-seite',
  imports: [NgTemplateOutlet, RouterLink, TextPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './einstellungen-seite.html',
  styleUrl: './einstellungen-seite.scss',
})
export class EinstellungenSeite {
  private readonly router = inject(Router);
  private readonly sprache = inject(SpracheZustand);

  protected readonly version = inject(VersionService);
  protected readonly systemstatus = systemstatusBeobachten();

  /** Bleibt auch beim Neuladen im Verlauf des Browsers erhalten. */
  private readonly herkunft = herkunftAus(inject(Location).getState(), istEinstellungen);

  private readonly zurueck = this.router.parseUrl(this.herkunft ?? STARTSEITE);

  protected readonly unterseiteState = UNTERSEITE_STATE;

  private readonly haushalt = inject(HaushaltZustand);
  protected readonly mitKategorien = computed(() =>
    this.haushalt.komponenten().some((k) => k === 'VERTRAGSUEBERSICHT' || k === 'FINANZUEBERSICHT'),
  );

  /** Von Impressum und Datenschutz führt „Zurück“ hierher. */
  protected readonly rechtlichState = { [HERKUNFT]: EINSTELLUNGEN };

  private readonly wechselkurse = inject(WechselkurseService);
  private readonly kursLadung = rxResource({ stream: () => this.wechselkurse.lesen() });

  /** Bis zur ersten Antwort ohne Angabe. */
  protected readonly dienste = computed(() => {
    const s = this.systemstatus.status();
    return [
      { name: 'systemstatus.backend', ok: s?.backend },
      { name: 'systemstatus.datenbank', ok: s?.datenbank },
      { name: 'systemstatus.anmeldeserver', ok: s?.anmeldeserver },
    ] as const;
  });

  /** Stand der Wechselkurse, einmal beim Öffnen geladen: {@code undefined} beim Laden, {@code null} ohne Antwort. */
  private readonly kursstand = computed<Wechselkursstand | null | undefined>(() =>
    this.kursLadung.error() ? null : this.kursLadung.value(),
  );

  private readonly format = inject(FormatZustand).aktuell;

  /**
   * Zeile „Wechselkurse (EZB)“: {@code UP} mit dem Tag des neuesten Kurses, {@code DOWN} mit dem letzten erfolgreichen
   * Abruf (Ortszeit des Browsers), {@code UNKNOWN} neutral; ohne Antwort „Unbekannt“.
   */
  protected readonly kurse = computed<{
    art: 'ok' | 'fehlt' | 'neutral' | 'unbekannt';
    text: string;
    zusatz?: string;
  }>(() => {
    const stand = this.kursstand();
    if (stand === undefined) {
      return { art: 'neutral', text: this.sprache.text('systemstatus.wirdGeprueft') };
    }
    if (stand === null) {
      return { art: 'unbekannt', text: this.sprache.text('gemeinsam.unbekannt') };
    }
    switch (stand.status) {
      case 'UP':
        return stand.neuesterKurs
          ? {
              art: 'ok',
              text: this.sprache.text('einstellungen.kurse.vom', {
                datum: datumText(stand.neuesterKurs, this.format()),
              }),
            }
          : { art: 'ok', text: this.sprache.text('einstellungen.kurse.aktuell') };
      case 'DOWN':
        return {
          art: 'fehlt',
          text: this.sprache.text('einstellungen.kurse.fehlgeschlagen'),
          zusatz: stand.letzterErfolg
            ? // Datum und Uhrzeit bleiben zusammen; auf schmalen Bildschirmen bricht der Text davor um.
              this.sprache.text('einstellungen.kurse.zuletzt', {
                zeitpunkt: zeitpunktText(stand.letzterErfolg, this.format()).replaceAll(
                  ' ',
                  '\u00a0',
                ),
              })
            : this.sprache.text('einstellungen.kurse.nochKeine'),
        };
      default:
        return { art: 'neutral', text: this.sprache.text('einstellungen.kurse.nichtAbgerufen') };
    }
  });

  constructor() {
    seitenaktionenMelden(() => ({
      titel: this.sprache.text('seite.einstellungen'),
      zurueck: {
        ziel: this.zurueck,
        label: zurueckLabel(this.router.serializeUrl(this.zurueck), (schluessel, platzhalter) =>
          this.sprache.text(schluessel, platzhalter),
        ),
      },
      schmal: true,
    }));
  }
}
