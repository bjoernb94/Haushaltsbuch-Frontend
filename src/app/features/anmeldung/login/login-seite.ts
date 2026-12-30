import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { sichereRuecksprungUrl } from '../../../core/auth/auth.guards';
import { AuthService } from '../../../core/auth/auth.service';
import { Benachrichtigungen } from '../../../core/benachrichtigungen/benachrichtigungen';
import { Nachricht } from '../../../core/benachrichtigungen/nachricht';
import { fehlerMelden } from '../../../core/fehler/allgemeiner-fehler';
import { problemCode } from '../../../core/fehler/problem';
import { anfragePruefen } from '../../../core/pruefung/pruefung';
import { systemstatusBeobachten } from '../../../core/systemstatus/systemstatus.service';
import { AnmeldeRahmen } from '../anmelde-rahmen/anmelde-rahmen';
import { HERKUNFT } from '../../../shared/herkunft/herkunft';
import {
  fehlerFokussieren,
  Formularfehler,
  nachDemKlick,
} from '../../../shared/formular/formularfehler';
import { HinweisBox } from '../../../shared/hinweis-box/hinweis-box';
import { SystemstatusLeiste } from '../../../shared/systemstatus-leiste/systemstatus-leiste';
import { Schluessel } from '../../../core/sprache/schluessel';
import { SpracheZustand } from '../../../core/sprache/sprache-zustand';
import { TextPipe } from '../../../core/sprache/text.pipe';

const FELDER = ['email', 'passwort'] as const;

type Feld = (typeof FELDER)[number];

const PFLICHT_TEXT: Readonly<Record<Feld, Schluessel>> = {
  email: 'gemeinsam.fehler.feld.emailEingeben',
  passwort: 'gemeinsam.fehler.feld.passwortEingeben',
};

/** Fehler der Anmeldung ohne Feld; sie stehen in der Box über dem Formular. */
const FEHLERTEXTE: Readonly<Record<string, Schluessel>> = {
  ANMELDUNG_UNGUELTIG: 'anmeldung.login.ungueltig',
  ANMELDUNG_GESPERRT: 'gemeinsam.meldung.anmeldung.gesperrt',
  ANMELDUNG_NICHT_EINGERICHTET: 'gemeinsam.meldung.anmeldung.nichtEingerichtet',
};

/** Titel des Fehler-Toasts bei allen anderen Fehlern, z. B. Server nicht erreichbar. */
const FEHLER_ALLGEMEIN: Nachricht = { schluessel: 'gemeinsam.meldung.anmeldung.fehler' };

/**
 * Konto nur in Keycloak, ohne Haushalt (nach einem Abbruch bei der Registrierung oder wenn beim Löschen des Kontos
 * nur die Daten gelöscht wurden): Erneutes Anmelden hilft nicht, nur der Support. Der Text mit Link steht im Template.
 */
const KONTO_UNVOLLSTAENDIG = 'KONTO_UNVOLLSTAENDIG';

@Component({
  selector: 'app-login-seite',
  imports: [
    TextPipe,
    ReactiveFormsModule,
    RouterLink,
    AnmeldeRahmen,
    HinweisBox,
    SystemstatusLeiste,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './login-seite.html',
  styleUrl: './login-seite.scss',
})
export class LoginSeite {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly sprache = inject(SpracheZustand);
  private readonly benachrichtigungen = inject(Benachrichtigungen);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);

  /** Seite, auf die der Nutzer vor der Anmeldung wollte (Query-Parameter). */
  readonly returnUrl = input<string>();

  /**
   * {@code sitzung}: hierher, weil die Sitzung abgelaufen ist; {@code anderesKonto}: weil sich in einem anderen Tab ein
   * anderer Nutzer angemeldet hat (Query-Parameter).
   */
  readonly grund = input<string>();

  protected readonly formular = inject(NonNullableFormBuilder).group({
    email: [''],
    passwort: [''],
  });

  private readonly formularElement = viewChild.required<ElementRef<HTMLElement>>('formularElement');

  private readonly fehler = new Formularfehler<Feld>({
    pruefen: () => anfragePruefen('AnmeldungAnfrage', this.formular.getRawValue()),
    feld: (pfad) => FELDER.find((feld) => feld === pfad),
    text: (feld, { code }) =>
      code === 'NotNull' || code === 'NotEmpty' ? this.sprache.text(PFLICHT_TEXT[feld]) : undefined,
    uebersetzen: (schluessel, platzhalter) => this.sprache.text(schluessel, platzhalter),
  });

  /** Fehler der Anmeldung ohne Feld (z. B. falsche Zugangsdaten), bis zur nächsten Eingabe. */
  private readonly anmeldeFehler = signal<Schluessel | null>(null);

  private readonly kontoUnvollstaendig = signal(false);

  /** Beide Felder rot, wenn die Zugangsdaten nicht passen, nicht z. B. bei gesperrtem Konto. */
  private readonly eingabenFalsch = signal(false);

  protected readonly sendet = signal(false);

  /** Fehlt ein Dienst, sind Login und Registrierung gesperrt. */
  protected readonly systemstatus = systemstatusBeobachten();

  protected readonly fehlerHinweis = computed(() => {
    if (this.systemstatus.gesperrt()) {
      return this.sprache.text('anmeldung.login.gesperrt');
    }
    const anmeldeFehler = this.anmeldeFehler();
    return this.fehler.hinweis() ?? (anmeldeFehler && this.sprache.text(anmeldeFehler));
  });

  /** Hinweis auf den Support; gesperrt und Fehler an den Feldern gehen vor. */
  protected readonly supportHinweis = computed(
    () => !this.fehlerHinweis() && this.kontoUnvollstaendig(),
  );

  /** Nach Ablauf der Sitzung ein Hinweis, kein Fehler; nur ohne andere Meldung. */
  protected readonly sitzungHinweis = computed(
    () => this.grund() === 'sitzung' && !this.fehlerHinweis() && !this.supportHinweis(),
  );

  /** Ebenso, wenn in einem anderen Tab ein anderes Konto angemeldet ist. */
  protected readonly anderesKontoHinweis = computed(
    () => this.grund() === 'anderesKonto' && !this.fehlerHinweis() && !this.supportHinweis(),
  );

  /** „Zurück“ im Impressum führt wieder hierher, mit returnUrl. */
  protected readonly impressumState = () => ({ [HERKUNFT]: this.router.url });

  constructor() {
    for (const feld of FELDER) {
      this.formular.controls[feld].valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
        this.fehler.geaendert(feld);
        // Wie im Design: Sobald der Nutzer tippt, verschwindet die Fehlermeldung der Anmeldung.
        this.anmeldeFehler.set(null);
        this.kontoUnvollstaendig.set(false);
        this.eingabenFalsch.set(false);
      });
    }
  }

  protected fehlerText(feld: Feld): string | null {
    return this.fehler.text(feld);
  }

  protected ungueltig(feld: Feld): boolean {
    return !!this.fehlerText(feld) || (this.eingabenFalsch() && !this.systemstatus.gesperrt());
  }

  protected feldVerlassen(event: FocusEvent): void {
    const feld = event.target instanceof HTMLElement ? event.target.dataset['feld'] : undefined;
    if (feld === 'email' || feld === 'passwort') {
      nachDemKlick(() => this.fehler.verlassen(feld));
    }
  }

  protected anmelden(): void {
    if (this.sendet() || this.systemstatus.gesperrt()) {
      return;
    }
    if (!this.fehler.absenden()) {
      this.fehlerZeigen();
      return;
    }
    const { email, passwort } = this.formular.getRawValue();

    this.sendet.set(true);
    this.auth
      .anmelden(email.trim(), passwort)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => void this.router.navigateByUrl(sichereRuecksprungUrl(this.returnUrl())),
        error: (error: unknown) => {
          this.sendet.set(false);
          const code = problemCode(error);
          const text = FEHLERTEXTE[code ?? ''] ?? null;
          this.kontoUnvollstaendig.set(code === KONTO_UNVOLLSTAENDIG);
          this.anmeldeFehler.set(text);
          this.eingabenFalsch.set(code === 'ANMELDUNG_UNGUELTIG');
          if (text || code === KONTO_UNVOLLSTAENDIG) {
            return;
          }
          if (this.fehler.antwort(error)) {
            this.fehlerZeigen();
          } else {
            fehlerMelden(this.benachrichtigungen, FEHLER_ALLGEMEIN, error);
          }
        },
      });
  }

  private fehlerZeigen(): void {
    afterNextRender(() => fehlerFokussieren(this.formularElement().nativeElement), {
      injector: this.injector,
    });
  }
}
