import { computed, Signal } from '@angular/core';
import { KategorieAntwort } from '../../../core/api/api';
import { kategorieName } from '../../../core/kategorien/kategorie-texte';
import { Schluessel } from '../../../core/sprache/schluessel';
import { anzahlText } from '../../../shared/format/anzahl';
import { aufzaehlung, nutzungTexte, Umgebung } from './kategorie-anzeige';
import { buchungenGesperrt, Gebucht, KategorieWerte, vertraegeGesperrt } from './kategorie-werte';

/**
 * Was das Formular zeigt und sperrt, aus Kategorie, Eingaben und gebuchten Komponenten. Art und „Verwenden für“
 * fehlen, wenn nur Verträge gebucht sind (dann immer Ausgabe für Verträge), „Verwenden für“ auch, wenn nur die
 * Finanzübersicht gebucht ist. Eine Verwendung, die noch gebraucht wird, ist gesperrt, der Grund steht darunter
 * (KT-5); nutzen Verträge die Kategorie, bleibt sie Ausgabe.
 */
export function formularAnzeige(q: {
  kategorie: Signal<KategorieAntwort | null>;
  modus: Signal<'neu' | 'bearbeiten' | null>;
  werte: Signal<KategorieWerte>;
  gebucht: Signal<Gebucht>;
  umgebung: Signal<Umgebung>;
}) {
  const bearbeitet = computed(() => (q.modus() === 'bearbeiten' ? q.kategorie() : null));
  const text = computed(() => q.umgebung().text);

  const titel = computed(() =>
    q.modus() === 'bearbeiten'
      ? 'einstellungen.kategorien.formular.titelBearbeiten'
      : 'einstellungen.kategorien.formular.titelNeu',
  );

  /** Neu und nur Verträge: Art und Verwendung stehen fest; beim Bearbeiten die Nutzung. */
  const unter = computed(() => {
    const kategorie = bearbeitet();
    const u = q.umgebung();
    if (!kategorie) {
      return q.gebucht() === 'vertraege'
        ? u.text('einstellungen.kategorien.formular.unterNeuVertraege')
        : null;
    }
    const nutzung = nutzungTexte(kategorie.nutzung, q.gebucht(), u);
    const text = nutzung.length
      ? aufzaehlung(nutzung, u.sprache)
      : u.text('einstellungen.kategorien.formular.nochNichtVerwendet');
    return kategorie.ausgeblendet
      ? u.text('einstellungen.kategorien.formular.unterAusgeblendet', { nutzung: text })
      : text;
  });

  /** Ein Standardname erscheint übersetzt, bis jemand ihn ändert (KT-2). */
  const nameHilfe = computed(() => {
    const kategorie = bearbeitet();
    return kategorie?.schluessel && q.werte().name.trim() === kategorieName(kategorie, text())
      ? text()('einstellungen.kategorien.formular.nameStandard')
      : null;
  });

  const mitArt = computed(() => q.gebucht() !== 'vertraege');
  const artHilfe = computed(
    () => `einstellungen.kategorien.formular.artHilfe.${q.werte().art}` satisfies Schluessel,
  );
  const artFest = computed(() => mitArt() && (bearbeitet()?.nutzung.vertraege ?? 0) > 0);
  const mitVerwendung = computed(() => q.gebucht() === 'beide');

  const buchungenSperre = computed(() => {
    const kategorie = bearbeitet();
    return !!kategorie && buchungenGesperrt(kategorie);
  });
  const buchungenText = computed(() => {
    const kategorie = bearbeitet();
    const u = q.umgebung();
    if (!kategorie || !buchungenSperre()) {
      return u.text('einstellungen.kategorien.formular.buchungenHilfe');
    }
    const { buchungen, regeln } = kategorie.nutzung;
    const nutzung = nutzungTexte({ buchungen, regeln, vertraege: 0 }, 'beide', u, true);
    return nutzung.length
      ? u.text('einstellungen.kategorien.formular.verwendetVon', {
          liste: aufzaehlung(nutzung, u.sprache),
        })
      : u.text('einstellungen.kategorien.formular.verwendetUnsichtbar');
  });

  const vertraegeSperre = computed(() => {
    const kategorie = bearbeitet();
    return q.werte().art !== 'AUSGABE' || (!!kategorie && vertraegeGesperrt(kategorie));
  });
  const vertraegeText = computed(() => {
    const kategorie = bearbeitet();
    const u = q.umgebung();
    if (q.werte().art !== 'AUSGABE') {
      return u.text('einstellungen.kategorien.formular.vertraegeNurAusgabe');
    }
    if (kategorie && vertraegeGesperrt(kategorie)) {
      const anzahl = kategorie.nutzung.vertraege;
      return u.text('einstellungen.kategorien.formular.verwendetVon', {
        liste: u.text('einstellungen.kategorien.nutzung.vertraegeDativ', {
          anzahl,
          zahl: anzahlText(anzahl, u.format),
        }),
      });
    }
    return u.text('einstellungen.kategorien.formular.vertraegeHilfe');
  });

  /** KT-4: wie die Buchungen dann zählen, auch in vergangenen Monaten. */
  const artFrageText = computed(() => {
    const kategorie = bearbeitet();
    const u = q.umgebung();
    if (!kategorie) {
      return '';
    }
    const neu = q.werte().art;
    const wirkung =
      neu === 'UMBUCHUNG'
        ? u.text('einstellungen.kategorien.frage.artWirkung.UMBUCHUNG')
        : u.text('einstellungen.kategorien.frage.artWirkung.wechsel', {
            neu: u.text(`einstellungen.kategorien.frage.artName.${neu}`),
            vorher: u.text(`einstellungen.kategorien.frage.artName.${kategorie.art}`),
          });
    const anzahl = kategorie.nutzung.buchungen;
    return u.text('einstellungen.kategorien.frage.artText', {
      anzahl,
      zahl: anzahlText(anzahl, u.format),
      wirkung,
    });
  });

  return {
    titel,
    unter,
    nameHilfe,
    mitArt,
    artHilfe,
    artFest,
    mitVerwendung,
    buchungenSperre,
    buchungenText,
    vertraegeSperre,
    vertraegeText,
    artFrageText,
  };
}
