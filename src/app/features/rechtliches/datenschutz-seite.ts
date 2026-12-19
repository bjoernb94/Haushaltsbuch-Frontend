import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { InstanzService } from '../../core/instanz/instanz.service';
import { SpracheZustand } from '../../core/sprache/sprache-zustand';
import { TextPipe } from '../../core/sprache/text.pipe';
import { DatumPipe } from '../../shared/format/datum.pipe';
import { HinweisBox } from '../../shared/hinweis-box/hinweis-box';
import { DatenschutzTextDe } from './datenschutz-text/datenschutz-text-de';
import { DatenschutzTextEn } from './datenschutz-text/datenschutz-text-en';
import { RechtlicherRahmen } from './rechtlicher-rahmen/rechtlicher-rahmen';

@Component({
  selector: 'app-datenschutz-seite',
  imports: [
    DatenschutzTextDe,
    DatenschutzTextEn,
    DatumPipe,
    HinweisBox,
    RechtlicherRahmen,
    TextPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './datenschutz-seite.html',
  styleUrl: './datenschutz-seite.scss',
})
export class DatenschutzSeite {
  protected readonly instanz = inject(InstanzService);
  protected readonly sprache = inject(SpracheZustand).aktuell;
}
