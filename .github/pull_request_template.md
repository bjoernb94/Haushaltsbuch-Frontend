## Worum geht es?

<!-- Kurz: was ändert sich und warum. -->

Closes #

## Checkliste

<!-- Nur, was die CI nicht prüft. Lint, Format, Build, Unit-, E2E-Tests und das Container-Image prüft sie selbst. -->

- [ ] Neue oder geänderte Endpunkte in `backendSimulieren()` (`e2e/backend-mock.ts`) im echten Format, jede
      Antwort mit Typ (`antwort<Typ>()`, `problem()`)
- [ ] API im Backend geändert? `npm run api:typen` ausgeführt, Ergebnis eingecheckt, Backend-PR verlinkt
- [ ] API-Anbindung geändert? Gegen das echte Backend geprüft
- [ ] Neue Fehlercodes mit Text versehen
- [ ] Neue Seite? Lade-, Fehler- und Leerzustand, Seitentitel, `bereichGuard`
- [ ] Doku angepasst, wo nötig: `README.md`, `docs/`, `CLAUDE.md` (jede Regel nur an einer Stelle)
- [ ] Backend-Doku betroffen? Glossar, `api.md`, ADR-Index im Backend
- [ ] Architekturentscheidung? Neuer Eintrag unter `docs/entscheidungen` im Backend
- [ ] Seitenverhalten geändert? Artboards im Design angepasst
- [ ] Neue Farbe oder neuer Baustein? Zuerst im Design System, dann in `styles.scss` (ADR 0020, #112)
- [ ] Layout geändert? Screenshots für Desktop und ≤ 900 px im PR
- [ ] Passwort-Richtlinie geändert? `passwort-regeln.ts` angepasst
