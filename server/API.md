# Knuffrakans server – kontraktet mellan spelet och servern

Bas: `https://knuffrakan.8bitcat.io` (Cloudflare Worker + Durable Objects, gratisnivån). Allt är JSON, `POST`, CORS `*`
(webbversionen på 8bitcat.github.io använder samma server). Svar `{ ok: true, ... }` eller `{ ok: false, fel: "..." }`
med 4xx. Klienten är `js/vanner.js` (vänner/notiser) och `js/net.js` (reläet).

## Identitet

Spelet skapar själv `hemlig` (32 hex) första gången och sparar den (`localStorage` `knuff_vanHemlig`). Den skickas i
varje anrop. Servern sparar bara `sha256(hemlig)`. Servern ger spelaren en **vänkod**: 6 tecken ur
`ABCDEFGHJKLMNPQRSTUVWXYZ23456789`. `namn` = spelarens namn i spelet (högst 16 tecken, servern kortar och tar bort
styrtecken och `<>`).

| Anrop | Kropp | Svar |
|---|---|---|
| `/registrera` | `{hemlig, namn, vervadAv?: kod}` | `{kod}` – skapar eller byter namn. `vervadAv` gäller bara första gången |
| `/token` | `{hemlig, token, lang}` | `{}` – telefonens APNs-token (en spelare kan ha flera telefoner). **Tom `token`** = notiserna avstängda: alla spelarens token glöms (`{borttagna: true}`) |
| `/van/lagg-till` | `{hemlig, kod}` | `{van:{kod, namn}}` – vänskap åt båda hållen direkt; push «X lade till dig som vän» |
| `/van/ta-bort` | `{hemlig, kod}` | `{}` |
| `/van/lista` | `{hemlig}` | `{vanner:[{kod, namn, inne, rum, titel, vanstreak}]}` – `inne` = hjärtslag < 2 min, `rum` = rumskoden om vännen har ett öppet rum |
| `/inne` | `{hemlig, rum?, titel?}` | `{}` – hjärtslag var 60:e s när appen är öppen. Första hjärtslaget efter > 30 min tystnad skickar push «X kör Knuffrakan just nu. Hoppa in?» till vänner man kört race med, högst en gång per dygn och vänpar |
| `/bjud` | `{hemlig, till:[kod], rum, bana}` | `{skickade}` – push «X bjuder in dig till ett race på {bana} – kom och knuffas! Rum {rum}.», data `{typ:'bjud', rum}` |
| `/lopp` | `{hemlig, med:[kod]}` | `{vanstreak:{kod:dagar}}` – ett onlinerace mot dessa vänner i dag (svensk tid). Vänstreak = dagar i rad som paret kört minst ett race ihop |
| `/present` | `{hemlig, till}` | `{}` – 300 KR, högst en per vänpar och dag; push «X skickade 300 KR. Skicka tillbaka och få 300 själv.» |
| `/brevlada` | `{hemlig}` | `{saker:[{id, typ:'kr', belopp, fran, namn, varfor:'present'\|'vervning'}]}` – och tömmer lådan |
| `/forsta-vinst` | `{hemlig}` | `{}` – spelaren vann sitt första race. Är spelaren värvad (`vervadAv`) och värvaren har < 10 belönade: 1000 KR i båda brevlådorna (`varfor:'vervning'`), en gång |
| `/liga` | `{hemlig}` | `{liga:{vecka, dagarKvar, div, poang, lopp, plats, antal, upp, ner, lista:[{namn, poang, jag}], forra}}` – veckoligan (s5): `div` 0 Brons … 3 Diamant, `lista` = de 10 bästa i spelarens division, `upp`/`ner` = hur många som flyttas, `forra` = `{vecka, utfall (-1/0/1), plats, kr}` från senaste veckan spelaren var med |
| `/liga/lopp` | `{hemlig, poang}` | `{liga, fick}` – ett onlinelopp: poängen (spelet räknar: 21 − placering + 2 per vrak + 5 för vinst) kläms till 0–60. Veckan är ISO-vecka i svensk tid och slutar söndag 24:00. Första anropet en ny vecka räknar ihop den förra: översta 20 % (minst 1) upp, nedersta 20 % ner (bara med minst 5 i divisionen), KR i brevlådan (`varfor:'liga'`, `namn:'Veckoligan'`): 1:a 1000 × (div+1), 2–3: 500 × (div+1), övriga uppflyttade 250 × (div+1) |
| `/spoke/spara` | `{hemlig, bana, tid, data, spec, banaSv, banaEn}` | `{battre, tid, slog:[{namn, tid}]}` – spöklopp (s8): en ny bästa tid på banan (ms, 15 s–20 min). Sparas bara om den slår min förra. `data` = varvet som spelet spelade in (högst 60 000 tecken), `spec` = bilens utseende som JSON (servern behåller bara kind, colors, pattern, number, shape). Vänner som hade en bättre tid än min förra men sämre än den nya får notisen «👻 {namn} slog din tid på {bana} med {s} s» (inte 21–08) |
| `/spoke/lista` | `{hemlig, bana}` | `{tider:[{kod, namn, tid, jag}]}` – min och vännernas tider på banan, snabbast först |
| `/spoke/hamta` | `{hemlig, bana, kod}` | `{spoke:{kod, namn, tid, data, spec}}` – ett spöke: bara mitt eget eller en väns (annars 403, ingen tid 404) |

Gränser: högst 100 vänner, högst 20 inbjudningar per timme, push aldrig 21–08 svensk tid utom `bjud` och
vänförfrågan. Token som Apple svarar 410/`BadDeviceToken`/`Unregistered` på tas bort. Högst 5 telefoner per spelare.

Förtydliganden:
- Felkoder: 400 trasig kropp/ogiltigt värde, 403 okänd `hemlig` (registrera först) eller inte vänner, 404 okänd vänkod
  eller adress, 429 en gräns är nådd (vänner, inbjudningar, present i dag, full brevlåda).
- `/present`: en per avsändare, mottagare och dag – A→B och B→A räknas var för sig, så att man kan «skicka tillbaka».
- `/van/lista`: `rum` och `titel` är det vännen skickade i sitt senaste `/inne`; `rum` är `null` när vännen inte är inne.
  `vanstreak` är 0 om paret inte kört i dag eller i går.
- `/bjud`: `skickade` = antal vänner i `till` som fick inbjudan (koder som inte är vänner hoppas över).
- Alla anrop tar också `nyckel` + `testNu` (ms, bara med TEST_NYCKEL): ligan räknar då med den tiden i egna veckor (`T2027-V09`) som aldrig blandas med de riktiga.
- Alla anrop tar också `vanta: true` (bara för test): svaret får `push:[{till, typ, status, reason}]` med Apples svar.
- Finns inte (fanns i Kurvkungen): `/rekord`, `/topplista`, `/veckotid`, `/forsta-gp` → 404.

## Relä för rummen (när PeerJS inte kommer fram)

`wss://knuffrakan.8bitcat.io/rum/<KOD>?roll=vard` eller `?roll=gast` (`KOD` = 3–8 tecken A–Z/0–9, t.ex. `PUBLIK`).
En Durable Object per rumskod. **Binärt** – spelets ögonblicksbilder (Float32Array) går rakt igenom. Tal är big-endian.

- **Insläppt:** servern skickar först texten `{"t":"ok"}` (värd) eller `{"t":"ok","id":N}` (gäst). En nekad anslutning
  öppnas och stängs direkt med en kod, så klienten väntar på `ok`, inte på `open`:
  4009 rummet har redan en värd · 4004 ingen värd · 4008 fullt (högst **19 gäster**, 20 bilar) · 4001 värden gick ·
  4002 värden svarade inte (utslängd).
- **Gäst → server:** en binär ram = ett meddelande. Värden får `[gäst-id u16][meddelandet]`.
- **Värd → server:** en binär ram med en eller flera poster `[op u8][n u8][id u16 × n][längd u32][innehåll]`;
  `op` 0 = till alla gäster, 1 = bara till id:na, 2 = till alla utom id:na.
- **Server → gäst:** en binär ram per värdram med de poster gästen ska ha: `[längd u32][innehåll]` … Gäster som ska ha
  samma poster får samma ram.
- **Server → värd (text):** `{"t":"join","id":N}`, `{"t":"leave","id":N}`.
- **Ping:** texten `ping` besvaras med `pong` utan att väcka rummet. Värden pingar var 20:e s. En värd som varken pingat
  eller skickat något på 65 s räknas som borta: nästa som ansluter slänger ut den (4002) och dess gäster (4001).
- Högst 256 kB per ram (större släpps), annan text än `ping` ignoreras. Gästernas `id` räknas från 1 per rum och nollas
  när rummet töms; rummet försvinner när värden stänger.
- **Innehållet** (klientens sak, `js/net.js`): `[0][JSON]` eller `[1][JSON-längd u32][JSON][bytes]` där JSON har
  `{"$b":[start, längd]}` på varje ArrayBuffer/typad arrays plats – samma meddelanden som PeerJS `binary` bär.

## Push (APNs)

Topic `io.eightbitcat.knuffrakan`, produktion (`api.push.apple.com`). Varje push har
`aps.alert {title:'Knuffrakan', body}`, `sound: 'default'`, `apns-collapse-id` per typ+avsändare och egna fält `typ`
och `rum`/`kod`.
