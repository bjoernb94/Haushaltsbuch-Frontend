import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Benachrichtigungen } from '../../../core/benachrichtigungen/benachrichtigungen';
import { fehlerMelden } from '../../../core/fehler/allgemeiner-fehler';
import { problemCode } from '../../../core/fehler/problem';
import { FormatZustand } from '../../../core/sprache/format-zustand';
import { SpracheZustand } from '../../../core/sprache/sprache-zustand';
import { TextPipe } from '../../../core/sprache/text.pipe';
import { tagText, zeitpunktText } from '../../../shared/format/zeitpunkt';
import { geladen, ladefehler } from '../../../shared/zustaende/ladezustand';
import { KontoService } from './konto.service';

/**
 * „Daten exportieren“ in der Karte „Konto“: fordert die Kopie aller Daten an, die das Backend per Mail verschickt, und
 * zeigt den Stand, geladen beim Öffnen und danach aus der Antwort, ohne Polling (jeder Aufruf verlängert die Sitzung,
 * ADR 0029). Wie lange nach dem Versand gesperrt ist, sagt allein {@code erneutMoeglichAb}; verbindlich prüft das
 * Backend (429). Deshalb bleibt der Knopf auch ohne Stand nutzbar, und der Systemstatus sperrt nicht: Fehlt ein Dienst,
 * wartet der Auftrag im Backend.
 */
@Component({
  selector: 'app-datenexport',
  imports: [TextPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './datenexport.html',
  styleUrl: './datenexport.scss',
})
export class Datenexport {
  private readonly konto = inject(KontoService);
  private readonly benachrichtigungen = inject(Benachrichtigungen);
  private readonly sprache = inject(SpracheZustand);
  private readonly format = inject(FormatZustand).aktuell;

  /** Adresse des Kontos, an die der Export geht. */
  readonly email = input.required<string>();

  private readonly ladung = rxResource({ stream: () => this.konto.datenexport() });
  protected readonly laedt = this.ladung.isLoading;
  protected readonly ladefehler = ladefehler(this.ladung);
  private readonly geladen = geladen(this.ladung);
  /** Nach einem Ladefehler gilt auch ein früherer Stand nicht mehr. */
  private readonly stand = computed(() => (this.ladefehler() ? null : this.geladen()));

  /** Uhr des Browsers, frisch je Stand und am Ende der Sperre; nur für den Knopf. */
  private readonly jetzt = linkedSignal({ source: this.stand, computation: () => Date.now() });
  /** Ende der Sperre, solange es in der Zukunft liegt. */
  private readonly gesperrtBis = computed(() => {
    const ab = this.stand()?.erneutMoeglichAb;
    return ab && Date.parse(ab) > this.jetzt() ? ab : null;
  });
  protected readonly gesperrt = computed(
    () => this.stand()?.status === 'OFFEN' || !!this.gesperrtBis(),
  );

  protected readonly hinweis = computed(() => {
    const stand = this.stand();
    switch (stand?.status) {
      case 'OFFEN':
        return this.sprache.text('einstellungen.profil.exportOffen');
      case 'FEHLGESCHLAGEN':
        return this.sprache.text('einstellungen.profil.exportFehlgeschlagen');
      case 'VERSENDET': {
        const datum = stand.angefordertAm ? tagText(stand.angefordertAm, this.format()) : '';
        const bis = this.gesperrtBis();
        return bis
          ? this.sprache.text('einstellungen.profil.exportGesperrt', {
              datum,
              zeitpunkt: zeitpunktText(bis, this.format()),
            })
          : this.sprache.text('einstellungen.profil.exportVersendet', { datum });
      }
      default:
        return null;
    }
  });

  protected readonly sendet = signal(false);

  constructor() {
    // Bleibt die Seite offen, gibt das Ende der Sperre den Knopf frei.
    effect((aufraeumen) => {
      const bis = this.gesperrtBis();
      if (bis) {
        const ende = Date.parse(bis);
        const timer = setTimeout(() => this.jetzt.set(ende), ende - Date.now());
        aufraeumen(() => clearTimeout(timer));
      }
    });
  }

  protected laden(): void {
    this.ladung.reload();
  }

  protected anfordern(): void {
    // Selbst sperren: Das gerenderte `disabled` gilt erst nach dem nächsten Rendern, ein Doppelklick wäre schneller.
    if (this.sendet()) {
      return;
    }
    const email = this.email();
    this.sendet.set(true);
    // Nicht abbrechen, wenn man die Seite verlässt: Der Auftrag gilt trotzdem, der Toast meldet ihn.
    this.konto.datenexportAnfordern().subscribe({
      next: (antwort) => {
        this.sendet.set(false);
        this.ladung.set(antwort);
        this.benachrichtigungen.melden({
          art: 'erfolg',
          titel: { schluessel: 'gemeinsam.meldung.datenexport.angefordert' },
          text: {
            schluessel: 'gemeinsam.meldung.datenexport.angefordertText',
            parameter: { email },
          },
        });
      },
      error: (error: unknown) => {
        this.sendet.set(false);
        if (problemCode(error) === 'EXPORT_ZU_FRUEH') {
          // Der angezeigte Stand ist veraltet, z. B. nach einem Export in einem zweiten Tab.
          this.benachrichtigungen.melden({
            art: 'info',
            titel: { schluessel: 'gemeinsam.meldung.datenexport.zuFrueh' },
            text: { schluessel: 'gemeinsam.meldung.datenexport.zuFruehText' },
          });
          this.laden();
        } else {
          fehlerMelden(
            this.benachrichtigungen,
            { schluessel: 'gemeinsam.meldung.datenexport.fehler' },
            error,
          );
        }
      },
    });
  }
}
