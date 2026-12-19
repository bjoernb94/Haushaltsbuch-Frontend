import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { map } from 'rxjs';
import { Komponente, Waehrung } from '../../../core/api/api';
import { STARTSEITE } from '../../../core/auth/auth.guards';
import { AuthService } from '../../../core/auth/auth.service';
import { HaushaltZustand } from '../../../core/haushalt/haushalt-zustand';
import { Benachrichtigungen } from '../../../core/benachrichtigungen/benachrichtigungen';
import { Nachricht } from '../../../core/benachrichtigungen/nachricht';
import { fehlerMelden } from '../../../core/fehler/allgemeiner-fehler';
import { KOMPONENTEN } from '../../../core/komponenten/komponente';
import { Sitzung } from '../../../core/sitzung/sitzung';
import { SpracheZustand } from '../../../core/sprache/sprache-zustand';
import { systemstatusBeobachten } from '../../../core/systemstatus/systemstatus.service';
import { waehrungOptionen } from '../../../core/waehrung/waehrung';
import { Auswahl } from '../../../shared/formular/auswahl';
import {
  fehlerFokussieren,
  Formularfehler,
  nachDemKlick,
} from '../../../shared/formular/formularfehler';
import { Chip } from '../../../shared/chip/chip';
import { HinweisBox } from '../../../shared/hinweis-box/hinweis-box';
import { SystemstatusLeiste } from '../../../shared/systemstatus-leiste/systemstatus-leiste';
import { AnmeldeRahmen } from '../anmelde-rahmen/anmelde-rahmen';
import {
  Feld,
  haushaltAnfrage,
  haushaltFehlerText,
  haushaltFeld,
  haushaltPruefen,
  HaushaltWerte,
} from './haushalt-pruefung';
import { TextPipe } from '../../../core/sprache/text.pipe';

/** Titel des Fehler-Toasts, z. B. Server nicht erreichbar; die Auswahl bleibt stehen. */
const FEHLER_ALLGEMEIN: Nachricht = { schluessel: 'gemeinsam.meldung.haushalt.einrichtenFehler' };

/**
 * Schritt 2 der Registrierung (ADR 0032 im Backend): Der Nutzer ist angemeldet, hat aber noch keinen Haushalt. Er
 * wählt Währung und Komponenten; danach geht es zur Startseite. Vorausgewählt sind die Komponenten, die es schon gibt;
 * die übrigen sind wählbar, tragen „Demnächst verfügbar“ und erscheinen auf der Startseite als Platzhalter. Liegt außerhalb der Shell, also ohne Uhr der Sitzung:
 * Läuft sie ab, führt der nächste Aufruf (401) zum Login und zurück hierher, die Auswahl geht verloren.
 */
@Component({
  selector: 'app-haushalt-einrichten-seite',
  imports: [
    TextPipe,
    ReactiveFormsModule,
    AnmeldeRahmen,
    Auswahl,
    Chip,
    HinweisBox,
    SystemstatusLeiste,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './haushalt-einrichten-seite.html',
  styleUrl: './haushalt-einrichten-seite.scss',
})
export class HaushaltEinrichtenSeite {
  private readonly sprache = inject(SpracheZustand);
  private readonly auth = inject(AuthService);
  private readonly haushalt = inject(HaushaltZustand);
  private readonly sitzung = inject(Sitzung);
  private readonly router = inject(Router);
  private readonly benachrichtigungen = inject(Benachrichtigungen);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly komponenten = KOMPONENTEN;
  protected readonly waehrungen = computed(() => waehrungOptionen(this.sprache));
  protected readonly nutzer = this.auth.nutzer;

  protected readonly formular = this.fb.group({
    waehrung: this.fb.control<Waehrung>('EUR'),
    komponenten: this.fb.group(
      Object.fromEntries(KOMPONENTEN.map((k) => [k.wert, k.verfuegbar])) as Record<
        Komponente,
        boolean
      >,
    ),
  });

  private readonly formularElement = viewChild.required<ElementRef<HTMLElement>>('formularElement');

  private readonly werte = toSignal(
    this.formular.valueChanges.pipe(map(() => this.aktuelleWerte())),
    { initialValue: this.aktuelleWerte() },
  );

  protected readonly gewaehlt = computed(() => new Set(this.werte().komponenten));

  private readonly fehler = new Formularfehler<Feld>({
    pruefen: () => haushaltPruefen(this.aktuelleWerte()),
    feld: haushaltFeld,
    text: (feld, fehler) => {
      const schluessel = haushaltFehlerText(feld, fehler);
      return schluessel && this.sprache.text(schluessel);
    },
    uebersetzen: (schluessel, platzhalter) => this.sprache.text(schluessel, platzhalter),
  });

  protected readonly sendet = signal(false);

  /** Fehlt ein Dienst, lässt sich der Haushalt nicht einrichten. */
  protected readonly systemstatus = systemstatusBeobachten();

  protected readonly hinweis = computed(() =>
    this.systemstatus.gesperrt()
      ? this.sprache.text('anmeldung.haushalt.gesperrt')
      : this.fehler.hinweis(),
  );

  protected readonly gesperrt = computed(() => this.sendet() || this.systemstatus.gesperrt());

  constructor() {
    this.formular.controls.waehrung.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.fehler.geaendert('waehrung'));
    this.formular.controls.komponenten.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.fehler.geaendert('komponenten'));
  }

  protected fehlerText(feld: Feld): string | null {
    return this.fehler.text(feld);
  }

  /** Für {@code aria-describedby}: der Fehlertext, wenn es ihn gibt, und weitere IDs. */
  protected beschreibung(feld: Feld, ...weitere: string[]): string | null {
    const ids = [this.fehlerText(feld) ? `haushalt-${feld}-fehler` : null, ...weitere];
    return ids.filter(Boolean).join(' ') || null;
  }

  /** Ein Feld verliert den Fokus; zwischen den Komponenten zu wechseln verlässt die Auswahl nicht. */
  protected feldVerlassen(event: FocusEvent): void {
    const element =
      event.target instanceof HTMLElement ? event.target.closest('[data-feld]') : null;
    const feld = element?.getAttribute('data-feld');
    if (
      !element ||
      !feld ||
      (event.relatedTarget instanceof Node && element.contains(event.relatedTarget))
    ) {
      return;
    }
    nachDemKlick(() => this.fehler.verlassen(feld as Feld));
  }

  protected einrichten(): void {
    if (this.gesperrt()) {
      return;
    }
    if (!this.fehler.absenden()) {
      this.fehlerZeigen();
      return;
    }

    this.sendet.set(true);
    // Gibt es den Haushalt schon (z. B. in einem anderen Tab eingerichtet), geht es weiter wie nach dem Einrichten.
    this.haushalt
      .einrichten(haushaltAnfrage(this.aktuelleWerte()))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => void this.router.navigateByUrl(STARTSEITE),
        error: (error: unknown) => {
          this.sendet.set(false);
          // VALIDIERUNG an die Felder, alles andere als Toast; die Auswahl bleibt stehen.
          if (this.fehler.antwort(error)) {
            this.fehlerZeigen();
          } else {
            fehlerMelden(this.benachrichtigungen, FEHLER_ALLGEMEIN, error);
          }
        },
      });
  }

  /** Ohne Einrichten abmelden; beim nächsten Login geht es hier weiter. */
  protected abmelden(): void {
    void this.sitzung.abmelden();
  }

  private fehlerZeigen(): void {
    afterNextRender(() => fehlerFokussieren(this.formularElement().nativeElement), {
      injector: this.injector,
    });
  }

  private aktuelleWerte(): HaushaltWerte {
    const { waehrung, komponenten } = this.formular.getRawValue();
    return {
      waehrung,
      komponenten: KOMPONENTEN.map((k) => k.wert).filter((wert) => komponenten[wert]),
    };
  }
}
