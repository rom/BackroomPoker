// Language flags, drawn as SVG and served as blob URLs (CSP-safe).

const SVG = {
  // Sweden: 16:10, Nordic cross offset towards the hoist
  sv: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 10">
    <rect width="16" height="10" fill="#006aa7"/>
    <rect x="5" width="2" height="10" fill="#fecc02"/>
    <rect y="4" width="16" height="2" fill="#fecc02"/></svg>`,
  // English: the Union Jack (60x30)
  en: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 30">
    <clipPath id="s"><path d="M0,0 v30 h60 v-30 z"/></clipPath>
    <clipPath id="t"><path d="M30,15 h30 v15 z v15 h-30 z h-30 v-15 z v-15 h30 z"/></clipPath>
    <g clip-path="url(#s)">
      <path d="M0,0 v30 h60 v-30 z" fill="#012169"/>
      <path d="M0,0 L60,30 M60,0 L0,30" stroke="#fff" stroke-width="6"/>
      <path d="M0,0 L60,30 M60,0 L0,30" clip-path="url(#t)" stroke="#c8102e" stroke-width="4"/>
      <path d="M30,0 v30 M0,15 h60" stroke="#fff" stroke-width="10"/>
      <path d="M30,0 v30 M0,15 h60" stroke="#c8102e" stroke-width="6"/>
    </g></svg>`,
};

const cache = new Map();

/** URL of the flag image for a language id ('en', 'sv'). */
export function flagURL(id) {
  if (!cache.has(id)) {
    const svg = SVG[id] || SVG.en;
    cache.set(id, URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })));
  }
  return cache.get(id);
}
