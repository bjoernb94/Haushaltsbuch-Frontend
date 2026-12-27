import { Routes } from '@angular/router';
import { ungespeichertGuard } from '../../core/ungespeichert/ungespeichert.guard';
import { FinanzenSeite } from './uebersicht/finanzen-seite';

// Pfade wie in finanzen-pfade.ts; „neu“ vor der Seite eines Kontos, sonst nähme :id es als ID, und „bearbeiten“ vor
// den Kind-Routen des Kontos. Seite des Kontos, Dialog und Formulare laden erst beim Öffnen (eigene Chunks).
const buchungDialog = () => import('./buchung-dialog/buchung-dialog').then((m) => m.BuchungDialog);

export const FINANZEN_ROUTES: Routes = [
  { path: '', component: FinanzenSeite, title: 'seite.finanzen' },
  {
    path: 'konten/neu',
    loadComponent: () => import('./konto-neu/konto-neu-seite').then((m) => m.KontoNeuSeite),
    canDeactivate: [ungespeichertGuard],
    title: 'seite.kontoAnlegen',
  },
  {
    path: 'importieren',
    loadComponent: () => import('./import/hochladen/import-seite').then((m) => m.ImportSeite),
    canDeactivate: [ungespeichertGuard],
    title: 'seite.kontoauszuegeImportieren',
  },
  {
    path: 'importe/:id',
    loadComponent: () => import('./import/vorgang/import-vorgang').then((m) => m.ImportVorgang),
    title: 'seite.import',
  },
  {
    path: 'konten/:id/bearbeiten',
    loadComponent: () =>
      import('./konto-bearbeiten/konto-bearbeiten-seite').then((m) => m.KontoBearbeitenSeite),
    canDeactivate: [ungespeichertGuard],
    title: 'seite.kontoBearbeiten',
  },
  {
    path: 'konten/:id',
    loadComponent: () => import('./konto/konto-seite').then((m) => m.KontoSeite),
    title: 'seite.konto',
    // Der Dialog liegt über der Seite: Sie bleibt geladen, Schließen geht über die Route (Rückfrage, Zurück-Taste).
    children: [
      { path: '', children: [] },
      {
        path: 'buchung-erfassen',
        loadComponent: buchungDialog,
        canDeactivate: [ungespeichertGuard],
        title: 'seite.buchungErfassen',
      },
      {
        path: 'buchungen/:buchungId',
        loadComponent: buchungDialog,
        canDeactivate: [ungespeichertGuard],
        title: 'seite.buchungBearbeiten',
      },
    ],
  },
];
