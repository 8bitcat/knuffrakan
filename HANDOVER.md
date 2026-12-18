# HANDOVER – Backstreet Racing / Crash Racing (knuffrakan) – 2026-12-18 kl. 18:55

## Läget nu
- Byggkönsjobbet **job-000254** (1.1: 15 språk, guide, Game Center, Nyårscupen) är klart: bygge **1.1 (3)** är VALID
  och ligger i TestFlight (IN_BETA_TESTING, Carl INSTALLED).
- Kontrollerat mot ASC API kl. 18:55: **1.0 (bygge 2) = WAITING_FOR_REVIEW, AFTER_APPROVAL**. Inget nytt att skicka in
  förrän Apple godkänt 1.0. 1.1 kan inte skapas innan dess.
- Webben och självuppdateringen 0.29.0 är redan släppta.
- Tornet väckte jobbet-klart-sessionen i fel mapp (KnuffrakanUE). Rättat i `kontrolltorn/app/data/appmappar.json`
  («Backstreet Racing» och «Crash Racing: Online Cars» → `D:/GamesProjects/knuffrakan`).

## Nästa steg (när 1.0 är READY_FOR_SALE eller PENDING_DEVELOPER_RELEASE)
- Kör stegen i `app/NASTA-INSKICK.md` i ordning: ny version 1.1 → namn/undertitel (Crash Racing: Online Cars) →
  texter → bilder → granskningsanteckningar → koppla bygge 3 → Game Center-version + inskick → händelsen Nyårscupen
  i samma inskick → koll → skicka (AFTER_APPROVAL). Carls ja finns (tornets «Bygg om och skicka in» 18 dec).
- Hinner 1.1 inte igenom före 26 dec: flytta publiceringen av Nyårscupen (`app/tools/asc-event.mjs`) och kör
  `skapa nyarscupen` igen.
- När 1.1 är ute: produktsidetest (PPO) med två ikon- eller bildvarianter.

## Fallgrop
- `app/tools/asc-testflight.mjs` utan `--bundle io.eightbitcat.knuffrakan` visar en annan apps byggen (4 och 5).
  Kör alltid med `--bundle`.

## Väntar
- Apple: granskningen av 1.0. Byggkön och grafikkortet: inget.

## Öppna frågor
- Inga.
