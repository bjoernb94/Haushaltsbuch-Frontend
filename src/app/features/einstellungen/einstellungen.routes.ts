import { Routes } from '@angular/router';
import { bereichGuard } from '../../core/auth/auth.guards';
import { ungespeichertGuard } from '../../core/ungespeichert/ungespeichert.guard';
import { EinstellungenSeite } from './einstellungen-seite';

// Das Formular der Kategorien liegt über der Seite; „neu“ als eigene Route vor der ID einer Kategorie.
const kategorieDialog = () =>
  import('./kategorien/kategorie-dialog').then((m) => m.KategorieDialog);

/** Einstellungen und ihre Unterseiten, aus dem Nutzermenü erreichbar. */
export const EINSTELLUNGEN_ROUTES: Routes = [
  { path: '', component: EinstellungenSeite, title: 'seite.einstellungen' },
  {
    path: 'profil',
    loadComponent: () => import('./profil/profil-seite').then((m) => m.ProfilSeite),
    title: 'seite.profil',
  },
  {
    path: 'sprache',
    loadComponent: () => import('./sprache/sprache-format-seite').then((m) => m.SpracheFormatSeite),
    title: 'einstellungen.spracheFormat.titel',
  },
  {
    path: 'komponenten',
    loadComponent: () => import('./komponenten/komponenten-seite').then((m) => m.KomponentenSeite),
    title: 'seite.komponenten',
  },
  {
    path: 'waehrung',
    loadComponent: () => import('./waehrung/waehrung-seite').then((m) => m.WaehrungSeite),
    canDeactivate: [ungespeichertGuard],
    title: 'seite.waehrung',
  },
  {
    // Ein Katalog für Buchungen und Verträge: mit einer der beiden Komponenten.
    path: 'kategorien',
    canActivate: [bereichGuard('VERTRAGSUEBERSICHT', 'FINANZUEBERSICHT')],
    loadComponent: () => import('./kategorien/kategorien-seite').then((m) => m.KategorienSeite),
    title: 'seite.kategorien',
    children: [
      { path: '', children: [] },
      {
        path: 'neu',
        loadComponent: kategorieDialog,
        canDeactivate: [ungespeichertGuard],
        title: 'einstellungen.kategorien.formular.titelNeu',
      },
      {
        path: ':kategorieId',
        loadComponent: kategorieDialog,
        canDeactivate: [ungespeichertGuard],
        title: 'einstellungen.kategorien.formular.titelBearbeiten',
      },
    ],
  },
];
