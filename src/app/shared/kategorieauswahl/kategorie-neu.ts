import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  Feldfehler,
  KategorieAnfrage,
  KategorieAntwort,
  Kategorieart,
  Kategoriefarbe,
} from '../../core/api/api';
import { Benachrichtigungen } from '../../core/benachrichtigungen/benachrichtigungen';
import { fehlerMelden } from '../../core/fehler/allgemeiner-fehler';
import { problemCode } from '../../core/fehler/problem';
import { farbvorschlag, nameVergeben, Standardnamen } from '../../core/kategorien/kategorie-namen';
import { kategorieNameParameter } from '../../core/kategorien/kategorie-texte';
import { KategorieService } from '../../core/kategorien/kategorie.service';
import { anfragePruefen, textBereinigen } from '../../core/pruefung/pruefung';
import { Schluessel } from '../../core/sprache/schluessel';
import { FormatZustand } from '../../core/sprache/format-zustand';
import { SpracheZustand } from '../../core/sprache/sprache-zustand';
import { TextPipe } from '../../core/sprache/text.pipe';
import { Farbwahl } from '../farbwahl/farbwahl';
import { Formularfehler } from '../formular/formularfehler';
import { Auswahlkategorie } from './auswahlkategorie';

/** Was die Stelle für eine neue Kategorie vorgibt (AN-20): Art und Verwendung werden nicht gefragt. */
export interface NeueKategorie {
  art: Kategorieart;
  fuerBuchungen: boolean;
  fuerVertraege: boolean;
  /**
   * Steht unter dem Namen und sagt, wofür die Kategorie gilt, z. B. „Als Ausgabe für Verträge.“; ohne, wenn es schon
   * darüber steht (Dialog des Kategoriemenüs).
   */
  hilfe?: Schluessel;
}

/** Nur der Name zeigt Fehler; einer zur Farbe (die immer gesetzt ist) wird allgemein gemeldet. */
type Feld = 'name';

/**
 * „Neue Kategorie anlegen …“ unter der Kategorieauswahl: fragt Name und Farbe, vorbelegt mit der ersten Farbe, die in
 * der Art noch frei ist (AN-20). Kein eigenes {@code form}, weil die Auswahl meist in einem steht: Knöpfe
 * {@code type="button"}, Enter im Namen legt an, Esc schließt ohne Folgen (auch nicht für einen Dialog darum). Die
 * neue Kategorie bleibt, auch wenn das Formular darum nicht gespeichert wird.
 */
@Component({
  selector: 'app-kategorie-neu',
  imports: [Farbwahl, TextPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './kategorie-neu.html',
  styleUrl: './kategorie-neu.scss',
  host: { '(keydown)': 'taste($event)', '[class.flach]': 'flach()' },
})
export class KategorieNeu {
  private readonly service = inject(KategorieService);
  private readonly sprache = inject(SpracheZustand);
  private readonly benachrichtigungen = inject(Benachrichtigungen);
  private readonly destroyRef = inject(DestroyRef);

  /** Die ID der Auswahl; die Felder hier hängen daran. */
  readonly feldId = input.required<string>();
  readonly vorgabe = input.required<NeueKategorie>();
  /** Der ganze Katalog, auch Ausgeblendetes: für den Vorschlag der Farbe und doppelte Namen. */
  readonly katalog = input.required<readonly Auswahlkategorie[]>();
  /** In einem Dialog: ohne eigenen Kasten, die Farben auf der Fläche. */
  readonly flach = input(false);

  readonly angelegt = output<KategorieAntwort>();
  readonly abbrechen = output();

  protected readonly name = signal('');
  private readonly gewaehlteFarbe = signal<Kategoriefarbe | null>(null);
  protected readonly farbe = computed(
    () => this.gewaehlteFarbe() ?? farbvorschlag(this.katalog(), this.vorgabe().art),
  );
  protected readonly sendet = signal(false);

  private readonly standardnamen = signal<Standardnamen>([]);
  private readonly text = this.sprache.text.bind(this.sprache);

  private readonly fehler = new Formularfehler<Feld>({
    pruefen: () => this.pruefen(),
    feld: (pfad) => (pfad === 'name' || pfad === 'schluessel' ? 'name' : undefined),
    text: (feld, fehler) => this.fehlerText(fehler),
    format: inject(FormatZustand).aktuell,
    uebersetzen: (schluessel, platzhalter) => this.sprache.text(schluessel, platzhalter),
  });
  protected readonly nameFehler = computed(() => this.fehler.texte().get('name') ?? null);

  private readonly nameFeld = viewChild.required<ElementRef<HTMLInputElement>>('nameFeld');

  constructor() {
    afterNextRender(() => this.nameFeld().nativeElement.focus());
    void this.sprache
      .ausAllenSprachen((texte) => texte.gemeinsam.kategorie)
      .then((namen) => this.standardnamen.set(namen));
  }

  protected nameId(): string {
    return `${this.feldId()}-neu-name`;
  }

  protected nameGeaendert(event: Event): void {
    this.name.set((event.target as HTMLInputElement).value);
    this.fehler.geaendert('name');
  }

  protected farbeGewaehlt(farbe: Kategoriefarbe): void {
    this.gewaehlteFarbe.set(farbe);
  }

  protected taste(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      // Sonst schlösse Esc auch einen Dialog, in dem das Formular steht.
      event.preventDefault();
      event.stopPropagation();
      if (!this.sendet()) {
        this.abbrechen.emit();
      }
    } else if (event.key === 'Enter' && event.target === this.nameFeld().nativeElement) {
      // Sonst schickte Enter das umgebende Formular ab.
      event.preventDefault();
      this.anlegen();
    }
  }

  protected anlegen(): void {
    if (this.sendet()) {
      return;
    }
    if (!this.fehler.absenden()) {
      this.nameFeld().nativeElement.focus();
      return;
    }
    this.sendet.set(true);
    this.service
      .anlegen(this.anfrage())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (kategorie) => {
          this.sendet.set(false);
          this.benachrichtigungen.melden({
            art: 'erfolg',
            titel: {
              schluessel: 'gemeinsam.meldung.kategorie.angelegt',
              parameter: { name: kategorieNameParameter(kategorie) },
            },
          });
          this.angelegt.emit(kategorie);
        },
        error: (error: unknown) => this.anlegenFehler(error),
      });
  }

  private anlegenFehler(error: unknown): void {
    this.sendet.set(false);
    if (problemCode(error) === 'ZU_VIELE_KATEGORIEN') {
      // Die Eingaben bleiben, falls jemand erst eine andere löscht.
      this.benachrichtigungen.melden({
        art: 'fehler',
        titel: { schluessel: 'gemeinsam.meldung.kategorie.zuViele' },
        text: { schluessel: 'gemeinsam.meldung.kategorie.zuVieleText' },
      });
      return;
    }
    if (this.fehler.antwort(error)) {
      this.nameFeld().nativeElement.focus();
      return;
    }
    fehlerMelden(
      this.benachrichtigungen,
      { schluessel: 'gemeinsam.meldung.kategorie.speichernFehler' },
      error,
    );
  }

  private anfrage(): KategorieAnfrage {
    const { art, fuerBuchungen, fuerVertraege } = this.vorgabe();
    // Leer schickt es wie das Backend null, damit die Prüfung „Bitte gib einen Namen ein.“ meldet.
    const name = textBereinigen(this.name()) as string;
    return { name, art, fuerBuchungen, fuerVertraege, farbe: this.farbe() };
  }

  private pruefen(): Feldfehler[] {
    // Ein leerer Name ist null und meldet hier schon NotNull.
    const fehler = anfragePruefen('KategorieAnfrage', this.anfrage());
    const name = textBereinigen(this.name());
    if (name && nameVergeben(name, this.katalog(), this.standardnamen(), this.text)) {
      fehler.push({ feld: 'name', code: 'NameVergeben', parameter: {} });
    }
    return fehler;
  }

  private fehlerText({ code }: Feldfehler): string | null {
    switch (code) {
      case 'NotNull':
        return this.text('gemeinsam.kategorieformular.nameFehlt');
      case 'NameVergeben':
        return this.text('gemeinsam.kategorieformular.nameVergeben');
      default:
        return null;
    }
  }
}
