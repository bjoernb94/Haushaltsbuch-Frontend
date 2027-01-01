import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterOutlet } from '@angular/router';
import { KategorieAntwort } from '../../../core/api/api';
import { HaushaltZustand } from '../../../core/haushalt/haushalt-zustand';
import { KategorieService } from '../../../core/kategorien/kategorie.service';
import { KATEGORIEARTEN, nachName } from '../../../core/kategorien/kategorie-texte';
import { FormatZustand } from '../../../core/sprache/format-zustand';
import { Schluessel } from '../../../core/sprache/schluessel';
import { SpracheZustand } from '../../../core/sprache/sprache-zustand';
import { TextPipe } from '../../../core/sprache/text.pipe';
import { anzahlText } from '../../../shared/format/anzahl';
import { HinweisBox } from '../../../shared/hinweis-box/hinweis-box';
import { Tab, Tabliste } from '../../../shared/tabliste/tabliste';
import { geladen, ladefehler } from '../../../shared/zustaende/ladezustand';
import { zurueckZuEinstellungen } from '../unterseite';
import { Ergebnis, KategorieAktionen } from './kategorie-aktionen';
import { KATEGORIEN, KategorieNavigation } from './kategorie-navigation';
import { filterFuer, Filter, gebuchtAus, imFilter, passend } from './kategorie-werte';
import { KategorieZeile } from './kategorie-zeile';

/**
 * Einstellungen › Kategorien (AN-1 bis AN-4): der Katalog des Haushalts für Buchungen und Verträge, je Art eine
 * Listenkarte, darin alphabetisch nach dem angezeigten Namen, mit Farbe, Verwendung und Anzahlen. Filter nach
 * Verwendung und Ausgeblendeten (AN-3); ist nur eine der beiden Komponenten gebucht, gelten nur ihre Kategorien. Die
 * Hauptaktion „Neue Kategorie“ und ein Klick auf eine Zeile öffnen das Formular als Kind-Route über der Seite; Ausblenden,
 * Einblenden und Löschen stehen breit auch im Menü der Zeile. Lädt den Katalog beim Öffnen und nach jeder Änderung neu.
 */
@Component({
  selector: 'app-kategorien-seite',
  imports: [HinweisBox, KategorieAktionen, KategorieZeile, RouterOutlet, Tabliste, TextPipe],
  providers: [KategorieNavigation],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './kategorien-seite.html',
  styleUrl: './kategorien-seite.scss',
})
export class KategorienSeite {
  private readonly service = inject(KategorieService);
  private readonly haushalt = inject(HaushaltZustand);
  private readonly sprache = inject(SpracheZustand);
  private readonly format = inject(FormatZustand).aktuell;
  private readonly injector = inject(Injector);
  protected readonly navigation = inject(KategorieNavigation);

  private readonly ladung = rxResource({ stream: () => this.service.abrufen() });
  /** Bleibt beim Neuladen stehen. */
  readonly katalog = geladen(this.ladung);
  protected readonly fehler = ladefehler(this.ladung);
  /** Nach einer Änderung lädt die Seite neu; das Formular wartet darauf, bevor es neu vorbelegt. */
  readonly laedtNeu = computed(() => this.ladung.isLoading());

  /** Der Guard lässt nur mit einer der beiden Komponenten herein. */
  readonly gebucht = computed(() => gebuchtAus(this.haushalt.komponenten()) ?? 'beide');

  private readonly gewaehlterFilter = signal<Filter>('alle');
  protected readonly filter = computed(() =>
    filterFuer(this.gebucht()).includes(this.gewaehlterFilter()) ? this.gewaehlterFilter() : 'alle',
  );
  protected readonly tabs = computed<Tab[]>(() =>
    filterFuer(this.gebucht()).map((key) => ({
      key,
      label: this.sprache.text(`einstellungen.kategorien.filter.${key}`),
    })),
  );

  /** Die Kategorien der gebuchten Komponenten; ohne sie der Leerzustand. */
  protected readonly passende = computed(() =>
    (this.katalog() ?? []).filter((k) => passend(k, this.gebucht())),
  );

  protected readonly gruppen = computed(() => {
    const text = this.sprache.text.bind(this.sprache);
    const filter = this.filter();
    return KATEGORIEARTEN.map((art) => {
      const eintraege = nachName(
        this.passende().filter((k) => k.art === art && imFilter(k, filter)),
        text,
        this.sprache.aktuell(),
      );
      return {
        art,
        titel: `gemeinsam.kategoriegruppe.${art}` satisfies Schluessel,
        anzahl: this.sprache.text('einstellungen.kategorien.anzahl', {
          anzahl: eintraege.length,
          zahl: anzahlText(eintraege.length, this.format()),
        }),
        eintraege,
      };
    }).filter((g) => g.eintraege.length > 0);
  });

  protected readonly filterLeer = computed(() => {
    const filter = this.filter();
    return {
      titel: `einstellungen.kategorien.filterLeer.${filter}.titel` satisfies Schluessel,
      text: `einstellungen.kategorien.filterLeer.${filter}.text` satisfies Schluessel,
    };
  });

  private readonly aktionen = viewChild(KategorieAktionen);
  /** Solange eine Aktion aus dem Menü läuft, ist „…“ an jeder Zeile gesperrt. */
  protected readonly sendet = computed(() => !!this.aktionen()?.sendet());

  constructor() {
    zurueckZuEinstellungen('seite.kategorien', {
      breit: true,
      // Erst mit geladenem Katalog: Das Formular braucht ihn für Vorschlag und Prüfung.
      neu: () =>
        this.katalog()
          ? {
              ziel: `${KATEGORIEN}/neu`,
              text: this.sprache.text('einstellungen.kategorien.formular.titelNeu'),
              ueberDerSeite: this.navigation.state,
            }
          : undefined,
    });
  }

  /** Die Kategorie, wie die Seite sie geladen hat; für das Formular. */
  kategorie(id: string): KategorieAntwort | null {
    return this.katalog()?.find((k) => k.id === id) ?? null;
  }

  neuLaden(): void {
    this.ladung.reload();
  }

  protected filterWaehlen(key: string): void {
    this.gewaehlterFilter.set(key as Filter);
  }

  /**
   * Nach jeder Änderung, auch nach 409: Anzahlen und Versionen stimmen erst mit dem neuen Stand. Nach dem Löschen ist
   * die Zeile mit dem Fokus fort; er geht auf den aktiven Filter.
   */
  protected erledigt(ergebnis: Ergebnis): void {
    this.neuLaden();
    if (ergebnis === 'geloescht') {
      afterNextRender(() => document.getElementById(`kategorien-tab-${this.filter()}`)?.focus(), {
        injector: this.injector,
      });
    }
  }
}
