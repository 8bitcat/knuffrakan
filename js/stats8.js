/* 8bitcat-statistik – stats8.js (version 1). Källa: D:\GamesProjects\stats-server\klient\stats8.js – kopiera, ändra inte per app.
 * Anonym mätning till stats.8bitcat.io: ett slumpat installations-id per app, dagen appen användes, version,
 * plattform, språk och namngivna händelser. Inget namn, inget Apple-id, ingen reklam-id, ingen position.
 *
 *   stats8.start('appnamn', { version: '1.2.0', befintlig: true|false, forsta: '2026-11-30' })
 *       Vid varje start. Skickar högst en ping per dag (och när appen kommer tillbaka från bakgrunden en ny dag).
 *       befintlig = spelaren hade sparad data innan statistiken fanns (räknas då inte som ny installation).
 *       forsta    = dagen spelaren började, om appen vet den (annars dagen statistiken startade).
 *   stats8.h('intro_klar')
 *       Händelse. Första gången per installation räknas i tratten, varje gång räknas i totalen.
 *       Namn: små bokstäver, siffror och _ : . -  (t.ex. intro_klar, forsta_vinst, notis_ja, notis_nej,
 *       notis_oppnad, kop, betyg_fragad).
 *
 * Skickar bara från appen på telefonen (Capacitor) och från webben på riktiga domäner – aldrig från localhost,
 * file:// eller automatiska tester (navigator.webdriver). ?stats8=1 i adressen slår på det lokalt.
 * Nycklarna i localStorage har prefixet stats8:<app>: (8bitcat.github.io delar lagring mellan alla spel).
 */
(function () {
  'use strict';
  var URL = 'https://stats.8bitcat.io/p';
  var app = null, opts = {}, timer = null, skickar = false;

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
  function tillats() {
    try {
      if (navigator.webdriver) return false;
      if (plattform() !== 'webb') return true;
      var h = location.hostname || '';
      var lokalt = !h || location.protocol === 'file:' || h === 'localhost' || h === '127.0.0.1' ||
        /^192\.168\./.test(h) || /^10\./.test(h) || /\.local$/.test(h);
      return lokalt ? /[?&]stats8=1/.test(location.search) : true;
    } catch (e) { return false; }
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
  function ko() { try { return JSON.parse(las('ko') || '[]'); } catch (e) { return []; } }

  function skicka() {
    if (!app || skickar || !tillats()) return;
    var d = dag(), lista = ko();
    if (las('skickat') === d && !lista.length) return;
    var del = lista.slice(0, 30);
    var kropp = {
      a: app, i: id(), d: d, f: las('forsta') || d,
      v: opts.version ? String(opts.version) : null,
      p: plattform(), s: (navigator.language || '').slice(0, 5), h: del,
    };
    skickar = true;
    // text/plain = ingen CORS-förfrågan i förväg; servern läser JSON ändå
    fetch(URL, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(kropp), keepalive: true })
      .then(function (r) {
        if (!r.ok) return;
        skriv('skickat', d);
        var kvar = ko().slice(del.length);
        skriv('ko', JSON.stringify(kvar));
        if (kvar.length) setTimeout(skicka, 1000);
      })
      .catch(function () { /* nätet nere – försöker igen nästa gång */ })
      .then(function () { skickar = false; });
  }
  function snart() { clearTimeout(timer); timer = setTimeout(skicka, 1500); }

  window.stats8 = {
    start: function (namn, o) {
      if (!/^[a-z0-9][a-z0-9-]{1,30}$/.test(String(namn || ''))) return;
      app = namn; opts = o || {};
      id();
      snart();
      if (!window.__stats8lyssnar) {
        window.__stats8lyssnar = true;
        document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') snart(); });
      }
    },
    h: function (namn) {
      if (!app || !/^[a-z0-9_:.-]{1,40}$/.test(String(namn || ''))) return;
      if (!tillats()) return;
      var lista = ko();
      if (lista.length < 200) lista.push(String(namn));
      skriv('ko', JSON.stringify(lista));
      snart();
    },
  };
})();
