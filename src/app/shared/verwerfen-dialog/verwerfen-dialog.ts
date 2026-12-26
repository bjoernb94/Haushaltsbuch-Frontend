import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { UngespeicherteEingaben } from '../../core/ungespeichert/ungespeicherte-eingaben';
import { BestaetigenDialog } from '../bestaetigen-dialog/bestaetigen-dialog';
import { TextPipe } from '../../core/sprache/text.pipe';

/** Fragt, ob ungespeicherte Eingaben verloren gehen dürfen; mit den Texten der Seite, wenn sie welche meldet. */
@Component({
  selector: 'app-verwerfen-dialog',
  imports: [TextPipe, BestaetigenDialog],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<app-bestaetigen-dialog
    [offen]="eingaben.frageOffen()"
    [titel]="eingaben.rueckfrage()?.titel ?? 'verwerfen.titel' | text"
    [text]="eingaben.rueckfrage()?.text ?? 'verwerfen.text' | text"
    [neinText]="'verwerfen.nein' | text"
    [jaText]="'verwerfen.ja' | text"
    (antwort)="eingaben.antworten($event)"
  />`,
})
export class VerwerfenDialog {
  protected readonly eingaben = inject(UngespeicherteEingaben);
}
