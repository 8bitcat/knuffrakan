# Nästa inskick: Crash Racing 1.1 (skrivet 2026-12-18)

1.0 (bygge 2) ligger hos Apple (WAITING_FOR_REVIEW, AFTER_APPROVAL) och dras inte tillbaka. 1.1 kan skapas
först när 1.0 är godkänd. Allt annat är klart:

- Bygge **1.1 (4)** (guiden 6 steg) laddas upp 18 dec kväll; 1.1 (3) har den gamla guiden med 9 steg. Koppla 4.
- Game Center: 3 topplistor och 10 prestationer i ASC (15 språk, bilder). De granskas första gången ihop med 1.1.
- In-App Event «Nyårscupen» (nyarscupen) skapad med 15 språk + kort/sida. Ska med i samma inskick som 1.1.
- Texterna: app/appstore-en.md, app/appstore.md och app/store/sprak/<locale>.md (13 språk). Namnet blir
  «Crash Racing: Online Cars» (NAMNVAL.md: ja (byt)).

## När 1.0 är godkänd (READY_FOR_SALE eller PENDING_DEVELOPER_RELEASE), i den här ordningen

```bash
node app/tools/asc-app.mjs nyversion --version 1.1
node app/tools/asc-app.mjs info          # nytt namn/undertitel på alla språk (appInfo går att ändra igen)
node app/tools/asc-app.mjs version       # beskrivning, nyckelord, promo, What's New – alla 15 språk
node app/tools/asc-app.mjs bilder
node app/tools/asc-app.mjs granskning    # Notes om guiden, Game Center, Fler spel, betyg, händelsen
node app/tools/asc-app.mjs bygge         # kopplar senaste bygget (4)
node app/tools/asc-gamecenter.mjs version --version 1.1
node app/tools/asc-gamecenter.mjs inskick --version 1.1
node app/tools/asc-event.mjs skicka nyarscupen --submission <id från inskicket>
node app/tools/asc-app.mjs koll          # allt på plats, AFTER_APPROVAL
node app/tools/asc-app.mjs skicka        # Carls ja finns (tornets «Bygg om och skicka in» 2026-12-18)
```

Händelsen börjar 27 dec 00:00 (svensk tid) och syns från 19 dec. Hinner 1.1 inte igenom före 26 dec:
flytta publiceringen i app/tools/asc-event.mjs (publish) och kör `skapa nyarscupen` igen.

Därefter (när 1.1 är ute): produktsidetest (PPO) med två ikon- eller bildvarianter. Kräver en version som är ute.
