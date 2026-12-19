// Vänner, inbjudningar, presenter och brevlåda mot knuffrakan.8bitcat.io (kontraktet: server/API.md).
// Kopierad från Kurvkungens js/vanner.js (2026-12-10): inga rekord/topplistor, «första vunna racet» i stället för GP.
// Spelaren identifieras av en hemlig nyckel som bara finns i telefonen/webbläsaren; servern ger en vänkod på 6 tecken.
// Allt sparas i localStorage med prefixet knuff_. Allt här tål att servern inte svarar: spelet fungerar som vanligt offline.
// Ingen UI här – bara modulen.

export const SERVER = 'https://knuffrakan.8bitcat.io';
export const V = { kod: null, vanner: [], online: false, fel: '', status: 0, brev: [], hamtad: 0 };
let namnFn = () => 'Förare', rumFn = () => null, titelFn = () => null, hjartaT = null, synligLyss = false;

const las = (k) => { try { return localStorage.getItem('knuff_' + k); } catch { return null; } };
const skriv = (k, v) => { try { if (v == null) localStorage.removeItem('knuff_' + k); else localStorage.setItem('knuff_' + k, String(v)); } catch { /* privat läge */ } };

function hemlig() {
  let h = las('vanHemlig');
  if (!/^[0-9a-f]{32}$/.test(h || '')) {
    const b = new Uint8Array(16);
    if (globalThis.crypto?.getRandomValues) crypto.getRandomValues(b); else b.forEach((_, i) => { b[i] = (Math.random() * 256) | 0; });
    h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
    skriv('vanHemlig', h);
  }
  return h;
}
async function api(path, body = {}, timeout = 8000) {
  const ac = new AbortController(), to = setTimeout(() => ac.abort(), timeout);
  try {
    const r = await fetch(SERVER + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ hemlig: hemlig(), ...body }), signal: ac.signal });
    const j = await r.json().catch(() => ({}));
    V.online = true; V.status = r.status;
    if (!r.ok || j.ok === false) { V.fel = String(j.fel || r.status); return null; }
    V.fel = '';
    return j;
  } catch { V.online = false; V.status = 0; V.fel = 'INGEN KONTAKT MED SERVERN'; return null; } finally { clearTimeout(to); }
}

// Värvning: länken ?van=<kod> (inbjudanLank) sparas tills spelaren registreras första gången
export function sparaVervadAv(kod) {
  kod = String(kod || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (/^[A-Z2-9]{6}$/.test(kod) && !las('vanKod')) skriv('vervadAv', kod);
}
try { const p = new URLSearchParams(location.search); if (p.get('van')) sparaVervadAv(p.get('van')); } catch { /* ok */ }

// start: registrera (namnet följer spelets namn), hämta vänner och brevlåda, hjärtslag var 60:e s.
// opts: { namn: () => string, rum?: () => rumskod|null, titel?: () => string|null }
export async function startVanner(opts = {}) {
  if (opts.namn) namnFn = opts.namn;
  if (opts.rum) rumFn = opts.rum;
  if (opts.titel) titelFn = opts.titel;
  V.kod = las('vanKod') || null;
  const vervad = !V.kod ? las('vervadAv') || undefined : undefined;
  const j = await api('/registrera', { namn: namnFn(), vervadAv: vervad });
  if (j?.kod) { V.kod = j.kod; skriv('vanKod', j.kod); skriv('vervadAv', null); }
  await Promise.all([lista(), brevlada()]);
  hjarta();
  clearInterval(hjartaT);
  hjartaT = setInterval(() => { if (!document.hidden) hjarta(); }, 60000);
  if (!synligLyss) {
    synligLyss = true;
    document.addEventListener('visibilitychange', () => { if (!document.hidden && V.kod) { hjarta(); lista(); brevlada(); } });
  }
  return V.kod;
}
export const bytNamn = () => api('/registrera', { namn: namnFn() });
export const hjarta = () => api('/inne', { rum: rumFn() || undefined, titel: titelFn() || undefined });
export async function lista() { const j = await api('/van/lista'); if (j) V.vanner = j.vanner || []; return V.vanner; }
export async function laggTill(kod) {
  kod = String(kod || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (kod === V.kod) { V.fel = 'DET ÄR DIN EGEN KOD'; return null; }
  const j = await api('/van/lagg-till', { kod });
  if (j) await lista();
  return j?.van || null;
}
export async function taBort(kod) { const j = await api('/van/ta-bort', { kod }); if (j) await lista(); return !!j; }
// bjud vänner (vänkoder) till rummet; bana = banans namn i notisen
export const bjud = (till, rum, bana) => api('/bjud', { till, rum, bana });
// ett onlinerace mot dessa vänner (vänkoder) → { vanstreak: { kod: dagar } }
export const lopp = (med) => (med && med.length ? api('/lopp', { med }) : Promise.resolve(null));
export const present = (till) => api('/present', { till });
// brevlådan: presenter (300 KR) och värvnings-KR. Anroparen ger dem till spelaren med taBrev().
export async function brevlada() { const j = await api('/brevlada'); if (j?.saker?.length) V.brev.push(...j.saker); V.hamtad = Date.now(); return V.brev; }
export const taBrev = () => V.brev.splice(0);
// spelarens första vunna race (värvningsbelöningen); servern bryr sig bara om första gången
export const forstaVinst = () => api('/forsta-vinst');
// s5: veckoligan (server/API.md)
export const liga = () => api('/liga');
export const ligaLopp = (poang) => api('/liga/lopp', { poang });
// s8: spöklopp
export const spokeSpara = (d) => api('/spoke/spara', d, 15000);
export const spokeLista = (bana) => api('/spoke/lista', { bana });
export const spokeHamta = (bana, kod) => api('/spoke/hamta', { bana, kod }, 15000);
// telefonens APNs-token; tom token = stäng av notiserna (servern glömmer alla telefoner för spelaren)
export const pushToken = (token, lang = 'sv') => api('/token', { token: token || '', lang });
export const vanMed = (kod) => V.vanner.find((v) => v.kod === kod);
// länk som öppnar rummet (appen via ?rum=, annars webbspelet) och lägger till avsändaren som vän / värvar
export const inbjudanLank = (rum) => `https://8bitcat.github.io/knuffrakan/?${rum ? 'rum=' + encodeURIComponent(rum) + '&' : ''}van=${V.kod || ''}`;
