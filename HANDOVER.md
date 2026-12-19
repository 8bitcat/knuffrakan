# HANDOVER – Backstreet Racing / Crash Racing (knuffrakan) – 2026-12-19 kl. 23:55

> **När 1.1 är READY_FOR_SALE: kör `node app/tools/asc-ppo.mjs skapa`, sedan `skicka` och `starta`, med krasch-ikonen och
> klungbilden (produktsidetestet p7, «Krasch och klunga»). Glöm inte bort det.**

## Läget nu
- Rapportvalet «Rapportval Backstreet Racing» är klart, 30 av 30 delar. p7 (produktsidetestet) är förberett och avbockat.
  Själva testet går först att skapa när 1.1 är ute.
- Kontrollerat mot ASC API 19 dec kl. 23:50: **1.0 (bygge 2) = WAITING_FOR_REVIEW, AFTER_APPROVAL**.
  `asc-ppo.mjs skapa` svarar VANTAR.
- Bygge **1.1 (6)** är VALID och ligger i TestFlight (Carl INSTALLED). Det har spelversion 0.35.0 och krasch-ikonen som
  alternativ ikon. **Koppla 6** till 1.1, aldrig 5, 4 eller 3.
- Webben och självuppdateringen 0.35.0 är redan släppta.

## Nästa steg (tornet väcker appen när Apples läge ändras)
1. **När 1.0 är godkänd (READY_FOR_SALE eller PENDING_DEVELOPER_RELEASE):** kör stegen i `app/NASTA-INSKICK.md` i
   ordning. Ny version 1.1 → namn/undertitel (Crash Racing: Online Cars) → texter → bilder → granskningsanteckningar →
   koppla bygge 6 → köpen nyborjare/mastare/cuppass → Game Center-version + inskick → händelsen Nyårscupen i samma
   inskick → koll → skicka (AFTER_APPROVAL). Carls ja finns.
2. **När 1.1 är ute (READY_FOR_SALE):** skapa produktsidetestet «Krasch och klunga» (p7):
   `node app/tools/asc-ppo.mjs skapa` → `skicka` → när Apple godkänt testet: `lista` → `starta`.
   Skicka sedan en klart-notis (`--typ slappt`).
- Hinner 1.1 inte igenom före 26 dec: flytta publiceringen av Nyårscupen (`app/tools/asc-event.mjs`) och kör
  `skapa nyarscupen` igen.

## Fallgrop
- `app/tools/asc-testflight.mjs` utan `--bundle io.eightbitcat.knuffrakan` visar en annan apps byggen.
  Kör alltid med `--bundle`.

## Väntar
- Apple: granskningen av 1.0. Byggkön och grafikkortet: inget.

## Öppna frågor
- Inga.
