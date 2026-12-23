# HANDOVER – Backstreet Racing / Crash Racing (knuffrakan) – 2026-12-20

> **STOPP 2026-12-23: Apple avvisade 1.0 (2) enligt 4.3(a) Spam. Skicka inte in något, svara inte Apple och kör inte
> `app/NASTA-INSKICK.md` förrän Carl har valt väg A, B eller C.** Planen står sist i BESLUT.md. Allt nedan om 1.0, 1.1 och
> «Carls ja finns» skrevs före avslaget och gäller inte längre.

> **När 1.1 är READY_FOR_SALE: kör `node app/tools/asc-ppo.mjs skapa`, sedan `skicka` och `starta`, med krasch-ikonen och
> klungbilden (produktsidetestet p7, «Krasch och klunga»). Glöm inte bort det.**

## Läget nu
- Rapportvalet «Rapportval Backstreet Racing» är klart och avbockat i tornet (30/30). p7 är förberett men inte
  startat, eftersom testet kräver en version som är ute.
- ASC 19 dec kl. 23:50: **1.0 (bygge 2) = WAITING_FOR_REVIEW, AFTER_APPROVAL**. `asc-ppo.mjs skapa` svarar VANTAR.
- Bygge **1.1 (6)** är VALID, IN_BETA_TESTING och Carl INSTALLED. Det har spelversion 0.35.0, köpen nyborjare, mastare
  och cuppass, och krasch-ikonen som alternativ ikon. **Koppla 6** till 1.1, aldrig 5, 4 eller 3.
- Webben och självuppdateringen 0.35.0 är släppta. Ingen vakt eller loop körs i sessionen. Inga bakgrundsjobb.

## Klart
- Alla 30 förslag i rapporten (u1–u7, m6, m14, a1–a6, s1–s8, p1–p7). Detaljer per del står i BESLUT.md.
- p7: testet «Krasch och klunga» med variant A = krasch-ikonen (AppIcon-Krasch, `app/tools/ikon.mjs --krasch`) och
  variant B = klungan som första bild (`app/store/ppo/en|sv/iphone-0-klunga.png`). En tredjedel av trafiken går till
  varje variant.

## Väntar
- **Apple:** granskningen av 1.0. Tornet väcker appen när läget ändras.
- Byggkön och grafikkortet: inget.

## Nästa steg (när tornet väcker)
1. **1.0 godkänd (READY_FOR_SALE eller PENDING_DEVELOPER_RELEASE):** kör `app/NASTA-INSKICK.md` i ordning. Det är
   nyversion 1.1 → info (Crash Racing: Online Cars) → version → bilder → granskning → bygge (kolla att det står **6**)
   → köpen i samma reviewSubmission → Game Center-version + inskick → händelsen Nyårscupen → koll → skicka
   (AFTER_APPROVAL). Carls ja finns.
2. **1.1 ute (READY_FOR_SALE):** `node app/tools/asc-ppo.mjs skapa` → `skicka` → när Apple godkänt testet: `lista` →
   `starta`. Skicka en klart-notis (`--typ slappt`).
- Hinner 1.1 inte igenom före 26 dec: flytta publiceringen av Nyårscupen i `app/tools/asc-event.mjs` och kör
  `skapa nyarscupen` igen.

## Fallgropar
- `app/tools/asc-testflight.mjs` ska alltid köras med `--bundle io.eightbitcat.knuffrakan`.
- `git push` som carlpalsson får 403. Pusha med 8bitcats token per kommando
  (`gh auth token --user 8bitcat` + http.extraheader). Byt inte gh-konto.

## Öppna frågor
- Inga.

## Bevis
- BESLUT.md (en rad per del och rekommenderat val), `app/NASTA-INSKICK.md`, git log (senast a340313 på main, pushad).
- Rapporten: https://kingensdator.taildec823.ts.net/rapport/knuffrakan/
- ASC-läget: `node app/tools/asc-app.mjs` (visar version, bygge och byggen i ASC).
