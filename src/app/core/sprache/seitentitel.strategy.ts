import { effect, inject, Injectable, untracked } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { istSchluessel } from './schluessel';
import { SpracheZustand } from './sprache-zustand';

/** Name des Produkts: bleibt in jeder Sprache gleich. */
export const PRODUKTNAME = 'Haushaltsbuch';

/**
 * Seitentitel aus dem `title` der Route: Ist er ein Schlüssel, wird daraus „<Text> – Haushaltsbuch“ in der aktuellen
 * Sprache, und ein Sprachwechsel setzt ihn neu. Ein fertiger Text bleibt, wie er ist (Routen, deren Titel noch nicht
 * übersetzt sind, #320/#321).
 */
@Injectable({ providedIn: 'root' })
export class SeitentitelStrategy extends TitleStrategy {
  private readonly titel = inject(Title);
  private readonly sprache = inject(SpracheZustand);

  /** `title` der aktuellen Route, noch nicht übersetzt. */
  private roh: string | undefined;

  constructor() {
    super();
    effect(() => {
      this.sprache.aktuell();
      untracked(() => this.setzen());
    });
  }

  override updateTitle(snapshot: RouterStateSnapshot): void {
    this.roh = this.buildTitle(snapshot);
    this.setzen();
  }

  private setzen(): void {
    if (this.roh === undefined) {
      return;
    }
    this.titel.setTitle(
      istSchluessel(this.roh) ? `${this.sprache.text(this.roh)} – ${PRODUKTNAME}` : this.roh,
    );
  }
}
