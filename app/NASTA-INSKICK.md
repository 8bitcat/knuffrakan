# Nästa inskick: Crash Racing 1.1 (skrivet 2026-12-18)

> **STOPP 2026-12-23:** 1.0 avvisades enligt 4.3(a). Följ inte listan nedan förrän Carl har valt väg (BESLUT.md, 23 dec).

1.0 (bygge 2) ligger hos Apple (WAITING_FOR_REVIEW, AFTER_APPROVAL) och dras inte tillbaka. 1.1 kan skapas
först när 1.0 är godkänd. Allt annat är klart:

- Bygge **1.1 (6)** (19 dec): som bygge 5 (OTA 0.35.0: liga, nya banor, klistermärken, spöklopp och köpen nyborjare/mastare/cuppass) plus den alternativa ikonen AppIcon-Krasch som produktsidetestet behöver. Koppla **6**, aldrig 5, 4 eller 3.
- App Privacy: statistiken, diagnosen och Purchase History (ANALYTICS) tillagda 19 dec med stats-server/tools/privacy-statistik.rb.
- Köpen nyborjare, mastare och cuppass står READY_TO_SUBMIT och ska med i samma reviewSubmission (inAppPurchaseVersion).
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
node app/tools/asc-app.mjs bygge         # kopplar senaste bygget (6) – kolla att det står 6
node app/tools/asc-gamecenter.mjs version --version 1.1
node app/tools/asc-gamecenter.mjs inskick --version 1.1
node app/tools/asc-event.mjs skicka nyarscupen --submission <id från inskicket>
node app/tools/asc-app.mjs koll          # allt på plats, AFTER_APPROVAL
node app/tools/asc-app.mjs skicka        # Carls ja finns (tornets «Bygg om och skicka in» 2026-12-18)
```

Händelsen börjar 27 dec 00:00 (svensk tid) och syns från 19 dec. Hinner 1.1 inte igenom före 26 dec:
flytta publiceringen i app/tools/asc-event.mjs (publish) och kör `skapa nyarscupen` igen.

## Produktsidetestet (p7) – så fort en version är ute (READY_FOR_SALE)

Testet «Krasch och klunga» är förberett: variant A = krasch-ikonen (app/out/ikon-krasch.png, AppIcon-Krasch i bygge 6),
variant B = alla 20 bilar som knuffas som första bild (app/store/ppo/<en|sv>/iphone-0-klunga.png). En tredjedel av
besökarna ser originalet och en tredjedel varje variant.

```bash
node app/tools/asc-ppo.mjs skapa     # säger VANTAR så länge ingen version är ute
node app/tools/asc-ppo.mjs skicka    # eget inskick, inte samma reviewSubmission som en appversion
node app/tools/asc-ppo.mjs lista     # när Apple godkänt: starta
node app/tools/asc-ppo.mjs starta
```

Krasch-ikonen finns bara i bygge 6 och senare. Är 1.0 ute men inte 1.1: skapa testet med bara variant B
(ta bort A ur VARIANTER) eller vänta på 1.1. Rekommenderat: vänta på 1.1, eftersom 1.1 ändå ska skickas in direkt.
