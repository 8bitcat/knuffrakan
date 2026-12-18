// flerspel8.js – «Fler spel från 8bitcat» och dela-länken, för alla våra webb/Capacitor-appar (2026-12-15).
// Kopieras OFÖRÄNDRAD in i appen (som stats8.js). Rutan ritas i spelets eget formspråk; den här filen ger bara data.
//
//   flerspel8.hamta({ app: 'cafetycoon', bundle: 'io.eightbitcat.cafetycoon', reserv: [...] })
//     → Promise<[{ id, bundle, namn, genre, ikon, url }]>
//     Alla våra SPEL som är ute i App Store just nu, på spelarens land/språk, utan appen själv, nyast först.
//     Listan kommer från https://appar.8bitcat.io/flerspel (läser App Store direkt, uppdateras av sig själv).
//     Sparas i localStorage i 12 h; utan nät används den sparade listan, och annars `reserv` (appens inbyggda lista).
//     Ikonerna är Apples (mzstatic). Utan nät: visa appens egna ikoner för reservlistan, eller bara namnen.
//
//   flerspel8.dela({ id: '6846571385', text: 'Spela Cafe Tycoon med mig!' })
//     Delar appens RIKTIGA App Store-länk (https://apps.apple.com/app/id<id>) via iOS delningsruta (SMS, Messenger …).
//     Använder @capacitor/share om det finns, annars navigator.share, annars kopierar länken.
//     → Promise<'delad' | 'kopierad' | 'avbruten'>
//
// CSP: connect-src https://appar.8bitcat.io; img-src https://*.mzstatic.com
(function () {
  const BAS = 'https://appar.8bitcat.io';
  const NYCKEL = 'flerspel8:';
  const land = () => {
    try {
      const l = (navigator.languages && navigator.languages[0]) || navigator.language || 'en-US';
      const m = l.match(/[-_]([A-Za-z]{2})\b/);
      if (m) return m[1].toLowerCase();
      const sprakLand = { sv: 'se', nb: 'no', no: 'no', nn: 'no', da: 'dk', de: 'de', fr: 'fr', es: 'es', it: 'it', pt: 'pt', pl: 'pl', nl: 'nl', tr: 'tr', id: 'id', vi: 'vn', ja: 'jp', fi: 'fi', en: 'us' };
      return sprakLand[l.slice(0, 2).toLowerCase()] || 'us';
    } catch (e) { return 'us'; }
  };
  const las = (k) => { try { return JSON.parse(localStorage.getItem(NYCKEL + k) || 'null'); } catch (e) { return null; } };
  const spara = (k, v) => { try { localStorage.setItem(NYCKEL + k, JSON.stringify(v)); } catch (e) { /* fullt */ } };

  async function hamta({ app = 'app', bundle = '', reserv = [], maxAlder = 12 * 3600e3 } = {}) {
    const l = land(), k = `${l}:${bundle}`;
    const sparad = las(k);
    if (sparad && Date.now() - sparad.t < maxAlder && sparad.appar?.length) return sparad.appar;
    try {
      const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const tid = ctl && setTimeout(() => ctl.abort(), 5000);
      const r = await fetch(`${BAS}/flerspel?land=${l}&app=${encodeURIComponent(app)}&utan=${encodeURIComponent(bundle)}`, ctl ? { signal: ctl.signal } : {});
      if (tid) clearTimeout(tid);
      if (!r.ok) throw new Error(String(r.status));
      const j = await r.json();
      if (Array.isArray(j.appar) && j.appar.length) { spara(k, { t: Date.now(), appar: j.appar }); return j.appar; }
      throw new Error('tom lista');
    } catch (e) {
      if (sparad?.appar?.length) return sparad.appar;
      return (reserv || []).filter((a) => a && a.bundle !== bundle);
    }
  }

  async function dela({ id, text = '', titel = '' } = {}) {
    const url = `https://apps.apple.com/app/id${String(id).replace(/\D/g, '')}`;
    const Share = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Share;
    try {
      if (Share && Share.share) { await Share.share({ title: titel || undefined, text: text || undefined, url, dialogTitle: titel || undefined }); return 'delad'; }
      if (navigator.share) { await navigator.share({ title: titel || undefined, text: text || undefined, url }); return 'delad'; }
    } catch (e) {
      if (/cancel|abort/i.test(String(e && (e.message || e.name)))) return 'avbruten';
    }
    try { await navigator.clipboard.writeText(text ? `${text} ${url}` : url); return 'kopierad'; } catch (e) { return 'avbruten'; }
  }

  window.flerspel8 = { hamta, dela, land };
})();
