// «Fler spel från 8bitcat»: reservlistan i appen (js/flerspel-lista.js) och ikonerna (img/flerspel/<id>.jpg, 120 px),
// så att rutan fungerar utan nät. Den riktiga listan hämtas av js/flerspel8.js från appar.8bitcat.io när nätet finns.
//   node tools/flerspel-hamta.mjs      (kör före ett släpp när en ny app har gått live)
import fs from 'fs';
const r = await fetch('https://appar.8bitcat.io/flerspel?land=us&app=backstreet&utan=io.eightbitcat.knuffrakan');
const j = await r.json();
const ut = [];
for (const a of j.appar) {
  if (a.bundle === 'io.eightbitcat.knuffrakan') continue;
  const fil = `img/flerspel/${a.id}.jpg`;
  if (!fs.existsSync(fil) && a.ikon) {
    const b = await fetch(a.ikon.replace(/\/\d+x\d+bb\.(jpg|png)$/, '/120x120bb.jpg'));
    if (b.ok) fs.writeFileSync(fil, Buffer.from(await b.arrayBuffer()));
  }
  ut.push({ id: a.id, bundle: a.bundle, namn: a.namn, genre: a.genre, ikon: fs.existsSync(fil) ? fil : '', url: `https://apps.apple.com/app/id${a.id}?pt=129555837&ct=backstreet-flerspel&mt=8` });
}
fs.writeFileSync('js/flerspel-lista.js', `// «Fler spel från 8bitcat»: reservlistan när appar.8bitcat.io inte svarar och inget finns sparat (spelaren saknar nät).
// Skriven av tools/flerspel-hamta.mjs ${j.t.slice(0, 10)} (${ut.length} spel som är ute i App Store). Ikonerna ligger i img/flerspel/.
export const FLERSPEL_RESERV = [
${ut.map((a) => '  ' + JSON.stringify(a)).join(',\n')},
];
`);
console.log(`✓ ${ut.length} spel, ${fs.readdirSync('img/flerspel').length} ikoner`);
