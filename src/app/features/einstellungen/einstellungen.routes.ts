import { Routes } from '@angular/router';
import { ungespeichertGuard } from '../../core/ungespeichert/ungespeichert.guard';
import { EinstellungenSeite } from './einstellungen-seite';

/** Einstellungen und ihre Unterseiten, aus dem Nutzermenü erreichbar. */
export const EINSTELLUNGEN_ROUTES: Routes = [
  { path: '', component: EinstellungenSeite, title: 'Einstellungen – Haushaltsbuch' },
  {
    path: 'profil',
    loadComponent: () => import('./profil/profil-seite').then((m) => m.ProfilSeite),
    title: 'Profil – Haushaltsbuch',
  },
  {
    path: 'sprache',
    loadComponent: () => import('./sprache/sprache-format-seite').then((m) => m.SpracheFormatSeite),
    title: 'einstellungen.spracheFormat.titel',
  },
  {
    path: 'komponenten',
    loadComponent: () => import('./komponenten/komponenten-seite').then((m) => m.KomponentenSeite),
    title: 'Komponenten – Haushaltsbuch',
  },
  {
    path: 'waehrung',
    loadComponent: () => import('./waehrung/waehrung-seite').then((m) => m.WaehrungSeite),
    canDeactivate: [ungespeichertGuard],
    title: 'Währung – Haushaltsbuch',
  },
];
