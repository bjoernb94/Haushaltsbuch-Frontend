import { Routes } from '@angular/router';
import { ungespeichertGuard } from '../../core/ungespeichert/ungespeichert.guard';
import { FinanzenSeite } from './uebersicht/finanzen-seite';

// Pfade wie in finanzen-pfade.ts; „neu“ vor der Seite eines Kontos (kommt mit eigener Route), sonst nähme :id es als ID.
// Die Formulare laden erst beim Öffnen (eigene Chunks). „Konto bearbeiten“ steht für sich, solange es die Seite des
// Kontos nicht gibt (#350).
export const FINANZEN_ROUTES: Routes = [
  { path: '', component: FinanzenSeite, title: 'seite.finanzen' },
  {
    path: 'konten/neu',
    loadComponent: () => import('./konto-neu/konto-neu-seite').then((m) => m.KontoNeuSeite),
    canDeactivate: [ungespeichertGuard],
    title: 'seite.kontoAnlegen',
  },
  {
    path: 'konten/:id/bearbeiten',
    loadComponent: () =>
      import('./konto-bearbeiten/konto-bearbeiten-seite').then((m) => m.KontoBearbeitenSeite),
    canDeactivate: [ungespeichertGuard],
    title: 'seite.kontoBearbeiten',
  },
];
