import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { AuthService } from '../auth/auth.service';
import { SpracheZustand } from '../sprache/sprache-zustand';
import { istNachricht, Nachricht } from './nachricht';

/** Die vier Zustände des Design Systems. */
export type MeldungArt = 'erfolg' | 'info' | 'warnung' | 'fehler';

/** Was eine Seite meldet: Schlüssel und Parameter, kein fertiger Text ({@link Nachricht}). */
export interface Meldung {
  art: MeldungArt;
  titel: Nachricht;
  text?: Nachricht;
  /**
   * Optionaler Link, z. B. „Vertrag ansehen“; ihm zu folgen markiert die Meldung als gelesen. {@code abschnitt} ist
   * das Fragment der Seite (z. B. {@code kontakt} im Impressum), {@code abfrage} ihre Query-Parameter (z. B. das Konto,
   * in das „Kontoauszüge importieren“ führt).
   */
  link?: {
    ziel: string;
    text: Nachricht;
    abschnitt?: string;
    abfrage?: Readonly<Record<string, string>>;
  };
  /**
   * Fehler-ID eines unerwarteten Fehlers (Trace-ID des Backends, {@code fehlerId()}), zum Kopieren für den Betreiber;
   * bleibt auch im Center.
   */
  fehlerId?: string;
  /** Bleibt wie ein Fehler stehen, bis man sie schließt. */
  dauerhaft?: boolean;
  /**
   * Eine Handlung zur Meldung, z. B. „Rückgängig“: Der Toast steht dann {@link DAUER_MIT_AKTION}, damit man sie
   * erreicht. Sie auszuführen schließt ihn, ohne Eintrag im Center; läuft er ab, steht er dort ohne sie.
   */
  aktion?: { text: Nachricht; ausfuehren: () => void };
}

/** Ein eingeblendeter Toast. */
export interface Toast extends Meldung {
  id: string;
  /** Anzeigedauer in ms; 0 = bleibt, bis man ihn schließt. */
  dauer: number;
  zeit: number;
  /** Vor dem Login gemeldet: kommt nie ins Center und verschwindet mit der Anmeldung. */
  vorLogin: boolean;
}

/** Ein Eintrag im Meldungscenter. */
export interface Eintrag extends Omit<Meldung, 'dauerhaft' | 'aktion'> {
  id: string;
  zeit: number;
  gelesen: boolean;
}

/** Anzeigedauer je Art in der App; Fehler bleiben. */
const DAUER: Record<MeldungArt, number> = { erfolg: 5000, info: 6000, warnung: 8000, fehler: 0 };
/** Mit einer Aktion („Rückgängig“) steht ein Toast so lange, auch Erfolg und Info. */
const DAUER_MIT_AKTION = 8000;
/** Vor dem Login gibt es kein Center; die Meldung steht dafür etwas länger. */
const DAUER_VOR_LOGIN = 8000;
const HOECHSTENS_TOASTS = 3;
const HOECHSTENS_EINTRAEGE = 50;
const SPEICHER = 'haushaltsbuch.benachrichtigungen';

interface Gespeichert {
  nutzer: string;
  eintraege: Eintrag[];
}

interface Zeitgeber {
  timer?: ReturnType<typeof setTimeout>;
  rest: number;
  start: number;
}

/**
 * Meldungen nach Aktionen an einem festen Ort: als Toast oben rechts (bis 900 px unter der Kopfzeile),
 * danach im Meldungscenter hinter der Glocke. Läuft die Zeit eines Toasts ab, kommt er ungelesen ins
 * Center, schließt man ihn, gelesen. Vor dem Login gibt es nur Toasts.
 *
 * Das Center liegt im sessionStorage des Tabs, gebunden an den Nutzer (E-Mail-Adresse): Es übersteht
 * Neuladen und Seitenwechsel, gehört aber nie einem anderen Nutzer. Abmelden leert es
 * ({@link leeren}). Gespeicherte Einträge, die diese Version nicht anzeigen kann (z. B. mit fertigem Text von früher
 * oder einem entfernten Schlüssel), verwirft es beim Lesen. Ausnahme zu ADR 0018 wie AuthService und Systemstatus.
 */
@Injectable({ providedIn: 'root' })
export class Benachrichtigungen {
  private readonly auth = inject(AuthService);
  private readonly sprache = inject(SpracheZustand);

  private readonly _toasts = signal<Toast[]>([]);
  private readonly _eintraege = signal<Eintrag[]>([]);
  private readonly zeitgeber = new Map<string, Zeitgeber>();
  private nummer = 0;

  readonly toasts = this._toasts.asReadonly();
  /** Neueste zuerst. */
  readonly eintraege = this._eintraege.asReadonly();
  readonly ungelesen = computed(() => this._eintraege().filter((e) => !e.gelesen).length);

  constructor() {
    // Nutzer wechselt: dessen Center laden bzw. alles vergessen, was dem vorigen gehörte.
    effect(() => {
      const email = this.auth.nutzer()?.email ?? null;
      untracked(() => this.nutzerGewechselt(email));
    });
  }

  melden(meldung: Meldung): void {
    const vorLogin = !this.auth.angemeldet();
    const dauer =
      meldung.dauerhaft || meldung.art === 'fehler'
        ? 0
        : vorLogin
          ? DAUER_VOR_LOGIN
          : meldung.aktion
            ? DAUER_MIT_AKTION
            : DAUER[meldung.art];
    const toast: Toast = { ...meldung, id: `m${++this.nummer}`, dauer, zeit: Date.now(), vorLogin };
    let toasts = [...this._toasts(), toast];
    const verdraengt: Toast[] = [];
    while (toasts.length > HOECHSTENS_TOASTS) {
      // Der älteste zeitgesteuerte weicht, sonst der älteste überhaupt.
      const index = Math.max(
        0,
        toasts.findIndex((t) => t.dauer > 0),
      );
      verdraengt.push(toasts[index]);
      toasts = toasts.filter((_, i) => i !== index);
    }
    this._toasts.set(toasts);
    verdraengt.forEach((t) => this.ablegen(t, false));
    if (dauer) {
      this.zeitgeber.set(toast.id, { rest: dauer, start: 0 });
      this.fortsetzen(toast.id);
    }
  }

  /** Schließen (×): gelesen ins Center. */
  schliessen(id: string): void {
    const toast = this._toasts().find((t) => t.id === id);
    if (toast) {
      this.ablegen(toast, true);
    }
  }

  /** Die Aktion des Toasts: Er verschwindet ohne Eintrag im Center, dann läuft sie. */
  ausfuehren(id: string): void {
    const toast = this._toasts().find((t) => t.id === id);
    if (toast?.aktion) {
      this.alleToastsEntfernen((t) => t.id === id);
      toast.aktion.ausfuehren();
    }
  }

  /** Maus oder Fokus auf dem Toast: Die Zeit steht. */
  anhalten(id: string): void {
    const zeit = this.zeitgeber.get(id);
    if (zeit?.timer !== undefined) {
      clearTimeout(zeit.timer);
      zeit.timer = undefined;
      zeit.rest = Math.max(0, zeit.rest - (Date.now() - zeit.start));
    }
  }

  fortsetzen(id: string): void {
    const zeit = this.zeitgeber.get(id);
    if (zeit && zeit.timer === undefined) {
      zeit.start = Date.now();
      zeit.timer = setTimeout(() => {
        const toast = this._toasts().find((t) => t.id === id);
        if (toast) {
          this.ablegen(toast, false);
        }
      }, zeit.rest);
    }
  }

  gelesen(id: string): void {
    this.eintraegeSetzen(this._eintraege().map((e) => (e.id === id ? { ...e, gelesen: true } : e)));
  }

  alleGelesen(): void {
    this.eintraegeSetzen(this._eintraege().map((e) => ({ ...e, gelesen: true })));
  }

  entfernen(id: string): void {
    this.eintraegeSetzen(this._eintraege().filter((e) => e.id !== id));
  }

  alleEntfernen(): void {
    this.eintraegeSetzen([]);
  }

  /** Vor dem Abmelden (solange die Sitzung besteht): Center und Toasts des Nutzers vergessen. */
  leeren(): void {
    this.alleToastsEntfernen((t) => !t.vorLogin);
    this._eintraege.set([]);
    try {
      sessionStorage.removeItem(SPEICHER);
    } catch {
      // Ohne sessionStorage gibt es nichts zu löschen.
    }
  }

  /** Toast entfernen; mit Center kommt er dorthin. */
  private ablegen(toast: Toast, gelesen: boolean): void {
    this.alleToastsEntfernen((t) => t.id === toast.id);
    if (toast.vorLogin || !this.auth.angemeldet()) {
      return;
    }
    const { art, titel, text, link, fehlerId, id, zeit } = toast;
    const eintrag: Eintrag = {
      id,
      art,
      titel,
      zeit,
      gelesen,
      ...(text && { text }),
      ...(link && { link }),
      ...(fehlerId && { fehlerId }),
    };
    this.eintraegeSetzen([eintrag, ...this._eintraege()]);
  }

  private alleToastsEntfernen(welche: (toast: Toast) => boolean): void {
    const weg = this._toasts().filter(welche);
    for (const toast of weg) {
      this.anhalten(toast.id);
      this.zeitgeber.delete(toast.id);
    }
    if (weg.length) {
      this._toasts.update((toasts) => toasts.filter((t) => !weg.includes(t)));
    }
  }

  private eintraegeSetzen(eintraege: Eintrag[]): void {
    const begrenzt = eintraege.slice(0, HOECHSTENS_EINTRAEGE);
    this._eintraege.set(begrenzt);
    const nutzer = this.auth.nutzer()?.email;
    if (nutzer) {
      try {
        sessionStorage.setItem(SPEICHER, JSON.stringify({ nutzer, eintraege: begrenzt }));
      } catch {
        // Ohne sessionStorage bleibt das Center nur bis zum Neuladen.
      }
    }
  }

  private nutzerGewechselt(email: string | null): void {
    if (!email) {
      // Abgemeldet oder Sitzung abgelaufen: nichts davon bleibt sichtbar. Der gespeicherte Stand
      // bleibt für die erneute Anmeldung desselben Nutzers (Abmelden hat ihn schon gelöscht).
      this.alleToastsEntfernen((t) => !t.vorLogin);
      this._eintraege.set([]);
      return;
    }
    // Angemeldet: Was vor dem Login gemeldet wurde (z. B. „Sitzung abgelaufen“), stimmt nicht mehr.
    this.alleToastsEntfernen((t) => t.vorLogin);
    const gespeichert = this.gespeichert();
    if (gespeichert?.nutzer === email) {
      // Auch zurückschreiben: Verworfene Einträge bleiben nicht im Speicher liegen.
      this.eintraegeSetzen(gespeichert.eintraege.filter((e) => this.lesbar(e)));
    } else {
      this._eintraege.set([]);
      try {
        sessionStorage.removeItem(SPEICHER);
      } catch {
        // Ohne sessionStorage gibt es nichts zu verwerfen.
      }
    }
  }

  private lesbar(eintrag: unknown): eintrag is Eintrag {
    if (typeof eintrag !== 'object' || eintrag === null) {
      return false;
    }
    const { id, art, zeit, gelesen, titel, text, link, fehlerId } = eintrag as Partial<Eintrag>;
    return (
      typeof id === 'string' &&
      typeof art === 'string' &&
      Object.hasOwn(DAUER, art) &&
      typeof zeit === 'number' &&
      typeof gelesen === 'boolean' &&
      this.anzeigbar(titel) &&
      (text === undefined || this.anzeigbar(text)) &&
      (link === undefined || (typeof link?.ziel === 'string' && this.anzeigbar(link.text))) &&
      (fehlerId === undefined || (typeof fehlerId === 'string' && /^[0-9a-f]{32}$/.test(fehlerId)))
    );
  }

  /** Ohne einen Platzhalter, den der Text inzwischen verlangt, scheitert die Übersetzung: lieber hier als im Template. */
  private anzeigbar(nachricht: unknown): boolean {
    if (!istNachricht(nachricht)) {
      return false;
    }
    try {
      const namen = Object.keys(nachricht.parameter ?? {});
      this.sprache.text(nachricht.schluessel, Object.fromEntries(namen.map((name) => [name, 0])));
      return true;
    } catch {
      return false;
    }
  }

  private gespeichert(): Gespeichert | null {
    try {
      const roh = sessionStorage.getItem(SPEICHER);
      const wert: unknown = roh ? JSON.parse(roh) : null;
      return wert && typeof wert === 'object' && Array.isArray((wert as Gespeichert).eintraege)
        ? (wert as Gespeichert)
        : null;
    } catch {
      return null;
    }
  }
}
