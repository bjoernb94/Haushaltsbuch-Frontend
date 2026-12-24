import { Routes } from '@angular/router';
import { ungespeichertGuard } from '../../core/ungespeichert/ungespeichert.guard';
import { FinanzenSeite } from './uebersicht/finanzen-seite';

// Pfade wie in finanzen-pfade.ts; „neu“ vor der Seite eines Kontos (kommt mit eigener Route), sonst nähme :id es als ID.
// Das Formular lädt erst beim Öffnen (eigener Chunk).
export const FINANZEN_ROUTES: Routes = [
  { path: '', component: FinanzenSeite, title: 'seite.finanzen' },
  {
    path: 'konten/neu',
    loadComponent: () => import('./konto-neu/konto-neu-seite').then((m) => m.KontoNeuSeite),
    canDeactivate: [ungespeichertGuard],
    title: 'seite.kontoAnlegen',
  },
];
