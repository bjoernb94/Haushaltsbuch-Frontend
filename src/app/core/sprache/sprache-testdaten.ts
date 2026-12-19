import { TestBed } from '@angular/core/testing';
import { TextFunktion } from './schluessel';
import { SpracheZustand } from './sprache-zustand';

/** Texte der aktuellen Sprache für Tests von Funktionen, die eine {@link TextFunktion} nehmen; ohne Wechsel Deutsch. */
export const testText: TextFunktion = (schluessel, platzhalter) =>
  TestBed.inject(SpracheZustand).text(schluessel, platzhalter);
