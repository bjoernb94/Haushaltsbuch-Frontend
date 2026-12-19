import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { Benachrichtigungen } from '../../../core/benachrichtigungen/benachrichtigungen';
import { fehlerMelden } from '../../../core/fehler/allgemeiner-fehler';
import { problemCode } from '../../../core/fehler/problem';
import { Format, FORMATE, istFormat } from '../../../core/sprache/formate';
import { FormatZustand } from '../../../core/sprache/format-zustand';
import { Schluessel } from '../../../core/sprache/schluessel';
import { SpracheZustand } from '../../../core/sprache/sprache-zustand';
import { istSprache, Sprache, SPRACHEN, SPRACHNAMEN } from '../../../core/sprache/sprachen';
import { TextPipe } from '../../../core/sprache/text.pipe';
import { systemstatusBeobachten } from '../../../core/systemstatus/systemstatus.service';
import { datumText } from '../../../shared/format/datum.pipe';
import { betragBeispiel } from '../../../shared/format/zahl-eingabe';
import { Auswahl } from '../../../shared/formular/auswahl';
import { zurueckZuEinstellungen } from '../unterseite';
import { KontoEinstellungenService } from './konto-einstellungen.service';

/** Name jedes Formats in der Sprache der Oberfläche: das Land, dessen Schreibweise es ist. */
const FORMATNAMEN: Readonly<Record<Format, Schluessel>> = {
  'de-DE': 'einstellungen.spracheFormat.formate.deDE',
  'en-GB': 'einstellungen.spracheFormat.formate.enGB',
  'en-US': 'einstellungen.spracheFormat.formate.enUS',
};

/**
 * Datum des Beispiels: fest, kein „heute“ (ADR 0010). Der Tag liegt über 12, damit die Reihenfolge von Tag und Monat
 * zu sehen ist.
 */
const BEISPIEL_DATUM = '2026-12-17';

/** Beispiel eines Formats: Datum und Zahl mit Tausender- und Dezimaltrenner, ohne Währung (die kennt die Seite nicht). */
function beispiel(format: Format): string {
  return `${datumText(BEISPIEL_DATUM, format)} · ${betragBeispiel(format, 2)}`;
}

type Feld = 'sprache' | 'format';

/**
 * Einstellungen › Sprache und Format: beides am Konto (`PUT /api/nutzer/ich/sprache` bzw. `/format`). Werte und
 * `version` hält schon `AuthService`, die Seite lädt also nichts. Jede Auswahl speichert sofort, ohne „Speichern“; die
 * App wechselt danach sofort, die Auswahl bleibt dabei dasselbe Element, der Fokus also darauf.
 *
 * Eine neue Sprache lädt erst ihre Texte, dann speichert sie: So steht im Konto nie eine Sprache, die die App nicht
 * zeigen kann. Fehler: Die Auswahl springt zurück, Fehler-Toast. 409: Das Konto wurde anderswo geändert, die Seite
 * lädt es neu (Sprache und Format daraus gelten) und meldet einen Info-Toast. Solange eine Änderung läuft, nimmt keine
 * Auswahl eine an (`aria-disabled`, damit der Fokus bleibt), sonst gäbe die alte `version` einen 409. Fehlt ein
 * Dienst, sind beide gesperrt.
 */
@Component({
  selector: 'app-sprache-format-seite',
  imports: [Auswahl, TextPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './sprache-format-seite.html',
  styleUrl: './sprache-format-seite.scss',
})
export class SpracheFormatSeite {
  private readonly auth = inject(AuthService);
  private readonly sprache = inject(SpracheZustand);
  private readonly format = inject(FormatZustand);
  private readonly service = inject(KontoEinstellungenService);
  private readonly benachrichtigungen = inject(Benachrichtigungen);

  private readonly spracheAuswahl =
    viewChild.required<ElementRef<HTMLSelectElement>>('spracheAuswahl');
  private readonly formatAuswahl =
    viewChild.required<ElementRef<HTMLSelectElement>>('formatAuswahl');

  protected readonly systemstatus = systemstatusBeobachten();

  protected readonly sprachen = SPRACHEN.map((code) => ({ code, name: SPRACHNAMEN[code] }));
  /** Jede Option nennt ihre Schreibweise hinter dem Land: Man sieht vor dem Wählen, was man bekommt. */
  protected readonly formate = computed(() =>
    FORMATE.map((code) => ({
      code,
      name: this.sprache.text('einstellungen.spracheFormat.formatOption', {
        land: this.sprache.text(FORMATNAMEN[code]),
        beispiel: beispiel(code),
      }),
    })),
  );

  /** Gespeicherter Stand aus dem Konto; ohne Konto (nicht angemeldet) die Werte der Oberfläche. */
  protected readonly gespeicherteSprache = computed<Sprache>(
    () => this.auth.nutzer()?.sprache ?? this.sprache.aktuell(),
  );
  protected readonly gespeichertesFormat = computed<Format>(
    () => this.auth.nutzer()?.format ?? this.format.aktuell(),
  );

  /** Gewähltes, noch nicht gespeichertes Format: Die Auswahl bleibt darauf, bis die Antwort da ist. */
  private readonly formatNeu = signal<Format | null>(null);

  /** Welche Auswahl gerade speichert. */
  protected readonly speichert = signal<Feld | null>(null);

  constructor() {
    zurueckZuEinstellungen(() => this.sprache.text('einstellungen.spracheFormat.titel'));
  }

  protected spracheAendern(): void {
    const neu = this.spracheAuswahl().nativeElement.value;
    const profil = this.auth.nutzer();
    if (!istSprache(neu) || !profil || !this.annehmen() || neu === profil.sprache) {
      this.angleichen();
      return;
    }
    this.speichert.set('sprache');
    void this.spracheSpeichern(neu, profil.version);
  }

  protected formatAendern(): void {
    const neu = this.formatAuswahl().nativeElement.value;
    const profil = this.auth.nutzer();
    if (!istFormat(neu) || !profil || !this.annehmen() || neu === profil.format) {
      this.angleichen();
      return;
    }
    this.speichert.set('format');
    this.formatNeu.set(neu);
    void this.formatSpeichern(neu, profil.version);
  }

  private annehmen(): boolean {
    return this.speichert() === null && !this.systemstatus.gesperrt();
  }

  private async spracheSpeichern(sprache: Sprache, version: number): Promise<void> {
    try {
      await this.sprache.vorladen(sprache);
    } catch (fehler) {
      console.error(fehler);
      this.benachrichtigungen.melden({
        art: 'fehler',
        titel: this.sprache.text('einstellungen.spracheFormat.spracheFehler'),
        text: this.sprache.text('gemeinsam.verbindungPruefen'),
      });
      this.fertig();
      return;
    }
    try {
      const profil = await firstValueFrom(this.service.spracheAendern({ sprache, version }));
      await this.auth.kontoAktualisieren(profil);
      // Nach dem Wechsel gelesen: in der neuen Sprache.
      this.benachrichtigungen.melden({
        art: 'erfolg',
        titel: this.sprache.text('einstellungen.spracheFormat.spracheGeaendert', {
          sprache: SPRACHNAMEN[profil.sprache],
        }),
      });
      this.fertig();
    } catch (fehler) {
      await this.fehlerBehandeln(fehler, 'einstellungen.spracheFormat.spracheFehler');
    }
  }

  private async formatSpeichern(format: Format, version: number): Promise<void> {
    try {
      const profil = await firstValueFrom(this.service.formatAendern({ format, version }));
      await this.auth.kontoAktualisieren(profil);
      this.benachrichtigungen.melden({
        art: 'erfolg',
        titel: this.sprache.text('einstellungen.spracheFormat.formatGeaendert', {
          format: this.sprache.text(FORMATNAMEN[profil.format]),
        }),
      });
      this.fertig();
    } catch (fehler) {
      await this.fehlerBehandeln(fehler, 'einstellungen.spracheFormat.formatFehler');
    }
  }

  private async fehlerBehandeln(fehler: unknown, titel: Schluessel): Promise<void> {
    if (problemCode(fehler) === 'KONFLIKT') {
      // Regel für 409 (docs/oberflaeche.md): Wahl verwerfen, Stand des Kontos laden, Info-Toast.
      this.benachrichtigungen.melden({
        art: 'info',
        titel: this.sprache.text('einstellungen.spracheFormat.konflikt'),
      });
      try {
        await firstValueFrom(this.auth.kontoNeuLaden());
      } catch (ladefehler) {
        fehlerMelden(this.benachrichtigungen, this.sprache.text(titel), ladefehler);
      }
    } else {
      fehlerMelden(this.benachrichtigungen, this.sprache.text(titel), fehler);
    }
    this.fertig();
  }

  private fertig(): void {
    this.speichert.set(null);
    this.formatNeu.set(null);
    this.angleichen();
  }

  /**
   * Stellt beide Auswahlen auf den gespeicherten Stand. Nötig, wo er sich nicht ändert (Fehler, abgewiesene Wahl):
   * Dann zeichnet Angular nichts neu, und im `<select>` stünde weiter die verworfene Wahl.
   */
  private angleichen(): void {
    this.spracheAuswahl().nativeElement.value = this.gespeicherteSprache();
    this.formatAuswahl().nativeElement.value = this.formatNeu() ?? this.gespeichertesFormat();
  }
}
