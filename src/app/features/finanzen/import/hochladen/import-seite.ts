import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { map, of } from 'rxjs';
import { BankkontoAntwort, KontoimportDateiAntwort } from '../../../../core/api/api';
import { Benachrichtigungen } from '../../../../core/benachrichtigungen/benachrichtigungen';
import { fehlerMelden } from '../../../../core/fehler/allgemeiner-fehler';
import { FormatZustand } from '../../../../core/sprache/format-zustand';
import { SpracheZustand } from '../../../../core/sprache/sprache-zustand';
import { TextPipe } from '../../../../core/sprache/text.pipe';
import { UngespeicherteEingaben } from '../../../../core/ungespeichert/ungespeicherte-eingaben';
import { Auswahl } from '../../../../shared/formular/auswahl';
import { HinweisBox } from '../../../../shared/hinweis-box/hinweis-box';
import { seitenaktionenMelden } from '../../../../shared/seitenaktionen/seitenaktionen';
import { UploadFeld } from '../../../../shared/upload-feld/upload-feld';
import { geladen, ladefehler } from '../../../../shared/zustaende/ladezustand';
import { BankkontoService } from '../../bankkonto.service';
import { ImportHerkunft, importPfad, kontoPfad } from '../../finanzen-pfade';
import { ablaufen } from './import-ablauf';
import {
  ALLE_FORMATE,
  bereit,
  dazu,
  endungen,
  Grund,
  ImportDatei,
  neuPruefen,
  sortiert,
  vomBackend,
} from './import-dateien';
import { importFehlerMelden, istGelesen, OFFEN_TEXT } from '../import-meldungen';
import * as texte from './import-texte';
import { KontoimportService } from '../kontoimport.service';

const UEBERSICHT = '/finanzen';

/**
 * Schritt 1 von „Kontoauszüge importieren“ (IM-1 bis IM-12): Konto wählen und Dateien hineinziehen oder auswählen.
 * Vorbelegt mit {@code konto} (Herkunft, dorthin führen Pfad und „Abbrechen“) oder, zurück aus der Vorschau, mit dem
 * Konto des Imports {@code import}. Zur Wahl stehen nur Konten, die man bearbeiten darf. Formate und Texte folgen der
 * Bank des Kontos; kann sie keiner lesen, steht statt des Felds der Hinweis auf den Support. Hat das Konto schon einen
 * offenen Import, der gelesen wird oder gelesen ist, steht statt des Felds der Hinweis auf ihn; wartet er noch aufs
 * Hochladen (oder kommt man aus seiner Vorschau), stehen seine Dateien im Feld. Angelegt wird der Import erst mit
 * „Weiter zur Vorschau“ ({@link ablaufen}); wer vorher geht, hinterlässt nichts, danach löscht „Verwerfen“ ihn.
 */
@Component({
  selector: 'app-import-seite',
  imports: [Auswahl, HinweisBox, RouterLink, TextPipe, UploadFeld],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './import-seite.html',
  styleUrl: './import-seite.scss',
})
export class ImportSeite {
  private readonly bankkonten = inject(BankkontoService);
  private readonly kontoimporte = inject(KontoimportService);
  private readonly router = inject(Router);
  private readonly sprache = inject(SpracheZustand);
  private readonly formatZustand = inject(FormatZustand);
  private readonly ungespeichert = inject(UngespeicherteEingaben);
  private readonly benachrichtigungen = inject(Benachrichtigungen);

  /** Herkunft und Vorbelegung (Query-Parameter). */
  readonly konto = input<string>();
  /** Zurück aus der Vorschau dieses Imports (Query-Parameter). */
  readonly import = input<string>();

  protected readonly formularId = 'import-form';
  private readonly feld = viewChild(UploadFeld);
  private readonly kontoFeld = viewChild<ElementRef<HTMLSelectElement>>('kontoFeld');

  private readonly ladung = rxResource({
    stream: () =>
      this.bankkonten
        .auflisten()
        .pipe(map((gruppen) => gruppen.flatMap((g) => g.bankkonten).filter((k) => k.bearbeitbar))),
  });
  /** Die Konten, die man bearbeiten darf; {@code null}, solange sie laden. */
  protected readonly konten = geladen(this.ladung);
  protected readonly ladefehler = ladefehler(this.ladung);

  /** Konto des Imports, aus dessen Vorschau man kommt, sonst die Herkunft, sonst das einzige Konto. */
  private readonly vorbelegung = computed(() => {
    const konten = this.konten() ?? [];
    const id =
      konten.find((k) => this.import() && k.offenerImport?.id === this.import())?.id ??
      konten.find((k) => k.id === this.konto())?.id;
    return id ?? (konten.length === 1 ? konten[0].id : null);
  });
  /** Wahl im Feld „Konto“; {@code null}, solange es bei der Vorbelegung bleibt. */
  private readonly wahl = signal<string | null>(null);
  protected readonly kontoId = computed(() => this.wahl() ?? this.vorbelegung());
  protected readonly gewaehlt = computed(
    () => this.konten()?.find((k) => k.id === this.kontoId()) ?? null,
  );
  protected readonly formate = computed(() => this.gewaehlt()?.bank.lesbareFormate ?? ALLE_FORMATE);
  protected readonly fremdeBank = computed(() => this.gewaehlt()?.bank.lesbareFormate.length === 0);

  /** Offener Import am Konto, dessen Dateien hier stehen (HOCHLADEN oder zurück aus seiner Vorschau). */
  private readonly offenerImportId = computed(() => {
    const offen = this.gewaehlt()?.offenerImport;
    return offen && (offen.zustand === 'HOCHLADEN' || offen.id === this.import())
      ? offen.id
      : undefined;
  });
  /** Hinweis statt Feld: Der offene Import wird gelesen oder wartet auf die Bestätigung. */
  protected readonly hinweis = computed(() => {
    const offen = this.gewaehlt()?.offenerImport;
    return offen && !this.offenerImportId() && istGelesen(offen.zustand)
      ? { ...OFFEN_TEXT[offen.zustand], ziel: importPfad(offen.id) }
      : null;
  });

  private readonly importLadung = rxResource({
    params: () => this.offenerImportId(),
    stream: ({ params }) => (params ? this.kontoimporte.abrufen(params) : of(null)),
  });
  protected readonly importLaedt = this.importLadung.isLoading;
  protected readonly importLadefehler = ladefehler(this.importLadung);
  /** Bei einem früheren Versuch angelegt (Hochladen abgebrochen); ein neuer lädt nur den Rest. */
  private readonly angelegt = signal<string | null>(null);
  private readonly importId = computed(
    () =>
      this.angelegt() ??
      (this.importLadung.hasValue() ? this.importLadung.value()?.id : null) ??
      null,
  );

  /** Gewählte Dateien, noch im Browser oder schon hochgeladen ({@code id}). */
  private readonly neu = signal<ImportDatei[]>([]);
  /** Dateien des offenen Imports, die beim nächsten „Weiter“ entfernt werden. */
  private readonly entfernt = signal<readonly string[]>([]);
  private readonly vorhandene = computed(() =>
    (this.importLadung.hasValue() ? (this.importLadung.value()?.dateien ?? []) : [])
      .filter((d) => !this.entfernt().includes(d.id))
      .map(vomBackend),
  );
  protected readonly dateien = computed(() => sortiert([...this.vorhandene(), ...this.neu()]));
  protected readonly fremde = computed(() =>
    this.dateien().filter((d) => d.grund === 'anderesKonto'),
  );

  protected readonly laedt = signal(false);
  private readonly fertig = signal(0);
  /** Nach „Weiter“ mit Fehlern: Felder zeigen ihre Fehler. */
  protected readonly versucht = signal(false);

  private readonly umgebung = computed<texte.Textumgebung>(() => ({
    text: (s, p) => this.sprache.text(s, p),
    format: this.formatZustand.aktuell(),
    sprache: this.sprache.aktuell(),
  }));
  protected readonly zeilen = computed(() => texte.zeilen(this.dateien(), this.umgebung()));
  protected readonly anzahl = computed(() => texte.anzahlBereit(this.dateien(), this.umgebung()));
  protected readonly arten = computed(() => texte.artenText(this.dateien(), this.umgebung()));
  protected readonly uebersprungen = computed(() =>
    texte.uebersprungenText(this.dateien(), this.formate(), this.umgebung()),
  );
  protected readonly formateText = computed(() =>
    this.gewaehlt()
      ? this.sprache.text('finanzen.import.formate', {
          formate: texte.formateText(this.formate(), 'oder', this.umgebung()),
        })
      : this.sprache.text('finanzen.import.formateOhneKonto'),
  );
  protected readonly accept = computed(() =>
    endungen(this.formate())
      .map((e) => `.${e}`)
      .join(','),
  );
  protected readonly falschesKontoText = computed(() => {
    const fremde = this.fremde();
    const konto = this.gewaehlt();
    return fremde.length && konto
      ? this.sprache.text('finanzen.import.falschesKonto', {
          anzahl: fremde.length,
          zahl: fremde.length,
          datei: fremde[0].name,
          konto: konto.name,
        })
      : null;
  });
  protected readonly kontoFehler = computed(() =>
    this.versucht() && !this.gewaehlt() ? this.sprache.text('finanzen.import.fehler.konto') : null,
  );
  protected readonly dateiFehler = computed(() => {
    if (!this.versucht()) {
      return null;
    }
    if (this.fremde().length) {
      return this.sprache.text('finanzen.import.fehler.anderesKonto');
    }
    return bereit(this.dateien()).length
      ? null
      : this.sprache.text('finanzen.import.fehler.dateien', {
          formate: texte.formateText(this.formate(), 'oder', this.umgebung()),
        });
  });
  protected readonly laedtText = computed(() =>
    this.sprache.text('finanzen.import.laedt', {
      zahl: this.fertig(),
      gesamt: bereit(this.dateien()).length,
    }),
  );
  protected readonly mitFeld = computed(() => !this.fremdeBank() && !this.hinweis());

  /** Pfad und „Abbrechen“: zum Konto, von dem man kam, sonst zur Finanzübersicht. */
  private readonly herkunftKonto = computed(() =>
    this.konten()?.find((k) => k.id === this.konto()),
  );
  protected readonly herkunft = computed(() => {
    const konto = this.herkunftKonto();
    return konto
      ? { ziel: kontoPfad(konto.id), text: konto.name }
      : { ziel: [UEBERSICHT], text: this.sprache.text('seite.finanzen') };
  });

  private weg = false;
  /** Nach „Weiter“: nichts mehr ungespeichert, auch wenn sich danach noch Dateien ändern. */
  private readonly fertigGemeldet = signal(false);

  constructor() {
    seitenaktionenMelden(() => ({
      titel: this.sprache.text('seite.kontoauszuegeImportieren'),
      titelZusatz: this.sprache.text('finanzen.import.schritt'),
      pfad: {
        ziel: this.router.createUrlTree(this.herkunft().ziel),
        label: null,
        text: this.herkunft().text,
      },
      eigeneLeiste: true,
      schmal: true,
    }));
    // Jeder Weg hinaus fragt nach, sobald eine Datei da ist; „Verwerfen“ löscht einen angelegten Import.
    effect(() =>
      this.ungespeichert.melden(
        !this.fertigGemeldet() && (this.dateien().length > 0 || !!this.angelegt()),
        {
          titel: 'finanzen.import.verwerfen.titel',
          text: 'finanzen.import.verwerfen.text',
          verworfen: () => this.verwerfen(),
        },
      ),
    );
    inject(DestroyRef).onDestroy(() => {
      this.weg = true;
      this.ungespeichert.melden(false);
    });
  }

  protected laden(): void {
    this.ladung.reload();
  }

  protected importLaden(): void {
    this.importLadung.reload();
  }

  protected kontoOption(konto: BankkontoAntwort): string {
    return this.sprache.text('finanzen.import.kontoOption', {
      name: konto.name,
      bank: konto.bank.name,
    });
  }

  protected kontoWaehlen(feld: HTMLSelectElement): void {
    // Während des Hochladens gilt das Konto, mit dem es begann (gesperrte Felder gibt es nicht, Design System).
    if (this.laedt()) {
      feld.value = this.kontoId() ?? '';
      return;
    }
    this.wahl.set(feld.value);
    this.entfernt.set([]);
    // Ein angelegter Import gehört zum bisherigen Konto und bleibt dort offen.
    if (this.angelegt()) {
      this.angelegt.set(null);
      this.ladung.reload();
    }
    this.neu.update((liste) =>
      neuPruefen(
        liste.filter((d) => d.datei).map((d) => ({ ...d, id: null })),
        this.formate(),
      ),
    );
  }

  protected dazu(dateien: File[]): void {
    const vorher = this.dateien();
    this.neu.update((liste) => [
      ...liste,
      ...dazu(vorher, dateien, this.formate()).slice(vorher.length),
    ]);
  }

  protected entfernen(schluessel: string): void {
    const id = this.vorhandene().find((d) => d.schluessel === schluessel)?.id;
    if (id) {
      this.entfernt.update((ids) => [...ids, id]);
    }
    this.neu.update((liste) => liste.filter((d) => d.schluessel !== schluessel));
  }

  protected absenden(): void {
    if (this.laedt()) {
      return;
    }
    const konto = this.gewaehlt();
    if (!konto || this.fremde().length || !bereit(this.dateien()).length) {
      this.versucht.set(true);
      this.fehlerFokussieren(!konto);
      return;
    }
    this.versucht.set(false);
    this.laedt.set(true);
    const offen = bereit(this.neu()).filter((d) => !d.id);
    this.fertig.set(bereit(this.dateien()).length - offen.length);
    const geladen = this.importLadung.hasValue() ? this.importLadung.value() : null;
    ablaufen({
      service: this.kontoimporte,
      bankkontoId: konto.id,
      importId: this.importId(),
      zustand: this.angelegt() ? 'HOCHLADEN' : (geladen?.zustand ?? null),
      entfernen: this.entfernt(),
      hochladen: offen.flatMap((d) =>
        d.datei ? [{ schluessel: d.schluessel, datei: d.datei }] : [],
      ),
      vorhanden: this.fertig(),
      laeuft: () => !this.weg,
      angelegt: (id) => this.angelegt.set(id),
      entfernt: (id) => this.entfernt.update((ids) => ids.filter((x) => x !== id)),
      hochgeladen: (schluessel, antwort) => this.hochgeladen(schluessel, antwort),
      uebersprungen: (schluessel, grund) => this.markieren(schluessel, grund),
    }).then(
      (ausgang) => {
        this.laedt.set(false);
        if (this.weg) {
          return;
        }
        if (ausgang.art === 'keineDatei') {
          this.versucht.set(true);
          this.fehlerFokussieren(false);
          return;
        }
        this.fertigGemeldet.set(true);
        this.ungespeichert.vergessen();
        const herkunft: ImportHerkunft = { importAusUebersicht: !this.herkunftKonto() };
        void this.router.navigate(importPfad(ausgang.importId), { state: herkunft });
      },
      (error: unknown) => {
        this.laedt.set(false);
        if (!this.weg && importFehlerMelden(this.benachrichtigungen, error)) {
          // Anderswo geändert (409, 404): Konten und Import neu, die Auswahl im Browser bleibt.
          this.angelegt.set(null);
          this.ladung.reload();
          this.importLadung.reload();
        }
      },
    );
  }

  protected zurueck(): void {
    void this.router.navigate(this.herkunft().ziel);
  }

  private hochgeladen(schluessel: string, antwort: KontoimportDateiAntwort): void {
    this.fertig.update((n) => n + 1);
    this.neu.update((liste) =>
      liste.map((d) =>
        d.schluessel === schluessel
          ? { ...d, id: antwort.id, grund: vomBackend(antwort).grund }
          : d,
      ),
    );
  }

  private markieren(schluessel: string, grund: Grund): void {
    this.neu.update((liste) =>
      liste.map((d) => (d.schluessel === schluessel ? { ...d, grund } : d)),
    );
  }

  private verwerfen(): void {
    const id = this.importId();
    if (id) {
      this.kontoimporte.verwerfen(id).subscribe({
        error: (error: unknown) =>
          fehlerMelden(
            this.benachrichtigungen,
            { schluessel: 'finanzen.import.meldung.verwerfenFehler' },
            error,
          ),
      });
    }
  }

  private fehlerFokussieren(konto: boolean): void {
    if (konto) {
      this.kontoFeld()?.nativeElement.focus();
    } else {
      this.feld()?.fokussieren();
    }
  }
}
