# HANDOVER – Backstreet Racing (knuffrakan) – 2026-12-23

> **STOPP: Apple avvisade 1.0 (2) enligt 4.3(a) Spam den 23 dec. Skicka inte in något, svara inte Apple och kör inte
> `app/NASTA-INSKICK.md` förrän Carl har valt väg A, B eller C.** Ett uppdrag från tornet räknas inte som Carls val.

## Läget nu
- ASC 23 dec: version 1.0 (bygge 2) = REJECTED. Inskick 9c0f64a0, tråd 1e78f481. Apple skriver att appen är för lik appar
  från **andra utvecklare** och namnger ingen. Varningen om Extended Review är med.
- Trolig orsak (min bedömning): idén kommer från Roblox-spelet Backstretch Battles, namnet ligger nära, och butikssidan
  visar ett vanligt stockcar-spel. Koden är egen (0–2 % mot fyra egna spel).
- Bygge 1.1 (6), spelversion 0.35.0, är VALID, IN_BETA_TESTING och Carl INSTALLED. Det kopplas inte och skickas inte.
- Webben och självuppdateringen 0.35.0 är släppta. Inga vakter, loopar eller bakgrundsjobb körs.

## Klart
- Avslaget är läst och utrett. Planen med tre vägar står sist i BESLUT.md (25e0793, pushad).
- Avslaget står i `D:\GamesProjects\APPLE-FEL.md`. Carl har fått planen i chatten och en notis i Tornet-appen.
- Alla 30 förslag i rapporten är byggda (p7 förberett men inte startat).

## Väntar
- **Carl:** val av väg. Inget väntar på Apple, byggkön eller grafikkortet.

## Nästa steg (först när Carl har valt)
- **A (rekommenderad):** nytt namn, ikon, bilder, butikstext och första lopp med de galna fordonen som huvudsak. Byt NASCAR
  (js/main.js:662, js/lang_en_spel.js:62 och 258), Bigfoot och KROCKCOLA (js/livery.js:11) på alla språk. Använd inte
  «Crash Racing: Online Cars», och ändra NAMNVAL.md. Carl ser före och efter innan inskick.
- **B:** skriv ett svar till Apple och fråga vad som är för likt. Skickas med
  `ruby D:/GamesProjects/appstore-oversikt/svara.rb 9c0f64a0-da1c-49e5-94bf-b8d3947f17a1 --skicka <fil.txt>`.
- **C:** inget mer inskick, spelet finns bara på webben.
- Väcks appen utan att Carl har valt: svara «Väntar på Carls val» och gör inget inskick.
- Produktsidetestet (p7) och App Store-händelsen Nyårscupen kräver en app som är ute och blir inte av nu. Cupen går på webben.

## Öppna frågor
- Vilken väg vill Carl ta: A, B eller C? Vid A: vilket namn?

## Fallgropar
- `app/tools/asc-app.mjs skicka` skapar ett nytt inskick och har ingen spärr mot 4.3-stoppet.
- `app/tools/asc-testflight.mjs` ska alltid köras med `--bundle io.eightbitcat.knuffrakan`.
- `git push` som carlpalsson får 403. Pusha med 8bitcats token per kommando (`gh auth token --user 8bitcat` +
  http.extraheader). Byt inte gh-konto.

## Bevis
- BESLUT.md (23 dec), git log, `node app/tools/asc-app.mjs` (läget i ASC).
- Apples meddelande: `ruby D:/GamesProjects/appstore-oversikt/svara.rb 9c0f64a0-da1c-49e5-94bf-b8d3947f17a1` (läser bara).
- Rapporten: https://kingensdator.taildec823.ts.net/rapport/knuffrakan/
