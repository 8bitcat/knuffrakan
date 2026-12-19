import { CONF } from './config.js?v=48';
import { GEAR } from './gear.js?v=48';
import { WEAPONS, WIDS } from './weapons.js?v=48';
import { TRACKS } from './track.js?v=48';
import { SPECIAL_KNAPP } from './vtypes.js?v=48';
import { t, fmtDec, ordning, fmtTal } from './i18n.js?v=48';
// HUD: placering, varv/tid, meddelanden, resultat, minikarta.
const $ = (id) => document.getElementById(id);
const varv = (n) => (n === 1 ? t('1 varv') : t('{n} varv', { n }));
const fmt = (t) => { const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + s.toFixed(2).padStart(5, '0'); };

export class HUD {
  constructor() {
    this.el = {
      hud: $('hud'), place: $('place'), placeN: $('placeN'), placeOf: $('placeOf'), status: $('status'), lap: $('lap'),
      timer: $('timer'), flash: $('flash'), toasts: $('toasts'), results: $('results'), map: $('minimap'), health: $('healthbar'),
      boost: $('draft'), bonus: $('bonus'), saves: $('saves'), mates: $('mates'), flipm: $('flipm'), flipbar: $('flipbar'), fliptxt: $('fliptxt'),
      lobby: $('lobby'), ltrack: $('ltrack'), lroom: $('lroom'), lshare: $('lshare'), lplayers: $('lplayers'), ltimer: $('ltimer'), lready: $('lready'), lstart: $('lstart'),
    };
    // kartan ritas i skärmens egen upplösning (Retina/iPhone 3×) men räknas i 220×130
    this.mapK = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
    this.mapW = this.el.map.width; this.mapH = this.el.map.height;
    this.el.map.width = Math.round(this.mapW * this.mapK); this.el.map.height = Math.round(this.mapH * this.mapK);
    this.mapCtx = this.el.map.getContext('2d');
    this.mapCtx.scale(this.mapK, this.mapK);
    this.flashT = 0;
  }
  show(on) { this.el.hud.classList.toggle('hidden', !on); }

  // en lapp åt gången (rapporten 19 dec, u7: förut kunde fyra ligga över varandra mitt på skärmen). Kommer flera
  // tätt blir de kortare, och fler än 4 i kö tappar den äldsta.
  toast(msg, kind = '') {
    (this.tq ||= []).push([msg, kind]);
    if (this.tq.length > 4) this.tq.shift();
    if (!this.tAktiv) this.nastaToast();
  }
  nastaToast() {
    const n = this.tq?.shift();
    if (!n) { this.tAktiv = false; return; }
    this.tAktiv = true;
    const [msg, kind] = n, d = document.createElement('div');
    d.className = 'toast ' + kind;
    d.textContent = t(msg);   // sträng eller { k, p } från nätet – översätts här, hos mottagaren
    this.el.toasts.replaceChildren(d);
    const tid = this.tq.length ? 1500 : 2600;
    setTimeout(() => d.classList.add('out'), tid);
    setTimeout(() => { d.remove(); this.nastaToast(); }, tid + 450);
  }
  flash(msg) {
    this.el.flash.textContent = t(msg);
    this.el.flash.classList.remove('pop'); void this.el.flash.offsetWidth; this.el.flash.classList.add('pop');
    this.flashT = 1.4;
  }

  update(dt, game) {
    const r = game.race, me = game.me;
    if (this.flashT > 0) { this.flashT -= dt; if (this.flashT <= 0) this.el.flash.textContent = ''; }
    // 3-2-1 på en mörk skiva (u7: siffrorna försvann mot portalens skylt)
    this.el.flash.classList.toggle('cd', r.phase === 'count' && /^\d$/.test(this.el.flash.textContent));
    if (r.phase === 'count') {
      const n = Math.ceil(r.t - 0.6);
      const txt = n > 0 ? String(n) : '';
      if (this.el.flash.textContent !== txt && n > 0) { this.flash(txt); game.audio?.beep(false); }
    }
    this.el.status.textContent = r.statusText();
    this.game = game;
    this.updateLobby(game);
    this.updateGP(game);
    if (!me) return;
    // a1: i mål mot bottar behöver man inte se resten köra i 20 sekunder
    const hopp = this.hoppEl ||= document.getElementById('hoppres');
    if (hopp) hopp.classList.toggle('hidden', !(me.finished && r.phase === 'race' && game.mode === 'host' && !game.net));
    this.el.hud.classList.toggle('imal', !!me.finished && r.phase === 'race');   // autopiloten kör: inga körknappar
    const racing = r.phase === 'race' || r.phase === 'results';
    this.el.placeN.textContent = racing ? me.place : '–';
    this.el.placeOf.textContent = '/' + (r.phase === 'lobby' ? game.cars.filter(c => !c.hidden).length : game.cars.length);
    const km = (x) => fmtDec(x / 1000);
    const laps = r.laps;
    const lapTxt = laps > 1 ? t('VARV {a}/{b}', { a: Math.min(laps, Math.max(1, me.lap + 1)), b: laps }) : `${km(Math.max(0, me.prog))} / ${km(r.dist)} km`;
    this.el.lap.textContent = racing ? (me.finished ? t('I MÅL') : lapTxt) : t(r.phase === 'lobby' ? 'LOBBY' : r.phase === 'podium' ? 'PRISUTDELNING' : 'STARTGRID');
    if (racing && laps > 1 && me.lap + 1 !== this.lastLap) {
      if (this.lastLap && me.lap + 1 > this.lastLap && me.lap + 1 <= laps) this.flash(me.lap + 1 === laps ? 'SISTA VARVET!' : t('VARV {n}', { n: me.lap + 1 }));
      this.lastLap = me.lap + 1;
    }
    if (!racing) this.lastLap = 0;
    this.el.timer.textContent = racing ? fmt(me.finished ? me.finishT : r.raceT) : '0:00.00';
    this.el.health.style.width = Math.max(0, me.health) + '%';
    this.el.health.style.background = me.health > 60 ? '#5bff7a' : me.health > 30 ? '#ffc23a' : '#ff3b3b';
    this.el.boost.classList.toggle('on', !!me.drafting && r.phase === 'race');
    // fartbonus: ju längre bak, desto högre toppfart
    const bonus = r.phase === 'race' && !me.finished ? Math.round(me.veh.vmax * 3.6 - CONF.BASE_KMH) : 0;
    const bt = bonus > 2 ? t('+{n} km/h bakifrån', { n: bonus }) : (r.phase === 'race' && me.place === 1 && !me.finished ? t('LEDARE – långsammast') : '');
    // vid platsen (u7: förut långt bort under tiden, där ingen såg varför man gick fortare)
    const pb = this.pbEl ||= document.getElementById('pbonus');
    if (pb && pb.textContent !== bt) pb.textContent = bt;
    // räddningar (R) kvar
    if (this.el.saves) {
      const n = me.saves ?? CONF.SAVES;
      const st = r.phase === 'race' ? `${t('R-RÄDDNINGAR')} <b class="${n ? '' : 'none'}">${'●'.repeat(n)}${'○'.repeat(Math.max(0, CONF.SAVES - n))}</b>` : '';
      if (this.savesKey !== st) {
        this.savesKey = st; this.el.saves.innerHTML = st;
        // prickarna på R-knappen (pekskärmen)
        const rd = document.querySelector('#treset .rdots');
        if (rd) { rd.textContent = r.phase === 'race' ? '●'.repeat(n) + '○'.repeat(Math.max(0, CONF.SAVES - n)) : ''; rd.classList.toggle('none', !n); }
      }
    }
    // R-mätaren: på taket alltid, efter luftfärd bara när man nyss försökt trycka R
    // a2: vraket syns med nedräkning, så man vet att bilen kommer tillbaka och när
    const vcd = this.vrakEl ||= document.getElementById('vrakcd');
    if (vcd) {
      const vis = me.wrecked && (r.phase === 'race' || r.phase === 'lobby');
      if (vis && this.vrakT == null) this.vrakT = performance.now();
      if (!vis) this.vrakT = null;
      vcd.classList.toggle('hidden', !vis);
      if (vis) {
        const n = Math.max(1, Math.ceil(CONF.WRECK_T - (performance.now() - this.vrakT) / 1000));
        const txt = t('Tillbaka om {n}…', { n });
        if (vcd.lastChild.textContent !== txt) { vcd.lastChild.textContent = txt; vcd.classList.remove('puls'); void vcd.offsetWidth; vcd.classList.add('puls'); }
      }
    }
    if (this.el.flipm) {
      const ft = me.flipT || 0, upside = me.rstate === 2, air = me.rstate === 1;
      const tried = game.time - (me.rTry ?? -9) < 2.5;
      const show = !me.wrecked && (r.phase === 'race' || r.phase === 'lobby') &&
        ((upside && ft > 0.15) || (tried && (air || me.lockT > 0)));
      this.el.flipm.classList.toggle('hidden', !show);
      if (show) {
        const k = upside ? Math.min(1, ft / CONF.FLIP_WAIT) : air ? 0 : 1 - (me.lockT || 0) / CONF.AIR_LOCK;
        this.el.flipbar.style.width = (k * 100).toFixed(0) + '%';
        const head = t(upside ? 'PÅ TAKET' : air ? 'I LUFTEN' : 'R LÅST EFTER HOPPET');
        const headEl = this.el.flipm.firstElementChild; if (headEl && headEl.textContent !== head) headEl.textContent = head;
        const txt = t(air ? 'I luften…' : k >= 1 ? 'Tryck R!' : 'Vänta…');
        if (this.el.fliptxt.textContent !== txt) { this.el.fliptxt.textContent = txt; this.el.fliptxt.classList.toggle('go', k >= 1); }
      }
    }
    this.updateMates(game, racing);
    this.updateWeapon(game);
    // E-knappen: traktorns skopa och specialförmågorna (pekskärm: knapp, dator: mätare över vapnet)
    const tk = this.tk ||= document.getElementById('tk'), sp = this.sp ||= document.getElementById('spslot');
    const lab = t(SPECIAL_KNAPP[me.veh.T?.id || me.spec?.kind || 'stock'] || ''), tank = me.veh.T?.special ? Math.round((me.veh.tank ?? 1) * 100) : -1;
    const sk = lab + tank;
    if (sk !== this.spKey) {
      this.spKey = sk;
      if (tk) {
        tk.classList.toggle('hidden', !lab); tk.textContent = lab;
        tk.style.background = tank < 0 ? '' : `linear-gradient(to top, rgba(79,195,255,.6) ${tank}%, rgba(0,0,0,.3) ${tank}%)`;
      }
      if (sp) {
        sp.classList.toggle('hidden', tank < 0);
        if (tank >= 0) { sp.querySelector('.sn').textContent = lab; sp.querySelector('b').style.width = tank + '%'; sp.classList.toggle('full', tank >= 99); }
      }
    }
  }

  // glasskulan träffade: rutan kladdas ner en stund (tonar bort)
  splat() {
    const el = this.spl ||= document.getElementById('splat');
    if (!el) return;
    const cols = ['#ff9ec7', '#7a4a2b', '#fff3c4', '#ff5fa2', '#9fe3c0'];
    el.innerHTML = Array.from({ length: 7 }, (_, i) => `<i style="left:${4 + Math.random() * 72}%;top:${4 + Math.random() * 62}%;width:${16 + Math.random() * 22}vmin;height:${14 + Math.random() * 20}vmin;background:${cols[i % cols.length]};transform:rotate(${Math.round(Math.random() * 360)}deg)"></i>`).join('');
    el.style.transition = 'none'; el.style.opacity = '1'; el.classList.remove('hidden');
    clearTimeout(this.splT);
    this.splT = setTimeout(() => { el.style.transition = 'opacity 1.3s'; el.style.opacity = '0'; }, 1500);
  }

  // Vapnet man har (nere i mitten): ruletten snurrar när man kört genom en låda
  updateWeapon(game) {
    const el = this.ws ||= document.getElementById('wslot'), tw = this.tw ||= document.getElementById('tw');
    if (!el) return;
    const me = game.me, cli = game.mode === 'client';
    const code = cli ? (me.wcode || 0) : me.rollT > 0 ? -1 : me.weapon ? WIDS.indexOf(me.weapon.id) + 1 : 0;
    const ammo = cli ? me.wammo : me.weapon?.ammo;
    let key = 'none', ic = '', nm = '';
    // (tål konstiga värden: simuleringsverktygen kör utan klocka, en gäst kan få en kod från en annan version)
    if (code === -1) { const n = WIDS.length, id = WIDS[((Math.floor((game.time || 0) * 14) % n) + n) % n]; ic = WEAPONS[id].ikon; nm = '…'; key = 'roll' + id; }
    else if (code > 0 && WEAPONS[WIDS[code - 1]]) { const W = WEAPONS[WIDS[code - 1]]; ic = W.ikon; nm = t(W.namn) + (ammo > 1 ? ' ×' + ammo : ''); key = ic + nm; }
    if (key === this.wKey) return;
    this.wKey = key;
    el.classList.toggle('hidden', code === 0); el.classList.toggle('roll', code === -1);
    el.querySelector('.wi').textContent = ic; el.querySelector('.wn').textContent = nm;
    if (tw) { tw.classList.toggle('hidden', code <= 0); if (code > 0) tw.textContent = ic; }   // pekknappen visar vapnet
  }

  // Lobbypanelen: rumskod, vilka som är med, redo, start
  updateLobby(game) {
    if (!this.el.lobby) return;
    const info = game.race.phase === 'lobby' ? game.lobbyInfo : null;
    this.el.lobby.classList.toggle('hidden', !info || !game.me);
    document.body.classList.toggle('inlobby', !!(info && game.me));        // minikartan skymde STARTA-knappen
    if (!info || !game.me) return;
    const myId = game.me.id, isHost = game.mode === 'host';
    const players = info.players || [];
    const mine = players.find(p => p.id === myId);
    const gp = info.gp;
    const key = JSON.stringify(players) + isHost + JSON.stringify(gp);
    if (key !== this.lobbyKey) {
      this.lobbyKey = key;
      this.el.lroom.textContent = info.pub ? t('ÖPPET RACE') : t(gp ? '🏆 GRAND PRIX · RUM {rum}' : 'RUM {rum}', { rum: info.room });
      // Grand Prix: värden väljer hur många banor (de slumpas när man startar)
      // eget rum: värden väljer vanligt race eller Grand Prix
      const mode = info.pub ? '' : `<div class="lmode"><button data-gpmode="0" class="${gp ? '' : 'on'}" ${isHost ? '' : 'disabled'}>🏁 RACE</button><button data-gpmode="1" class="${gp ? 'on' : ''}" ${isHost ? '' : 'disabled'}>🏆 GRAND PRIX</button></div>`;
      this.el.ltrack.innerHTML = mode + (gp
        ? `<div class="gpn">${t('Antal banor (slumpad ordning)')}</div><div class="gprow">` + [[3, '3'], [5, '5'], [8, '8'], [0, t('ALLA {n}', { n: TRACKS.length })]].map(([n, txt]) =>
          `<button data-gpn="${n}" class="${gp.count === n ? 'on' : ''}" ${isHost ? '' : 'disabled'}>${txt}</button>`).join('')
          + `</div><div class="gpn">${t('Varv per bana')}</div><div class="gprow">` + [2, 3, 4, 5, 6].map(n =>
          `<button data-gpl="${n}" class="${(gp.laps || 2) === n ? 'on' : ''}" ${isHost ? '' : 'disabled'}>${n}</button>`).join('') + '</div>'
        : this.trackButtons(info.track, isHost, info.laps));
      this.el.lstart.textContent = t(gp ? 'STARTA GRAND PRIX' : 'STARTA RACE');
      this.el.lshare.textContent = info.pub ? t('Alla som trycker SPELA hamnar här') : t('Kompisarna trycker GÅ MED I RUM och skriver {rum}', { rum: info.room });
      this.el.lplayers.innerHTML = players.map(p => `<div class="lp${p.ready ? ' ready' : ''}${p.id === myId ? ' me' : ''}">
        <span class="chip" style="background:linear-gradient(135deg,${esc(p.c1)} 55%,${esc(p.c2)} 55%)">${esc(String(p.nr ?? ""))}</span>
        <span class="nm">${esc(p.name)}${p.host ? ` <span class="host">${t('värd')}</span>` : ''}<span class="gear">${(p.gear || []).map(g => GEAR[g]?.ikon || '').join('')}</span></span>
        <span class="rd">${t(p.ready ? 'REDO ✓' : 'väntar…')}</span></div>`).join('');
      this.el.lready.classList.toggle('on', !!mine?.ready);
      this.el.lready.textContent = t(mine?.ready ? 'REDO ✓' : 'REDO');
      this.el.lstart.classList.toggle('hidden', !isHost);
    }
    const n = players.length;
    let tt;
    if (info.readyT != null) tt = t('Alla är redo — start om {s}', { s: Math.max(1, Math.ceil(info.readyT)) });
    else if (info.pub && info.t > 0) tt = t('Startar av sig själv om {s} s', { s: Math.ceil(info.t) });
    else if (isHost) tt = t(n > 1 ? (gp ? 'Tryck STARTA GRAND PRIX när alla är här' : 'Tryck STARTA RACE när alla är här') : 'Väntar på kompisar… eller starta direkt');
    else tt = t('Väntar på att värden startar…');
    if (this.el.ltimer.textContent !== tt) this.el.ltimer.textContent = tt;
  }

  // Kompisarna (riktiga spelare) med placering och avstånd — uppe till höger
  updateMates(game, racing) {
    if (!this.el.mates) return;
    const me = game.me;
    const humans = game.cars.filter(c => game.isHuman(c) || c === me);
    let html = '';
    if (racing && humans.length > 1) {
      const rows = humans.slice().sort((a, b) => (a.place || 99) - (b.place || 99)).map(c => {
        const gap = c === me ? '' : (() => { const d = Math.round((c.prog || 0) - (me.prog || 0)); const km = Math.abs(d) >= 1000 ? fmtDec(Math.abs(d) / 1000) + ' km' : Math.abs(d) + ' m'; return (d >= 0 ? '+' : '−') + km; })();
        return `<div class="m${c === me ? ' me' : ''}"><span class="chip" style="background:${esc(c.spec?.colors?.[0] || '#888')}"></span><span>${esc(c.name)}</span><span class="g">${c.finished ? t('I MÅL') : gap}</span><span class="p">${c.place || '–'}</span></div>`;
      }).join('');
      html = `<div class="mh">${t('KOMPISAR')}</div>${rows}`;
    }
    if (this.matesKey !== html) { this.matesKey = html; this.el.mates.innerHTML = html; }
  }

  // banval: värden får knappar, gästerna ser vilken bana det blir
  trackButtons(cur, canPick, laps) {
    const list = this.tracks || [];
    if (!canPick) { const tr = list.find(x => x.id === cur); return tr ? `<span class="tcur">${t('BANA:')} <b>${esc(t(tr.namn))}</b> · ${varv(laps)}</span>` : ''; }
    return list.map(tr => { const [ik, fg] = BANSTIL[tr.id] || ['🏁', '#57b5ff'];
      return `<button class="tbt${tr.id === cur ? ' on' : ''}" data-track="${tr.id}" title="${esc(t(tr.besk))}" style="--tc:${fg}"><span class="te">${ik}</span><b>${esc(t(tr.namn))}</b><i>${varv(this.game?.snabb ? 1 : tr.laps || 1)}</i>${nyBana(tr) ? `<em class="tny">${t('NY')}</em>` : ''}</button>`; }).join('');
  }

  drawMap(game) {
    const c = this.mapCtx, T = game.track, k = this.mapK;
    const W = this.mapW, H = this.mapH;
    if (!this.mapBase) {
      const b = T.bounds, pad = 14;
      const sc = Math.min((W - pad * 2) / (b.maxX - b.minX), (H - pad * 2) / (b.maxZ - b.minZ));
      this.mapTf = (x, z) => [pad + (x - b.minX) * sc + ((W - pad * 2) - (b.maxX - b.minX) * sc) / 2, pad + (z - b.minZ) * sc + ((H - pad * 2) - (b.maxZ - b.minZ) * sc) / 2];
      const off = document.createElement('canvas'); off.width = Math.round(W * k); off.height = Math.round(H * k);
      const o = off.getContext('2d');
      o.scale(k, k);
      o.strokeStyle = 'rgba(255,255,255,0.9)'; o.lineWidth = 5; o.lineJoin = 'round';
      o.beginPath();
      for (let i = 0; i <= T.N; i += 4) { const [x, y] = this.mapTf(T.px[i % T.N], T.pz[i % T.N]); i ? o.lineTo(x, y) : o.moveTo(x, y); }
      o.closePath(); o.stroke();
      const [sx, sy] = this.mapTf(T.px[0], T.pz[0]);
      o.fillStyle = '#111'; o.fillRect(sx - 2, sy - 7, 4, 14);
      this.mapBase = off;
    }
    c.clearRect(0, 0, W, H);
    c.drawImage(this.mapBase, 0, 0, W, H);
    for (const car of game.cars) {
      if (car.hidden) continue;
      const [x, y] = this.mapTf(car.veh.pos.x, car.veh.pos.z);
      c.fillStyle = car.isPlayer ? '#ffe23a' : (car.wrecked ? '#ff5b3b' : '#5b8cff');
      c.beginPath(); c.arc(x, y, car.isPlayer ? 5 : 3, 0, Math.PI * 2); c.fill();
      if (car.isPlayer) { c.strokeStyle = '#111'; c.lineWidth = 1.5; c.stroke(); }
    }
  }

  showResults(results, game = this.game) {
    this.lastRes = results;
    const gp = game?.gp;
    const inGP = gp?.on && gp.order?.length && gp.stage !== 'lobby';
    const rows = results.slice(0, inGP ? 10 : 20).map((r, i) => `<tr style="--i:${i}" class="${r.place <= 3 ? 'p' + r.place : ''}${r.isPlayer ? ' me' : ''}"><td>${r.place}</td><td>${esc(r.name)}</td><td>${r.time != null ? fmt(r.time) : '—'}</td><td>${r.kos ? '💥'.repeat(Math.min(5, r.kos)) : ''}</td></tr>`).join('');
    // knapparna efter loppet (rapporten 19 dec, u1): KÖR IGEN (bara den som styr loppet), GARAGE och MENY.
    // main.js sätter hud.onResKnapp. Den egna placeringen står i rubriken, så den syns utan att dra.
    const mig = results.find(r => r.isPlayer);
    const styr = !game || game.mode !== 'client';
    const knappar = this.onResKnapp ? `<div class="resknappar">${styr ? `<button class="big rk-igen" data-rk="igen">${this.igenTxt || t('KÖR IGEN')}</button>` : `<span class="rk-vanta">${t('Värden startar nästa lopp')}</span>`}<button class="rk-garage" data-rk="garage">🔧 ${t('GARAGE')}</button><button class="rk-meny" data-rk="meny">☰ ${t('MENY')}</button></div>` : '';
    let html = `<h2>${t('RESULTAT')}${inGP ? ' — ' + esc(t(game.track.namn)) : ''}${mig ? ` <span class="resplats">${esc(t('{n} av {m}', { n: ordning(mig.place), m: results.length }))}</span>` : ''}</h2>${this.karriarHtml || ''}${this.payout || ''}${knappar}<table class="restab"><tr><th>#</th><th>${t('Förare')}</th><th>${t('Tid')}</th><th>${t('Utslagna')}</th></tr>${rows}</table>`;
    // Grand Prix-tabellen under racets resultat
    if (inGP) {
      const medal = ['🥇', '🥈', '🥉'];
      const tab = (gp.table || []).map((r, i) => `<tr class="${game.me && r.id === game.me.id ? 'me' : ''}"><td class="pl">${medal[i] || i + 1}</td><td>${esc(r.name)}</td><td><b>${r.pts}</b> p</td><td>${r.last ? '+' + r.last : ''}</td></tr>`).join('');
      const next = gp.order[gp.idx + 1];
      const nx = next ? t('Nästa: {n}', { n: esc(t((TRACKS.find(x => x.id === next) || {}).namn || next)) }) : t('🏆 Sista banan klar — prisutdelning!');
      html += `<div class="gpt"><h3>${t('GRAND PRIX · efter bana {a} av {b}', { a: gp.idx + 1, b: gp.order.length })}</h3><table>${tab}</table><div class="nx">${nx}</div></div>`;
    }
    // a4: rutan glider in och raderna kommer en i taget – bara första gången, inte när GP-poängen ritar om
    const ny = this.el.results.classList.contains('hidden');
    this.el.results.innerHTML = html;
    if (ny) { const el = this.el.results; el.classList.remove('inglid'); void el.offsetWidth; el.classList.add('inglid'); clearTimeout(this.glidT); this.glidT = setTimeout(() => el.classList.remove('inglid'), 3500); }
    this.raknaKr();
    if (!this.el.results.onclick) this.el.results.onclick = (e) => { const b = e.target.closest('[data-rk]'); if (b) this.onResKnapp?.(b.dataset.rk); };
    this.el.results.classList.remove('hidden');
    this.tavla();
  }
  // resultat/prisutdelning syns → toasts göms (klass i stället för #hud:has(…): :has på #hud räknade om
  // stilen för hela HUD:en vid varje textändring – halverade bildtakten med två spelare på samma dator)
  tavla() {
    const fin = this.gpF ||= document.getElementById('gpfinal');
    this.el.hud.classList.toggle('tavla', !this.el.results.classList.contains('hidden') || (!!fin && !fin.classList.contains('hidden')));
  }
  // Grand Prix-läget ändrades (poäng kom efter resultatet): rita om
  gpChanged(game) {
    this.game = game; this.lobbyKey = '';
    if (this.lastRes && !this.el.results.classList.contains('hidden')) this.showResults(this.lastRes, game);
  }
  // prisutdelningen: de tre bästa med pokaler + resten
  updateGP(game) {
    const fin = this.gpF ||= document.getElementById('gpfinal'), badge = this.gpB ||= document.getElementById('gpb');
    const gp = game.gp, ph = game.race.phase;
    if (badge) {
      const txt = gp?.on && gp.order?.length && (ph === 'grid' || ph === 'count' || ph === 'race') ? t('🏆 GRAND PRIX · BANA {a}/{b}', { a: gp.idx + 1, b: gp.order.length }) : '';
      if (badge.textContent !== txt) { badge.textContent = txt; badge.classList.toggle('hidden', !txt); }
    }
    if (!fin) return;
    if (ph === 'podium' && !this.el.results.classList.contains('hidden')) this.hideResults();
    const show = ph === 'podium' && gp?.table?.length;
    const key = show ? JSON.stringify(gp.table) : '';
    if (key === this.finKey) return;
    this.finKey = key;
    fin.classList.toggle('hidden', !show);
    this.tavla();
    if (!show) return;
    const medal = ['🥇', '🥈', '🥉'], T = gp.table;
    const pod = [1, 0, 2].filter(i => T[i]).map(i => `<div>${medal[i]} ${esc(T[i].name)}<span>${t('{p} poäng · {w} segrar', { p: T[i].pts, w: T[i].wins })}</span></div>`).join('');
    const rest = T.slice(3).map((r, i) => `${i + 4}. ${esc(r.name)} ${r.pts} p`).join(' · ');
    fin.innerHTML = `<h2>${t('🏆 {n} VANN GRAND PRIX!', { n: esc(T[0].name) })}</h2><div class="pod">${pod}</div>${rest ? `<div class="rest">${rest}</div>` : ''}`;
  }

  hideResultsGP() { this.lastRes = null; }
  hideResults() { this.el.results.classList.add('hidden'); this.lastRes = null; this.payout = ''; this.karriarHtml = '';   // raden (karriär, dagens, liga) sätts om efter varje lopp
    this.tavla(); }
  // s2: karriärens rad (stjärnor, cup) överst i resultatet
  setKarriar(html) {
    this.karriarHtml = html;
    const r = this.el.results;
    r.querySelector('.kres')?.remove();
    if (html && !r.classList.contains('hidden')) r.querySelector('h2')?.insertAdjacentHTML('afterend', html);
    const b = r.querySelector('.rk-igen'); if (b) b.textContent = this.igenTxt || t('KÖR IGEN');
  }
  // utbetalningen efter racet (js/appui.js efterRace): överst i resultatet, under rubriken
  setPayout(html) {
    this.payout = html;
    const r = this.el.results;
    if (r.classList.contains('hidden')) return;
    r.querySelector('.payout')?.remove();
    r.querySelector('h2')?.insertAdjacentHTML('afterend', html);
    this.raknaKr();
  }
  // a4: vinsten räknas upp, myntet flyger till saldot och saldot räknas upp när det landar. En gång per lopp.
  raknaKr() {
    const r = this.el.results, pot = r.querySelector('.pot .ptal[data-kr]'), sal = r.querySelector('.pos .ptal[data-kr]');
    if (!pot || !sal || r.classList.contains('hidden')) return;
    const nyckel = pot.dataset.kr + '/' + sal.dataset.kr;
    const kr = +pot.dataset.kr, slut = +sal.dataset.kr, fran = +sal.dataset.fran;
    if (this.raknat === nyckel || matchMedia('(prefers-reduced-motion: reduce)').matches) { pot.textContent = fmtTal(kr); sal.textContent = fmtTal(slut); return; }
    this.raknat = nyckel;
    const T0 = performance.now(), upp = 900, start = 350, flyg = 650;
    const ease = (x) => 1 - (1 - x) ** 3;
    pot.textContent = '0'; sal.textContent = fmtTal(fran);
    let flog = false;
    const steg = (now) => {
      const p = this.el.results.querySelector('.pot .ptal'), b = this.el.results.querySelector('.pos .ptal');
      if (!p || !b || this.raknat !== nyckel) return;
      const x = Math.min(1, Math.max(0, (now - T0 - start) / upp));
      p.textContent = fmtTal(kr * ease(x));
      if (x >= 1 && !flog) { flog = true; this.flygMynt(p, b, flyg); }
      if (flog) { const y = Math.min(1, Math.max(0, (now - T0 - start - upp - flyg * 0.7) / 500)); b.textContent = fmtTal(fran + (slut - fran) * ease(y)); if (y >= 1) { b.parentElement.classList.add('poppa'); return; } }
      requestAnimationFrame(steg);
    };
    requestAnimationFrame(steg);
  }
  flygMynt(fran, till, ms) {
    const a = fran.getBoundingClientRect(), b = till.getBoundingClientRect();
    for (let k = 0; k < 6; k++) {
      const m = document.createElement('i'); m.className = 'mynt flygmynt';
      m.style.cssText = `left:${a.left + a.width / 2}px;top:${a.top + a.height / 2}px`;
      document.body.appendChild(m);
      const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2);
      m.animate([{ transform: 'translate(-50%,-50%) scale(1.3)', opacity: 1 }, { transform: `translate(calc(-50% + ${dx * 0.5}px), calc(-50% + ${dy * 0.5 - 40 - k * 6}px)) scale(1.1)`, opacity: 1, offset: 0.5 }, { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.7)`, opacity: 0.9 }],
        { duration: ms, delay: k * 60, easing: 'ease-in', fill: 'both' }).onfinish = () => m.remove();
    }
  }
}

// banvalet: ikon och temafärg per bana (kortens vänsterkant och ton)
const BANSTIL = {
  snoberget: ['🏔️', '#9fdcff'], hoppbacken: ['🎿', '#57b5ff'], vulkan: ['🌋', '#ff5a2a'], oken: ['🏜️', '#f2b54a'], stad: ['🌃', '#8f6bff'],
  is: ['🧊', '#7fe9ff'], djungel: ['🌴', '#3fd46e'], mane: ['🌙', '#cfd3ee'], strand: ['🏖️', '#ffd84a'], host: ['🍂', '#ff8a2a'],
  spoke: ['👻', '#9cff57'], godis: ['🍭', '#ff6ac1'], neon: ['🕹️', '#ff3df0'], bakgata: ['🧱', '#ff9a4a'], skrot: ['🚧', '#c8a040'],
};
// s6: «NY» på banknappen i två veckor efter att banan kom
const nyBana = (tr) => tr.ny && Date.now() - Date.parse(tr.ny) < 14 * 864e5;
function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
