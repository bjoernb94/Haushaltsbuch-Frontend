import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { forkJoin, map } from 'rxjs';
import { Router } from '@angular/router';
import { Benachrichtigungen } from '../../../../core/benachrichtigungen/benachrichtigungen';
import { HaushaltService } from '../../../../core/haushalt/haushalt.service';
import { KategorieService } from '../../../../core/kategorien/kategorie.service';
import { UngespeicherteEingaben } from '../../../../core/ungespeichert/ungespeicherte-eingaben';
import { HinweisBox } from '../../../../shared/hinweis-box/hinweis-box';
import { seitenaktionenMelden } from '../../../../shared/seitenaktionen/seitenaktionen';
import { geladen, ladefehler } from '../../../../shared/zustaende/ladezustand';
import { VertragFormular } from '../vertrag-formular';
import { vertragName } from '../../vertrag-texte';
import { VertragEingabe, VertragService } from '../../vertrag.service';
import { SpracheZustand } from '../../../../core/sprache/sprache-zustand';
import { TextPipe } from '../../../../core/sprache/text.pipe';

/**
 * Legt einen Vertrag an, meldet es und kehrt zur Liste zurück, die beim Öffnen neu lädt. Lädt dafür die Kategorien
 * und die Währung des Haushalts, mit der das Formular „Währung“ vorbelegt (ADR 0030 im Backend). Bis 900 px
 * mit eigener Leiste oben (Abbrechen, Sichern) statt Kopfzeile und Tab-Leiste.
 */
@Component({
  selector: 'app-neuer-vertrag-seite',
  imports: [HinweisBox, VertragFormular, TextPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './neuer-vertrag-seite.html',
  styleUrl: './neuer-vertrag-seite.scss',
})
export class NeuerVertragSeite {
  private readonly vertraege = inject(VertragService);
  private readonly kategorien = inject(KategorieService);
  private readonly haushalt = inject(HaushaltService);
  private readonly router = inject(Router);
  private readonly sprache = inject(SpracheZustand);
  private readonly destroyRef = inject(DestroyRef);
  private readonly ungespeichert = inject(UngespeicherteEingaben);
  private readonly benachrichtigungen = inject(Benachrichtigungen);

  private readonly ladung = rxResource({
    stream: () =>
      forkJoin({
        kategorien: this.kategorien.abrufen(),
        waehrung: this.haushalt.lesen().pipe(map(({ waehrung }) => waehrung)),
      }),
  });
  /** Kategorien und Vorbelegung der Währung; {@code null}, solange sie laden. */
  protected readonly daten = geladen(this.ladung);
  protected readonly ladefehler = ladefehler(this.ladung);
  protected readonly sendet = signal(false);
  private readonly formular = viewChild(VertragFormular);
  protected readonly formularId = 'neuer-vertrag';

  constructor() {
    seitenaktionenMelden(() => ({
      titel: this.sprache.text('seite.neuerVertrag'),
      pfad: { ziel: '/vertraege', label: null, text: this.sprache.text('seite.vertraege') },
      eigeneLeiste: true,
    }));
  }

  protected laden(): void {
    this.ladung.reload();
  }

  protected speichern(eingabe: VertragEingabe): void {
    // Selbst sperren: Das gerenderte `disabled` gilt erst nach dem nächsten Rendern, ein Doppelklick wäre schneller.
    if (this.sendet()) {
      return;
    }
    this.sendet.set(true);
    this.vertraege
      .anlegen(eingabe)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (vertrag) => {
          this.ungespeichert.vergessen();
          this.benachrichtigungen.melden({
            art: 'erfolg',
            titel: {
              schluessel: 'gemeinsam.meldung.vertrag.gespeichert',
              parameter: { name: vertragName(vertrag) },
            },
          });
          void this.router.navigate(['/vertraege']);
        },
        error: (error: unknown) => {
          this.sendet.set(false);
          this.formular()?.speicherfehlerZeigen(error);
        },
      });
  }

  protected zurueck(): void {
    void this.router.navigate(['/vertraege']);
  }
}
