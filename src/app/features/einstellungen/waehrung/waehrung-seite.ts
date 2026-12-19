import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  Injector,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { rxResource, takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Feldfehler, HaushaltAntwort, Waehrung } from '../../../core/api/api';
import { Benachrichtigungen } from '../../../core/benachrichtigungen/benachrichtigungen';
import { Nachricht } from '../../../core/benachrichtigungen/nachricht';
import { fehlerMelden } from '../../../core/fehler/allgemeiner-fehler';
import { problemCode } from '../../../core/fehler/problem';
import { HaushaltService } from '../../../core/haushalt/haushalt.service';
import { anfragePruefen } from '../../../core/pruefung/pruefung';
import { SpracheZustand } from '../../../core/sprache/sprache-zustand';
import { systemstatusBeobachten } from '../../../core/systemstatus/systemstatus.service';
import { UngespeicherteEingaben } from '../../../core/ungespeichert/ungespeicherte-eingaben';
import { waehrungOptionen } from '../../../core/waehrung/waehrung';
import { Auswahl } from '../../../shared/formular/auswahl';
import {
  fehlerFokussieren,
  Formularfehler,
  nachDemKlick,
} from '../../../shared/formular/formularfehler';
import { HinweisBox } from '../../../shared/hinweis-box/hinweis-box';
import { geladen, ladefehler } from '../../../shared/zustaende/ladezustand';
import { zurueckZuEinstellungen } from '../unterseite';
import { TextPipe } from '../../../core/sprache/text.pipe';

/** Titel des Fehler-Toasts; die Auswahl bleibt stehen. */
const FEHLER_SPEICHERN: Nachricht = { schluessel: 'gemeinsam.meldung.waehrung.fehler' };

/**
 * 409: Die {@code version} gilt für den ganzen Haushalt; die eigene stammt aus der letzten Antwort, also hat anderswo
 * (anderer Tab) jemand Währung oder Komponenten geändert (ADR 0034 im Backend).
 */
const KONFLIKT: Nachricht = { schluessel: 'gemeinsam.meldung.haushalt.konflikt' };

/**
 * Einstellungen › Währung: die Währung des Haushalts ändern. Sie gilt für neue Einträge und für Summen, die das
 * Backend beim Lesen umrechnet; bestehende Einträge behalten ihre (ADR 0030 im Backend). Gespeichert wird erst mit
 * „Speichern“, nicht beim Auswählen: Manche Browser lösen schon beim Blättern mit den Pfeiltasten eine Änderung aus.
 * Lädt den Haushalt beim Öffnen selbst (ADR 0018); ohne ihn fehlt die {@code version}, darum statt des Formulars
 * Laden oder Fehler. Bei 409 gilt der neue Stand, die Auswahl ist verworfen.
 */
@Component({
  selector: 'app-waehrung-seite',
  imports: [TextPipe, ReactiveFormsModule, Auswahl, HinweisBox],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './waehrung-seite.html',
  styleUrl: './waehrung-seite.scss',
})
export class WaehrungSeite {
  private readonly sprache = inject(SpracheZustand);
  private readonly service = inject(HaushaltService);
  private readonly benachrichtigungen = inject(Benachrichtigungen);
  private readonly ungespeichert = inject(UngespeicherteEingaben);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);

  protected readonly waehrungen = computed(() => waehrungOptionen(this.sprache));

  /** Lädt beim Öffnen und nach 409; nach dem Speichern steht dort die Antwort ({@code set()}). */
  private readonly ladung = rxResource({ stream: () => this.service.lesen() });
  /** Beim Neuladen (nach 409) verschwindet das Formular bis zur Antwort. */
  protected readonly zustand = computed<'laedt' | 'fehler' | 'da'>(() =>
    this.ladung.isLoading() ? 'laedt' : this.ladung.error() ? 'fehler' : 'da',
  );
  protected readonly ladefehler = ladefehler(this.ladung);
  /** Der gespeicherte Stand samt {@code version}. */
  private readonly gespeichert = geladen(this.ladung);

  protected readonly auswahl = new FormControl<Waehrung>('EUR', { nonNullable: true });
  private readonly gewaehlt = toSignal(this.auswahl.valueChanges, {
    initialValue: this.auswahl.value,
  });

  private readonly formularElement = viewChild<ElementRef<HTMLElement>>('formularElement');

  protected readonly geaendert = computed(() => {
    const gespeichert = this.gespeichert();
    return !!gespeichert && this.gewaehlt() !== gespeichert.waehrung;
  });

  protected readonly sendet = signal(false);

  /** Fehlt ein Dienst, lässt sich die Währung nicht ändern. */
  protected readonly systemstatus = systemstatusBeobachten();

  protected readonly speichernGesperrt = computed(
    () => !this.geaendert() || this.sendet() || this.systemstatus.gesperrt(),
  );

  private readonly fehler = new Formularfehler<'waehrung'>({
    pruefen: () => this.pruefen(),
    feld: (pfad) => (pfad === 'waehrung' ? 'waehrung' : undefined),
    text: (_, { code }) =>
      code === 'NotNull' ? this.sprache.text('gemeinsam.fehler.feld.waehrungWaehlen') : undefined,
    uebersetzen: (schluessel, platzhalter) => this.sprache.text(schluessel, platzhalter),
  });

  protected readonly hinweis = this.fehler.hinweis;

  constructor() {
    zurueckZuEinstellungen('seite.waehrung');
    this.auswahl.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.fehler.geaendert('waehrung'));
    effect(() => this.ungespeichert.melden(this.geaendert()));
    this.destroyRef.onDestroy(() => this.ungespeichert.melden(false));
    // Jeder neue Stand (geladen oder gespeichert) ersetzt die Auswahl.
    effect(() => {
      const antwort = this.gespeichert();
      if (antwort) {
        untracked(() => this.uebernehmen(antwort));
      }
    });
  }

  protected laden(): void {
    this.ladung.reload();
  }

  protected fehlerText(): string | null {
    return this.fehler.text('waehrung');
  }

  protected verlassen(): void {
    nachDemKlick(() => this.fehler.verlassen('waehrung'));
  }

  protected speichern(event: Event): void {
    // Ohne formGroup kein ngSubmit: Der Browser darf das Formular nicht selbst absenden.
    event.preventDefault();
    const gespeichert = this.gespeichert();
    if (!gespeichert || this.speichernGesperrt()) {
      return;
    }
    if (!this.fehler.absenden()) {
      this.fehlerZeigen();
      return;
    }
    const waehrung = this.auswahl.value;
    this.sendet.set(true);
    // Nicht abbrechen, wenn man die Seite verlässt: Die Änderung gilt trotzdem, der Toast meldet sie.
    this.service.waehrungAendern({ waehrung, version: gespeichert.version }).subscribe({
      next: (antwort) => {
        this.sendet.set(false);
        this.ladung.set(antwort);
        this.benachrichtigungen.melden({
          art: 'erfolg',
          titel: {
            schluessel: 'gemeinsam.meldung.waehrung.geaendert',
            parameter: { waehrung: antwort.waehrung },
          },
          text: {
            schluessel: 'gemeinsam.meldung.waehrung.geaendertText',
            parameter: {
              name: { typ: 'text', schluessel: `gemeinsam.waehrung.${antwort.waehrung}` },
            },
          },
        });
      },
      error: (error: unknown) => this.fehlerBehandeln(error),
    });
  }

  private fehlerBehandeln(error: unknown): void {
    this.sendet.set(false);
    if (problemCode(error) === 'KONFLIKT') {
      // Der neue Stand ersetzt die Auswahl (Regel für 409 in docs/oberflaeche.md).
      this.benachrichtigungen.melden({ art: 'info', titel: KONFLIKT });
      this.laden();
      return;
    }
    // VALIDIERUNG an das Feld, alles andere als Toast; die Auswahl bleibt stehen.
    if (this.fehler.antwort(error)) {
      this.fehlerZeigen();
    } else {
      fehlerMelden(this.benachrichtigungen, FEHLER_SPEICHERN, error);
    }
  }

  private uebernehmen(antwort: HaushaltAntwort): void {
    this.auswahl.setValue(antwort.waehrung);
    this.fehler.entfernen(['waehrung']);
  }

  private pruefen(): readonly Feldfehler[] {
    return anfragePruefen('HaushaltWaehrungAenderung', {
      waehrung: this.auswahl.value,
      version: this.gespeichert()?.version ?? 0,
    });
  }

  private fehlerZeigen(): void {
    afterNextRender(
      () => {
        const element = this.formularElement()?.nativeElement;
        if (element) {
          fehlerFokussieren(element);
        }
      },
      { injector: this.injector },
    );
  }
}
