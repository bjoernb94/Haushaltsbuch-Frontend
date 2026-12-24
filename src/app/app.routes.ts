import { Routes } from '@angular/router';
import {
  abgemeldetGuard,
  angemeldetGuard,
  bereichGuard,
  haushaltGuard,
  ohneHaushaltGuard,
} from './core/auth/auth.guards';

// Anmeldung (Login, Registrierung, Haushalt einrichten) sowie Impressum und Datenschutz ohne Navigation. Start, Einstellungen und die Fachmodule (ein
// Feature-Ordner je Backend-Modul) liegen in der Shell und brauchen eine Session. Alles lazy geladen.
export const routes: Routes = [
  {
    path: 'login',
    canActivate: [abgemeldetGuard],
    loadComponent: () => import('./features/anmeldung/login/login-seite').then((m) => m.LoginSeite),
    title: 'seite.anmelden',
  },
  {
    path: 'registrierung',
    canActivate: [abgemeldetGuard],
    loadComponent: () =>
      import('./features/anmeldung/registrierung/registrierung-seite').then(
        (m) => m.RegistrierungSeite,
      ),
    title: 'seite.registrieren',
  },
  // Schritt 2 der Registrierung: angemeldet, aber noch ohne Haushalt; im Rahmen der Anmeldung, nicht in der Shell.
  {
    path: 'haushalt-einrichten',
    canActivate: [ohneHaushaltGuard],
    loadComponent: () =>
      import('./features/anmeldung/haushalt-einrichten/haushalt-einrichten-seite').then(
        (m) => m.HaushaltEinrichtenSeite,
      ),
    title: 'seite.haushaltEinrichten',
  },
  // Mit und ohne Session erreichbar, deshalb ohne Guard und außerhalb der Shell.
  {
    path: 'impressum',
    loadComponent: () =>
      import('./features/rechtliches/impressum-seite').then((m) => m.ImpressumSeite),
    title: 'seite.impressum',
  },
  {
    path: 'datenschutz',
    loadComponent: () =>
      import('./features/rechtliches/datenschutz-seite').then((m) => m.DatenschutzSeite),
    title: 'seite.datenschutz',
  },
  {
    path: '',
    // Lazy, damit Login und Registrierung den Rahmen der App nicht mitladen.
    loadComponent: () => import('./shell/shell').then((m) => m.Shell),
    canActivate: [angemeldetGuard, haushaltGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'start' },
      {
        path: 'start',
        loadChildren: () => import('./features/start/start.routes').then((m) => m.START_ROUTES),
      },
      {
        path: 'finanzen',
        canActivate: [bereichGuard('FINANZUEBERSICHT')],
        loadChildren: () =>
          import('./features/finanzen/finanzen.routes').then((m) => m.FINANZEN_ROUTES),
      },
      {
        path: 'vertraege',
        canActivate: [bereichGuard('VERTRAGSUEBERSICHT')],
        loadChildren: () =>
          import('./features/vertraege/vertraege.routes').then((m) => m.VERTRAEGE_ROUTES),
      },
      {
        path: 'einstellungen',
        loadChildren: () =>
          import('./features/einstellungen/einstellungen.routes').then(
            (m) => m.EINSTELLUNGEN_ROUTES,
          ),
      },
    ],
  },
  { path: '**', redirectTo: 'start' },
];
