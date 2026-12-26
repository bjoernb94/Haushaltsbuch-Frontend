import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { TextPipe } from '../../core/sprache/text.pipe';

/** Eine Datei in der Liste, wie die Seite sie zeigt: Art und Größe oder, wenn sie nicht mitgeht, der Grund. */
export interface UploadZeile {
  id: string;
  name: string;
  /** „PDF · 184 KB“, wenn die Datei mitgeht; sonst {@code null}. */
  info: string | null;
  /** Warum die Datei nicht mitgeht, z. B. „Format nicht unterstützt, wird übersprungen.“; sonst {@code null}. */
  grund: string | null;
}

/**
 * Upload-Feld (Design System): Dateien hineinziehen (ab 901 px) oder über „Dateien auswählen“ wählen, darunter die
 * Zusammenfassung mit der Anzahl, die übersprungenen Dateien und die aufklappbare Liste. Prüfen und zählen tut die
 * Seite: Sie liefert Zeilen und Texte und bekommt die gezogenen oder gewählten Dateien über {@link dateien}.
 * {@code accept} filtert nur den Dialog des Systems vor; beim Ziehen gilt es nicht. {@code gesperrt}: Während des
 * Hochladens nimmt das Feld nichts an, „Entfernen“ ist gesperrt.
 */
@Component({
  selector: 'app-upload-feld',
  imports: [TextPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './upload-feld.html',
  styleUrl: './upload-feld.scss',
})
export class UploadFeld {
  readonly feldId = input.required<string>();
  readonly beschriftung = input.required<string>();
  /** Was geht, z. B. „CSV oder PDF, beliebig viele Dateien, je höchstens 10 MB“. */
  readonly formateText = input.required<string>();
  readonly accept = input('');
  readonly fehler = input<string | null>(null);
  readonly gesperrt = input(false);
  readonly zeilen = input<readonly UploadZeile[]>([]);
  /** „50 Dateien bereit“. */
  readonly anzahl = input('');
  /** „48 PDF, 2 CSV · 9,4 MB“; ohne Datei, die mitgeht, {@code null}. */
  readonly arten = input<string | null>(null);
  /** Satz zu den übersprungenen Dateien; ohne {@code null}. */
  readonly uebersprungen = input<string | null>(null);
  /**
   * Klappt die Liste auf, sobald es {@code true} wird, z. B. weil Dateien darin einen Fehler haben, den man nur dort
   * beheben kann. Zu geht sie danach nur mit „Ausblenden“.
   */
  readonly aufklappen = input(false);

  /** Neu gezogene oder gewählte Dateien, ungeprüft. */
  readonly dateien = output<File[]>();
  /** „Entfernen“ an der Zeile mit dieser {@code id}. */
  readonly entfernen = output<string>();

  protected readonly zieht = signal(false);
  protected readonly listeOffen = linkedSignal<boolean, boolean>({
    source: this.aufklappen,
    computation: (auf, vorher) => auf || (vorher?.value ?? false),
  });
  protected readonly listeId = computed(() => `${this.feldId()}-liste`);

  private readonly eingabe = viewChild.required<ElementRef<HTMLInputElement>>('eingabe');
  private readonly knopf = viewChild.required<ElementRef<HTMLButtonElement>>('knopf');

  /** Fokus auf „Dateien auswählen“, z. B. nach einem Fehler am Feld. */
  fokussieren(): void {
    this.knopf().nativeElement.focus();
  }

  protected waehlen(): void {
    this.eingabe().nativeElement.click();
  }

  protected gewaehlt(): void {
    const eingabe = this.eingabe().nativeElement;
    this.melden(eingabe.files);
    // Sonst meldet dieselbe Datei beim nächsten Mal keine Änderung.
    eingabe.value = '';
  }

  protected ziehen(event: DragEvent): void {
    event.preventDefault();
    if (!this.gesperrt()) {
      this.zieht.set(true);
    }
  }

  protected ziehenEnde(event: DragEvent): void {
    const ziel = event.currentTarget as HTMLElement;
    if (!ziel.contains(event.relatedTarget as Node | null)) {
      this.zieht.set(false);
    }
  }

  protected ablegen(event: DragEvent): void {
    event.preventDefault();
    this.zieht.set(false);
    if (!this.gesperrt()) {
      this.melden(event.dataTransfer?.files ?? null);
    }
  }

  private melden(liste: FileList | null): void {
    const dateien = Array.from(liste ?? []);
    if (dateien.length) {
      this.dateien.emit(dateien);
    }
  }
}
