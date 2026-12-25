import { Routes } from '@angular/router';
import { ungespeichertGuard } from '../../core/ungespeichert/ungespeichert.guard';
import { FinanzenSeite } from './uebersicht/finanzen-seite';

// Pfade wie in finanzen-pfade.ts; „neu“ vor der Seite eines Kontos, sonst nähme :id es als ID. Seite des Kontos und
// Formulare laden erst beim Öffnen (eigene Chunks).
export const FINANZEN_ROUTES: Routes = [
  { path: '', component: FinanzenSeite, title: 'seite.finanzen' },
  {
    path: 'konten/neu',
    loadComponent: () => import('./konto-neu/konto-neu-seite').then((m) => m.KontoNeuSeite),
    canDeactivate: [ungespeichertGuard],
    title: 'seite.kontoAnlegen',
  },
  {
    path: 'konten/:id',
    loadComponent: () => import('./konto/konto-seite').then((m) => m.KontoSeite),
    title: 'seite.konto',
  },
  {
    path: 'konten/:id/bearbeiten',
    loadComponent: () =>
      import('./konto-bearbeiten/konto-bearbeiten-seite').then((m) => m.KontoBearbeitenSeite),
    canDeactivate: [ungespeichertGuard],
    title: 'seite.kontoBearbeiten',
  },
];
