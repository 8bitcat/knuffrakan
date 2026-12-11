// Skrollmarkeringar (Carl 2026-12-10: «man förstår inte att man måste scrolla på vissa ställen»).
// Varje panel som har mer innehåll nedanför får en pulserande «Dra för mer ▼» (klickbar: skrollar en bit),
// och första gången en sådan panel öppnas glider den ner en bit och tillbaka så att man ser att den rör sig.
// Fungerar för alla paneler i listan nedan; nya paneler läggs till i PANELER. Ingen påverkan på spelloopen
// (en koll var 300 ms bara medan någon panel syns).
// v36: markeringen får aldrig täcka knappar. Har panelen en fast fotrad (.grow.end med KLAR, lobbyns .lbtns med START)
// sitter den OVANFÖR fotraden, på den utonade kanten av innehållet (css/app.css), aldrig ovanpå knapparna.
const PANELER = ['#menu', '#garage', '#ljudlabb', '#musik', '#roompop', '#lobby', '#lplayers', '#results', '#tsetpop', '.apop', '#mlist'];
const visade = new WeakSet();
const sv = () => { try { const q = new URLSearchParams(location.search).get('lang'); return (q || localStorage.getItem('knuff_lang') || navigator.language || 'sv').toLowerCase().startsWith('sv'); } catch { return true; } };
const synlig = (el) => !el.classList.contains('hidden') && !el.closest('.hidden') && getComputedStyle(el).display !== 'none' && el.getClientRects().length > 0;
const HSEL = ':scope > .skrollhint, :scope > .grow.end > .skrollhint, :scope > .lbtns > .skrollhint, :scope > .mcard > .skrollhint';

// Var markeringen ska sitta: i panelens fasta fotrad (KLAR …, lobbyns START), annars sist i panelen som sticky.
// Menyn täcker hela skärmen – där hamnar den sist i menykortet.
function plats(el) {
  const bar = el.querySelector(':scope > .grow.end, :scope > .lbtns');
  if (bar && getComputedStyle(bar).position === 'sticky') return bar;
  return el.querySelector(':scope > .mcard') || el;
}
function hint(el) {
  let h = el.querySelector(HSEL);
  if (!h) {
    h = document.createElement('button');
    h.type = 'button'; h.className = 'skrollhint';
    h.onclick = (e) => { e.stopPropagation(); el.scrollBy({ top: el.clientHeight * 0.7, behavior: 'smooth' }); };
  }
  const p = plats(el);   // kollas varje gång: vrids telefonen eller ändras fönstret kan raden sluta sitta fast
  if (h.parentElement !== p) p.appendChild(h);
  return h;
}
function kolla(el) {
  const mer = el.scrollHeight - el.clientHeight - el.scrollTop > 12 && el.clientHeight > 40;
  const kan = el.scrollHeight > el.clientHeight + 12;
  if (!kan && !el.querySelector(HSEL)) return;
  const h = hint(el);
  const txt = sv() ? 'Dra för mer ▼' : 'Swipe for more ▼';
  if (h.textContent !== txt) h.textContent = txt;
  h.classList.toggle('pa', mer);
  el.classList.toggle('mer', mer);   // panelen tonar ut nederkanten medan det finns mer
  // första gången: glid ner och tillbaka
  if (mer && !visade.has(el) && el.scrollTop === 0) {
    visade.add(el);
    // (rör spelaren panelen under tiden – trycker på ett fordon vars köpruta skrollar fram – avbryts det)
    el._rord = false;
    setTimeout(() => { if (el.scrollTop !== 0 || el._rord) return; el.scrollTo({ top: Math.min(70, el.scrollHeight - el.clientHeight), behavior: 'smooth' }); setTimeout(() => { if (el.scrollTop <= 72 && !el._rord) el.scrollTo({ top: 0, behavior: 'smooth' }); }, 650); }, 350);
  }
}
export function startaSkroll() {
  const lyssnade = new WeakSet();
  setInterval(() => {
    for (const sel of PANELER) for (const el of document.querySelectorAll(sel)) {
      if (!synlig(el)) continue;
      if (!lyssnade.has(el)) {
        lyssnade.add(el);
        el.addEventListener('scroll', () => kolla(el), { passive: true });
        for (const ev of ['pointerdown', 'touchstart', 'wheel', 'keydown']) el.addEventListener(ev, () => { el._rord = true; }, { passive: true });
      }
      kolla(el);
    }
  }, 300);
}
