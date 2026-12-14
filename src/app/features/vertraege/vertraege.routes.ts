import { Routes } from '@angular/router';
import { ungespeichertGuard } from '../../core/ungespeichert/ungespeichert.guard';
import { VertragDetails } from './details/vertrag-details';
import { VertraegeSeite } from './liste/vertraege-seite';

// „neu“ vor der Liste, sonst nähme ihre Kind-Route :id es als ID.
// Die Formulare laden erst beim Öffnen (eigene Chunks, ohne Preloading); Liste und Details bleiben statisch.
export const VERTRAEGE_ROUTES: Routes = [
  {
    path: 'neu',
    loadComponent: () =>
      import('./formular/neuer-vertrag/neuer-vertrag-seite').then((m) => m.NeuerVertragSeite),
    canDeactivate: [ungespeichertGuard],
    title: 'Neuer Vertrag – Haushaltsbuch',
  },
  {
    path: '',
    component: VertraegeSeite,
    title: 'Verträge – Haushaltsbuch',
    children: [
      {
        path: ':id',
        component: VertragDetails,
        children: [
          { path: '', children: [] },
          {
            path: 'bearbeiten',
            loadComponent: () =>
              import('./formular/vertrag-bearbeiten/vertrag-bearbeiten').then(
                (m) => m.VertragBearbeiten,
              ),
            canDeactivate: [ungespeichertGuard],
            title: 'Vertrag bearbeiten – Haushaltsbuch',
          },
          {
            path: 'wiederaufnehmen',
            loadComponent: () =>
              import('./formular/wiederaufnahme/vertrag-wiederaufnehmen').then(
                (m) => m.VertragWiederaufnehmen,
              ),
            canDeactivate: [ungespeichertGuard],
            title: 'Vertrag wieder aufnehmen – Haushaltsbuch',
          },
        ],
      },
    ],
  },
];
