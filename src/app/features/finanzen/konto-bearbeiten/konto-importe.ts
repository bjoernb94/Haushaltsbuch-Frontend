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
  output,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  KontoimportLoeschvorschauAntwort,
  UebernommenerImportAntwort,
} from '../../../core/api/api';
import { Benachrichtigungen } from '../../../core/benachrichtigungen/benachrichtigungen';
import { fehlerMelden } from '../../../core/fehler/allgemeiner-fehler';
import { problemCode } from '../../../core/fehler/problem';
import { TextFunktion } from '../../../core/sprache/schluessel';
import { FormatZustand } from '../../../core/sprache/format-zustand';
import { SpracheZustand } from '../../../core/sprache/sprache-zustand';
import { TextPipe } from '../../../core/sprache/text.pipe';
import { BestaetigenDialog } from '../../../shared/bestaetigen-dialog/bestaetigen-dialog';
import { KontoimportService } from '../import/kontoimport.service';
import {
  importDatum,
  importDateien,
  importLoeschText,
  importTag,
  importTitel,
  importUmfang,
} from './import-texte';

/** So viele zeigt die Liste, bis man „Ältere Importe anzeigen“ wählt (IL-2). */
const SICHTBAR = 5;

/**
 * Karte „Importe“ in „Konto bearbeiten“ (IL-1 bis IL-3): die übernommenen Importe, der neueste zuerst, ab sechs die
 * fünf neuesten und „Ältere Importe anzeigen“. „Löschen“ holt erst die Rückfrage vom Backend
 * ({@code loeschvorschau}), dann löscht „Import löschen“ den ganzen Import sofort, unabhängig vom Formular darüber.
 * Danach Toast, Fokus auf die Überschrift und {@link geloescht}; die Seite nimmt den Eintrag heraus und lädt neu.
 * Ein Fehler lässt die Rückfrage stehen; ist der Import schon fort (404), Info-Toast und ebenfalls {@link geloescht}.
 * Ohne Importe fehlt die Karte.
 */
@Component({
  selector: 'app-konto-importe',
  imports: [BestaetigenDialog, TextPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './konto-importe.html',
  styleUrl: './konto-importe.scss',
})
export class KontoImporte {
  private readonly kontoimporte = inject(KontoimportService);
  private readonly benachrichtigungen = inject(Benachrichtigungen);
  private readonly format = inject(FormatZustand).aktuell;
  private readonly sprache = inject(SpracheZustand);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Neuester zuerst, wie vom Backend. */
  readonly importe = input.required<UebernommenerImportAntwort[]>();
  /** Gemeinsames Konto: Die Rückfrage sagt, dass das Löschen alle im Haushalt betrifft. */
  readonly gemeinsam = input(false);
  /** Gelöscht oder schon fort, der Toast ist da; mit der ID des Imports. */
  readonly geloescht = output<string>();

  private readonly ueberschrift = viewChild<ElementRef<HTMLElement>>('ueberschrift');

  private readonly textFunktion: TextFunktion = (schluessel, platzhalter) =>
    this.sprache.text(schluessel, platzhalter);

  protected readonly alle = signal(false);
  protected readonly mehr = computed(() => !this.alle() && this.importe().length > SICHTBAR);
  protected readonly zeilen = computed(() => {
    const format = this.format();
    const liste = this.mehr() ? this.importe().slice(0, SICHTBAR) : this.importe();
    return liste.map((eintrag) => ({
      eintrag,
      titel: importTitel(eintrag, format, this.textFunktion),
      dateien: importDateien(eintrag, format, this.textFunktion),
      umfang: importUmfang(eintrag, format, this.textFunktion),
    }));
  });

  /** Der Import, nach dem gefragt wird oder dessen Vorschau lädt. */
  private readonly gefragt = signal<UebernommenerImportAntwort | null>(null);
  protected readonly vorschau = signal<KontoimportLoeschvorschauAntwort | null>(null);
  protected readonly vorschauLaedt = signal(false);
  protected readonly loescht = signal(false);

  protected readonly frageTitel = computed(() => {
    const eintrag = this.gefragt();
    return eintrag
      ? this.sprache.text('finanzen.importe.frage', { datum: this.datum(eintrag) })
      : '';
  });
  protected readonly frageText = computed(() => {
    const vorschau = this.vorschau();
    return vorschau
      ? importLoeschText(vorschau, this.gemeinsam(), this.format(), this.textFunktion)
      : '';
  });

  protected knopfId(eintrag: UebernommenerImportAntwort): string {
    return `import-${eintrag.id}`;
  }

  /** Mit Datei oder Anzahl der Dateien, damit sich Importe vom selben Tag unterscheiden (IL-1). */
  protected label(eintrag: UebernommenerImportAntwort): string {
    return this.sprache.text('finanzen.importe.loeschenLabel', {
      datum: this.datum(eintrag),
      dateien: importDateien(eintrag, this.format(), this.textFunktion),
    });
  }

  /** Ob dieser Knopf gerade die Rückfrage holt; der Knopf bleibt fokussierbar, damit der Dialog zu ihm zurückfindet. */
  protected laedt(eintrag: UebernommenerImportAntwort): boolean {
    return this.vorschauLaedt() && this.gefragt()?.id === eintrag.id;
  }

  /** „Ältere Importe anzeigen“: Der Knopf geht, der Fokus an den ersten Import, der dazukommt. */
  protected alleZeigen(): void {
    const erster = this.importe()[SICHTBAR];
    this.alle.set(true);
    afterNextRender(
      () =>
        erster &&
        this.host.nativeElement.querySelector<HTMLElement>(`#${this.knopfId(erster)}`)?.focus(),
      {
        injector: this.injector,
      },
    );
  }

  /** Holt die Rückfrage vom Backend und stellt sie dann; solange etwas läuft, geschieht nichts. */
  protected fragen(eintrag: UebernommenerImportAntwort): void {
    if (this.vorschauLaedt() || this.loescht() || this.vorschau()) {
      return;
    }
    this.gefragt.set(eintrag);
    this.vorschauLaedt.set(true);
    this.kontoimporte
      .loeschvorschau(eintrag.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (vorschau) => {
          this.vorschauLaedt.set(false);
          this.vorschau.set(vorschau);
        },
        error: (error: unknown) => {
          this.vorschauLaedt.set(false);
          this.fehler(eintrag, error);
        },
      });
  }

  /** „Import löschen“ löscht; „nein“ kommt auch beim Schließen nach der Antwort und ändert dann nichts. */
  protected antwort(ja: boolean): void {
    const eintrag = this.gefragt();
    if (!ja || !eintrag) {
      if (!this.loescht()) {
        this.vorschau.set(null);
      }
      return;
    }
    // Selbst sperren: Das gerenderte `disabled` gilt erst nach dem nächsten Rendern, ein Doppelklick wäre schneller.
    if (this.loescht()) {
      return;
    }
    this.loescht.set(true);
    this.kontoimporte
      .verwerfen(eintrag.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.loescht.set(false);
          this.vorschau.set(null);
          this.benachrichtigungen.melden({
            art: 'erfolg',
            titel: {
              schluessel: 'gemeinsam.meldung.kontoimport.geloescht',
              parameter: { datum: { typ: 'datum', wert: importTag(eintrag) } },
            },
          });
          this.weg(eintrag);
        },
        error: (error: unknown) => {
          this.loescht.set(false);
          this.fehler(eintrag, error);
        },
      });
  }

  /** 404: Info-Toast, die Rückfrage schließt, der Eintrag geht. Sonst Fehler-Toast, eine offene Rückfrage bleibt. */
  private fehler(eintrag: UebernommenerImportAntwort, error: unknown): void {
    const parameter = { datum: { typ: 'datum', wert: importTag(eintrag) } } as const;
    if (problemCode(error) === 'NICHT_GEFUNDEN') {
      this.vorschau.set(null);
      this.benachrichtigungen.melden({
        art: 'info',
        titel: { schluessel: 'gemeinsam.meldung.kontoimport.nichtGefunden', parameter },
      });
      this.weg(eintrag);
      return;
    }
    fehlerMelden(
      this.benachrichtigungen,
      { schluessel: 'gemeinsam.meldung.kontoimport.loeschenFehler', parameter },
      error,
    );
  }

  /**
   * Der Knopf der Zeile ist fort, der Dialog gibt den Fokus an nichts zurück: Er geht an die Überschrift der Karte.
   * War es der letzte Import, fällt die Karte fort, und die Seite setzt den Fokus.
   */
  private weg(eintrag: UebernommenerImportAntwort): void {
    const letzter = this.importe().length === 1;
    this.gefragt.set(null);
    this.geloescht.emit(eintrag.id);
    if (!letzter) {
      afterNextRender(() => this.ueberschrift()?.nativeElement.focus(), {
        injector: this.injector,
      });
    }
  }

  private datum(eintrag: UebernommenerImportAntwort): string {
    return importDatum(eintrag, this.format());
  }
}
