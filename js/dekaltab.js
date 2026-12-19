// Klistermärkena (s7): fyra samlingar om sex. Bara tabellen, utan andra importer, så att lacken (livery.js)
// kan rita märket utan att dra in spelets andra delar. Logiken (få, samla, lacken) finns i js/dekaler.js.
export const SAMLINGAR = [
  { id: 'gata', namn: 'GATAN', lack: 'graffiti', dekaler: [['flamma', '🔥'], ['skalle', '💀'], ['blixt', '⚡'], ['flagga', '🏁'], ['dack', '🛞'], ['kon', '🚧']] },
  { id: 'djur', namn: 'DJUREN', lack: 'tiger', dekaler: [['rav', '🦊'], ['bjorn', '🐻'], ['orn', '🦅'], ['varg', '🐺'], ['haj', '🦈'], ['drake', '🐉']] },
  { id: 'rymd', namn: 'RYMDEN', lack: 'galax', dekaler: [['raket', '🚀'], ['ufo', '🛸'], ['planet', '🪐'], ['stjarna', '⭐'], ['komet', '☄️'], ['alien', '👽']] },
  { id: 'kalas', namn: 'KALASET', lack: 'konfetti', dekaler: [['small', '🎉'], ['pizza', '🍕'], ['munk', '🍩'], ['gitarr', '🎸'], ['krona', '👑'], ['diamant', '💎']] },
];
export const DEKAL = {};
for (const s of SAMLINGAR) for (const [id, e] of s.dekaler) DEKAL[id] = { id, e, samling: s.id };
export const EMOJI_FONT = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
