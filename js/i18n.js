// Språk: svenska (originalet) och engelska (Carl 2026-12-10: «lägg namnet som backstreet racing och översätt till engelska»).
// Nyckeln är den svenska texten: t('Ansluter…') ger den engelska ur ordlistan (js/lang_en.js + js/lang_en_spel.js),
// och svenska texten oförändrad om spelet går på svenska (eller om en text saknas i ordlistan).
// Parametrar skrivs {namn}: t('Rum {rum} är skapat', { rum: 'ABC' }).
//
// Nätet: värden skickar aldrig färdig text till gästerna. L(nyckel, parametrar) ger ett litet objekt { k, p } som
// följer med meddelandet och översätts hos MOTTAGAREN (hud.toast/flash kör t() på det) – en svensk värd och en
// engelsk gäst ser då var sin text. En parameter som själv är ett { k, p } (t.ex. ett bannamn) översätts också.
//
// Språket väljs en gång när sidan laddas: ?lang=sv|en (test, sparas inte) → localStorage knuff_lang → telefonens/
// webbläsarens språk (sv* = svenska, allt annat = engelska). Knappen SV/EN i menyn sparar valet och laddar om sidan
// (då byggs bottarnas namn, skyltarna ute på banan och loggan om på rätt språk).
import { EN } from './lang_en.js?v=40';
import { EN_SPEL } from './lang_en_spel.js?v=40';

const DICT = Object.assign({}, EN, EN_SPEL);

export const IS_APP = (() => { try { return !!window.Capacitor?.isNativePlatform?.(); } catch { return false; } })();

function pickLang() {
  try {
    const q = new URLSearchParams(location.search).get('lang');
    if (q === 'sv' || q === 'en') return q;
  } catch { /* ok */ }
  try { const s = localStorage.getItem('knuff_lang'); if (s === 'sv' || s === 'en') return s; } catch { /* ok */ }
  const nav = (typeof navigator !== 'undefined' && (navigator.languages?.[0] || navigator.language)) || 'sv';
  return /^sv/i.test(nav) ? 'sv' : 'en';
}
export const LANG = pickLang();
export const EN_LANG = LANG === 'en';

// Pekskärm (main.js sätter den ur mobile.js TOUCH): tangenterna i tipsen (E, F) byts mot knapparna på skärmen.
// Görs hos den som visar texten, så en värd på datorn och en gäst på telefonen ser var sitt tips.
let PEK = false;
export function satPek(v) { PEK = !!v; }
function pektext(s) {
  return EN_LANG
    ? s.replace(/\b(Press|Hold) E \(or ([^)]+)\)/g, (m, v, b) => `${v === 'Hold' ? 'Hold' : 'Tap'} ${b}`)
      .replace(/\bPress E\b/g, 'Tap the special button').replace(/\bHold E\b/g, 'Hold the special button')
      .replace(/\bpress F!/g, 'tap the weapon button!').replace(/^Press R!$/, 'Tap here!')
      .replace(/reload the page with Ctrl\+Shift\+R|reload the page/g, 'restart the game')
    : s.replace(/\b(Tryck|Håll) E \(eller ([^)]+)\)/g, (m, v, b) => `${v === 'Håll' ? 'Håll in' : 'Tryck på'} ${b}`)
      .replace(/\bTryck E\b/g, 'Tryck på specialknappen').replace(/\bHåll E\b/g, 'Håll in specialknappen')
      .replace(/\btryck F!/g, 'tryck på vapenknappen!').replace(/^Tryck R!$/, 'Tryck här!')
      .replace(/ladda om sidan med Ctrl\+Shift\+R|ladda om sidan/g, 'starta om spelet');
}

// Översätt en text (sträng = svensk nyckel, eller { k, p } från L()). Okända texter (spelarnamn m.m.) blir kvar.
export function t(key, p) {
  if (key == null) return '';
  if (typeof key === 'object') return t(key.k, key.p);
  const s = String(key);
  let out = EN_LANG ? (DICT[s] ?? s) : s;
  if (PEK) out = pektext(out);
  if (p) out = out.replace(/\{(\w+)\}/g, (m, n) => (n in p ? (p[n] != null && typeof p[n] === 'object' ? t(p[n]) : String(p[n])) : m));
  return out;
}
// Ett meddelande som ska översättas hos den som tar emot det (nätet). Utan parametrar räcker själva strängen.
export const L = (k, p) => (p ? { k, p } : k);

// Spelets namn: iPhone-appen heter alltid Backstreet Racing (App Store och hemskärmen), webben KNUFFRAKAN på svenska.
export function brand() {
  return IS_APP || EN_LANG ? { a: 'BACKSTREET', b: 'RACING', title: 'Backstreet Racing', one: 'BACKSTREET RACING' }
    : { a: 'KNUFF', b: 'RAKAN', title: 'KNUFFRAKAN', one: 'KNUFFRAKAN' };
}

// Tal: 5 000 (sv) / 5,000 (en), 10,8 (sv) / 10.8 (en)
export const fmtTal = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, EN_LANG ? ',' : ' ');
export const fmtDec = (x, d = 1) => { const s = Number(x).toFixed(d); return EN_LANG ? s : s.replace('.', ','); };
// Placering: 1:a 2:a 3:e (sv) / 1st 2nd 3rd 4th (en)
export function ordning(n) {
  if (!EN_LANG) return n + ':' + (n === 1 || n === 2 ? 'a' : 'e');
  const m = n % 100;
  return n + (m >= 11 && m <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'));
}

// Den fasta texten i index.html: textnoder och placeholder/title/aria-label slås upp i ordlistan.
// Element med data-t="id" har blandat innehåll (<b>, <br>) – de byts i sin helhet mot DICT['html:id'].
export function translateDom(root = document.body) {
  if (!EN_LANG || !root) return;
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

// Byt språk (knappen i menyn): spara och ladda om sidan utan ?lang= (annars vinner parametern).
export function bytSprak(l = EN_LANG ? 'sv' : 'en') {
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
} catch { /* (verktyg utan DOM) */ }
