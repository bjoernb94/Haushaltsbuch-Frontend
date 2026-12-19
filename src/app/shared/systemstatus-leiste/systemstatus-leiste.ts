import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Systemstatus } from '../../core/systemstatus/systemstatus.service';
import { TextPipe } from '../../core/sprache/text.pipe';

/** Zeile mit der Erreichbarkeit von Backend, Datenbank und Anmeldeserver. */
@Component({
  selector: 'app-systemstatus-leiste',
  imports: [TextPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './systemstatus-leiste.html',
  styleUrl: './systemstatus-leiste.scss',
})
export class SystemstatusLeiste {
  readonly status = input.required<Systemstatus>();

  protected readonly dienste = computed(() => {
    const s = this.status();
    return [
      { name: 'systemstatus.backend', ok: s.backend },
      { name: 'systemstatus.datenbank', ok: s.datenbank },
      { name: 'systemstatus.anmeldeserver', ok: s.anmeldeserver },
    ] as const;
  });
}
