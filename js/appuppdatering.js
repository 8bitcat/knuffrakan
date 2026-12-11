// Självuppdatering i iPhone-appen (Capacitor + @capgo/capacitor-updater i manuellt läge, som Kurvkungen och Jupiter Incident):
//   1. version.json på webben (GitHub Pages) säger vilken spelversion som gäller, vilket paket och dess sha256.
//   2. Är den nyare än den som körs hämtas paketet (app-paket/knuffrakan-<V>.zip, också på Pages) i bakgrunden.
//   3. next({ id }) byter till det vid NÄSTA start. Sparningen (localStorage) ligger kvar. Appen går aldrig bakåt.
// notifyAppReady måste komma inom 15 s efter start (appReadyTimeout), annars rullar Capgo tillbaka till förra paketet –
// anropa därför startaAppuppdatering() tidigt när spelet startar. På webben gör modulen ingenting.
// Släpp en ny version: node tools/slapp.mjs 0.27.0 "Vad som är nytt".
import { VERSION } from './config.js?v=36';

const UPD = (() => { try { return window.Capacitor?.isNativePlatform?.() ? window.Capacitor.Plugins?.CapacitorUpdater || null : null; } catch { return null; } })();
const WEBB = 'https://8bitcat.github.io/knuffrakan/';
const nyare = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };

// Versionsraden (t.ex. längst ner på startskärmen): spelversion, appens version och vilket paket som körs.
let vantar = null;
const lyssnare = new Set();
const meddela = () => lyssnare.forEach((f) => { try { f(); } catch { /* ok */ } });
export function vidAppinfo(f) { lyssnare.add(f); return () => lyssnare.delete(f); }
export async function appinfo() {
  const info = { spel: VERSION, app: null, paket: null, vantar };
  if (!UPD) return info;
  try { const c = await UPD.current(); info.app = c?.native || null; info.paket = c?.bundle?.id === 'builtin' ? 'builtin' : c?.bundle?.version || null; } catch { /* ok */ }
  return info;
}

let letar = false;
async function leta() {
  if (letar) return;
  letar = true;
  try {
    const r = await fetch(WEBB + 'version.json?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) return;
    const { version: v, zip, sha256 } = await r.json();
    if (!v || !zip || !/^[0-9a-f]{64}$/.test(sha256 || '') || !nyare(v, VERSION)) return;
    const lista = (await UPD.list())?.bundles || [];
    let paket = lista.find((b) => b.version === v && b.status !== 'error');
    if (!paket) paket = await UPD.download({ url: WEBB + zip, version: v, checksum: sha256 });
    if (paket?.id) { await UPD.next({ id: paket.id }); vantar = v; meddela(); }
  } catch (e) { console.warn('appuppdatering:', e?.message || e); } finally { letar = false; }
}

// Anropas en gång vid start (i appen och på webben – på webben händer ingenting).
export function startaAppuppdatering() {
  if (!UPD) return;
  try { UPD.notifyAppReady(); } catch { /* ok */ }
  setTimeout(leta, 3000);
  // kolla igen när appen kommer tillbaka från bakgrunden
  document.addEventListener('visibilitychange', () => { if (!document.hidden) leta(); });
}

// Nätet säger att någon har en nyare version (net.js 'old' / main.js): leta direkt i stället för att ladda om sidan
// (i appen finns ingen ny kod att ladda om till förrän paketet hämtats). Ger true när ett paket väntar på omstart.
export const harAppuppdatering = () => !!UPD;
export async function letaNu() { if (!UPD) return false; await leta(); return !!vantar; }
if (typeof window !== 'undefined') window.__knuffAppUpdate = letaNu;
