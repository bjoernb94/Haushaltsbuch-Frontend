import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { AuthService } from '../../../core/auth/auth.service';
import { systemstatusBeobachten } from '../../../core/systemstatus/systemstatus.service';
import { initialen } from '../../../shared/nutzermenue/initialen';
import { zurueckZuEinstellungen } from '../unterseite';
import { Datenexport } from './datenexport';
import { KontoLoeschenDialog } from './konto-loeschen-dialog';
import { TextPipe } from '../../../core/sprache/text.pipe';

/**
 * Profil: Name und E-Mail-Adresse aus der Registrierung, wie sie {@code AuthService} schon hält (ändern kommt mit
 * #8), „Daten exportieren“ ({@link Datenexport}) und „Konto löschen“ mit Rückfrage und Passwort. Fehlt ein Dienst,
 * ist nur Löschen gesperrt.
 */
@Component({
  selector: 'app-profil-seite',
  imports: [TextPipe, Datenexport, KontoLoeschenDialog],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './profil-seite.html',
  styleUrl: './profil-seite.scss',
})
export class ProfilSeite {
  protected readonly nutzer = inject(AuthService).nutzer;

  protected readonly systemstatus = systemstatusBeobachten();

  protected readonly loeschenOffen = signal(false);

  protected readonly initialen = computed(() => {
    const nutzer = this.nutzer();
    return nutzer ? initialen(nutzer.vorname, nutzer.name) : '';
  });

  constructor() {
    zurueckZuEinstellungen('seite.profil');
  }
}
