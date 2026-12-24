import { Routes } from '@angular/router';
import { FinanzenSeite } from './uebersicht/finanzen-seite';

// „Konto anlegen“ und die Seite eines Kontos kommen mit eigenen Routen dazu (Pfade in finanzen-pfade.ts).
export const FINANZEN_ROUTES: Routes = [
  { path: '', component: FinanzenSeite, title: 'seite.finanzen' },
];
