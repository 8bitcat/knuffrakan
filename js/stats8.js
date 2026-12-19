/* 8bitcat-statistik – stats8.js (version 2, 19 dec 2026). Källa: D:\GamesProjects\stats-server\klient\stats8.js – kopiera, ändra inte per app.
 * Anonym mätning till stats.8bitcat.io: ett slumpat installations-id per app, dagen appen användes, version,
 * plattform, kanal, språk, sessioner per dag och namngivna händelser. Inget namn, inget Apple-id, ingen reklam-id, ingen position.
 * Version 2 är bakåtkompatibel: start() och h('namn') fungerar som förut.
 *
 *   stats8.start('appnamn', { version: '1.2.0', befintlig: true|false, forsta: '2026-11-30', kanal: 'testflight' })
 *       Vid varje start. Skickar en ping per dag, när en ny session börjar och när det finns händelser.
 *       befintlig = spelaren hade sparad data innan statistiken fanns (räknas då inte som ny installation).
 *       forsta    = dagen spelaren började, om appen vet den (annars dagen statistiken startade).
 *       kanal     = sällan behövs: appstore|testflight|webb|dev. Annars window.STATS8_KANAL (sätts av appens
 *                   native-del, se README) eller webb/dev på webben. Okänd kanal i appen räknas som App Store.
 *   stats8.h('intro_klar')                       händelse (första gången per installation räknas i tratten)
 *   stats8.h('bana_klar', { plats: 'bana3' })    händelse med fält (plats, sku, pris, valuta, text …)
 *
 *   Köpflödet (samma i alla appar, se README):
 *   stats8.butik('start')                         butiken öppnad, och varifrån (start, meny, slut_pa_mynt, efter_vinst …)
 *   stats8.kopStart(sku, plats)                   spelaren tryckte på köp (före StoreKit-rutan)
 *   stats8.kop(sku, pris, valuta, plats)          köpet gick igenom (pris som tal, valuta 'SEK'/'USD' …)
 *   stats8.kopAvbrutet(sku, plats, orsak)         spelaren avbröt i StoreKit-rutan
 *   stats8.kopFel(sku, plats, fel)                köpet misslyckades (kort feltext)
 *   stats8.aterstall()                            «Återställ köp» trycktes
 *   stats8.flerSpel('pixelcity')                  tryck på ett spel i «Fler spel»
 *   stats8.betyg('visad'|'svar'|'knapp')          betygsfrågan visades / besvarades / Betygsätt-knappen
 *   stats8.fel(text, plats)                       eget fel. Okända JS-fel och avvisade löften skickas av sig själva
 *                                                 (högst 5 per dag).
 *   plats kan utelämnas i kop*-anropen: då används platsen från senaste stats8.butik().
 *
 * Skickar bara från appen på telefonen (Capacitor) och från webben på riktiga domäner – aldrig från localhost,
 * file:// eller automatiska tester (navigator.webdriver). ?stats8=1 i adressen slår på det lokalt (kanal dev).
 * Nycklarna i localStorage har prefixet stats8:<app>: (8bitcat.github.io delar lagring mellan alla spel).
 */
(function () {
  'use strict';
  var URL = 'https://stats.8bitcat.io/p';
  var NAMN_RE = /^[a-z0-9_:.-]{1,40}$/;
  var KANAL_RE = /^(appstore|testflight|webb|dev)$/;
  var SESSION_PAUS = 30 * 60 * 1000;   // mer än 30 min i bakgrunden = ny session
  var MAX_FEL_PER_DAG = 5;
  var app = null, opts = {}, timer = null, skickar = false, startad = false, doldSedan = 0, senastePlats = '';
  var foreStart = [];   // fel som inträffar innan start()

  function k(n) { return 'stats8:' + app + ':' + n; }
  function las(n) { try { return localStorage.getItem(k(n)); } catch (e) { return null; } }
  function skriv(n, v) { try { localStorage.setItem(k(n), v); } catch (e) { /* privat läge */ } }
  function tva(x) { return (x < 10 ? '0' : '') + x; }
  function dag(d) { d = d || new Date(); return d.getFullYear() + '-' + tva(d.getMonth() + 1) + '-' + tva(d.getDate()); }

  function plattform() {
    try {
      var C = window.Capacitor;
      if (C && C.isNativePlatform && C.isNativePlatform()) return C.getPlatform ? C.getPlatform() : 'ios';
    } catch (e) { /* ingen Capacitor */ }
    return 'webb';
  }
  function lokalt() {
    try {
      var h = location.hostname || '';
      return !h || location.protocol === 'file:' || h === 'localhost' || h === '127.0.0.1' ||
        /^192\.168\./.test(h) || /^10\./.test(h) || /\.local$/.test(h);
    } catch (e) { return true; }
  }
  function tillats() {
    try {
      if (navigator.webdriver) return false;
      if (plattform() !== 'webb') return true;
      return lokalt() ? /[?&]stats8=1/.test(location.search) : true;
    } catch (e) { return false; }
  }
  function kanal() {
    if (opts.kanal && KANAL_RE.test(opts.kanal)) return opts.kanal;
    try { if (window.STATS8_KANAL && KANAL_RE.test(window.STATS8_KANAL)) return window.STATS8_KANAL; } catch (e) { /* ok */ }
    if (plattform() === 'webb') return lokalt() ? 'dev' : 'webb';
    return '';   // appen på telefonen utan fält från native-delen: okänd (servern räknar den som App Store)
  }
  function nyttId() {
    try { if (crypto && crypto.randomUUID) return crypto.randomUUID(); } catch (e) { /* äldre webbläsare */ }
    return 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
  }
  function id() {
    var i = las('id');
    if (!i) {
      i = nyttId();
      var f = opts.forsta;
      if (f instanceof Date) f = dag(f);
      else if (typeof f === 'number') f = dag(new Date(f));
      if (typeof f !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(f)) f = opts.befintlig ? '2000-01-01' : dag();
      skriv('id', i);
      skriv('forsta', f);
    }
    return i;
  }
  function ko() { try { var l = JSON.parse(las('ko') || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; } }

  // ---- sessioner per dag ----
  function sessioner() {
    try { var s = JSON.parse(las('sess') || 'null'); if (s && s.d === dag()) return s.n | 0; } catch (e) { /* ok */ }
    return 0;
  }
  function nySession() {
    var n = sessioner() + 1;
    skriv('sess', JSON.stringify({ d: dag(), n: n }));
  }

  function skicka() {
    if (!app || skickar || !tillats()) return;
    var d = dag(), lista = ko(), sn = sessioner();
    if (las('skickat') === d && !lista.length && las('skickat_sn') === String(sn)) return;
    var del = [], storlek = 0;
    for (var j = 0; j < lista.length && del.length < 40; j++) {
      var l = JSON.stringify(lista[j]).length + 1;
      if (storlek + l > 12000) break;
      storlek += l; del.push(lista[j]);
    }
    var kropp = {
      a: app, i: id(), d: d, f: las('forsta') || d,
      v: opts.version ? String(opts.version) : null,
      p: plattform(), k: kanal() || undefined, sn: sn || undefined,
      s: (navigator.language || '').slice(0, 5), h: del,
    };
    skickar = true;
    // text/plain = ingen CORS-förfrågan i förväg; servern läser JSON ändå
    fetch(URL, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(kropp), keepalive: true })
      .then(function (r) {
        if (!r.ok) {
          if (r.status === 400 || r.status === 413) skriv('ko', JSON.stringify(ko().slice(del.length)));   // trasig del: släpp den
          return;
        }
        skriv('skickat', d);
        skriv('skickat_sn', String(sn));
        var kvar = ko().slice(del.length);
        skriv('ko', JSON.stringify(kvar));
        if (kvar.length) setTimeout(skicka, 1000);
      })
      .catch(function () { /* nätet nere – försöker igen nästa gång */ })
      .then(function () { skickar = false; });
  }
  function snart() { clearTimeout(timer); timer = setTimeout(skicka, 1500); }

  function lagg(e) {
    var lista = ko();
    if (lista.length < 200) lista.push(e);
    skriv('ko', JSON.stringify(lista));
    snart();
  }
  function h(namn, falt) {
    if (!app || !NAMN_RE.test(String(namn || ''))) return;
    if (!tillats()) return;
    var e = String(namn);
    if (falt && typeof falt === 'object') {
      var o = { n: e, t: Date.now() }, antal = 0;
      for (var f in falt) {
        if (!Object.prototype.hasOwnProperty.call(falt, f) || f === 'n' || f === 't' || antal >= 8) continue;
        var v = falt[f];
        if (v == null || v === '') continue;
        if (typeof v === 'string') v = v.slice(0, 120);
        else if (typeof v !== 'number' || !isFinite(v)) continue;
        o[f] = v; antal++;
      }
      e = o;
    }
    lagg(e);
  }
  function plats(p) {
    if (p == null || p === '') return senastePlats || undefined;
    return String(p).toLowerCase().replace(/[^a-z0-9_:.-]+/g, '_').slice(0, 40);
  }
  function pris(x) {
    if (typeof x === 'number') return x;
    var n = parseFloat(String(x == null ? '' : x).replace(/[^0-9.,]/g, '').replace(',', '.'));
    return isFinite(n) ? n : undefined;
  }

  // ---- okända fel → 'fel' (högst 5 per dag) ----
  function filrad(fil, rad) {
    if (!fil) return undefined;
    var namn = String(fil).split('?')[0].split('#')[0].split('/').pop() || '';
    return plats(namn + (rad ? ':' + rad : ''));
  }
  function fel(text, var_) {
    text = String(text == null ? 'fel' : text).replace(/\s+/g, ' ').slice(0, 120);
    if (!text || text === 'Script error.') return;
    if (!app) { if (foreStart.length < MAX_FEL_PER_DAG) foreStart.push([text, var_]); return; }
    var d = dag(), r = null;
    try { r = JSON.parse(las('fel') || 'null'); } catch (e) { /* ok */ }
    var n = r && r.d === d ? r.n | 0 : 0;
    if (n >= MAX_FEL_PER_DAG) return;
    skriv('fel', JSON.stringify({ d: d, n: n + 1 }));
    h('fel', { text: text, plats: var_ });
  }
  function felLyssnare() {
    if (window.__stats8fel) return;
    window.__stats8fel = true;
    try {
      window.addEventListener('error', function (ev) {
        if (!ev || !ev.message) return;   // resurser (bilder, ljud) som inte laddas har inget meddelande
        fel(ev.message, filrad(ev.filename, ev.lineno));
      });
      window.addEventListener('unhandledrejection', function (ev) {
        var r = ev && ev.reason, text = r && (r.message || (typeof r === 'string' ? r : null)) || 'Promise avvisat';
        var m = r && r.stack && /([^\/\s()]+\.m?js):(\d+)/.exec(String(r.stack));
        fel((r && r.name && r.message ? r.name + ': ' : '') + text, m ? filrad(m[1], m[2]) : undefined);
      });
    } catch (e) { /* ingen window */ }
  }
  felLyssnare();

  window.stats8 = {
    version: 2,
    start: function (namn, o) {
      if (!/^[a-z0-9][a-z0-9-]{1,30}$/.test(String(namn || ''))) return;
      app = namn; opts = o || {};
      id();
      if (!startad && tillats()) nySession();
      startad = true;
      for (var j = 0; j < foreStart.length; j++) fel(foreStart[j][0], foreStart[j][1]);
      foreStart = [];
      snart();
      if (!window.__stats8lyssnar) {
        window.__stats8lyssnar = true;
        document.addEventListener('visibilitychange', function () {
          if (document.visibilityState === 'hidden') { doldSedan = Date.now(); skriv('dold', String(doldSedan)); return; }
          if (document.visibilityState !== 'visible') return;
          var dold = doldSedan || Number(las('dold')) || 0;
          var s = null;
          try { s = JSON.parse(las('sess') || 'null'); } catch (e) { /* ok */ }
          if (app && tillats() && ((dold && Date.now() - dold > SESSION_PAUS) || !s || s.d !== dag())) nySession();
          doldSedan = 0;
          snart();
        });
      }
    },
    h: h,
    butik: function (p) { senastePlats = plats(p) || ''; h('butik_oppnad', { plats: senastePlats }); },
    kopStart: function (sku, p) { h('kop_start', { sku: sku, plats: plats(p) }); },
    kop: function (sku, belopp, valuta, p) {
      h('kop', { sku: sku, pris: pris(belopp), valuta: valuta ? String(valuta).toUpperCase().slice(0, 3) : undefined, plats: plats(p) });
    },
    kopAvbrutet: function (sku, p, orsak) { h('kop_avbrutet', { sku: sku, plats: plats(p), orsak: orsak }); },
    kopFel: function (sku, p, text) { h('kop_fel', { sku: sku, plats: plats(p), fel: text && (text.message || String(text)) }); },
    kopVantar: function (sku, p) { h('kop_vantar', { sku: sku, plats: plats(p) }); },
    aterstall: function (antal) { h('aterstall', typeof antal === 'number' ? { antal: antal } : undefined); },
    flerSpel: function (malApp) { h('fler_spel_tryck', { app: malApp }); },
    betyg: function (typ) {
      if (!typ || typ === 'visad') h('betyg_fragad');
      else if (/^[a-z_]{1,20}$/.test(typ)) h('betyg_' + typ);
    },
    fel: function (text, p) { fel(text, p ? plats(p) : undefined); },
  };
})();
