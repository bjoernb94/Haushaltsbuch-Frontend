import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { AuthService } from '../../core/auth/auth.service';
import { Benachrichtigungen } from '../../core/benachrichtigungen/benachrichtigungen';
import { Nachricht } from '../../core/benachrichtigungen/nachricht';
import { fehlerMelden } from '../../core/fehler/allgemeiner-fehler';
import { problemCode } from '../../core/fehler/problem';
import { anfragePruefen } from '../../core/pruefung/pruefung';
import { Sitzung } from '../../core/sitzung/sitzung';
import {
  fehlerFokussieren,
  Formularfehler,
  nachDemKlick,
} from '../../shared/formular/formularfehler';
import { Schluessel } from '../../core/sprache/schluessel';
import { SpracheZustand } from '../../core/sprache/sprache-zustand';
import { TextPipe } from '../../core/sprache/text.pipe';

const FEHLER_TITEL: Nachricht = { schluessel: 'gemeinsam.meldung.anmeldung.fehler' };

/** Fehler der Anmeldung ohne Feld; als Toast, der Dialog bleibt offen. */
const FEHLERTEXTE: Readonly<Record<string, Nachricht>> = {
  ANMELDUNG_GESPERRT: { schluessel: 'gemeinsam.meldung.anmeldung.gesperrt' },
  ANMELDUNG_NICHT_EINGERICHTET: { schluessel: 'gemeinsam.meldung.anmeldung.nichtEingerichtet' },
  KONTO_UNVOLLSTAENDIG: { schluessel: 'gemeinsam.meldung.anmeldung.unvollstaendig' },
};

/**
 * „Deine Sitzung ist abgelaufen“ (oder „in einem anderen Tab abgemeldet“) mit ungespeicherten Eingaben (WCAG 2.2.5): neu anmelden, ohne die Seite zu
 * verlassen; die Eingaben bleiben im Speicher. Ohne Zeitlimit, damit Zeit für den Passwort-Manager bleibt. Die
 * E-Mail-Adresse steht fest (dieselbe Person, {@code autocomplete="username"}), Fehler am Passwortfeld, der Dialog
 * bleibt offen. Dahinter ist die Seite weichgezeichnet und inert: Der Rechner kann unbeaufsichtigt sein.
 */
@Component({
  selector: 'app-sitzung-anmelden',
  imports: [TextPipe, ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './sitzung-anmelden.html',
  styleUrl: './sitzung-anmelden.scss',
})
export class SitzungAnmelden {
  private readonly sitzung = inject(Sitzung);
  private readonly auth = inject(AuthService);
  private readonly benachrichtigungen = inject(Benachrichtigungen);
  private readonly sprache = inject(SpracheZustand);
  private readonly injector = inject(Injector);

  protected readonly email = () => this.auth.nutzer()?.email ?? '';

  protected readonly formular = new FormGroup({
    passwort: new FormControl('', { nonNullable: true }),
  });

  private readonly passwort = this.formular.controls.passwort;

  protected readonly sendet = signal(false);

  private readonly fehler = new Formularfehler<'passwort'>({
    pruefen: () =>
      anfragePruefen('AnmeldungAnfrage', { email: this.email(), passwort: this.passwort.value }),
    feld: (pfad) => (pfad === 'passwort' ? 'passwort' : undefined),
    text: (_feld, { code }) =>
      code === 'NotEmpty' || code === 'NotNull'
        ? this.sprache.text('gemeinsam.fehler.feld.passwortEingeben')
        : undefined,
    uebersetzen: (schluessel, platzhalter) => this.sprache.text(schluessel, platzhalter),
  });

  /** Falsches Passwort: am Feld, bis es sich ändert. */
  private readonly falsch = signal(false);

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly feld = viewChild<ElementRef<HTMLInputElement>>('feld');

  protected readonly offen = computed(() => this.sitzung.zustand() === 'neu-anmelden');

  protected readonly titel = computed<Schluessel>(() =>
    this.sitzung.neuAnmeldenGrund() === 'abgemeldet'
      ? 'sitzung.abgelaufen.titelAbgemeldet'
      : 'sitzung.abgelaufen.titel',
  );

  constructor() {
    this.passwort.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.fehler.geaendert('passwort');
      this.falsch.set(false);
    });
    effect(() => {
      const dialog = this.dialog().nativeElement;
      if (this.offen()) {
        if (!dialog.open) {
          this.passwort.reset();
          this.falsch.set(false);
          dialog.showModal();
          // Der Inhalt steht erst nach dem nächsten Rendern im Dialog.
          afterNextRender(() => this.feld()?.nativeElement.focus(), { injector: this.injector });
        }
      } else if (dialog.open) {
        dialog.close();
      }
    });
  }

  protected fehlerText(): string | null {
    return this.falsch()
      ? this.sprache.text('sitzung.abgelaufen.passwortFalsch')
      : this.fehler.text('passwort');
  }

  protected verlassen(): void {
    nachDemKlick(() => this.fehler.verlassen('passwort'));
  }

  /** Esc schließt nicht: Die Sitzung ist fort, es geht nur mit Anmelden oder Abmelden weiter. */
  protected esc(event: Event): void {
    event.preventDefault();
  }

  protected abmelden(): void {
    if (!this.sendet()) {
      this.sitzung.abmeldenNachAblauf();
    }
  }

  protected anmelden(): void {
    // Fehlt ein Dienst, kommt der Fehler als Toast; ohne eigene Abfrage des Systemstatus (die Shell fragt schon).
    if (this.sendet()) {
      return;
    }
    if (!this.fehler.absenden()) {
      this.fehlerZeigen();
      return;
    }
    this.sendet.set(true);
    this.auth.anmelden(this.email(), this.passwort.value).subscribe({
      next: () => {
        this.sendet.set(false);
        this.sitzung.wiederAngemeldet();
      },
      error: (error: unknown) => {
        this.sendet.set(false);
        const code = problemCode(error);
        if (code === 'ANMELDUNG_UNGUELTIG') {
          this.falsch.set(true);
          this.fehlerZeigen();
        } else if (code && FEHLERTEXTE[code]) {
          this.benachrichtigungen.melden({
            art: 'fehler',
            titel: FEHLER_TITEL,
            text: FEHLERTEXTE[code],
          });
        } else if (this.fehler.antwort(error)) {
          this.fehlerZeigen();
        } else {
          fehlerMelden(this.benachrichtigungen, FEHLER_TITEL, error);
        }
      },
    });
  }

  private fehlerZeigen(): void {
    afterNextRender(() => fehlerFokussieren(this.dialog().nativeElement), {
      injector: this.injector,
    });
  }
}
