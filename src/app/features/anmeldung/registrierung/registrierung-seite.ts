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
import { AbstractControl, NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { HAUSHALT_EINRICHTEN } from '../../../core/auth/auth.guards';
import { AuthService } from '../../../core/auth/auth.service';
import { Benachrichtigungen } from '../../../core/benachrichtigungen/benachrichtigungen';
import { Nachricht } from '../../../core/benachrichtigungen/nachricht';
import { fehlerMelden } from '../../../core/fehler/allgemeiner-fehler';
import { problemCode } from '../../../core/fehler/problem';
import { Feldfehler, Passwortregel } from '../../../core/api/api';
import { SpracheZustand } from '../../../core/sprache/sprache-zustand';
import { systemstatusBeobachten } from '../../../core/systemstatus/systemstatus.service';
import {
  fehlerFokussieren,
  Formularfehler,
  nachDemKlick,
} from '../../../shared/formular/formularfehler';
import { AnmeldeRahmen } from '../anmelde-rahmen/anmelde-rahmen';
import { HinweisBox } from '../../../shared/hinweis-box/hinweis-box';
import { SystemstatusLeiste } from '../../../shared/systemstatus-leiste/systemstatus-leiste';
import { geladen, ladefehler } from '../../../shared/zustaende/ladezustand';
import { passwortInListeVerletzt, passwortListe } from './passwort-regeln';
import {
  EMAIL_VERGEBEN,
  Feld,
  FELDER,
  registrierungAnfrage,
  registrierungFehlerText,
  registrierungFeld,
  registrierungPruefen,
  RegistrierungWerte,
} from './registrierung-pruefung';
import { TextPipe } from '../../../core/sprache/text.pipe';

/** Titel des Fehler-Toasts bei allen anderen Fehlern, z. B. Server nicht erreichbar. */
const FEHLER_ALLGEMEIN: Nachricht = { schluessel: 'gemeinsam.meldung.konto.anlegenFehler' };

@Component({
  selector: 'app-registrierung-seite',
  imports: [
    TextPipe,
    ReactiveFormsModule,
    RouterLink,
    AnmeldeRahmen,
    HinweisBox,
    SystemstatusLeiste,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './registrierung-seite.html',
  styleUrl: './registrierung-seite.scss',
})
export class RegistrierungSeite {
  private readonly auth = inject(AuthService);
  private readonly sprache = inject(SpracheZustand);
  private readonly router = inject(Router);
  private readonly benachrichtigungen = inject(Benachrichtigungen);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly formular = this.fb.group({
    email: [''],
    passwort: [''],
    name: [''],
    vorname: [''],
  });

  private readonly formularElement = viewChild.required<ElementRef<HTMLElement>>('formularElement');

  private readonly werte = toSignal(
    this.formular.valueChanges.pipe(map(() => this.aktuelleWerte())),
    { initialValue: this.aktuelleWerte() },
  );

  /** Passwortrichtlinie vom Backend; ohne sie lässt sich nicht absenden. */
  private readonly richtlinieLadung = rxResource({ stream: () => this.auth.passwortrichtlinie() });
  private readonly richtlinieGrund = ladefehler(this.richtlinieLadung);
  private readonly geladeneRegeln = geladen(this.richtlinieLadung);
  private readonly richtlinie = computed<'laedt' | 'fehler' | 'geladen'>(() =>
    this.richtlinieGrund() ? 'fehler' : this.geladeneRegeln() ? 'geladen' : 'laedt',
  );

  /**
   * Was unter dem Passwort steht. Fehlt ein Dienst, steht der Grund schon oben, und die Seite lädt die Richtlinie
   * neu, sobald er wieder da ist: dann wie beim Laden.
   */
  protected readonly richtlinieAnzeige = computed(() => {
    const zustand = this.richtlinie();
    return zustand === 'fehler' && this.systemstatus.gesperrt() ? 'laedt' : zustand;
  });

  protected readonly richtlinieFehler = computed(() => {
    const fehler = this.richtlinieGrund();
    return fehler
      ? `${this.sprache.text('anmeldung.registrierung.regelnLadefehler')} ${fehler.grund}`
      : '';
  });

  private readonly passwortregeln = computed<Passwortregel[]>(() => this.geladeneRegeln() ?? []);

  private readonly fehler = new Formularfehler<Feld>({
    pruefen: () =>
      registrierungPruefen(this.aktuelleWerte(), this.passwortregeln(), this.sprache.aktuell()),
    feld: registrierungFeld,
    text: (feld, fehler) =>
      registrierungFehlerText(
        feld,
        fehler,
        (schluessel, platzhalter) => this.sprache.text(schluessel, platzhalter),
        feld === 'passwort' && this.inListe(fehler),
      ),
    uebersetzen: (schluessel, platzhalter) => this.sprache.text(schluessel, platzhalter),
  });

  /** Keycloak hat abgelehnt, ohne dass sich eine Regel zuordnen lässt; bis zur nächsten Änderung. */
  private readonly abgelehnt = signal(false);

  protected readonly sendet = signal(false);

  /** Fehlt ein Dienst, ist die Registrierung gesperrt. */
  protected readonly systemstatus = systemstatusBeobachten();

  protected readonly hinweis = computed(() => {
    if (this.systemstatus.gesperrt()) {
      return this.sprache.text('anmeldung.registrierung.gesperrt');
    }
    return (
      this.fehler.hinweis() ??
      (this.abgelehnt() ? this.sprache.text('anmeldung.registrierung.abgelehnt') : null)
    );
  });

  /** Absenden erst mit Passwortrichtlinie, sonst ließe sich das Passwort nicht vorab prüfen. */
  protected readonly gesperrt = computed(
    () => this.sendet() || this.systemstatus.gesperrt() || this.richtlinie() !== 'geladen',
  );

  /** Abhakliste unter dem Passwortfeld; vor der ersten Eingabe neutral. */
  protected readonly passwortRegeln = computed(() => {
    const { passwort, email } = this.werte();
    return passwortListe(this.passwortregeln(), passwort, email, (schluessel, platzhalter) =>
      this.sprache.text(schluessel, platzhalter),
    );
  });

  constructor() {
    // Konnte die Richtlinie nicht geladen werden, weil ein Dienst fehlte, sobald er wieder da ist neu versuchen.
    let warGesperrt = false;
    effect(() => {
      const gesperrt = this.systemstatus.gesperrt();
      if (warGesperrt && !gesperrt && untracked(this.richtlinie) === 'fehler') {
        untracked(() => this.richtlinieLaden());
      }
      warGesperrt = gesperrt;
    });

    for (const feld of FELDER) {
      const control: AbstractControl = this.formular.controls[feld];
      control.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
        this.fehler.geaendert(feld);
        this.abgelehnt.set(false);
      });
    }
  }

  /** Ob die Abhakliste die Regel eines Passwortfehlers rot markiert. */
  private inListe(fehler: Feldfehler): boolean {
    const { passwort, email } = this.aktuelleWerte();
    return passwortInListeVerletzt(this.passwortregeln(), fehler, passwort, email);
  }

  protected fehlerText(feld: Feld): string | null {
    return this.fehler.text(feld);
  }

  /** Für {@code aria-describedby}: der Fehlertext, wenn es ihn gibt, und weitere IDs. */
  protected beschreibung(feld: Feld, ...weitere: string[]): string | null {
    const ids = [this.fehlerText(feld) ? `reg-${feld}-fehler` : null, ...weitere];
    return ids.filter(Boolean).join(' ') || null;
  }

  protected richtlinieLaden(): void {
    this.richtlinieLadung.reload();
  }

  /** Ein Feld verliert den Fokus. */
  protected feldVerlassen(event: FocusEvent): void {
    const feld = event.target instanceof HTMLElement ? event.target.dataset['feld'] : undefined;
    if (feld) {
      nachDemKlick(() => this.fehler.verlassen(feld as Feld));
    }
  }

  protected registrieren(): void {
    if (this.gesperrt()) {
      return;
    }
    if (!this.fehler.absenden()) {
      this.fehlerZeigen();
      return;
    }

    this.sendet.set(true);
    this.auth
      .registrieren(registrierungAnfrage(this.aktuelleWerte(), this.sprache.aktuell()))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (angemeldet) => {
          // Angemeldet weiter zu Schritt 2: den Haushalt einrichten.
          if (angemeldet) {
            void this.router.navigateByUrl(HAUSHALT_EINRICHTEN);
            return;
          }
          // Die automatische Anmeldung ist gescheitert: selbst anmelden, danach geht es in Schritt 2 weiter.
          void this.router.navigateByUrl('/login').then(() =>
            this.benachrichtigungen.melden({
              art: 'erfolg',
              titel: { schluessel: 'gemeinsam.meldung.konto.angelegt' },
              text: { schluessel: 'gemeinsam.meldung.konto.angelegtText' },
            }),
          );
        },
        error: (error: unknown) => {
          this.sendet.set(false);
          this.serverFehlerAnzeigen(error);
        },
      });
  }

  private serverFehlerAnzeigen(error: unknown): void {
    switch (problemCode(error)) {
      case EMAIL_VERGEBEN:
        this.fehler.antwort(error, [{ feld: 'email', code: EMAIL_VERGEBEN, parameter: {} }]);
        this.fehlerZeigen();
        break;
      case 'REGISTRIERUNG_ABGELEHNT':
        // Keycloak lehnt ab, ohne dass sich eine Regel der Richtlinie zuordnen lässt.
        this.abgelehnt.set(true);
        break;
      // VALIDIERUNG an die Felder, auch Verstöße gegen die Passwortrichtlinie; alles andere als Toast, auch
      // KEYCLOAK_NICHT_ERREICHBAR („Der Server ist gerade nicht erreichbar.“).
      default:
        if (this.fehler.antwort(error)) {
          this.fehlerZeigen();
        } else {
          fehlerMelden(this.benachrichtigungen, FEHLER_ALLGEMEIN, error);
        }
    }
  }

  private fehlerZeigen(): void {
    afterNextRender(() => fehlerFokussieren(this.formularElement().nativeElement), {
      injector: this.injector,
    });
  }

  private aktuelleWerte(): RegistrierungWerte {
    return this.formular.getRawValue();
  }
}
