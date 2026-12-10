# Knuffrakans server

`https://knuffrakan.8bitcat.io` – en Cloudflare Worker med SQLite-Durable Objects (gratisnivån). Den sköter vänner,
hjärtslag («inne»), inbjudningar, vänstreak, presenter och brevlåda, värvning (första vunna racet), push-notiser
(APNs) och ett binärt WebSocket-relä för rummen när PeerJS inte kommer fram. Kopierad från Kurvkungens server
2026-12-10.

**Kontraktet mot spelet står i [API.md](API.md).** Ändra inte namn eller fält utan att ändra spelet samtidigt
(`js/vanner.js`, `js/net.js`).

Mönstret (nycklar, deploy, push) är det gemensamma för 8bitcat: `D:\GamesProjects\SERVER-OCH-NOTISER.md`.

## Filer

| Fil | Vad |
|---|---|
| `src/index.js` | Workern, Durable Objecten `Hub` och `Rum`, APNs |
| `wrangler.toml` | namn, domän, variabler (TEAM_ID, TOPIC, APNS_KEY_ID) och Durable Objects |
| `test.mjs` | testet mot den driftsatta servern (Node 22, inget ramverk) |
| `../tools/server-deploy.sh` | driftsättningen |
| `../tools/relaytest.mjs` | två webbläsare: värd + gäst som tvingas via reläet (`?relay=1`) |

## Driftsätta

Kör i **Git Bash** från repots rot:

```bash
bash tools/server-deploy.sh            # ny kod
bash tools/server-deploy.sh --secrets  # första gången (eller om nycklarna ska bytas)
```

Skriptet läser Cloudflare-token ur `C:\Users\palss\.secrets\cloudflare-workers.txt`, hämtar konto-id med
`wrangler whoami`, kör `wrangler deploy` och svarar med `curl https://knuffrakan.8bitcat.io/` →
`{"ok":true,"tjanst":"Knuffrakan"}`. Med `--secrets` sätts också `APNS_KEY` (Apples teamnyckel
`AuthKey_LSUKCX663J.p8`) och `TEST_NYCKEL` (skapas en gång i `C:\Users\palss\.secrets\knuffrakan-test.txt`).
Nycklarna läses bara av skripten och skrivs aldrig ut.

## Testa

```bash
cd server
node test.mjs                        # mot https://knuffrakan.8bitcat.io
node test.mjs http://127.0.0.1:8799  # mot `npm run dev` (lokalt: ingen APNS_KEY → push-raderna blir röda)
```

Push-tokens är påhittade, så Apple svarar `400 BadDeviceToken` – det visar att JWT:n och nyckeln fungerar.
Mellan 21 och 08 svensk tid skickas inga push för inne och present (nattspärren) – testet räknar med det.

## Gratisnivån och reläet

Durable Objects på gratisplanen: 100 000 anrop/dag och 13 000 GB-s/dag **för hela Cloudflare-kontot** (delas med
Kurvkungen, Moon Dust, Pixelcity …). Inkommande WebSocket-meddelanden räknas 20:1, utgående är gratis. Reläet är
därför byggt för få inkommande meddelanden: värden skickar en ram per bildruta oavsett antal gäster, och gästernas
knapptryck går bara när de ändras (högst 20/s). Uppmätt 2026-12-10 (`tools/relaytest.mjs`, 20 bilar): värden 21 ramar/s
(42 kB/s), en gäst som håller gasen 0,5 ramar/s; en gäst som styr hela tiden högst 20/s.
Räkneexempel: ~1 000 raceminuter/dag med en reläad gäst (≈ 94 anrop/min), ~650 med tre, ~85 i värsta fall med 19.
Ett aktivt rum sover inte, så tidskvoten räcker till ~1 700 rumsminuter/dag. Rum där alla gäster går via PeerJS kostar
inget. Tar kvoten slut svarar alla kontots Durable Objects med fel resten av dygnet (UTC).
