// Språk (15, Carl 2026-12-18 via tornet: «15 språk»): svenska är originalet i koden, engelska kom 2026-12-10, och
// de övriga 13 är samma uppsättning som Kurvkungen: de fr es it pt nl nb da fi pl tr id cs.
// Nyckeln är den svenska texten: t('Ansluter…') slår upp översättningen och ger svenskan oförändrad på svenska.
//   engelska:  js/lang_en.js + js/lang_en_spel.js (EN, EN_SPEL)
//   övriga:    js/lang/<id>.js  export const T = { 'svensk text': 'översättning', … }   (samma nycklar som engelskan)
// Saknas en text på språket visas engelskan, och saknas den också visas svenskan.
// Parametrar skrivs {namn}: t('Rum {rum} är skapat', { rum: 'ABC' }).
//
// Nätet: värden skickar aldrig färdig text till gästerna. L(nyckel, parametrar) ger ett litet objekt { k, p } som
// följer med meddelandet och översätts hos MOTTAGAREN (hud.toast/flash kör t() på det) – en svensk värd och en
// tysk gäst ser då var sin text. En parameter som själv är ett { k, p } (t.ex. ett bannamn) översätts också.
//
// Språket väljs en gång när sidan laddas: ?lang=<id> (test, sparas inte) → localStorage knuff_lang → telefonens/
// webbläsarens språk → engelska. Språkknappen i menyn öppnar listan; ett val sparas och sidan laddas om
// (då byggs bottarnas namn, skyltarna ute på banan och loggan om på rätt språk).
import { EN } from './lang_en.js?v=41';
import { EN_SPEL } from './lang_en_spel.js?v=41';

export const LANGS = [
  ['en', 'English'], ['sv', 'Svenska'], ['de', 'Deutsch'], ['fr', 'Français'], ['es', 'Español'], ['it', 'Italiano'],
  ['pt', 'Português'], ['nl', 'Nederlands'], ['nb', 'Norsk'], ['da', 'Dansk'], ['fi', 'Suomi'], ['pl', 'Polski'],
  ['tr', 'Türkçe'], ['id', 'Bahasa Indonesia'], ['cs', 'Čeština'],
];
const IDS = LANGS.map((l) => l[0]);
const ENG = Object.assign({}, EN, EN_SPEL);

export const IS_APP = (() => { try { return !!window.Capacitor?.isNativePlatform?.(); } catch { return false; } })();

const norm = (l) => { const b = String(l || '').toLowerCase().split(/[-_]/)[0]; return b === 'no' || b === 'nn' ? 'nb' : b === 'in' ? 'id' : b; };
function pickLang() {
  try { const q = norm(new URLSearchParams(location.search).get('lang')); if (IDS.includes(q)) return q; } catch { /* ok */ }
  try { const s = localStorage.getItem('knuff_lang'); if (IDS.includes(s)) return s; } catch { /* ok */ }
  try {
    const navs = (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language]) || [];
    for (const l of navs) { const id = norm(l); if (IDS.includes(id)) return id; }
  } catch { /* ok */ }
  return 'en';
}
export const LANG = pickLang();
// EN_LANG = «inte svenska»: internationella bottnamn, skyltar och spelets namn (game.js, vehicles3d*.js). Hette så när
// spelet bara hade två språk.
export const EN_LANG = LANG !== 'sv';

// språkets ordlista: engelskan som grund, språkets egen fil ovanpå (top-level await: laddas innan något ritas)
let DICT = ENG;
if (LANG !== 'sv' && LANG !== 'en') {
  try { const m = await import(`./lang/${LANG}.js?v=41`); DICT = Object.assign({}, ENG, m.T || {}); }
  catch (e) { console.warn('språket saknas:', LANG, e && e.message); }
}

// Pekskärm (main.js sätter den ur mobile.js TOUCH): tangenterna i tipsen (E, F) byts mot knapparna på skärmen.
// Görs hos den som visar texten, så en värd på datorn och en gäst på telefonen ser var sitt tips.
// Svenska och engelska byts med reglerna nedan. Övriga språk har pekversionen som en egen nyckel: den svenska
// texten efter pekSv() (tools/sprak.mjs tar med dem när språkfilerna görs).
let PEK = false;
export function satPek(v) { PEK = !!v; }
export const pekSv = (s) => s.replace(/\b(Tryck|Håll) E \(eller ([^)]+)\)/g, (m, v, b) => `${v === 'Håll' ? 'Håll in' : 'Tryck på'} ${b}`)
  .replace(/\bTryck E\b/g, 'Tryck på specialknappen').replace(/\bHåll E\b/g, 'Håll in specialknappen')
  .replace(/\btryck F!/g, 'tryck på vapenknappen!').replace(/^Tryck R!$/, 'Tryck här!')
  .replace(/ladda om sidan med Ctrl\+Shift\+R|ladda om sidan/g, 'starta om spelet');
const pekEn = (s) => s.replace(/\b(Press|Hold) E \(or ([^)]+)\)/g, (m, v, b) => `${v === 'Hold' ? 'Hold' : 'Tap'} ${b}`)
  .replace(/\bPress E\b/g, 'Tap the special button').replace(/\bHold E\b/g, 'Hold the special button')
  .replace(/\bpress F!/g, 'tap the weapon button!').replace(/^Press R!$/, 'Tap here!')
  .replace(/reload the page with Ctrl\+Shift\+R|reload the page/g, 'restart the game');

function sla(s) {
  if (LANG === 'sv') return PEK ? pekSv(s) : s;
  if (LANG === 'en') { const o = ENG[s] ?? s; return PEK ? pekEn(o) : o; }
  if (PEK) { const k = pekSv(s); if (k !== s && k in DICT) return DICT[k]; }
  const o = DICT[s];
  if (o == null) return s;
  return PEK && o === ENG[s] ? pekEn(o) : o;   // engelsk reserv: byt tangenterna på engelska
}

// Översätt en text (sträng = svensk nyckel, eller { k, p } från L()). Okända texter (spelarnamn m.m.) blir kvar.
export function t(key, p) {
  if (key == null) return '';
  if (typeof key === 'object') return t(key.k, key.p);
  let out = sla(String(key));
  if (p) out = out.replace(/\{(\w+)\}/g, (m, n) => (n in p ? (p[n] != null && typeof p[n] === 'object' ? t(p[n]) : String(p[n])) : m));
  return out;
}
// Ett meddelande som ska översättas hos den som tar emot det (nätet). Utan parametrar räcker själva strängen.
export const L = (k, p) => (p ? { k, p } : k);

// Spelets namn. App Store-namnet byts i 1.1 till «Crash Racing: Online Cars» (D:\GamesProjects\NAMNVAL.md, Carl 17 dec).
// Appen visar det nya namnet först när den egna appversionen är 1.1 eller högre (main.js anropar satAppVersion med
// App.getInfo), så att 1.0 – som granskas med namnet Backstreet Racing – aldrig visar något annat namn i spelet, inte
// ens efter en självuppdatering. Webben: KNUFFRAKAN på svenska, Crash Racing på alla andra språk.
let APPVER = (() => { try { return localStorage.getItem('knuff_appver') || ''; } catch { return ''; } })();
const nyttNamn = () => !IS_APP || (parseFloat(APPVER) || 0) >= 1.1;
export function satAppVersion(v) { APPVER = String(v || ''); try { localStorage.setItem('knuff_appver', APPVER); } catch { /* ok */ } }
export function brand() {
  if (IS_APP && !nyttNamn()) return { a: 'BACKSTREET', b: 'RACING', title: 'Backstreet Racing', one: 'BACKSTREET RACING' };
  return IS_APP || EN_LANG ? { a: 'CRASH', b: 'RACING', title: 'Crash Racing', one: 'CRASH RACING' }
    : { a: 'KNUFF', b: 'RAKAN', title: 'KNUFFRAKAN', one: 'KNUFFRAKAN' };
}

// Tal: 5 000 (sv m.fl.) / 5,000 (en) / 5.000 (de m.fl.); decimaler 10,8 överallt utom 10.8 på engelska
const TUSEN = { en: ',', de: '.', es: '.', it: '.', pt: '.', nl: '.', da: '.', tr: '.', id: '.' };
export const fmtTal = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, TUSEN[LANG] ?? ' ');
export const fmtDec = (x, d = 1) => { const s = Number(x).toFixed(d); return LANG === 'en' ? s : s.replace('.', ','); };
// Placering: 1:a 2:a 3:e (sv) / 1st 2nd 3rd (en) / 1er 2e (fr) / 1º (es pt) / 1° (it) / 1e (nl) / ke-1 (id) / 1. (övriga)
export function ordning(n) {
  if (LANG === 'sv') return n + ':' + (n === 1 || n === 2 ? 'a' : 'e');
  if (LANG === 'en') { const m = n % 100; return n + (m >= 11 && m <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th')); }
  if (LANG === 'fr') return n + (n === 1 ? 'er' : 'e');
  if (LANG === 'es' || LANG === 'pt') return n + 'º';
  if (LANG === 'it') return n + '°';
  if (LANG === 'nl') return n + 'e';
  if (LANG === 'id') return 'ke-' + n;
  return n + '.';
}

// Den fasta texten i index.html: textnoder och placeholder/title/aria-label slås upp i ordlistan.
// Element med data-t="id" har blandat innehåll (<b>, <br>) – de byts i sin helhet mot DICT['html:id'].
export function translateDom(root = document.body) {
  if (LANG === 'sv' || !root) return;
  for (const el of root.querySelectorAll('[data-t]')) { const h = DICT['html:' + el.dataset.t]; if (h != null) el.innerHTML = h; }
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  for (let n = w.nextNode(); n; n = w.nextNode()) nodes.push(n);
  for (const n of nodes) {
    if (n.parentElement?.closest('[data-t], script, style')) continue;
    const raw = n.nodeValue, key = raw.trim();
    if (!key || !(key in DICT)) continue;
    n.nodeValue = raw.replace(key, DICT[key]);
  }
  for (const a of ['placeholder', 'title', 'aria-label']) {
    for (const el of root.querySelectorAll(`[${a}]`)) { const v = el.getAttribute(a); if (v in DICT) el.setAttribute(a, DICT[v]); }
  }
}

// Byt språk (språklistan i menyn): spara och ladda om sidan utan ?lang= (annars vinner parametern).
export function bytSprak(l) {
  if (!IDS.includes(l)) return;
  try { localStorage.setItem('knuff_lang', l); } catch { /* privat läge */ }
  try {
    const u = new URL(location.href);
    u.searchParams.delete('lang');
    location.replace(u.toString());
  } catch { location.reload(); }
}

// Sidan: språk, titel och den fasta texten så fort modulen laddas (före menyn visas)
try {
  document.documentElement.lang = LANG;
  document.title = brand().title;
  translateDom(document.body);
  const lt = document.querySelector('#loading .ltitle'); if (lt) lt.textContent = brand().one;
} catch { /* (verktyg utan DOM) */ }
