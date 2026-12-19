import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  Injector,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { Benachrichtigungen } from '../../../core/benachrichtigungen/benachrichtigungen';
import { Nachricht } from '../../../core/benachrichtigungen/nachricht';
import { fehlerMelden } from '../../../core/fehler/allgemeiner-fehler';
import { problemCode } from '../../../core/fehler/problem';
import { anfragePruefen } from '../../../core/pruefung/pruefung';
import { systemstatusBeobachten } from '../../../core/systemstatus/systemstatus.service';
import { UngespeicherteEingaben } from '../../../core/ungespeichert/ungespeicherte-eingaben';
import {
  fehlerFokussieren,
  Formularfehler,
  nachDemKlick,
} from '../../../shared/formular/formularfehler';
import { KontoService } from './konto.service';
import { SpracheZustand } from '../../../core/sprache/sprache-zustand';
import { TextPipe } from '../../../core/sprache/text.pipe';

/** Titel des Fehler-Toasts, wenn nichts gelöscht wurde. */
const FEHLER_TITEL: Nachricht = { schluessel: 'gemeinsam.meldung.konto.loeschenFehler' };

const GESPERRT_TEXT: Nachricht = { schluessel: 'gemeinsam.meldung.anmeldung.gesperrt' };

/**
 * Rückfrage „Konto endgültig löschen?“ mit dem Passwort (Design System: Dialog mit Feld). Natives {@code dialog},
 * geöffnet, sobald es angezeigt wird; die Seite blendet es aus, wenn {@link geschlossen} kommt. Fehler am Feld ohne
 * Fehlerbox, der Dialog bleibt dabei offen, auch bei Fehlern ohne Feld (Toast). Während das Backend löscht, schließen
 * weder Esc noch „Abbrechen“. Nach dem Löschen ist die Session beendet: zum Login mit einem Toast.
 */
@Component({
  selector: 'app-konto-loeschen-dialog',
  imports: [TextPipe, ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './konto-loeschen-dialog.html',
  styleUrl: './konto-loeschen-dialog.scss',
})
export class KontoLoeschenDialog {
  private readonly konto = inject(KontoService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly benachrichtigungen = inject(Benachrichtigungen);
  private readonly ungespeichert = inject(UngespeicherteEingaben);
  private readonly sprache = inject(SpracheZustand);
  private readonly injector = inject(Injector);

  readonly geschlossen = output<void>();

  protected readonly formular = new FormGroup({
    passwort: new FormControl('', { nonNullable: true }),
  });

  private readonly passwort = this.formular.controls.passwort;

  protected readonly sendet = signal(false);

  /** Fehlt ein Dienst, lässt sich nicht löschen (wie Login und Registrierung). */
  protected readonly systemstatus = systemstatusBeobachten();

  private readonly fehler = new Formularfehler<'passwort'>({
    pruefen: () => anfragePruefen('KontoLoeschungAnfrage', { passwort: this.passwort.value }),
    feld: (pfad) => (pfad === 'passwort' ? 'passwort' : undefined),
    text: (_feld, { code }) =>
      code === 'NotEmpty' || code === 'NotNull'
        ? this.sprache.text('einstellungen.profil.passwortFehlt')
        : code === 'PasswortFalsch'
          ? this.sprache.text('einstellungen.profil.passwortFalsch')
          : undefined,
    uebersetzen: (schluessel, platzhalter) => this.sprache.text(schluessel, platzhalter),
  });

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly feld = viewChild.required<ElementRef<HTMLInputElement>>('feld');

  constructor() {
    this.passwort.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.fehler.geaendert('passwort');
    });
    // Öffnet modal mit dem Fokus im Passwortfeld; beim Schließen gibt der Browser ihn an den Knopf der Seite zurück.
    afterNextRender(() => {
      this.dialog().nativeElement.showModal();
      this.feld().nativeElement.focus();
    });
  }

  protected fehlerText(): string | null {
    return this.fehler.text('passwort');
  }

  protected verlassen(): void {
    nachDemKlick(() => this.fehler.verlassen('passwort'));
  }

  /** Esc: nicht, solange das Backend löscht. */
  protected abbrechenPerTaste(event: Event): void {
    if (this.sendet()) {
      event.preventDefault();
    }
  }

  protected schliessen(): void {
    if (!this.sendet()) {
      this.dialog().nativeElement.close();
    }
  }

  protected loeschen(): void {
    if (this.sendet() || this.systemstatus.gesperrt()) {
      return;
    }
    if (!this.fehler.absenden()) {
      this.fehlerZeigen();
      return;
    }
    this.sendet.set(true);
    // Ohne takeUntilDestroyed: Ist das Konto gelöscht, muss es zum Login gehen, auch wenn der Dialog inzwischen weg ist.
    this.konto.loeschen({ passwort: this.passwort.value }).subscribe({
      next: ({ kontoGeloescht }) => this.geloescht(kontoGeloescht),
      error: (error: unknown) => {
        this.sendet.set(false);
        if (problemCode(error) === 'ANMELDUNG_GESPERRT') {
          this.benachrichtigungen.melden({
            art: 'fehler',
            titel: FEHLER_TITEL,
            text: GESPERRT_TEXT,
          });
        } else if (this.fehler.antwort(error)) {
          this.fehlerZeigen();
        } else {
          fehlerMelden(this.benachrichtigungen, FEHLER_TITEL, error);
        }
      },
    });
  }

  /** Die Session ist beendet: alles vergessen wie beim Abmelden, dann zum Login und dort der Toast. */
  private geloescht(kontoGeloescht: boolean): void {
    this.benachrichtigungen.leeren();
    this.auth.zuruecksetzen();
    this.ungespeichert.vergessen();
    void this.router.navigateByUrl('/login').then(() =>
      this.benachrichtigungen.melden(
        kontoGeloescht
          ? { art: 'erfolg', titel: { schluessel: 'gemeinsam.meldung.konto.geloescht' } }
          : {
              art: 'warnung',
              titel: { schluessel: 'gemeinsam.meldung.konto.datenGeloescht' },
              text: { schluessel: 'gemeinsam.meldung.konto.datenGeloeschtText' },
              link: {
                ziel: '/impressum',
                abschnitt: 'kontakt',
                text: { schluessel: 'gemeinsam.meldung.konto.zumKontakt' },
              },
              dauerhaft: true,
            },
      ),
    );
  }

  private fehlerZeigen(): void {
    afterNextRender(() => fehlerFokussieren(this.dialog().nativeElement), {
      injector: this.injector,
    });
  }
}
