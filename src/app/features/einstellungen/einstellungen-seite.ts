import { Location, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, LOCALE_ID } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { STARTSEITE } from '../../core/auth/auth.guards';
import { HaushaltService } from '../../core/haushalt/haushalt.service';
import { systemstatusBeobachten } from '../../core/systemstatus/systemstatus.service';
import {
  Wechselkursstand,
  WechselkurseService,
} from '../../core/systemstatus/wechselkurse.service';
import { VersionService } from '../../core/version/version.service';
import { waehrungText } from '../../core/waehrung/waehrung';
import { datumText } from '../../shared/format/datum.pipe';
import { zeitpunktText } from '../../shared/format/zeitpunkt';
import { HERKUNFT, herkunftAus, zurueckLabel } from '../../shared/herkunft/herkunft';
import { seitenaktionenMelden } from '../../shared/seitenaktionen/seitenaktionen';
import { geladen } from '../../shared/zustaende/ladezustand';
import { EINSTELLUNGEN, istEinstellungen } from '../../shared/nutzermenue/nutzermenue';
import { UNTERSEITE_STATE } from './unterseite';

/**
 * Einstellungen: Konto (Profil), Haushalt (Währung, Komponenten), Systemstatus mit dem Stand der Wechselkurse, Version und
 * Umgebung, rechtliche Links. Der Systemstatus steht in der Shell nur hier. „Zurück“ (bis 900 px in der Kopfzeile; darüber führt die
 * Seitenleiste weiter) führt zur Herkunft, ohne sie zur Startseite; die Unterseiten kehren im Verlauf
 * hierher zurück, damit sie erhalten bleibt.
 */
@Component({
  selector: 'app-einstellungen-seite',
  imports: [NgTemplateOutlet, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './einstellungen-seite.html',
  styleUrl: './einstellungen-seite.scss',
})
export class EinstellungenSeite {
  private readonly router = inject(Router);

  protected readonly version = inject(VersionService);
  protected readonly systemstatus = systemstatusBeobachten();

  /** Bleibt auch beim Neuladen im Verlauf des Browsers erhalten. */
  private readonly herkunft = herkunftAus(inject(Location).getState(), istEinstellungen);

  private readonly zurueck = this.router.parseUrl(this.herkunft ?? STARTSEITE);
  private readonly zurueckLabel = zurueckLabel(this.router.serializeUrl(this.zurueck));

  protected readonly unterseiteState = UNTERSEITE_STATE;

  /** Von Impressum und Datenschutz führt „Zurück“ hierher. */
  protected readonly rechtlichState = { [HERKUNFT]: EINSTELLUNGEN };

  private readonly haushalte = inject(HaushaltService);
  private readonly haushaltLadung = rxResource({ stream: () => this.haushalte.lesen() });
  private readonly haushalt = geladen(this.haushaltLadung);
  private readonly wechselkurse = inject(WechselkurseService);
  private readonly kursLadung = rxResource({ stream: () => this.wechselkurse.lesen() });

  /**
   * Die Währung des Haushalts rechts in ihrer Zeile: beim Laden leer, ohne Antwort „Unbekannt“. Der Link bleibt; die
   * Unterseite lädt selbst und zeigt ihren Fehler mit „Erneut versuchen“.
   */
  protected readonly waehrung = computed(() => {
    const haushalt = this.haushalt();
    return this.haushaltLadung.error() ? 'Unbekannt' : haushalt && waehrungText(haushalt.waehrung);
  });

  /** Bis zur ersten Antwort ohne Angabe. */
  protected readonly dienste = computed(() => {
    const s = this.systemstatus.status();
    return [
      { name: 'Backend', ok: s?.backend },
      { name: 'Datenbank', ok: s?.datenbank },
      { name: 'Anmeldeserver', ok: s?.anmeldeserver },
    ];
  });

  /** Stand der Wechselkurse, einmal beim Öffnen geladen: {@code undefined} beim Laden, {@code null} ohne Antwort. */
  private readonly kursstand = computed<Wechselkursstand | null | undefined>(() =>
    this.kursLadung.error() ? null : this.kursLadung.value(),
  );

  private readonly locale = inject(LOCALE_ID);

  /**
   * Zeile „Wechselkurse (EZB)“: {@code UP} mit dem Tag des neuesten Kurses, {@code DOWN} mit dem letzten erfolgreichen
   * Abruf (Ortszeit des Browsers), {@code UNKNOWN} neutral; ohne Antwort „Unbekannt“ wie die Währung.
   */
  protected readonly kurse = computed<{
    art: 'ok' | 'fehlt' | 'neutral' | 'unbekannt';
    text: string;
    zusatz?: string;
  }>(() => {
    const stand = this.kursstand();
    if (stand === undefined) {
      return { art: 'neutral', text: 'Wird geprüft …' };
    }
    if (stand === null) {
      return { art: 'unbekannt', text: 'Unbekannt' };
    }
    switch (stand.status) {
      case 'UP':
        return stand.neuesterKurs
          ? { art: 'ok', text: `Kurse vom ${datumText(stand.neuesterKurs)}` }
          : { art: 'ok', text: 'Aktuell' };
      case 'DOWN':
        return {
          art: 'fehlt',
          text: 'Abruf fehlgeschlagen',
          zusatz: stand.letzterErfolg
            ? // Datum und Uhrzeit bleiben zusammen; auf schmalen Bildschirmen bricht der Text davor um.
              `Zuletzt geladen am ${zeitpunktText(stand.letzterErfolg, this.locale).replaceAll(' ', '\u00a0')}`
            : 'Noch keine Kurse geladen',
        };
      default:
        return { art: 'neutral', text: 'Noch nicht abgerufen' };
    }
  });

  constructor() {
    seitenaktionenMelden(() => ({
      titel: 'Einstellungen',
      zurueck: { ziel: this.zurueck, label: this.zurueckLabel },
      schmal: true,
    }));
  }
}
