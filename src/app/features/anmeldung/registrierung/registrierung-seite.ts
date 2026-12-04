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
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { STARTSEITE } from '../../../core/auth/auth.guards';
import { AuthService } from '../../../core/auth/auth.service';
import { Benachrichtigungen } from '../../../core/benachrichtigungen/benachrichtigungen';
import { fehlerGrund, fehlerMelden } from '../../../core/fehler/allgemeiner-fehler';
import { problemCode } from '../../../core/fehler/problem';
import { Komponente, Passwortregel } from '../../../core/api/api';
import { KOMPONENTEN } from '../../../core/komponenten/komponente';
import { systemstatusBeobachten } from '../../../core/systemstatus/systemstatus.service';
import {
  fehlerFokussieren,
  Formularfehler,
  nachDemKlick,
} from '../../../shared/formular/formularfehler';
import { AnmeldeRahmen } from '../anmelde-rahmen/anmelde-rahmen';
import { HinweisBox } from '../../../shared/hinweis-box/hinweis-box';
import { SystemstatusLeiste } from '../../../shared/systemstatus-leiste/systemstatus-leiste';
import { passwortListe } from './passwort-regeln';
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

const HINWEIS_GESPERRT = 'Registrierung gerade nicht möglich.';

const FEHLER_ABGELEHNT =
  'Das Konto konnte mit diesen Daten nicht angelegt werden. Bitte prüfe deine Eingaben, vor allem das Passwort.';

/** Titel des Fehler-Toasts bei allen anderen Fehlern, z. B. Server nicht erreichbar. */
const FEHLER_ALLGEMEIN = 'Das Konto konnte nicht angelegt werden.';

const RICHTLINIE_FEHLER = 'Die Anforderungen an das Passwort konnten nicht geladen werden.';

/** Passwortrichtlinie vom Backend; ohne sie lässt sich nicht absenden. */
type Richtlinie =
  | { zustand: 'laedt' }
  | { zustand: 'fehler'; text: string }
  | { zustand: 'geladen'; regeln: Passwortregel[] };

@Component({
  selector: 'app-registrierung-seite',
  imports: [ReactiveFormsModule, RouterLink, AnmeldeRahmen, HinweisBox, SystemstatusLeiste],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './registrierung-seite.html',
  styleUrl: './registrierung-seite.scss',
})
export class RegistrierungSeite {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly benachrichtigungen = inject(Benachrichtigungen);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly komponenten = KOMPONENTEN;

  protected readonly formular = this.fb.group({
    email: [''],
    passwort: [''],
    name: [''],
    vorname: [''],
    komponenten: this.fb.group(
      Object.fromEntries(KOMPONENTEN.map((k) => [k.wert, false])) as Record<Komponente, boolean>,
    ),
  });

  private readonly formularElement = viewChild.required<ElementRef<HTMLElement>>('formularElement');

  private readonly werte = toSignal(
    this.formular.valueChanges.pipe(map(() => this.aktuelleWerte())),
    { initialValue: this.aktuelleWerte() },
  );

  protected readonly richtlinie = signal<Richtlinie>({ zustand: 'laedt' });

  /**
   * Was unter dem Passwort steht. Fehlt ein Dienst, steht der Grund schon oben, und die Seite lädt die Richtlinie
   * neu, sobald er wieder da ist: dann wie beim Laden.
   */
  protected readonly richtlinieAnzeige = computed(() => {
    const { zustand } = this.richtlinie();
    return zustand === 'fehler' && this.systemstatus.gesperrt() ? 'laedt' : zustand;
  });

  protected readonly richtlinieFehler = computed(() => {
    const richtlinie = this.richtlinie();
    return richtlinie.zustand === 'fehler' ? richtlinie.text : '';
  });

  private readonly passwortregeln = computed(() => {
    const richtlinie = this.richtlinie();
    return richtlinie.zustand === 'geladen' ? richtlinie.regeln : [];
  });

  private readonly fehler = new Formularfehler<Feld>({
    pruefen: () => registrierungPruefen(this.aktuelleWerte(), this.passwortregeln()),
    feld: registrierungFeld,
    text: registrierungFehlerText,
  });

  /** Keycloak hat abgelehnt, ohne dass sich eine Regel zuordnen lässt; bis zur nächsten Änderung. */
  private readonly abgelehnt = signal(false);

  protected readonly sendet = signal(false);

  /** Fehlt ein Dienst, ist die Registrierung gesperrt. */
  protected readonly systemstatus = systemstatusBeobachten();

  protected readonly hinweis = computed(() => {
    if (this.systemstatus.gesperrt()) {
      return HINWEIS_GESPERRT;
    }
    return this.fehler.hinweis() ?? (this.abgelehnt() ? FEHLER_ABGELEHNT : null);
  });

  /** Absenden erst mit Passwortrichtlinie, sonst ließe sich das Passwort nicht vorab prüfen. */
  protected readonly gesperrt = computed(
    () => this.sendet() || this.systemstatus.gesperrt() || this.richtlinie().zustand !== 'geladen',
  );

  /** Abhakliste unter dem Passwortfeld; vor der ersten Eingabe neutral. */
  protected readonly passwortRegeln = computed(() => {
    const { passwort, email } = this.werte();
    return passwortListe(this.passwortregeln(), passwort, email);
  });

  protected readonly gewaehlt = computed(() => new Set(this.werte().komponenten));

  constructor() {
    this.richtlinieLaden();

    // Konnte die Richtlinie nicht geladen werden, weil ein Dienst fehlte, sobald er wieder da ist neu versuchen.
    let warGesperrt = false;
    effect(() => {
      const gesperrt = this.systemstatus.gesperrt();
      if (warGesperrt && !gesperrt && untracked(this.richtlinie).zustand === 'fehler') {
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

  protected fehlerText(feld: Feld): string | null {
    return this.fehler.text(feld);
  }

  /** Für {@code aria-describedby}: der Fehlertext, wenn es ihn gibt, und weitere IDs. */
  protected beschreibung(feld: Feld, ...weitere: string[]): string | null {
    const ids = [this.fehlerText(feld) ? `reg-${feld}-fehler` : null, ...weitere];
    return ids.filter(Boolean).join(' ') || null;
  }

  protected richtlinieLaden(): void {
    this.richtlinie.set({ zustand: 'laedt' });
    this.auth
      .passwortrichtlinie()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (regeln) => this.richtlinie.set({ zustand: 'geladen', regeln }),
        error: (error: unknown) =>
          this.richtlinie.set({
            zustand: 'fehler',
            text: `${RICHTLINIE_FEHLER} ${fehlerGrund(error)}`,
          }),
      });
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
      .registrieren(registrierungAnfrage(this.aktuelleWerte()))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (angemeldet) => {
          if (angemeldet) {
            void this.router.navigateByUrl(STARTSEITE);
            return;
          }
          // Die automatische Anmeldung ist gescheitert: selbst anmelden.
          void this.router.navigateByUrl('/login').then(() =>
            this.benachrichtigungen.melden({
              art: 'erfolg',
              titel: 'Dein Konto wurde angelegt.',
              text: 'Bitte melde dich an.',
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
    const { komponenten, ...rest } = this.formular.getRawValue();
    return {
      ...rest,
      komponenten: KOMPONENTEN.map((k) => k.wert).filter((wert) => komponenten[wert]),
    };
  }
}
