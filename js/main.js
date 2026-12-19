// Uppstart: laddning, meny, garage, spelloop.
import * as THREE from 'three';
import { CONF, VERSION, PROTO, TITLES } from './config.js?v=50';
import { Game } from './game.js?v=50';
import { Music, SPELETS } from './music.js?v=50';
import { HUD } from './hud.js?v=50';
import { GameAudio } from './audio.js?v=50';
import { Input } from './input.js?v=50';
import { SHAPES } from './carmodel.js?v=50';
import { makeCarView } from './vehicles3d.js?v=50';
import { VTYPES, KINDS, typeOf, SPECIALS } from './vtypes.js?v=50';
import { makeLivery, PALETTES, PATTERNS, SPONSORS, randomSpec } from './livery.js?v=50';
import { logoCanvas } from './world.js?v=50';
import { BotBrain } from './ai.js?v=50';
import { connectRoom, NetHost, NetClient } from './net.js?v=50';
import { TRACKS } from './track.js?v=50';
import { SOUND_OPTS } from './sounds.js?v=50';
import { newGP } from './gp.js?v=50';
import { GEAR, GEAR_IDS, SLOTS, BUDGET, cleanGear, gearCost, toggleGear, randomGear, blockedSlot } from './gear.js?v=50';
import { MOBILE, TOUCH, Q } from './mobile.js?v=50';
import { startaAppuppdatering } from './appuppdatering.js?v=50';
import { initAppUI, kindKnapp, kindValt, agdKind, efterRace, panel, oppna, stang, uppdateraBadge, visaButik } from './appui.js?v=50';
import { t, satPek, satAppVersion, brand } from './i18n.js?v=50';   // 15 språk (laddas tidigt: översätter index.html direkt)
import { initMer, visaInstallningar } from './mer.js?v=50';   // ⚙️ inställningar, språklistan, Fler spel (1.1)
import { startaGuide } from './guide.js?v=50';   // 📖 guiden första gången (1.1)
import { gcLogin, gcShow, gcState } from './gamecenter.js?v=50';
import { visaDagens, dagensEfterRace, utmaningResultat, utmaningRad, dagensPrick } from './dagens.js?v=50';
import { extraSponsorer, visaHandelse } from './handelse.js?v=50';   // 🎆 händelsen: vunna sponsorer + djuplänken   // Game Center (1.1, bara i appen)
import { P as prog, LACKER, agdaLacker, fmtKr } from './prog.js?v=50';
import { TRIM, TRIM_PRIS, TRIM_MAX, minTrim, kopTrim } from './trim.js?v=50';
import { ligaEfterLopp, ligaRad, raknas as ligaRaknas, visaLiga } from './liga.js?v=50';
import { EN_SPEL } from './lang_en_spel.js?v=50';
import { EN } from './lang_en.js?v=50';
import { Inspelning, Spoke, sparaTid, spokeRad, visaSpoke } from './spoke.js?v=50';
import { dekalEfterLopp, dekalToast, geDekal, agdaDekaler, visaSamlingar } from './dekaler.js?v=50';
import { DEKAL } from './dekaltab.js?v=50';
import { CUPER, karriarResultat, karriarRad, visaKarriar, stallBottar, aterstallBottar } from './karriar.js?v=50';
import { startaSkroll } from './skroll.js?v=50';
satPek(TOUCH);   // pekskärm: tipsen säger «vapenknappen»/knappens namn i stället för tangenterna E och F

// anonym statistik till stats.8bitcat.io (js/stats8.js): slumpat id, vilka dagar och stegen i js/appui.js efterRace.
// befintlig = spelaren hade sparade framsteg innan statistiken fanns (knuff_prog/knuff_stats skrivs först efter start).
try {
  const fanns = (() => { try { return !!(localStorage.getItem('knuff_prog') || localStorage.getItem('knuff_stats')); } catch { return false; } })();
  window.stats8?.start('backstreet-racing', { version: VERSION, befintlig: fanns });
} catch { /* utan statistik */ }

const PUBLIC = 'PUBLIK';

const $ = (id) => document.getElementById(id);
// knapp-koppling som aldrig kraschar om elementet saknas
const bind = (id, ev, fn) => { const el = $(id); if (el) el[ev] = fn; };

// Versionsvakt: GitHub Pages låter webbläsaren spara index.html i 10 min. Precis efter ett
// släpp kan en gammal sida (utan nya knappar) hämta ny kod → krasch. Märk det och ladda om
// sidan förbi cachen (högst två gånger per flik).
// iPhone-appen: koden ligger i appens paket – en omladdning ger samma version igen (loop). Där hämtar
// js/appuppdatering.js det nya paketet (window.__knuffAppUpdate), och spelaren ombeds starta om appen.
const IS_APP = (() => { try { return !!window.Capacitor?.isNativePlatform?.(); } catch { return false; } })();
function appUpdateNotice() {
  const say = (txt) => {
    const g = window.__game, el = document.getElementById('loadtxt'), b = document.getElementById('updbtn');
    txt = t(txt);
    if (g?.hud) g.hud.toast(txt, 'bad'); else if (el) el.textContent = txt;
    if (b) { b.textContent = '🔄 ' + txt.toUpperCase(); b.classList.remove('hidden'); }
  };
  say('Ny version laddas ner – starta om appen');
  Promise.resolve(window.__knuffAppUpdate?.()).then((klar) => { if (klar) say('Ny version klar – starta om appen'); }).catch(() => {});
}
function staleHtml() {
  if (IS_APP) return false;
  if (document.documentElement.dataset.v === String(PROTO)) { try { sessionStorage.removeItem('knuff_rl'); } catch { /* ok */ } return false; }
  let n = 0;
  try { n = +(sessionStorage.getItem('knuff_rl') || 0); sessionStorage.setItem('knuff_rl', String(n + 1)); } catch { /* ok */ }
  if (n >= 2) return false;
  const u = new URL(location.href);
  u.searchParams.set('_v', PROTO + '-' + Date.now().toString(36));
  location.replace(u.toString());
  return true;
}
// Uppdateringskoll: en flik som står öppen hämtar aldrig ny kod själv, och GitHub Pages låter
// webbläsaren spara sidan i 10 min. version.json hämtas förbi cachen; finns en nyare version
// laddas sidan om (i menyn direkt — i lobbyn/racet via en knapp, så ingen kastas ut mitt i).
async function newerVersion() {
  try {
    const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) return null;
    const j = await r.json();
    return j && j.proto > PROTO ? j : null;
  } catch { return null; }
}
function reloadFresh() {
  if (IS_APP) { appUpdateNotice(); return true; }   // appen: ingen omladdning, bara beskedet
  let n = 0;
  try { n = +(sessionStorage.getItem('knuff_upd') || 0); sessionStorage.setItem('knuff_upd', String(n + 1)); } catch { /* ok */ }
  if (n >= 3) return false;                       // vill inte fastna i en omladdningsloop
  const u = new URL(location.href);
  u.searchParams.set('_v', 'u' + Date.now().toString(36));
  location.replace(u.toString());
  return true;
}
const params = new URLSearchParams(location.search);
const loadTxt = (txt) => { $('loadtxt').textContent = t(txt); };

function loadSpec() {
  try { const s = JSON.parse(localStorage.getItem('knuff_spec') || 'null'); if (s && s.colors) return s; } catch { /* trasig */ }
  const s = randomSpec(Math.floor(Math.random() * 1e6), '');
  s.number = 8;
  return s;
}
function saveSpec(s) { try { localStorage.setItem('knuff_spec', JSON.stringify(s)); } catch { /* privat läge */ } }

async function boot() {
  startaSkroll();           // «Dra för mer ▼» i paneler som går att skrolla (js/skroll.js)
  startaAppuppdatering();   // iPhone-appen: notifyAppReady inom 15 s + leta nytt spelpaket (gör inget på webben)
  $('ver').textContent = 'v' + VERSION;
  // appens egen version (1.1+ visar namnet Crash Racing, js/i18n.js brand) – före loggan ritas, högst 0,5 s
  if (IS_APP) {
    try {
      const inf = await Promise.race([window.Capacitor?.Plugins?.App?.getInfo?.(), new Promise((r) => setTimeout(r, 500))]);
      if (inf?.version) { satAppVersion(inf.version); document.title = brand().title; const lt = document.querySelector('#loading .ltitle'); if (lt) lt.textContent = brand().one; }
    } catch { /* gamla värdet */ }
    gcLogin();   // tyst Game Center-inloggning, spelet väntar aldrig på den
  }
  // språkkoden + ⚙️ (js/mer.js)
  let syncMute = () => {};   // sätts när LJUD-knappen i loppet finns (längre ner)
  initMer({ pek: TOUCH, get audio() { return audio; }, get music() { return music; },
    lab: () => openLab(), musik: () => $('musbtn')?.click(), styrning: () => ($('mtouch') || $('sb-touch'))?.click(),
    syncMute: () => syncMute(), efterKop: () => uppdateraBadge(),
    snabbAndrad: () => { if (game.mode !== 'client' && game.race.phase !== 'race') { game.snabb = game.snabbVal(); hud.lobbyKey = ''; } } });
  // logga i menyn
  const lc = logoCanvas(900, 264);
  $('menulogo').replaceChildren(lc);
  loadTxt('Laddar typsnitt…');
  try {
    await Promise.race([
      Promise.all(['italic 900 40px "Exo 2"', '600 20px Montserrat', '400 20px Michroma'].map(f => document.fonts.load(f))),
      new Promise(r => setTimeout(r, 4000)),
    ]);
  } catch { /* kör vidare */ }
  $('menulogo').replaceChildren(logoCanvas(900, 264, 1.7));   // ×1,7: skarp på Retina/iPhone
  loadTxt('Startar fysiken…');
  const RAPIER = (await import('@dimforge/rapier3d-compat')).default;
  await RAPIER.init();
  loadTxt('Bygger banan…');
  await new Promise(r => setTimeout(r, 30));

  const hud = new HUD();
  const audio = new GameAudio();
  const music = audio.music = new Music(audio);
  const input = new Input();
  input.bindTouch(document);
  // vald bana (minns mellan besök)
  let trackChoice = 'hoppbacken';
  try { trackChoice = localStorage.getItem('knuff_bana') || trackChoice; } catch { /* ok */ }
  if (!TRACKS.some(t => t.id === trackChoice)) trackChoice = TRACKS[0].id;
  hud.tracks = TRACKS.map(t => ({ id: t.id, namn: t.namn, besk: t.besk, laps: t.laps, ny: t.ny }));
  const game = new Game(RAPIER, $('game'), { hud, audio, input, track: trackChoice });
  window.__game = game;
  // s1: Snabblopp (1 varv) är standard på telefonen; det allra första loppet är alltid ett varv
  game.snabbVal = () => { if (game.spoke || (prog().stat.race || 0) === 0) return true; let v = null; try { v = localStorage.getItem('knuff_snabb'); } catch { /* ok */ } return v == null ? TOUCH : v === '1'; };
  game.snabb = game.snabbVal();
  game.setupBots(CONF.BOTS);
  if (params.has('nogear')) for (const c of game.cars) game.setSpec(c, { ...c.spec, gear: [] });   // test: bottar utan tillbehör
  game.race.toGrid(99999);

  let spec = loadSpec();
  spec.kind = agdKind(spec.kind);   // ett fordon man inte äger (t.ex. från webben före köpen) → stockcar
  let name = '';
  try { name = localStorage.getItem('knuff_namn') || ''; } catch { /* ok */ }
  $('namein').value = name;

  game.onLocalResult = (me) => {
    try {
      const st = JSON.parse(localStorage.getItem('knuff_stats') || '{"races":0,"wins":0,"podiums":0,"kos":0}');
      st.races++; if (me.place === 1) st.wins++; if (me.place <= 3) st.podiums++; st.kos += me.kos || 0;
      localStorage.setItem('knuff_stats', JSON.stringify(st));
    } catch { /* ok */ }
    try { efterRace(me); } catch (e) { console.warn('efterRace', e); }   // KR, streak, vänstreak (js/appui.js)
    // s3: dagens utmaning (poäng, topplista) och dagens uppdrag (räknas för alla lopp)
    let dg = null;
    if (game.dagens && !game.net) { try { dg = utmaningResultat(me.place, me.kos || 0); hud.setKarriar(utmaningRad(dg)); } catch (e) { console.warn('dagens', e); } }
    try {
      const u = dagensEfterRace({ plats: me.place, vrak: me.kos || 0, online: !!game.net, karriar: !!game.karriar, utmaning: !!dg });
      u.klara.forEach((x, i) => setTimeout(() => hud.toast(`📋 ${x.text} ✓ +${x.kr} KR`, 'good'), 2600 + i * 1800));
      if (u.alla) setTimeout(() => hud.toast(t('📋 Alla dagens uppdrag klara! +1 000 KR'), 'good'), 2600 + u.klara.length * 1800);
      // s7: klistermärken – efter loppet (vinst/pall alltid) och ett extra när alla dagens uppdrag är klara
      const dk = [dekalEfterLopp(me.place), u.alla ? geDekal() : null].filter(Boolean);
      dk.forEach((r, i) => setTimeout(() => dekalToast(r, (m, k) => hud.toast(m, k)), 3400 + (u.klara.length + (u.alla ? 1 : 0) + i * 1.5) * 1800));
      if (u.klara.length) uppdateraBadge();
      dagPrick();
    } catch (e) { console.warn('uppdrag', e); }
    // s8: spöklopp – ny bästa tid sparas och skickas; vänner jag slog får en notis
    const sp = game.spoke;
    if (sp && !game.net && game.me?.finished) {
      const tid = Math.round(game.me.finishT * 1000), tr = game.track.def;
      sparaTid({ bana: tr.id, banaSv: tr.namn, banaEn: EN_SPEL[tr.namn] || EN[tr.namn] || tr.namn, tid, data: sp.rec.koda(), spec })
        .then((r) => { if (game.spoke === sp) hud.setKarriar(spokeRad({ ...r, tid }, sp.mot)); })
        .catch((e) => console.warn('spöke', e));
    }
    // s2: karriären – stjärnor, KR och nästa lopp i cupen
    const k = game.karriar;
    // s5: veckoligan – onlinelopp med minst en annan människa ger poäng (svaret kommer efter en stund)
    if (ligaRaknas(game)) {
      ligaEfterLopp(me.place, me.kos || 0).then((r) => { if (r && game.net) hud.setKarriar(ligaRad(r)); }).catch((e) => console.warn('liga', e));
    }
    if (k && !game.net) {
      try { const r = karriarResultat(k, me.place); if (r.cupKlar) try { window.stats8?.h('karriar_cup_klar', { plats: CUPER[k.cup].id }); } catch { /* ok */ } hud.igenTxt = r.sista ? t('TILL KARRIÄREN') : t('NÄSTA LOPP'); hud.setKarriar(karriarRad(k)); uppdateraBadge(); } catch (e) { console.warn('karriär', e); }
    }
  };

  let busy = false, inGame = false;
  const enterGame = () => {
    inGame = true;
    closeGarage();
    $('menu').classList.add('hidden');
    hud.show(true);
    if (TOUCH) $('touch').classList.remove('hidden');      // pekknapparna (js/touch.js)
    tractorTip();
    music.autoplay();
  };
  const tractorTip = () => {
    const T = VTYPES[spec.kind || 'stock'], tip = spec.kind === 'traktor' ? '🚜 Håll E (eller SKOPA) för att lyfta skopan — kör upp bakom någon och lyft!' : SPECIALS[T?.special]?.tips;
    if (tip) hud.toast(tip, 'good');   // (hud.toast översätter)
  };
  const readName = () => {
    name = ($('namein').value || '').trim().slice(0, 16) || t('Spelare');
    try { localStorage.setItem('knuff_namn', name); } catch { /* ok */ }
    spec.driver = name;
    spec.trim = minTrim(agdKind(spec.kind));   // s4: trimningen följer med bilen
    // titel efter hur många race man vunnit/kört
    let st = { races: 0, wins: 0 };
    try { st = JSON.parse(localStorage.getItem('knuff_stats') || '{}'); } catch { /* ok */ }
    const lvl = (st.wins || 0) >= 10 ? 4 : (st.wins || 0) >= 4 ? 3 : (st.races || 0) >= 10 ? 2 : (st.races || 0) >= 3 ? 1 : 0;
    spec.title = TITLES[lvl];
  };
  // Ensam (eller som värd): egen bil + bottar på griden
  const startLocal = () => {
    if (!game.me) game.addCar({ name, isPlayer: true, spec });
    if (params.has('bot')) game.me.brain = new BotBrain(Math.random); // testläge: AI kör spelarens bil
    // online: samlas i lobbyn först; ensam: racet börjar direkt
    if (game.net) game.race.toLobby();
    else game.race.toGrid(params.has('auto') ? 2 : CONF.GRID_WAIT);
    enterGame();
  };
  const startSolo = () => { if (busy) return; slutaKarriar(); readName(); audio.start(); game.setTrack(trackChoice); startLocal(); };
  // s3: dagens utmaning – ett lopp mot bottarna på dagens bana med dagens regel (js/dagens.js)
  const dagPrick = () => $('dagbtn')?.classList.toggle('prick', dagensPrick());
  // s8: spöklopp – ett varv ensam mot en väns (eller ditt eget) bästa varv (js/spoke.js); bottarna kommer tillbaka efteråt
  const slutaSpoke = () => {
    if (!game.spoke) return;
    game.spoke.spoke?.dispose(); game.spoke = null; hud.setKarriar('');
    const n = CONF.BOTS + 1 - game.cars.length;
    if (n > 0 && !game.net) game.setupBots(n);
  };
  const startaSpoke = (mot) => {
    if (busy) return; slutaKarriar(); readName(); audio.start();
    game.setTrack(trackChoice);
    for (const c of game.cars.filter((c) => !c.isPlayer && !c.remote)) game.removeCar(c);
    game.spoke = { mot, rec: new Inspelning(), spoke: mot ? new Spoke(game.scene, mot.data, mot.spec) : null };
    startLocal();
    try { window.stats8?.h('spoke_start', { plats: mot ? (mot.kod ? 'van' : 'egen') : 'ny' }); } catch { /* ok */ }
  };
  const oppnaSpoke = () => {
    const tr = TRACKS.find((x) => x.id === trackChoice) || TRACKS[0];
    visaSpoke({ bana: tr.id, banaNamn: tr.namn, starta: startaSpoke, byt: () => { $('mtrack')?.scrollIntoView({ block: 'center', behavior: 'smooth' }); hud.toast(t('👻 Välj bana i listan och tryck på SPÖKLOPP igen'), 'good'); } });
  };
  game.onFrame = () => {
    const s = game.spoke; if (!s || !game.me) return;
    const r = game.race, tt = r.phase === 'race' ? r.raceT : 0;
    s.spoke?.frame(tt);
    if (r.phase === 'race' && !game.me.finished) s.rec.frame(r.raceT, game.me.view.group);
  };
  const slutaDagens = () => { slutaSpoke(); if (!game.dagens) return; game.dagens = null; game.dagSkada = 1; hud.setKarriar(''); };
  const startaDagens = ({ regel, bana }) => {
    if (busy) return; slutaKarriar(); readName(); audio.start();
    game.dagens = { regel }; game.dagSkada = regel.id === 'skada' ? 2 : 1;
    game.setTrack(bana); startLocal();
    try { window.stats8?.h('dagens_start', { plats: regel.id }); } catch { /* ok */ }
  };
  // s2: karriären – en cup = fyra lopp i rad mot bottarna (js/karriar.js)
  const slutaKarriar = () => { slutaDagens(); if (!game.karriar) return; game.karriar = null; hud.igenTxt = null; hud.setKarriar(''); aterstallBottar(game); };
  const startaKarriar = (cup) => {
    if (busy) return; slutaDagens(); readName(); audio.start();
    game.karriar = { cup, idx: 0 }; hud.igenTxt = null; hud.setKarriar('');
    game.setTrack(CUPER[cup].banor[0]); startLocal(); stallBottar(game, cup);
    try { window.stats8?.h('karriar_start', { plats: CUPER[cup].id }); } catch { /* ok */ }
  };
  window.__karriar = startaKarriar;   // testverktygen
  // när resultatet är slut: nästa lopp i cupen, eller tillbaka till karriären efter det sista
  game.foreNastaLopp = () => {
    if (game.spoke) { game.spoke.rec = new Inspelning(); hud.setKarriar(''); return false; }   // s8: KÖR IGEN mot samma spöke
    const k = game.karriar; if (!k || game.net) return false;
    if (!k.res || k.res.sista) { slutaKarriar(); tillMenyn(); visaKarriar(startaKarriar); return true; }
    k.idx++; k.res = null; hud.igenTxt = null; hud.setKarriar('');
    game.setTrack(CUPER[k.cup].banor[k.idx]); stallBottar(game, k.cup);
    return false;
  };
  // Online: gå med i rummet, finns ingen värd blir man värd
  const startOnline = async (room, opts = {}) => {
    if (busy) return;
    slutaKarriar();   // (karriären, dagens och spökloppet gäller bara ensam)
    busy = true;
    readName(); audio.start();
    $('netstatus').textContent = t('Ansluter…');
    let res = null;
    try { res = await connectRoom(room, (s) => { $('netstatus').textContent = t(s); }); } catch (e) { console.warn(e); }
    busy = false;
    $('netstatus').textContent = res?.via === 'relay' ? t('Ansluten via relä') : '';
    game.via = res?.via || null;
    const viaTxt = res?.via === 'relay' ? t(' (via relä)') : '';
    if (!res?.role) {
      const why = t(res?.fail === 'blocked' ? 'Rummet finns, men nätverket här stoppar anslutningen till den andra spelaren (vanligt på skolans wifi) — prova en mobils surfzon. Du kör med bottar så länge.'
        : res?.fail === 'noserver' ? 'Kommer inte åt spelservern — nätverket blockerar den. Du kör med bottar så länge.'
        : 'Kunde inte ansluta — du kör med bottar.');
      hud.toast(why, 'bad'); $('netstatus').textContent = why;
      startLocal(); return;
    }
    if (res.role === 'host') {
      game.net = new NetHost(game, res.peer);
      game.room = room; game.isPublic = room === PUBLIC;
      if (opts.gp) game.gp = newGP();
      // en gäst med nyare version: uppdatera (inte mitt i ett race) — gästen går med igen efteråt
      game.onNewerGuest = () => {
        if (game.race.phase === 'race') { const b = $('updbtn'); if (b) { b.textContent = t('🔄 EN KOMPIS HAR EN NYARE VERSION — TRYCK FÖR ATT UPPDATERA'); b.classList.remove('hidden'); } return; }
        hud.toast('En kompis har en nyare version — uppdaterar…', 'bad');
        try { sessionStorage.setItem('knuff_auto', room); if (opts.gp) sessionStorage.setItem('knuff_autogp', '1'); } catch { /* ok */ }
        setTimeout(() => { if (!reloadFresh()) hud.toast('Kunde inte uppdatera — ladda om sidan om en minut', 'bad'); }, 900);
      };
      game.setTrack(trackChoice);
      startLocal();
      hud.toast((room === PUBLIC ? t('Du är först här — andra kan gå med i lobbyn') : t('Rum {rum} är skapat — kompisarna trycker GÅ MED I RUM och skriver {rum}', { rum: room })) + viaTxt, 'good');
    } else {
      game.becomeClient();
      game.room = room; game.isPublic = room === PUBLIC;
      // värden har en annan version: är den nyare uppdaterar vi oss och går med igen; är den äldre uppdaterar den sig
      game.onVersionMismatch = (hostProto) => {
        if (hostProto > PROTO) {
          hud.toast('Värden har en nyare version — uppdaterar och går med igen…', 'bad');
          try { sessionStorage.setItem('knuff_auto', room); } catch { /* ok */ }
          setTimeout(() => { if (!reloadFresh()) hud.toast('Kunde inte uppdatera — ladda om sidan om en minut', 'bad'); }, 900);
        } else hud.toast('Värden har en äldre version — den uppdaterar sig, vänta lite…', 'bad');
      };
      game.net = new NetClient(game, res.peer, res.conn, { name, spec });
      game.onHostLost = () => {
        hud.toast('Värden lämnade — letar nytt race…', 'bad');
        try { sessionStorage.setItem('knuff_auto', room); } catch { /* ok */ }
        setTimeout(() => location.reload(), 1500);
      };
      enterGame();
      hud.toast((room === PUBLIC ? t('Du gick med i ett öppet race!') : t('Du är med i rum {rum}!', { rum: room })) + viaTxt, 'good');
    }
  };
  bind('play', 'onclick', () => { slutaKarriar(); startOnline(PUBLIC); });
  bind('karrbtn', 'onclick', () => visaKarriar(startaKarriar));
  bind('dagbtn', 'onclick', () => visaDagens({ starta: startaDagens, topplista: gcState().available ? () => gcShow('dagens') : null, liga: visaLiga }));
  dagPrick();
  window.__solo = startSolo;                                     // testverktygen (ingen knapp längre)
  // GÅ MED I RUM: en skylt med koden. Finns rummet går man med, annars skapas det (Grand Prix väljs i lobbyn).
  // Bara A–Z och 0–9 går att skriva (åäö och tecken försvinner direkt) — då kan det inte bli olika rum.
  const cleanCode = (v) => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  const openRoom = () => {
    $('roompop').classList.remove('hidden'); $('menu').classList.add('dim');
    $('roomhint').textContent = t('3–6 tecken · bara A–Z och 0–9'); $('roomhint').classList.remove('bad');
    $('roomin').focus(); setTimeout(() => $('roomin').focus(), 50);   // direkt — annars försvann första bokstaven
  };
  const closeRoom = () => { $('roompop').classList.add('hidden'); $('menu').classList.remove('dim'); };
  const goRoom = () => {
    const code = cleanCode($('roomin').value);
    if (code.length < 3) { $('roomhint').textContent = t('Koden behöver minst 3 tecken (A–Z, 0–9)'); $('roomhint').classList.add('bad'); $('roomin').focus(); return; }
    try { localStorage.setItem('knuff_rum', code); } catch { /* ok */ }
    closeRoom();
    startOnline(code);
  };
  $('roomin').addEventListener('input', () => {
    const el = $('roomin'), v = cleanCode(el.value);
    if (el.value !== v) { el.value = v; $('roomhint').textContent = t('Bara A–Z och 0–9 går att använda'); $('roomhint').classList.add('bad'); }
    else { $('roomhint').textContent = t('3–6 tecken · bara A–Z och 0–9'); $('roomhint').classList.remove('bad'); }
  });
  $('roomin').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); goRoom(); } if (e.key === 'Escape') closeRoom(); e.stopPropagation(); });
  try { $('roomin').value = cleanCode(localStorage.getItem('knuff_rum') || ''); } catch { /* ok */ }
  bind('roomopen', 'onclick', openRoom);
  bind('roomgo', 'onclick', goRoom);
  bind('roomcancel', 'onclick', closeRoom);
  const start = () => startOnline(PUBLIC);

  // ---------- Garage ----------
  let showcase = null;
  const renderShowcase = () => {
    if (showcase) { game.scene.remove(showcase.group); showcase.dispose(); }
    showcase = makeCarView({ ...spec, driver: name || ($('namein').value || '') });
    const f = game.track.sampleAt(30);
    showcase.group.position.set(f.x, f.y - showcase.T.modelY, f.z);
    showcase.group.quaternion.copy(game.track.quatAt(30));
    showcase.rest();
    showcase.orbitR = 7.2 * Math.max(1, showcase.T.half.z / 2.42) * ({ bigfoot: 1.3, traktor: 1.25, glass: 1.1, rullstol: 0.55, elrullstol: 0.6, plan: 1.35, gokart: 0.6, brandbil: 1.05, stridsvagn: 1.15, ufo: 1.1, v2: 1.1, ambulans: 1.1, valt: 1.25, spokbil: 1.05, heli: 1.3 }[showcase.T.id] || 1);
    game.scene.add(showcase.group);
    game.showcase = showcase;
  };
  // a5: ett nytt fordon firas i garaget (köpt för KR eller upplåst med ett köp), bara när garaget är öppet
  addEventListener('nyttfordon', () => { if (!$('garage')?.classList.contains('hidden') && game.showcase) game.firaFordon = { t: 0, tutat: false }; });
  // tillbehör: en sak per plats inom budgeten
  let gtab = 'look';
  const setTab = (tab) => {
    gtab = tab;
    $('glook').classList.toggle('hidden', tab !== 'look');
    $('ggear').classList.toggle('hidden', tab !== 'gear');
    $('gtrim').classList.toggle('hidden', tab !== 'trim');
    $('grand').classList.toggle('hidden', tab === 'trim');
    for (const b of document.querySelectorAll('.gtabs button')) b.classList.toggle('on', b.dataset.tab === tab);
    $('grand').textContent = t(tab === 'gear' ? '🎲 Slumpa grejer' : '🎲 Slumpa');
    if (tab === 'gear') renderGear();
    if (tab === 'trim') renderTrim();
  };
  // s4: trimningen av det valda fordonet (js/trim.js); köps för KR, gäller bara det fordonet
  const renderTrim = () => {
    const el = $('gtrim'), kind = spec.kind, ar = agdKind(kind) === kind, tr = minTrim(kind), kr = prog().kr;
    const fnamn = t(VTYPES[kind].namn);
    el.innerHTML = `<p class="lsub">${t('Trimningen gäller {f}. Varje fordon trimmas för sig.', { f: `<b>${fnamn.replace(/[&<>"]/g, '')}</b>` })}</p>` + (ar ? TRIM.map((x) => {
      const lv = tr[x.id], max = lv >= TRIM_MAX, pris = TRIM_PRIS[lv];
      return `<div class="trad"><span class="tik">${x.ikon}</span><div class="tmid"><b>${t(x.namn)}</b><small>${t(x.text)}</small>
        <span class="tniv">${Array.from({ length: TRIM_MAX }, (_, i) => `<i class="${i < lv ? 'pa' : ''}"></i>`).join('')}</span></div>
        ${max ? `<span class="tmax">${t('MAX')}</span>` : `<button class="big kr${kr < pris ? ' fattig' : ''}" data-trim="${x.id}"><i class="mynt"></i>${fmtKr(pris)}</button>`}</div>`;
    }).join('') : `<div class="gfull">🔒 ${t('Köp fordonet först, sedan kan du trimma det.')}</div>`) + '<p class="lsub" id="gtrimmsg"></p>';
    el.onclick = (e) => {
      const b = e.target.closest('[data-trim]'); if (!b) return;
      const r = kopTrim(kind, b.dataset.trim);
      if (r === 'kr') { $('gtrimmsg').textContent = t('Du har inte tillräckligt med KR. Kör lopp eller hämta dagens bonus.'); return; }
      if (r === 'ok') { spec.trim = minTrim(kind); audio.beep?.(true); uppdateraBadge(); hud.toast(t('⚙️ {s} nivå {n}!', { s: t(TRIM.find((x) => x.id === b.dataset.trim).namn), n: minTrim(kind)[b.dataset.trim] }), 'good'); }
      renderTrim();
    };
  };
  const renderGear = () => {
    const mine = cleanGear(spec.gear, spec.kind), used = gearCost(mine, spec.kind);
    $('gbudbar').style.width = (used / BUDGET * 100).toFixed(0) + '%';
    $('gbudtxt').textContent = t('{n} kr kvar', { n: BUDGET - used });
    $('gslots').innerHTML = SLOTS.map(sl => {
      const cur = mine.find(x => GEAR[x].slot === sl.id);
      if (blockedSlot(spec.kind, sl.id)) return `<div class="gslot"><label>${t(sl.namn)}</label><div class="gfull">${t(spec.kind === 'plan' ? '🌀 Propellern sitter redan här — den skär i allt framför planet' : '🚜 Frontlastaren sitter redan här — den knuffar undan allt framför traktorn')}</div></div>`;
      const btns = GEAR_IDS.filter(id => GEAR[id].slot === sl.id).map(id => {
        const it = GEAR[id], on = mine.includes(id), afford = on || used - (cur ? GEAR[cur].pris : 0) + it.pris <= BUDGET;
        return `<button data-gear="${id}" class="${on ? 'on' : ''}${afford ? '' : ' poor'}"><span class="gi">${it.ikon}</span>${t(it.namn)}<em>${t('{n} kr', { n: it.pris })}</em></button>`;
      }).join('');
      return `<div class="gslot"><label>${t(sl.namn)}</label><div class="opts">${btns}</div></div>`;
    }).join('');
  };
  // s7: klistermärket på bilen (de man har, och «inget»)
  const ritaDekaler = () => {
    const el = $('gdek'); if (!el) return;
    if (spec.dekal && !DEKAL[spec.dekal]) spec.dekal = undefined;
    const mina = agdaDekaler();
    el.innerHTML = mina.length ? `<button data-dek="" class="${spec.dekal ? '' : 'on'}">${t('Inget')}</button>` + mina.map((id) => `<button data-dek="${id}" class="dekb${spec.dekal === id ? ' on' : ''}">${DEKAL[id].e}</button>`).join('')
      : `<span class="gtom">${t('Vinn eller ta en pallplats så får du ditt första klistermärke.')}</span>`;
  };
  let ritaLacker = () => {};   // lackerna och sponsorerna (nya efter köp och Cuppasset) – ritas om när garaget öppnas
  const buildGarage = () => {
    const g = $('garage');
    // lackerna från köp och Cuppasset (js/prog.js LACKER) sist, med en glans så att de syns som något särskilt
    ritaLacker = () => { g.querySelector('#gpal').innerHTML = PALETTES.map((p, i) => `<button class="sw" data-p="${i}" style="background:linear-gradient(135deg,${p[0]} 50%,${p[1]} 50%)"></button>`).join('')
      + agdaLacker().map((k) => { const p = LACKER[k].farger; return `<button class="sw lack" data-l="${k}" title="${t(LACKER[k].namn)}" style="background:linear-gradient(135deg,${p[0]} 50%,${p[1]} 50%)"></button>`; }).join('');
      g.querySelector('#gspon').innerHTML = [...SPONSORS, ...extraSponsorer()].map(s => `<option>${s}</option>`).join(''); };
    ritaLacker();
    g.querySelector('#gpat').innerHTML = PATTERNS.map(p => `<button data-pat="${p}">${t(({ split: 'Delad', swoosh: 'Svep', stripes: 'Ränder', fade: 'Tona', flames: 'Flammor', shards: 'Skärvor', tech: 'Linjer', halves: 'Halvor' })[p])}</button>`).join('');
    const ritaKinds = () => { g.querySelector('#gkind').innerHTML = KINDS.map(kindKnapp).join(''); };
    ritaKinds();
    g.querySelector('#gshape').innerHTML = SHAPES.map((s, i) => `<button data-sh="${i}">${s.namn}</button>`).join('');
    g.onclick = (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.p) { const p = PALETTES[+b.dataset.p]; spec.colors = spec.colors[0] === p[0] && spec.colors[1] === p[1] ? [p[0], p[2], p[1]] : p.slice(); }
      if (b.dataset.l && LACKER[b.dataset.l]) { const p = LACKER[b.dataset.l].farger; spec.colors = spec.colors[0] === p[0] && spec.colors[1] === p[1] ? [p[0], p[2], p[1]] : p.slice(); }
      if (b.dataset.pat) spec.pattern = b.dataset.pat;
      if (b.dataset.sh) spec.shape = +b.dataset.sh;
      if (b.dataset.kind) {
        spec.kind = b.dataset.kind;
        // skolbussen är gul från början (färgen går att byta)
        if (spec.kind === 'bus' && !spec.busColored) { spec.colors = ['#ffc21a', '#16161a', '#ffffff']; }
        if (spec.kind === 'brandbil' && !spec.fireColored) { spec.colors = ['#d8141c', '#ffd21f', '#ffffff']; }   // brandbilen är röd från början
        if (VTYPES[spec.kind]?.besk) $('gdesc').textContent = `${t(VTYPES[spec.kind].namn)}: ${t(VTYPES[spec.kind].besk)}`;
        if (agdKind(spec.kind) === spec.kind) garageKind = spec.kind;
        kindValt(spec.kind, () => { garageKind = spec.kind; ritaKinds(); saveSpec(spec); });   // låst: köpraden (förhandsvisningen går alltid)
      }
      if (b.dataset.p && spec.kind === 'bus') spec.busColored = true;
      if (b.dataset.p && spec.kind === 'brandbil') spec.fireColored = true;
      if (b.id === 'gswap') spec.colors = [spec.colors[1], spec.colors[0], spec.colors[2]];
      if (b.dataset.tab) { setTab(b.dataset.tab); return; }
      if (b.id === 'gdekbtn') { visaSamlingar({ vald: () => spec.dekal || null, valj: (id) => { spec.dekal = id || undefined; saveSpec(spec); renderShowcase(); ritaDekaler(); } }); return; }
      if (b.dataset.dek != null) { spec.dekal = b.dataset.dek || undefined; ritaDekaler(); }
      if (b.dataset.gear) {
        const id = b.dataset.gear, it = GEAR[id], before = cleanGear(spec.gear, spec.kind), next = toggleGear(before, id, spec.kind);
        if (next.join() === before.join() && !before.includes(id)) { $('gdesc').textContent = t('💸 {namn} kostar {pris} kr — du har inte råd. Ta bort något först!', { namn: t(it.namn), pris: it.pris }); return; }
        spec.gear = next;
        $('gdesc').textContent = next.includes(id) ? `${it.ikon} ${t(it.namn)}: ${t(it.besk)}` : t('{namn} borttagen.', { namn: t(it.namn) });
        renderGear();
      }
      if (b.id === 'grand' && gtab === 'gear') { let r = []; while (!r.length) r = randomGear(Math.random, spec.kind); spec.gear = r; $('gdesc').textContent = r.map(id => GEAR[id].ikon + ' ' + t(GEAR[id].namn)).join(' · '); renderGear(); }
      else if (b.id === 'grand') { const r = randomSpec(Math.floor(Math.random() * 1e6), ''); Object.assign(spec, { colors: r.colors, pattern: r.pattern, sponsor: r.sponsor, shape: r.shape }); syncInputs(); }
      if (b.id === 'gdone') { closeGarage(); return; }
      saveSpec(spec); renderShowcase(); markGarage();
    };
    bind('gnum', 'oninput', () => { const n = Math.max(0, Math.min(99, parseInt($('gnum').value, 10) || 0)); spec.number = n; saveSpec(spec); renderShowcase(); });
    bind('gspon', 'onchange', () => { spec.sponsor = $('gspon').value; saveSpec(spec); renderShowcase(); });
  };
  const syncInputs = () => { $('gnum').value = spec.number; $('gspon').value = spec.sponsor; };
  // garaget: det valda fordonet, färgen, mönstret och karossen lyser (lime ram)
  function markGarage() {
    const g = $('garage');
    for (const b of g.querySelectorAll('[data-kind]')) b.classList.toggle('on', b.dataset.kind === spec.kind);
    for (const b of g.querySelectorAll('[data-pat]')) b.classList.toggle('on', b.dataset.pat === spec.pattern);
    for (const b of g.querySelectorAll('[data-sh]')) b.classList.toggle('on', +b.dataset.sh === +spec.shape);
    for (const b of g.querySelectorAll('[data-l]')) { const p = LACKER[b.dataset.l]?.farger; b.classList.toggle('on', !!p && spec.colors?.[0] === p[0] && (spec.colors[1] === p[1] || spec.colors[1] === p[2])); }
    for (const b of g.querySelectorAll('[data-p]')) { const p = PALETTES[+b.dataset.p]; b.classList.toggle('on', !!p && spec.colors?.[0] === p[0] && (spec.colors[1] === p[1] || spec.colors[1] === p[2])); }
  }
  let garageKind = 'stock';
  const openGarage = (tab = 'look') => {
    garageKind = agdKind(spec.kind);
    $('gkind').innerHTML = KINDS.map(kindKnapp).join('');   // köp sedan förra gången
    ritaLacker(); ritaDekaler();
    kindValt(spec.kind);
    $('garage').classList.remove('hidden');
    $('menu').classList.add('dim');
    setTab(typeof tab === 'string' ? tab : 'look');
    syncInputs();
    renderShowcase(); markGarage();
  };
  function closeGarage() {
    spec.trim = minTrim(agdKind(spec.kind));   // s4: trimningen följer med bilen (värden räknar den online)
    if (agdKind(spec.kind) !== spec.kind) { hud.toast(t('🔒 {a} är inte köpt än — du kör {b}', { a: t(VTYPES[spec.kind].namn), b: t(VTYPES[garageKind].namn) }), 'bad'); spec.kind = garageKind; saveSpec(spec); }
    $('garage').classList.add('hidden');
    $('menu').classList.remove('dim');
    if (inGame) $('menu').classList.add('hidden'); // tillbaka till spelet, inte startmenyn
    if (showcase) { game.scene.remove(showcase.group); showcase.dispose(); showcase = null; game.showcase = null; }
    // uppdatera spelarens bil om den finns
    if (game.me) {
      if (spec.kind === 'traktor' && game.me.spec?.kind !== 'traktor') tractorTip();
      game.setSpec(game.me, { ...spec });
      if (game.mode === 'client') game.net?.send({ t: 'spec', spec });
      else game.emit({ t: 'spec', id: game.me.id, spec });
    }
  }
  buildGarage();
  bind('garagebtn', 'onclick', () => openGarage('look'));
  bind('gearbtn', 'onclick', () => openGarage('gear'));
  const garageInGame = (tab) => {
    const ph = game.race.phase;
    if (ph === 'lobby' || ph === 'results' || ph === 'idle' || (ph === 'grid' && !game.net)) { $('menu').classList.remove('hidden'); openGarage(tab); }
    else hud.toast(game.net ? 'Garaget öppnar i lobbyn' : 'Garaget öppnar efter racet');
  };
  bind('sb-garage', 'onclick', () => garageInGame('look'));

  // ---------- Vägen ut ur loppet (rapporten 19 dec, u1 + u2) ----------
  // Tillbaka till startmenyn. Mot bottar (ingen anslutning): direkt, utan omladdning. Online: rummet lämnas genom att
  // sidan laddas om (anslutningen, gästernas bilar och värdskapet nollas då säkert); menyn visas direkt efteråt.
  const tillMenyn = () => {
    stangLoppmeny(false);
    slutaKarriar();
    if (game.net) { try { sessionStorage.removeItem('knuff_auto'); } catch { /* ok */ } location.reload(); return; }
    game.paused = false;
    if (game.me) game.removeCar(game.me);
    game.race.toGrid(99999);
    hud.hideResults(); hud.show(false);
    $('touch').classList.add('hidden');
    inGame = false;
    $('menu').classList.remove('hidden', 'dim');
    uppdateraBadge();
  };
  // snällare första lopp (rapporten 19 dec, m6): 5 sekunders sköld från start, och bottarnas vapen siktar inte på dig
  game.onRaceStart = () => {
    const me = game.me; if (!me) return;
    me.fredad = (prog().stat.race || 0) === 0;
    if (me.fredad && game.mode === 'host') { me.shieldT = 5; hud.toast('🛡️ Fredad start: 5 sekunder utan skador – kör!', 'good'); }
  };
  // resultatets knappar (js/hud.js showResults)
  hud.onResKnapp = (k) => {
    if (k === 'meny') tillMenyn();
    else if (k === 'garage') garageInGame('look');
    else if (k.startsWith('butik:')) {
      // butiken från resultatet: mot bottar står loppet (och resultatets nedräkning) still tills butiken stängs
      visaButik(k.slice(6));
      if (!game.net) { game.paused = true; const b = $('butik'); const mo = new MutationObserver(() => { if (b.classList.contains('hidden')) { game.paused = false; mo.disconnect(); } }); mo.observe(b, { attributes: true, attributeFilter: ['class'] }); }
    }
    else if (k === 'igen' && game.mode === 'host' && game.race.phase === 'results') game.race.t = Math.min(game.race.t, 0.05);
  };
  // ☰ under loppet: Fortsätt, Lämna loppet och de fem ikonknapparna (som på pekskärmen bara finns här).
  // Mot bottar står loppet still medan rutan är öppen. Online går det inte: då kör en bot bilen så länge.
  let lmBot = false;
  const loppmeny = () => {
    const el = panel('loppmeny', 'LOPPET');
    const k = (id, ikon, txt) => `<button class="small" data-lm="${id}"><b>${ikon}</b>${t(txt)}</button>`;
    el.querySelector('.abody').innerHTML = `<div class="lmgrid">
      <button class="big lmfort" data-lm="fort">▶ ${t('FORTSÄTT')}</button>
      <button class="small" data-lm="meny">${t('LÄMNA LOPPET → MENYN')}</button>
      <div class="lmrad">${k('garage', '🔧', 'GARAGE')}${k('mute', $('sb-mute')?.dataset.off === '1' ? '🔇' : '🔊', 'LJUD')}${k('mus', '🎵', 'MUSIK')}${k('cam', '🎥', 'KAMERA')}${k('touch', '🎮', 'STYRNING')}</div>
      <p class="lmnot">${t(game.net ? 'Online fortsätter loppet. En bot kör din bil medan rutan är öppen.' : 'Loppet står still medan rutan är öppen.')}</p></div>`;
    el.querySelector('.aclose').onclick = () => stangLoppmeny(true);
    el.querySelector('.abody').onclick = (e) => {
      const b = e.target.closest('[data-lm]'); if (!b) return;
      const v = b.dataset.lm;
      if (v === 'fort') stangLoppmeny(true);
      else if (v === 'meny') tillMenyn();
      else { stangLoppmeny(true); $('sb-' + v)?.click(); }
    };
    return el;
  };
  const oppnaLoppmeny = () => {
    if (!inGame) return;
    loppmeny(); oppna('loppmeny'); $('menu').classList.remove('dim');
    if (!game.net) game.paused = true;
    else if (game.me && game.mode === 'host' && !game.me.brain) { game.me.brain = new BotBrain(Math.random); lmBot = true; }
  };
  function stangLoppmeny(fortsatt) {
    if (!$('loppmeny')) return;
    stang('loppmeny');
    if (inGame) $('menu').classList.add('hidden');
    game.paused = false;
    if (lmBot && game.me) { game.me.brain = null; game.me.veh.assist = false; }
    lmBot = false;
    if (fortsatt) $('game')?.focus?.();
  }
  bind('sb-meny', 'onclick', oppnaLoppmeny);
  bind('hoppres', 'onclick', () => { if (game.mode === 'host' && !game.net && game.race.phase === 'race' && game.me?.finished) game.race.end(); });
  // Esc på datorn: öppnar och stänger ☰ under loppet
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !inGame || e.target?.tagName === 'INPUT') return;
    if ($('loppmeny') && !$('loppmeny').classList.contains('hidden')) stangLoppmeny(true);
    else if (!document.querySelector('.apop:not(.hidden), #garage:not(.hidden)')) oppnaLoppmeny();
  });
  bind('lgear', 'onclick', () => garageInGame('gear'));
  // Lobbyn: redo / starta
  const toggleReady = () => {
    if (!game.me || game.race.phase !== 'lobby') return;
    const on = !game.me.ready;
    game.me.ready = on;
    if (game.mode === 'client') game.net?.send({ t: 'ready', on });
    else game.setReady(game.me, on);
    hud.lobbyKey = '';
  };
  bind('lready', 'onclick', toggleReady);
  // banval i menyn och i lobbyn (bara värden kan byta)
  const renderMenuTracks = () => { const el = $('mtrack'); if (el) el.innerHTML = hud.trackButtons(trackChoice, true, 1); };
  renderMenuTracks();
  const pickTrack = (e) => {
    const gm = e.target.closest('[data-gpmode]');
    if (gm) { game.gpMode(gm.dataset.gpmode === '1'); hud.lobbyKey = ''; return; }
    const gl = e.target.closest('[data-gpl]');
    if (gl) { game.gpSetLaps(+gl.dataset.gpl); hud.lobbyKey = ''; return; }
    const n = e.target.closest('[data-gpn]');
    if (n) { game.gpSetCount(+n.dataset.gpn); hud.lobbyKey = ''; return; }
    const b = e.target.closest('[data-track]');
    if (!b) return;
    trackChoice = b.dataset.track;
    try { localStorage.setItem('knuff_bana', trackChoice); } catch { /* ok */ }
    renderMenuTracks();
    if (game.me && game.mode === 'host') { hud.toast('Bygger banan…'); setTimeout(() => { game.changeTrack(trackChoice); hud.lobbyKey = ''; }, 30); }
  };
  bind('mtrack', 'onclick', pickTrack);
  bind('ltrack', 'onclick', pickTrack);
  bind('lstart', 'onclick', () => { if (game.mode === 'host') game.race.startFromLobby(); });
  bind('sb-cam', 'onclick', () => game.cam.toggle());
  // ---------- Ljudlabbet ----------
  const lab = { open: false, kind: 'stock', on: false, gas: false, auto: false, v: 25, scrW: false, scrC: false };
  const KIND_NAMN = Object.fromEntries(KINDS.map(k => [k, k === 'stock' ? 'NASCAR' : t(VTYPES[k].namn)]));
  const optBtns = (cat, attr) => SOUND_OPTS[cat].map(o => `<button data-${attr}="${o.id}" class="${audio.choice[cat] === o.id ? 'on' : ''}">${t(o.namn)}</button>`).join('');
  const renderLab = () => {
    $('lkind').innerHTML = Object.keys(KIND_NAMN).map(k => `<button data-lk="${k}" class="${lab.kind === k ? 'on' : ''}">${KIND_NAMN[k]}</button>`).join('');
    $('lmotor').innerHTML = optBtns(lab.kind, 'lm');
    $('lscrape').innerHTML = optBtns('scrape', 'ls');
    $('lcrash').innerHTML = optBtns('crash', 'lc');
    $('lplay').textContent = t(lab.on ? '■ STÄNG AV' : '▶ STARTA MOTORN');
    $('lplay').classList.toggle('on', lab.on);
  };
  const openLab = async () => {
    await audio.start();
    lab.open = true;
    $('ljudlabb').classList.remove('hidden');
    $('menu').classList.add('dim');
    renderLab();
    for (const cat of Object.keys(SOUND_OPTS)) audio.preload(cat);
  };
  const closeLab = () => {
    lab.open = false; lab.on = false; lab.gas = false; lab.scrW = lab.scrC = false;
    audio.preview?.(lab.kind, 0, 0, false); audio.scrape?.(0, 0, 0);
    $('ljudlabb').classList.add('hidden');
    $('menu').classList.remove('dim');
    if (inGame) $('menu').classList.add('hidden');
  };
  bind('labbtn', 'onclick', () => visaInstallningar('ljud'));   // LJUD i menyn: inställningarna vid ljudet (Motorlabbet ligger sist där)
  bind('ldone', 'onclick', closeLab);
  $('ljudlabb').onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.lk) lab.kind = b.dataset.lk;
    if (b.dataset.lm) await audio.setChoice(lab.kind, b.dataset.lm);
    if (b.dataset.ls) await audio.setChoice('scrape', b.dataset.ls);
    if (b.dataset.lc) { await audio.setChoice('crash', b.dataset.lc); audio.crash(16, 1); }
    if (b.id === 'lplay') lab.on = !lab.on;
    if (b.id === 'lauto') { lab.on = true; lab.auto = true; lab.v = 0; }
    if (b.id === 'lc1') audio.crash(8, 1);
    if (b.id === 'lc2') audio.crash(20, 1);
    if (b.id === 'lc3') audio.boom(1);
    renderLab();
  };
  const hold = (id, key) => {
    const el = $(id); if (!el) return;
    const on = (e) => { e.preventDefault(); lab[key] = true; el.classList.add('on'); };
    const off = () => { lab[key] = false; el.classList.remove('on'); };
    el.addEventListener('pointerdown', on); el.addEventListener('pointerup', off); el.addEventListener('pointerleave', off); el.addEventListener('pointercancel', off);
  };
  hold('lgas', 'gas'); hold('lscrw', 'scrW'); hold('lscrc', 'scrC');
  bind('lfart', 'oninput', () => { lab.v = +$('lfart').value; lab.auto = false; });
  game.labTick = (dt) => {
    if (!lab.open) return;
    if (lab.auto) { lab.v = Math.min(110, lab.v + dt * ({ bus: 3.5, traktor: 3, bigfoot: 5, glass: 5.5, formel: 10, rullstol: 12, elrullstol: 10, plan: 7, gokart: 11, brandbil: 4, stridsvagn: 3, ufo: 8, v2: 6, polis: 9, ambulans: 5, valt: 2.5, spokbil: 8, heli: 7 }[lab.kind] || 8)); if (lab.v >= 110) lab.auto = false; $('lfart').value = Math.round(lab.v); }
    $('lfartv').textContent = Math.round(lab.v * 3.6) + ' km/h';
    audio.preview(lab.kind, lab.v, lab.gas || lab.auto ? 1 : 0.15, lab.on);
    audio.scrape(lab.scrW ? 1 : 0, lab.scrC ? 1 : 0, lab.scrW || lab.scrC ? Math.max(15, lab.v) : 0);
  };

  // ---------- Musik: Knuffrakan-låten eller en egen fil (MIDI/MP3) ----------
  const syncMusBtn = () => { $('sb-mus').textContent = t(music.choice === 'av' ? 'MUSIK AV' : 'MUSIK PÅ'); };
  const escH = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const renderMusic = async () => {
    for (const b of document.querySelectorAll('#mval button')) b.classList.toggle('on', b.dataset.mus === music.choice);
    const L = await music.getList();
    const spel = SPELETS.map((t, i) => `<div class="mrow${music.choice === 'spel' && i === music.sIdx % SPELETS.length ? ' on' : ''}"><button class="small" data-ms="${i}">▶</button><span>🎵 ${escH(t.name)}</span></div>`).join('');
    const egna = L.map((f, i) => `<div class="mrow${music.choice === 'egen' && i === music.idx % L.length ? ' on' : ''}"><button class="small" data-mi="${i}">▶</button><span>${f.midi ? '🎹' : '📁'} ${escH(f.name)}</span><button class="small" data-mx="${i}">✕</button></div>`).join('');
    $('mlist').innerHTML = `<div class="mhd">${t('Spelets låtar')}</div>${spel}${L.length ? `<div class="mhd">${t('Egna låtar (bara här)')}</div>` + egna : ''}`;
    $('mname').textContent = L.length ? (L.length === 1 ? t('1 egen låt') : t('{n} egna låtar', { n: L.length })) : t('egna låtar: MP3 eller MIDI');
    $('mvol').value = Math.round(music.vol * 100); $('mvolv').textContent = Math.round(music.vol * 100) + ' %';
    syncMusBtn();
  };
  // pekskärm: ingen webbläsare, inget fönster att dra filer till och ingen N-tangent
  if (TOUCH) $('mussub').textContent = t('Välj vad ni vill köra till. Egna låtar (MP3 eller MIDI) spelas bara hos dig och sparas på den här enheten — du kan välja flera på en gång.');
  const openMusic = async () => { await audio.start(); $('musik').classList.remove('hidden'); $('menu').classList.add('dim'); renderMusic(); };
  const closeMusic = () => { $('musik').classList.add('hidden'); $('menu').classList.remove('dim'); };
  const loadMusic = async (files) => {
    files = [...(files || [])];
    if (!files.length) return;
    await audio.start();
    const r = await music.addFiles(files);
    if (r.bad.length) hud.toast(t('Kunde inte spela {f} — prova en annan MP3- eller MIDI-fil', { f: r.bad.join(', ') }), 'bad');
    renderMusic();
  };
  music.onTrack = (name) => { if (inGame) hud.toast(`🎵 ${name}`); if (!$('musik').classList.contains('hidden')) renderMusic(); };
  $('mlist').onclick = async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    await audio.start();
    if (b.dataset.ms != null) await music.playSpel(+b.dataset.ms);
    if (b.dataset.mi != null) await music.playIndex(+b.dataset.mi);
    if (b.dataset.mx != null) await music.removeAt(+b.dataset.mx);
    renderMusic();
  };
  bind('musbtn', 'onclick', openMusic);
  bind('sb-mus', 'onclick', openMusic);
  bind('mdone', 'onclick', closeMusic);
  $('mval').onclick = async (e) => {
    const b = e.target.closest('button[data-mus]');
    if (!b) return;
    await audio.start();
    const ok = await music.set(b.dataset.mus);
    if (!ok && b.dataset.mus === 'egen') $('mfile').click();       // ingen fil än: välj en
    renderMusic();
  };
  $('mfile').onchange = (e) => { loadMusic(e.target.files); e.target.value = ''; };
  $('mvol').oninput = () => { music.setVol(+$('mvol').value / 100); $('mvolv').textContent = $('mvol').value + ' %'; };
  // dra in en fil i fönstret
  window.addEventListener('dragover', (e) => { if (e.dataTransfer?.types?.includes('Files')) e.preventDefault(); });
  window.addEventListener('drop', (e) => { const f = e.dataTransfer?.files; if (!f?.length) return; e.preventDefault(); loadMusic(f); });
  syncMusBtn();

  const muteBtn = $('sb-mute');
  syncMute = () => { muteBtn.textContent = t(audio.muted ? 'LJUD AV' : 'LJUD PÅ'); };
  muteBtn.onclick = () => { audio.setMuted(!audio.muted); syncMute(); };
  syncMute();

  input.onPress = (code) => {
    if (!game.me) { if (code === 'Enter' && !$('menu').classList.contains('hidden') && $('garage').classList.contains('hidden')) start(); return; }
    if (code === 'KeyC') game.cam.toggle();
    if (code === 'KeyM') { audio.setMuted(!audio.muted); syncMute(); }
    if (code === 'KeyN') music.toggle().then((ok) => { syncMusBtn(); hud.toast(music.choice === 'av' ? '🔇 Musiken av' : ok ? '🎵 Musiken på' : '📁 Välj en musikfil under MUSIK', ok ? 'good' : ''); });
    if (code === 'KeyR') { game.me.rTry = game.time; if (game.mode === 'client') game.net?.send({ t: 'reset' }); else game.requestReset(game.me); }
    if (code === 'Enter' && $('garage').classList.contains('hidden')) toggleReady();
  };

  $('loading').classList.add('hidden');
  $('menu').classList.remove('hidden');

  // ---------- Loop ----------
  let last = performance.now(), mapT = 0, frames = 0, fpsN = 0, fpsT = 0;
  // Ett fel i en bildruta får aldrig frysa spelet: nästa ruta beställs först, felet rapporteras
  // (högst var 5:e s, som ett vanligt sidfel så testerna ser det) och spelet rullar vidare.
  let errT = -1e9;
  const loop = (now) => {
    requestAnimationFrame(loop);
    try { frame(now); } catch (e) {
      if (now - errT > 5000) { errT = now; setTimeout(() => { throw e; }); }
    }
  };
  const frame = (now) => {
    const dt = (now - last) / 1000; last = now;
    input.update(Math.min(dt, 0.1));
    if (!$('garage').classList.contains('hidden')) { const st = input.state; st.throttle = 0; st.brake = 0; st.steer = 0; st.handbrake = 0; }
    game.tick(dt);
    hud.update(Math.min(dt, 0.1), game);
    mapT += dt;
    if (game.me && mapT > 0.1) { mapT = 0; hud.drawMap(game); }
    if (game.me) {
      const me = game.me, others = [];
      let pack = 0, glassNear = me.spec?.kind === 'glass' && !me.wrecked ? 0.3 : 0, siren = 0, spray = 0, beam = 0, rotor = 0;
      // brandbilens siren/vatten och UFO:ts stråle när de är igång — ju närmare, desto starkare
      const spk = (c, d) => {
        const k = c.veh.loader || 0, K = c.spec?.kind;
        if (c.wrecked || c.hidden) return;
        // brandbilen kör alltid med sirenen på (starkare när den sprutar)
        if (K === 'brandbil' || K === 'polis' || K === 'ambulans') siren = Math.max(siren, Math.max(0, 1 - d / 160) ** 1.3 * (0.6 + 0.4 * (K === 'brandbil' ? k : 0)));
        if (K === 'brandbil') spray = Math.max(spray, Math.max(0, 1 - d / 60) * k);
        if (K === 'heli') rotor = Math.max(rotor, Math.max(0, 1 - d / 90) ** 1.2 * (0.35 + 0.65 * k));
        else if (K === 'ufo' && k >= 0.05) beam = Math.max(beam, Math.max(0, 1 - d / 70) ** 1.3 * k);
      };
      spk(me, 0);
      for (const c of game.cars) {
        if (c === me || c.hidden) continue;
        const dx = me.veh.pos.x - c.veh.pos.x, dy = me.veh.pos.y - c.veh.pos.y, dz = me.veh.pos.z - c.veh.pos.z;
        const d = Math.hypot(dx, dy, dz) || 1;
        if (d < 45) pack++;
        // glassbilen spelar sin melodi — ju närmare, desto starkare
        if (c.spec?.kind === 'glass' && !c.wrecked && d < 110) glassNear = Math.max(glassNear, (1 - d / 110) ** 1.4);
        spk(c, d);
        if (d < 80) {
          // närmar sig bilen mig? (för dopplereffekten)
          const closing = ((c.veh.vel.x - me.veh.vel.x) * dx + (c.veh.vel.y - me.veh.vel.y) * dy + (c.veh.vel.z - me.veh.vel.z) * dz) / d;
          others.push({ kind: c.spec?.kind || 'stock', v: c.veh.speed, throttle: c.veh.input.throttle || 1, dist: d, pan: _pan(game.camera, c.veh.pos), closing });
        }
      }
      others.sort((a, b) => a.dist - b.dist);
      // skrap: mot vägg (kanten eller taket mot asfalten) eller mot en annan bil — med glidfarten
      const scrWall = (me.veh.up.y < 0.35 && me.veh.speed > 3) || me.scrapeT > 0;
      const scrCar = me.grindT > 0;
      let slide = me.veh.speed;
      if (scrCar && me.contactWith) { const o = me.contactWith.veh; slide = Math.hypot(me.veh.vel.x - o.vel.x, me.veh.vel.z - o.vel.z) + 4; }
      audio.update({ kind: me.spec?.kind || 'stock', v: me.veh.speed, throttle: me.veh.input.throttle, brake: me.veh.input.brake || 0, on: !me.wrecked,
        slip: me.veh.wheels[2].slip + me.veh.wheels[3].slip, drift: me.veh.drift || 0, scrWall, scrCar, slide, glassNear, siren, spray, beam, rotor },
        others, me.veh.speed, pack, Math.min(dt, 0.1));
    }
    game.labTick?.(Math.min(dt, 0.1));
    frames++;
    if (frames === 30) window.ready = true;
    fpsN++; fpsT += dt;
    if (fpsT > 1) { window.__fps = Math.round(fpsN / fpsT); fpsN = 0; fpsT = 0; }
  };
  requestAnimationFrame(loop);

  // Värden får inte stanna när fliken ligger i bakgrunden (rAF pausas) — en worker håller takten
  try {
    const wsrc = 'let id=null;onmessage=(e)=>{clearInterval(id);if(e.data)id=setInterval(()=>postMessage(0),33);}';
    const tw = new Worker(URL.createObjectURL(new Blob([wsrc], { type: 'text/javascript' })));
    let lastBg = performance.now();
    tw.onmessage = () => {
      const now = performance.now(), dt = (now - lastBg) / 1000; lastBg = now;
      if (document.hidden && game.net && game.mode === 'host') { game.noRender = true; game.tick(Math.min(dt, 0.1)); game.noRender = false; }
    };
    document.addEventListener('visibilitychange', () => { lastBg = performance.now(); tw.postMessage(document.hidden); });
  } catch { /* ingen worker */ }

  // Automatiskt lägre kvalitet om datorn inte hänger med
  let lowT = 0, lowered = false;
  // Mobilen: dynamisk upplösning (Carl 2026-12-10: «för dåligt upplöst»). Börjar skarpt (Q.pixelRatio, 2 på
  // iPhone), sänks 0,25 åt gången när det går under 48 fps i 3 s (aldrig under 1,25 – sedan kortare sikt i stället)
  // och höjs igen efter 6 s över 57 fps. En nivå som just var för tung prövas inte igen på en stund (30 s, 60 s …)
  // så att den inte gungar upp och ner.
  const PR_MAX = Q.pixelRatio, PR_MIN = Math.min(PR_MAX, 1.25);
  let prNu = PR_MAX, hiT = 0;
  const sparr = new Map();   // nivå → {till, paus}
  const satt = (v) => { prNu = v; game.renderer.setPixelRatio(v); };
  if (MOBILE) setInterval(() => {
    if (document.hidden || !game.me) return;
    const fps = window.__fps || 60, nu = performance.now();
    if (fps < 48) { lowT++; hiT = 0; } else if (fps >= 57) { hiT++; lowT = 0; } else { lowT = 0; hiT = 0; }
    if (lowT >= 3) {
      lowT = 0;
      if (prNu > PR_MIN + 0.01) {
        const s = sparr.get(prNu) || { paus: 15000 };
        s.paus = Math.min(s.paus * 2, 240000); s.till = nu + s.paus; sparr.set(prNu, s);
        satt(Math.max(PR_MIN, prNu - 0.25));
      } else game.treeRange = Math.min(game.treeRange || 900, 650);
    } else if (hiT >= 6 && prNu < PR_MAX - 0.01) {
      hiT = 0;
      const upp = Math.min(PR_MAX, prNu + 0.25);
      if ((sparr.get(upp)?.till || 0) < nu) satt(upp);
    }
  }, 1000);
  setInterval(() => {
    if (MOBILE || lowered || document.hidden || !game.me) return;
    if ((window.__fps || 60) < 38) lowT++; else lowT = 0;
    if (lowT >= 4 && game.renderer.getPixelRatio() > 1.5) {   // Retina: först bara lite lägre upplösning
      lowT = 0;
      game.renderer.setPixelRatio(1.5);
    } else if (lowT >= 4) {
      lowered = true;
      game.renderer.setPixelRatio(1);
      game.renderer.shadowMap.enabled = false;
      game.scene.traverse(o => { if (o.material) o.material.needsUpdate = true; });
      game.treeRange = 1500;
      hud.toast('Grafiken sänktes för att flyta bättre');
    }
  }, 1000);
  // ny version ute? i menyn: ladda om direkt; i spelet: visa en knapp
  const updBtn = $('updbtn');
  if (updBtn) updBtn.onclick = () => { try { sessionStorage.removeItem('knuff_upd'); } catch { /* ok */ } reloadFresh(); };
  const pollUpdate = async () => {
    const nv = await newerVersion();
    if (!nv) { try { sessionStorage.removeItem('knuff_upd'); } catch { /* ok */ } return; }
    if (!inGame && !busy) { loadTxt('Ny version — laddar om…'); reloadFresh(); return; }
    if (updBtn && updBtn.classList.contains('hidden')) {
      updBtn.textContent = t('🔄 NY VERSION v{v} — TRYCK FÖR ATT UPPDATERA', { v: nv.version });
      updBtn.classList.remove('hidden');
    }
  };
  if (!params.has('auto') && !IS_APP) { pollUpdate(); setInterval(pollUpdate, 60000); }   // (appen: js/appuppdatering.js)
  initAppUI({
    hud, game,
    namn: () => (name || $('namein').value || t('Spelare')).trim().slice(0, 16),
    rum: () => (game.room && game.room !== PUBLIC ? game.room : null),
    gaMed: (kod) => {
      if (!inGame) { readName(); startOnline(kod); return; }
      try { sessionStorage.setItem('knuff_auto', kod); } catch { /* ok */ }
      location.reload();
    },
    oppnaGarage: () => { if (!inGame) openGarage('look'); },
    spoke: () => { if (!inGame) oppnaSpoke(); },
    vanKod: (k) => { if (k && spec.vanKod !== k) { spec.vanKod = k; saveSpec(spec); } },
  });
  // djuplänken knuffrakan://cupen (App Store-händelsen) öppnar händelsens ruta i menyn
  try {
    const AppP = window.Capacitor?.Plugins?.App;
    const lank = (u) => { if (/cupen|handelse/i.test(String(u || '')) && !inGame) setTimeout(visaHandelse, 800); };
    AppP?.addListener?.('appUrlOpen', (d) => lank(d?.url));
    AppP?.getLaunchUrl?.().then((d) => lank(d?.url)).catch(() => {});
  } catch { /* webben */ }
  // automatisk start: tester (?auto), eller återanslutning efter att värden försvann
  let rejoin = null;
  try { rejoin = sessionStorage.getItem('knuff_auto'); sessionStorage.removeItem('knuff_auto'); } catch { /* ok */ }
  let rejoinGp = false;
  try { rejoinGp = sessionStorage.getItem('knuff_autogp') === '1'; sessionStorage.removeItem('knuff_autogp'); } catch { /* ok */ }
  // 📖 guiden för en ny spelare (inga lopp körda): startar i menyn, fortsätter ute på banan (js/guide.js)
  if (!rejoin) setTimeout(() => { if (!inGame) startaGuide({ pek: TOUCH, auto: true, ny: (prog().stat.race || 0) === 0 }); }, 1200);
  if (rejoin) setTimeout(() => startOnline(rejoin, rejoinGp ? { gp: true } : {}), 300);
  else if (params.has('auto')) setTimeout(() => (params.has('online') ? startOnline(params.get('room') || PUBLIC) : startSolo()), 300);
}

const _r = new THREE.Vector3(), _d = new THREE.Vector3();
function _pan(camera, p) {
  _r.setFromMatrixColumn(camera.matrixWorld, 0);
  _d.copy(p).sub(camera.position).normalize();
  return _r.dot(_d);
}

if (!staleHtml()) boot().catch((e) => {
  console.error(e);
  $('loadtxt').textContent = t('Något gick fel: {e} — ladda om sidan med Ctrl+Shift+R', { e: e.message });
});
