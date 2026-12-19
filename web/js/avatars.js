/**
 * BackroomPoker – procedural illustrated avatar portraits.
 *
 * avatarSVG({ seed }) returns a complete <svg viewBox="0 0 200 200"> head-and-shoulders
 * portrait. Output is deterministic for a seed; the 16 table characters (and 'player')
 * use hand-tuned specs, other seeds are randomised. Any spec field can be overridden
 * through `spec.style` (e.g. { seed:'x', style:{ hat:'fedora', glasses:'sun' } }).
 * No style attributes or <style> elements are emitted (CSP friendly) and every
 * gradient id is unique per generated SVG.
 */

const n = (v) => Math.round(v * 100) / 100;
let uidCounter = 0;
const uid = () => `bpav${(++uidCounter).toString(36)}_`;

/* ---------- colour helpers ---------- */

function hex(c) {
  if (typeof c !== 'string') return '#888888';
  if (/^#[0-9a-f]{6}$/i.test(c)) return c.toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(c)) return `#${c[1]}${c[1]}${c[2]}${c[2]}${c[3]}${c[3]}`.toLowerCase();
  return '#888888';
}
function mix(a, b, t) {
  const pa = parseInt(hex(a).slice(1), 16);
  const pb = parseInt(hex(b).slice(1), 16);
  const ch = (s) => Math.round(((pa >> s) & 255) + ((((pb >> s) & 255) - ((pa >> s) & 255)) * t));
  return `#${((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1)}`;
}
const lt = (c, t) => mix(c, '#ffffff', t);
const dk = (c, t) => mix(c, '#000000', t);

const stopList = (stops) =>
  stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a !== undefined ? ` stop-opacity="${a}"` : ''}/>`).join('');
const lin = (id, stops, x1 = 0, y1 = 0, x2 = 0, y2 = 1) =>
  `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stopList(stops)}</linearGradient>`;
const rad = (id, stops, cx = 0.5, cy = 0.5, r = 0.5, fx, fy) =>
  `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}"${fx !== undefined ? ` fx="${fx}" fy="${fy}"` : ''}>${stopList(stops)}</radialGradient>`;

/* ---------- deterministic randomness ---------- */

function rng(seed) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (r, arr) => arr[Math.floor(r() * arr.length) % arr.length];

/* ---------- palettes ---------- */

const SKINS = ['#fbe0cc', '#f5cfb0', '#eab994', '#d9a077', '#c28559', '#a56a43', '#87522f', '#6a3d22', '#4f2c18'];
const HAIRS = ['#16110d', '#2b1d14', '#4a2f1c', '#6e4527', '#9a6233', '#c58b45', '#e2c07a', '#b3482b', '#8d8d8d', '#d8d4cc'];
const EYES = ['#3b2516', '#5a3a1f', '#2f5d8a', '#3d7a4f', '#6b7b8c', '#4a3020'];
const CLOTHES = ['#1f2a44', '#3b1f2b', '#2d4a3e', '#5a2a27', '#2c2c34', '#6b4f2a', '#274b6d', '#5b3a6e', '#7a1f2b', '#384048'];
const BGS = [
  ['#3a5f8a', '#14233a'], ['#7a3a3a', '#2a1010'], ['#3f6b4f', '#132519'], ['#6b5a8a', '#211a33'],
  ['#8a6a3a', '#2e2110'], ['#3a7a7a', '#0f2626'], ['#8a4a6b', '#2a1020'], ['#55606e', '#1a1e24'],
];

/* ---------- hand-tuned characters ---------- */

const NAMED = {
  lou: { skin: '#eab994', hair: '#4a2f1c', hairStyle: 'short', eyes: '#3d7a4f', facial: 'stubble', hat: 'visor', hatColor: '#1f8a4c', outfit: 'vest', clothes: '#2d5a3e', shirt: '#f4efe6', tie: 'bowtie', tieColor: '#b3202a', expression: 'grin', bg: ['#4f8f5a', '#12301c'], pin: 'clover', jaw: 1.02 },
  rouge: { skin: '#f5cfb0', hair: '#16110d', hairStyle: 'long', eyes: '#3b2516', feminine: true, lips: '#c4122f', hat: 'wide', hatColor: '#b0122a', outfit: 'dress', clothes: '#7a0f22', earrings: 'pearl', expression: 'smirk', bg: ['#8a2a3a', '#2a0810'], necklace: 'pearl', jaw: 0.9 },
  doc: { skin: '#eab994', hair: '#6e4527', hairStyle: 'short', eyes: '#2f5d8a', facial: 'handlebar', facialColor: '#5a3820', hat: 'flat', hatColor: '#1c1a18', outfit: 'western', clothes: '#3a2c22', shirt: '#efe6d6', tie: 'string', tieColor: '#1a1a1a', expression: 'serious', bg: ['#8a6a3a', '#2a1a0c'], age: 0.4, jaw: 0.92, face: 1.06 },
  prof: { skin: '#f5cfb0', hair: '#9a9a9a', hairStyle: 'bald', eyes: '#3b2516', facial: 'goatee', facialColor: '#a8a8a8', glasses: 'round', outfit: 'suit', clothes: '#6b5638', tweed: true, shirt: '#f2eee5', tie: 'bowtie', tieColor: '#7a1f2b', expression: 'smile', bg: ['#5a6a7a', '#1a2028'], age: 0.65 },
  tony: { skin: '#d9a077', hair: '#16110d', hairStyle: 'slick', eyes: '#3b2516', facial: 'stubble', outfit: 'suit', pinstripe: true, clothes: '#24242c', shirt: '#e8e4dc', tie: 'tie', tieColor: '#8a1a1a', mouth: 'cigar', expression: 'smirk', bg: ['#6a4a3a', '#1c120c'], jaw: 1.22, neck: 1.35, face: 1.04, brows: 'heavy' },
  ice: { skin: '#fbe7dc', hair: '#eef0f2', hairStyle: 'long', hat: 'tiara', hairShine: '#ffffff', eyes: '#6fa8d6', feminine: true, lips: '#b8576a', outfit: 'fur', clothes: '#e8eef4', furColor: '#f4f7fa', earrings: 'diamond', expression: 'cool', bg: ['#6f9ec4', '#142538'], jaw: 0.88 },
  jake: { skin: '#d9a077', hair: '#9a6233', hairStyle: 'short', eyes: '#2f5d8a', facial: 'stubble', facialColor: '#7a4a24', hat: 'cowboy', hatColor: '#8a5a2e', outfit: 'denim', clothes: '#3d6a9a', bandana: '#b3202a', mouth: 'toothpick', expression: 'smirk', bg: ['#c08a4a', '#3a2410'], jaw: 1.1 },
  rose: { skin: '#f5cfb0', hair: '#d8d4cc', hairStyle: 'bun', eyes: '#5a3a1f', feminine: true, glasses: 'cateye', lips: '#b45a6a', outfit: 'cardigan', clothes: '#8a3a5a', shirt: '#f4ecdc', necklace: 'pearl', earrings: 'pearl', expression: 'smile', bg: ['#a0708a', '#2e1a26'], age: 0.85, jaw: 0.9 },
  vik: { skin: '#eab994', hair: '#4a2f1c', hairStyle: 'short', eyes: '#3b2516', facial: 'fullbeard', facialColor: '#5a3a22', hat: 'fur', hatColor: '#4a3426', outfit: 'fur', clothes: '#2c2420', furColor: '#5a4232', expression: 'serious', bg: ['#5a6070', '#161a22'], jaw: 1.2, neck: 1.4, brows: 'heavy' },
  mei: { skin: '#f3d3b4', hair: '#120e0c', hairStyle: 'bob', eyes: '#2b1a10', feminine: true, eyeShape: 'mono', lips: '#c23a4a', outfit: 'qipao', clothes: '#a8121e', trim: '#e2b040', earrings: 'jade', expression: 'smile', bg: ['#8a3a3a', '#240a0c'], jaw: 0.88 },
  sal: { skin: '#d9a077', hair: '#2b1d14', hairStyle: 'short', eyes: '#3b2516', facial: 'moustache', facialColor: '#1e140e', hat: 'chef', outfit: 'chef', clothes: '#f4f2ee', bandana: '#c0392b', expression: 'grin', bg: ['#b07a4a', '#2e1a0c'], jaw: 1.15, face: 1.02, cheeks: 0.35 },
  duke: { skin: '#f5cfb0', hair: '#c9c6bf', hairStyle: 'short', eyes: '#2f5d8a', facial: 'muttonchops', facialColor: '#c9c6bf', hat: 'tophat', hatColor: '#121216', outfit: 'tux', clothes: '#141418', shirt: '#f6f4ef', tie: 'cravat', tieColor: '#5b2a6e', glasses: 'monocle', expression: 'smirk', bg: ['#5b4a7a', '#181224'], age: 0.6 },
  zara: { skin: '#87522f', hair: '#16110d', hairStyle: 'afro', eyes: '#3b2516', feminine: true, glasses: 'sun', lips: '#8a2a3a', outfit: 'leather', clothes: '#1c1c20', shirt: '#d8b04a', earrings: 'hoop', expression: 'smirk', bg: ['#c0603a', '#2a0e08'], jaw: 0.9 },
  hank: { skin: '#e0ac85', hair: '#6e4527', hairStyle: 'buzz', eyes: '#2f5d8a', facial: 'beard', facialColor: '#6e4527', hat: 'cap', hatColor: '#2a4a7a', capLogo: '#e2b040', outfit: 'hoodie', clothes: '#5a5f68', expression: 'grin', bg: ['#4a6a8a', '#101a26'], jaw: 1.3, neck: 1.5, face: 1.05 },
  nina: { skin: '#eab994', hair: '#9a2f1c', hairStyle: 'wavy', eyes: '#3d7a4f', feminine: true, lips: '#b8303f', hat: 'beret', hatColor: '#1a1a22', outfit: 'turtleneck', clothes: '#1e1e26', earrings: 'gold', expression: 'cool', freckles: true, bg: ['#6a4a8a', '#1a1026'], jaw: 0.88 },
  ollie: { skin: '#fbe0cc', hair: '#c58b45', hairStyle: 'messy', eyes: '#2f5d8a', hat: 'none', outfit: 'hoodie', clothes: '#2f6db5', freckles: true, glasses: 'square', expression: 'grin', bg: ['#3a8ab0', '#0c2232'], jaw: 0.96 },
  player: { skin: '#e8bd9a', hair: '#3a2a20', hairStyle: 'short', eyes: '#4a3020', outfit: 'turtleneck', clothes: '#2b3a55', expression: 'smile', bg: ['#4a6a90', '#121c2c'], neutral: true },
};

/** Build the full spec for a seed. */
function resolveSpec(spec) {
  const s = typeof spec === 'string' ? { seed: spec } : spec || {};
  const seed = String(s.seed ?? 'player');
  const base = NAMED[seed.toLowerCase()];
  let p;
  if (base) {
    p = { ...base };
  } else {
    const r = rng(seed);
    const feminine = r() < 0.45;
    const age = r() < 0.25 ? 0.5 + r() * 0.5 : r() * 0.3;
    const hair = age > 0.6 && r() < 0.7 ? pick(r, ['#8d8d8d', '#d8d4cc', '#b8b4ac']) : pick(r, HAIRS.slice(0, 8));
    p = {
      skin: pick(r, SKINS),
      hair,
      feminine,
      age,
      eyes: pick(r, EYES),
      hairStyle: feminine ? pick(r, ['long', 'bob', 'wavy', 'bun', 'afro', 'ponytail', 'curly']) : pick(r, ['short', 'slick', 'messy', 'buzz', 'curly', 'bald', 'short', 'afro']),
      facial: feminine ? 'none' : pick(r, ['none', 'none', 'stubble', 'moustache', 'beard', 'goatee', 'fullbeard']),
      glasses: r() < 0.28 ? pick(r, ['round', 'square', 'sun', 'aviator']) : 'none',
      hat: r() < 0.42 ? pick(r, feminine ? ['beret', 'fedora', 'cap', 'wide', 'visor'] : ['fedora', 'cowboy', 'cap', 'beret', 'visor', 'bowler', 'tophat']) : 'none',
      hatColor: pick(r, ['#1c1c22', '#5a3a22', '#2a4a7a', '#7a1f2b', '#3a5a3a', '#6b5a3a']),
      outfit: pick(r, feminine ? ['dress', 'leather', 'turtleneck', 'hoodie', 'suit', 'cardigan'] : ['suit', 'vest', 'leather', 'hoodie', 'turtleneck', 'denim']),
      clothes: pick(r, CLOTHES),
      shirt: pick(r, ['#f4f1ea', '#dfe7f0', '#f0e2d0', '#222222']),
      tie: pick(r, ['tie', 'bowtie', 'none']),
      tieColor: pick(r, ['#8a1a1a', '#1a3a6a', '#2a5a2a', '#6a4a1a', '#5b2a6e']),
      earrings: feminine && r() < 0.6 ? pick(r, ['gold', 'pearl', 'hoop']) : 'none',
      lips: feminine && r() < 0.7 ? pick(r, ['#b8303f', '#c4122f', '#a84a5a', '#8a2a3a']) : null,
      mouth: !feminine && r() < 0.12 ? pick(r, ['cigar', 'toothpick']) : 'none',
      expression: pick(r, ['smile', 'smirk', 'neutral', 'grin', 'cool', 'smile']),
      freckles: r() < 0.15,
      bg: pick(r, BGS),
      jaw: feminine ? 0.86 + r() * 0.1 : 0.95 + r() * 0.3,
      neck: feminine ? 0.9 : 1 + r() * 0.3,
      face: 0.97 + r() * 0.08,
    };
    if (p.hairStyle === 'afro' && p.hat !== 'none' && p.hat !== 'beret') p.hat = 'none';
  }
  const out = { ...p, ...(s.style && typeof s.style === 'object' ? s.style : {}), seed };
  if ((out.facial === 'beard' || out.facial === 'fullbeard') && out.expression === 'grin') out.expression = 'smile';
  return out;
}

/* ---------- drawing ---------- */

/**
 * Portrait SVG markup.
 * @param {{seed:string, style?:object}} spec
 * @returns {string}
 */
export function avatarSVG(spec) {
  const p = resolveSpec(spec);
  const id = uid();
  const skin = hex(p.skin);
  const hair = hex(p.hair || '#2b1d14');
  const line = dk(skin, 0.55);
  const jaw = p.jaw || 1;
  const fem = !!p.feminine;
  const neckW = 13 * (p.neck || (fem ? 0.9 : 1.05));
  const cw = 31 * (p.face || 1);
  const jw = 17 * jaw;
  const chinY = 130;
  const topY = 46;
  const clothes = hex(p.clothes || '#2c2c34');
  const bg = p.bg || BGS[0];

  let defs = '';
  defs += rad(`${id}bg`, [[0, lt(bg[0], 0.15)], [0.55, bg[0]], [1, bg[1]]], 0.5, 0.38, 0.8);
  defs += rad(`${id}spot`, [[0, '#ffffff', 0.22], [1, '#ffffff', 0]], 0.5, 0.35, 0.5);
  defs += rad(`${id}skin`, [[0, lt(skin, 0.16)], [0.6, skin], [1, dk(skin, 0.16)]], 0.42, 0.38, 0.7);
  defs += lin(`${id}neck`, [[0, dk(skin, 0.3)], [0.55, dk(skin, 0.1)], [1, skin]], 0, 0, 0, 1);
  defs += lin(`${id}hair`, [[0, lt(hair, 0.22)], [0.5, hair], [1, dk(hair, 0.35)]], 0.2, 0, 0.8, 1);
  defs += lin(`${id}cl`, [[0, lt(clothes, 0.14)], [1, dk(clothes, 0.35)]], 0, 0, 0.3, 1);
  defs += rad(`${id}cheek`, [[0, '#e0525a', 0.32], [1, '#e0525a', 0]]);
  defs += lin(`${id}lens`, [[0, '#4a5a6a', 0.95], [0.5, '#1a2028', 0.95], [1, '#3a4a5a', 0.95]], 0, 0, 0.4, 1);
  defs += lin(`${id}glare`, [[0, '#ffffff', 0.55], [1, '#ffffff', 0]], 0, 0, 1, 1);
  defs += rad(`${id}iris`, [[0, lt(hex(p.eyes || '#3b2516'), 0.35)], [0.7, hex(p.eyes || '#3b2516')], [1, dk(hex(p.eyes || '#3b2516'), 0.5)]], 0.5, 0.6, 0.6);
  defs += `<clipPath id="${id}frame"><rect width="200" height="200"/></clipPath>`;

  const hairFill = `url(#${id}hair)`;
  const skinFill = `url(#${id}skin)`;
  const st = (w = 1.3, c = line) => ` stroke="${c}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;

  const backdrop = `<rect width="200" height="200" fill="url(#${id}bg)"/><circle cx="100" cy="80" r="100" fill="url(#${id}spot)"/>`;
  let out = '';

  // ----- hair behind head -----
  out += hairBack(p, hair, hairFill, cw, st);

  // ----- hood behind neck -----
  if (p.outfit === 'hoodie') {
    out += `<path d="M52 166C50 136 70 122 100 122C130 122 150 136 148 166Z" fill="${dk(clothes, 0.25)}"${st(1.2, dk(clothes, 0.6))}/>`;
  }

  // ----- neck -----
  const neck = `M${n(100 - neckW)} 112C${n(100 - neckW)} 128 ${n(100 - neckW - 2)} 142 ${n(100 - neckW - 6)} 156H${n(100 + neckW + 6)}C${n(100 + neckW + 2)} 142 ${n(100 + neckW)} 128 ${n(100 + neckW)} 112Z`;
  out += `<path d="${neck}" fill="url(#${id}neck)"${st(1.2)}/>`;

  // ----- clothes -----
  out += clothing(p, id, clothes, skin, line, st, neckW);

  // ----- ears -----
  const ear = (x, d) =>
    `<path d="M${n(x)} 84C${n(x + d * 9)} 78 ${n(x + d * 12)} 92 ${n(x + d * 8)} 100C${n(x + d * 5)} 106 ${n(x + d * 1)} 104 ${n(x)} 100Z" fill="${skinFill}"${st(1.2)}/><path d="M${n(x + d * 2)} 88C${n(x + d * 7)} 86 ${n(x + d * 8)} 94 ${n(x + d * 4)} 98" fill="none"${st(1, dk(skin, 0.35))}/>`;
  out += ear(100 - cw + 1, -1) + ear(100 + cw - 1, 1);

  // ----- head -----
  const face = `M${n(100 - cw)} 86C${n(100 - cw)} 60 ${n(100 - cw * 0.62)} ${topY} 100 ${topY}C${n(100 + cw * 0.62)} ${topY} ${n(100 + cw)} 60 ${n(100 + cw)} 86C${n(100 + cw)} 104 ${n(100 + jw + 7)} 118 ${n(100 + jw * 0.55)} ${chinY - 3}C${104} ${chinY + 1} ${96} ${chinY + 1} ${n(100 - jw * 0.55)} ${chinY - 3}C${n(100 - jw - 7)} 118 ${n(100 - cw)} 104 ${n(100 - cw)} 86Z`;
  out += `<path d="${face}" fill="${skinFill}"${st(1.4)}/>`;
  // jaw shadow / side shading
  out += `<path d="M${n(100 + cw - 2)} 92C${n(100 + cw - 4)} 108 ${n(100 + jw + 2)} 120 ${n(100 + jw * 0.5)} ${chinY - 4}C${n(100 + jw + 10)} 118 ${n(100 + cw)} 104 ${n(100 + cw)} 90Z" fill="${dk(skin, 0.2)}" fill-opacity="0.45"/>`;

  // stubble shadow
  if (p.facial === 'stubble' || p.facial === 'beard' || p.facial === 'fullbeard' || p.facial === 'goatee') {
    const fc = hex(p.facialColor || hair);
    out += `<path d="M${n(100 - cw + 3)} 98C${n(100 - cw + 6)} 116 ${n(100 - jw)} 124 ${n(100 - jw * 0.55)} ${chinY - 3}C${104 - 8} ${chinY + 1} ${104} ${chinY + 1} ${n(100 + jw * 0.55)} ${chinY - 3}C${n(100 + jw)} 124 ${n(100 + cw - 6)} 116 ${n(100 + cw - 3)} 98C${n(100 + cw - 10)} 112 ${n(100 + 10)} 106 100 106C90 106 ${n(100 - cw + 10)} 112 ${n(100 - cw + 3)} 98Z" fill="${fc}" fill-opacity="0.28"/>`;
  }

  // ----- face features -----
  out += features(p, id, skin, line, st, cw);

  // ----- facial hair -----
  out += facialHair(p, hair, cw, jw, chinY, st);

  // ----- hair front -----
  out += hairFront(p, hair, hairFill, cw, st, id);

  // ----- glasses -----
  out += glasses(p, id, st);

  // ----- earrings -----
  out += earrings(p, cw);

  // ----- hat -----
  out += hat(p, id, hair, st);

  // ----- mouth items -----
  if (p.mouth === 'cigar') {
    out += `<g transform="rotate(14 116 116)"><rect x="112" y="112" width="34" height="7" rx="3" fill="#6b3e1f"${st(0.9, '#2a160a')}/><rect x="120" y="112" width="5" height="7" fill="#c9a24a"/><rect x="142" y="112" width="5" height="7" rx="2" fill="#5a5a5a"/><circle cx="147" cy="115.5" r="2.4" fill="#ff7a2a"/></g>`;
    out += `<path d="M154 108C150 98 160 92 156 82C152 72 162 66 158 56" fill="none" stroke="#e8e8e8" stroke-opacity="0.35" stroke-width="3" stroke-linecap="round"/>`;
  } else if (p.mouth === 'toothpick') {
    out += `<path d="M110 114L134 106" stroke="#e3c89a" stroke-width="1.8" stroke-linecap="round"/>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200" role="img" aria-label="${(NAMED[p.seed] && p.seed) || 'avatar'}"><defs>${defs}</defs><g clip-path="url(#${id}frame)">${backdrop}<g transform="translate(100 112) scale(1.16) translate(-100 -112)">${out}</g></g></svg>`;
}

/* ---------- parts ---------- */

function hairBack(p, hair, fill, cw, st) {
  const hs = p.hairStyle;
  const L = dk(hair, 0.45);
  if (hs === 'long') return `<path d="M${100 - cw - 6} 80C${100 - cw - 10} 46 82 32 100 32C120 32 ${100 + cw + 10} 46 ${100 + cw + 6} 84C${100 + cw + 6} 120 ${100 + cw + 16} 150 ${100 + cw + 26} 176C120 184 80 184 ${100 - cw - 26} 176C${100 - cw - 16} 150 ${100 - cw - 6} 120 ${100 - cw - 6} 80Z" fill="${fill}"${st(1.3, L)}/>`;
  if (hs === 'bob') return `<path d="M${100 - cw - 7} 84C${100 - cw - 8} 48 82 34 100 34C118 34 ${100 + cw + 8} 48 ${100 + cw + 7} 84C${100 + cw + 8} 104 ${100 + cw + 6} 120 ${100 + cw + 2} 130L${100 - cw - 2} 130C${100 - cw - 6} 120 ${100 - cw - 8} 104 ${100 - cw - 7} 84Z" fill="${fill}"${st(1.3, L)}/>`;
  if (hs === 'wavy') {
    let d = `M${100 - cw - 6} 82C${100 - cw - 10} 46 82 34 100 34C120 34 ${100 + cw + 10} 46 ${100 + cw + 6} 82`;
    d += `C${100 + cw + 14} 98 ${100 + cw + 4} 108 ${100 + cw + 12} 122C${100 + cw + 18} 134 ${100 + cw + 8} 146 ${100 + cw + 14} 156`;
    d += `L${100 - cw - 14} 156C${100 - cw - 8} 146 ${100 - cw - 18} 134 ${100 - cw - 12} 122C${100 - cw - 4} 108 ${100 - cw - 14} 98 ${100 - cw - 6} 82Z`;
    return `<path d="${d}" fill="${fill}"${st(1.3, L)}/>`;
  }
  if (hs === 'afro') {
    let d = '';
    const r = rng(`afro${p.seed}`);
    const blobs = [];
    for (let i = 0; i < 18; i++) {
      const a = Math.PI * (0.9 + (i / 17) * 1.2) + Math.PI * 0.0;
      const ang = -Math.PI * 1.1 + (i / 17) * Math.PI * 1.2;
      const R = 50 + r() * 4;
      blobs.push([100 + Math.cos(ang) * R * 0.95, 76 + Math.sin(ang) * R * 0.85, 14 + r() * 4, a]);
    }
    d += `<ellipse cx="100" cy="74" rx="${cw + 24}" ry="44" fill="${fill}"/>`;
    for (const [x, y, rr] of blobs) d += `<circle cx="${n(x)}" cy="${n(y)}" r="${n(rr)}" fill="${fill}"/>`;
    d += `<ellipse cx="100" cy="74" rx="${cw + 24}" ry="44" fill="none"${st(0, L)}/>`;
    return d;
  }
  if (hs === 'ponytail') return `<path d="M${100 + cw - 4} 66C${100 + cw + 22} 70 ${100 + cw + 22} 120 ${100 + cw + 12} 150C${100 + cw + 4} 132 ${100 + cw + 2} 100 ${100 + cw - 6} 86Z" fill="${fill}"${st(1.3, L)}/>`;
  if (hs === 'curly' && p.feminine) {
    let d = '';
    for (let i = 0; i < 9; i++) {
      d += `<circle cx="${n(100 - cw - 8 + (i % 3) * 4)}" cy="${86 + i * 7}" r="9" fill="${fill}"/><circle cx="${n(100 + cw + 8 - (i % 3) * 4)}" cy="${86 + i * 7}" r="9" fill="${fill}"/>`;
    }
    return d;
  }
  if (hs === 'bun') return `<circle cx="100" cy="36" r="15" fill="${fill}"${st(1.3, L)}/><path d="M88 32C94 28 106 28 112 32M90 40C96 36 104 36 110 40" fill="none" stroke="${lt(hair, 0.4)}" stroke-width="1"/>`;
  return '';
}

function hairFront(p, hair, fill, cw, st, id) {
  const hs = p.hairStyle;
  const L = dk(hair, 0.45);
  const hl = lt(hair, 0.45);
  const strands = (d) => `<path d="${d}" fill="none" stroke="${hl}" stroke-opacity="0.55" stroke-width="1.1" stroke-linecap="round"/>`;
  const l = 100 - cw;
  const r = 100 + cw;
  if (p.hat === 'chef' || p.hat === 'fur' || p.hat === 'tophat' || p.hat === 'cowboy' || p.hat === 'flat') {
    // only sideburns / hair peeking out
    if (hs === 'bald') return `<path d="M${l - 1} 78C${l - 2} 88 ${l} 96 ${l + 3} 100L${l + 5} 80ZM${r + 1} 78C${r + 2} 88 ${r} 96 ${r - 3} 100L${r - 5} 80Z" fill="${fill}"/>`;
    const long = hs === 'long' || hs === 'wavy' || hs === 'bob';
    if (long) return `<path d="M${l - 3} 64C${l - 6} 80 ${l - 2} 96 ${l + 2} 104C${l + 4} 92 ${l + 4} 78 ${l + 8} 68ZM${r + 3} 64C${r + 6} 80 ${r + 2} 96 ${r - 2} 104C${r - 4} 92 ${r - 4} 78 ${r - 8} 68Z" fill="${fill}"${st(1.1, L)}/>`;
    return `<path d="M${l - 1} 66C${l - 2} 76 ${l} 86 ${l + 2} 92C${l + 3} 84 ${l + 4} 76 ${l + 6} 68ZM${r + 1} 66C${r + 2} 76 ${r} 86 ${r - 2} 92C${r - 3} 84 ${r - 4} 76 ${r - 6} 68Z" fill="${fill}"${st(1, L)}/>`;
  }
  switch (hs) {
    case 'bald':
      return `<path d="M${l - 1} 74C${l - 3} 86 ${l} 96 ${l + 3} 100C${l + 5} 92 ${l + 5} 82 ${l + 7} 76C${l + 4} 72 ${l + 1} 72 ${l - 1} 74ZM${r + 1} 74C${r + 3} 86 ${r} 96 ${r - 3} 100C${r - 5} 92 ${r - 5} 82 ${r - 7} 76C${r - 4} 72 ${r - 1} 72 ${r + 1} 74Z" fill="${fill}"${st(1, L)}/><path d="M86 54C92 50 100 49 108 51" fill="none" stroke="#ffffff" stroke-opacity="0.35" stroke-width="4" stroke-linecap="round"/>`;
    case 'buzz':
      return `<path d="M${l - 1} 84C${l - 3} 56 80 40 100 40C120 40 ${r + 3} 56 ${r + 1} 84C${r - 3} 74 ${r - 5} 66 ${r - 10} 62C112 58 88 58 ${l + 10} 62C${l + 5} 66 ${l + 3} 74 ${l - 1} 84Z" fill="${hair}" fill-opacity="0.85"${st(0.8, L)}/>`;
    case 'slick':
      return `<path d="M${l - 2} 86C${l - 5} 52 80 36 102 36C124 36 ${r + 5} 52 ${r + 2} 86C${r - 2} 74 ${r - 4} 64 ${r - 10} 60C110 54 86 56 ${l + 10} 60C${l + 5} 66 ${l + 2} 74 ${l - 2} 86Z" fill="${fill}"${st(1.3, L)}/>${strands(`M${l + 8} 58C88 46 112 44 ${r - 6} 54M${l + 12} 52C90 42 112 40 ${r - 10} 48`)}`;
    case 'messy': {
      const d = `M${l - 3} 88C${l - 8} 60 ${l + 2} 40 92 34L90 28L100 34L106 26L110 35L122 30L118 39C${r + 2} 44 ${r + 8} 62 ${r + 3} 88C${r - 2} 76 ${r - 4} 70 ${r - 8} 64L${r - 14} 70L${r - 18} 60L106 66L102 58L92 66L88 58L${l + 12} 68L${l + 8} 62C${l + 4} 70 ${l + 1} 78 ${l - 3} 88Z`;
      return `<path d="${d}" fill="${fill}"${st(1.3, L)}/>${strands(`M86 44C92 38 100 36 108 38M${l + 8} 56C${l + 12} 48 86 42 92 40`)}`;
    }
    case 'curly':
    case 'afro': {
      if (hs === 'afro') return `<path d="M${l - 4} 84C${l - 6} 70 ${l} 58 ${l + 10} 56C90 50 110 50 ${r - 10} 56C${r} 58 ${r + 6} 70 ${r + 4} 84C${r - 2} 72 ${r - 8} 64 100 62C${l + 8} 64 ${l + 2} 72 ${l - 4} 84Z" fill="${fill}"/>`;
      let d = '';
      const pts = [[l - 2, 80], [l, 68], [l + 6, 58], [l + 16, 50], [88, 46], [100, 44], [112, 46], [r - 16, 50], [r - 6, 58], [r, 68], [r + 2, 80]];
      for (const [x, y] of pts) d += `<circle cx="${n(x)}" cy="${y}" r="9" fill="${fill}"${st(1, L)}/>`;
      for (const [x, y] of pts) d += `<circle cx="${n(x)}" cy="${y}" r="9" fill="${fill}"/>`;
      d += `<path d="M${l + 2} 66C${l + 10} 56 90 50 100 50C110 50 ${r - 10} 56 ${r - 2} 66C${r - 10} 60 110 58 100 58C90 58 ${l + 10} 60 ${l + 2} 66Z" fill="${fill}"/>`;
      for (const [x, y] of pts) d += `<path d="M${n(x - 4)} ${y - 2}C${n(x - 2)} ${y - 6} ${n(x + 3)} ${y - 6} ${n(x + 4)} ${y - 2}" fill="none" stroke="${hl}" stroke-opacity="0.5" stroke-width="1"/>`;
      return d;
    }
    case 'long':
    case 'wavy': {
      const d = `M${l - 4} 96C${l - 8} 60 ${l + 6} 38 100 38C${r - 6} 38 ${r + 8} 60 ${r + 4} 96C${r - 2} 82 ${r - 4} 70 ${r - 12} 62C${r - 22} 66 110 66 104 60C96 66 ${l + 18} 70 ${l + 8} 66C${l + 2} 74 ${l - 1} 84 ${l - 4} 96Z`;
      return `<path d="${d}" fill="${fill}"${st(1.3, L)}/>${strands(`M${l + 6} 66C${l + 10} 52 88 44 98 42M${r - 8} 62C${r - 8} 52 116 44 106 42M${l} 84C${l - 2} 74 ${l + 2} 66 ${l + 6} 62`)}`;
    }
    case 'bob': {
      const d = `M${l - 5} 104C${l - 8} 60 ${l + 6} 38 100 38C${r - 6} 38 ${r + 8} 60 ${r + 5} 104C${r} 96 ${r - 2} 84 ${r - 4} 74L${r - 4} 72C120 74 80 74 ${l + 4} 72L${l + 4} 74C${l + 2} 84 ${l} 96 ${l - 5} 104Z`;
      return `<path d="${d}" fill="${fill}"${st(1.3, L)}/>${strands(`M${l + 8} 56C88 46 112 46 ${r - 8} 56M${l + 2} 70C${l + 4} 60 ${l + 10} 52 ${l + 16} 48`)}`;
    }
    case 'bun': {
      const d = `M${l - 2} 88C${l - 6} 56 80 40 100 40C120 40 ${r + 6} 56 ${r + 2} 88C${r - 4} 76 ${r - 8} 66 112 60C106 58 94 58 88 60C${l + 8} 66 ${l + 4} 76 ${l - 2} 88Z`;
      return `<path d="${d}" fill="${fill}"${st(1.3, L)}/>${strands(`M${l + 6} 66C${l + 12} 54 90 48 100 46M${r - 6} 66C${r - 12} 54 110 48 100 46`)}`;
    }
    case 'ponytail': {
      const d = `M${l - 2} 88C${l - 6} 56 80 40 100 40C120 40 ${r + 6} 56 ${r + 2} 88C${r - 4} 76 ${r - 8} 66 112 60C100 64 88 62 ${l + 10} 64C${l + 4} 72 ${l + 1} 80 ${l - 2} 88Z`;
      return `<path d="${d}" fill="${fill}"${st(1.3, L)}/>${strands(`M${l + 8} 62C88 50 110 46 ${r - 8} 58`)}`;
    }
    case 'short':
    default: {
      const d = `M${l - 2} 88C${l - 6} 56 80 38 102 38C124 38 ${r + 6} 56 ${r + 2} 88C${r - 3} 78 ${r - 6} 68 ${r - 10} 62C${r - 20} 64 ${r - 34} 62 ${l + 22} 56C${l + 16} 62 ${l + 8} 64 ${l + 6} 66C${l + 2} 74 ${l} 80 ${l - 2} 88Z`;
      return `<path d="${d}" fill="${fill}"${st(1.3, L)}/>${strands(`M${l + 10} 56C${l + 20} 46 96 42 108 44M${l + 24} 54C96 48 110 48 ${r - 10} 54`)}`;
    }
  }
}

function features(p, id, skin, line, st, cw) {
  let o = '';
  const ex = p.expression || 'smile';
  const fem = !!p.feminine;
  const browC = p.hairStyle === 'bald' || p.hair === '#d8d4cc' ? dk(hex(p.hair), 0.3) : dk(hex(p.hair), 0.15);
  const eyeY = 89;
  const L = 86;
  const R = 114;
  // cheeks
  o += `<ellipse cx="${100 - cw * 0.55}" cy="104" rx="11" ry="7" fill="url(#${id}cheek)"/><ellipse cx="${100 + cw * 0.55}" cy="104" rx="11" ry="7" fill="url(#${id}cheek)"/>`;
  if (p.cheeks) o += `<ellipse cx="${100 - cw * 0.55}" cy="104" rx="10" ry="6" fill="#e0525a" fill-opacity="${p.cheeks * 0.5}"/><ellipse cx="${100 + cw * 0.55}" cy="104" rx="10" ry="6" fill="#e0525a" fill-opacity="${p.cheeks * 0.5}"/>`;
  // eye sockets shading
  o += `<ellipse cx="${L}" cy="${eyeY - 1}" rx="10" ry="6" fill="${dk(skin, 0.25)}" fill-opacity="0.22"/><ellipse cx="${R}" cy="${eyeY - 1}" rx="10" ry="6" fill="${dk(skin, 0.25)}" fill-opacity="0.22"/>`;
  const squint = ex === 'grin' ? 0.75 : 1;
  const half = ex === 'cool';
  const eye = (x, d) => {
    const h = (p.eyeShape === 'mono' ? 3.4 : 4.6) * squint;
    let e = `<path d="M${x - 7} ${eyeY}C${x - 4} ${eyeY - h} ${x + 4} ${eyeY - h} ${x + 7} ${eyeY}C${x + 4} ${eyeY + h * 0.7} ${x - 4} ${eyeY + h * 0.7} ${x - 7} ${eyeY}Z" fill="#fbfaf7"/>`;
    e += `<clipPath id="${id}e${d > 0 ? 'r' : 'l'}"><path d="M${x - 7} ${eyeY}C${x - 4} ${eyeY - h} ${x + 4} ${eyeY - h} ${x + 7} ${eyeY}C${x + 4} ${eyeY + h * 0.7} ${x - 4} ${eyeY + h * 0.7} ${x - 7} ${eyeY}Z"/></clipPath>`;
    e += `<g clip-path="url(#${id}e${d > 0 ? 'r' : 'l'})"><circle cx="${x + d * 0.4}" cy="${eyeY - 0.2}" r="4.1" fill="url(#${id}iris)"/><circle cx="${x + d * 0.4}" cy="${eyeY - 0.2}" r="1.9" fill="#0d0a08"/>`;
    if (half) e += `<rect x="${x - 8}" y="${eyeY - 7}" width="16" height="${n(5.2)}" fill="${dk(skin, 0.08)}"/>`;
    e += `</g><circle cx="${x + d * 0.4 + 1.4}" cy="${eyeY - 1.6}" r="1.1" fill="#ffffff"/>`;
    const lidY = half ? eyeY - 1.8 : eyeY;
    e += `<path d="M${x - 7.5} ${eyeY + 0.4}C${x - 4} ${lidY - h - 0.6} ${x + 4} ${lidY - h - 0.6} ${x + 7.5} ${eyeY - 0.2}" fill="none"${st(fem ? 2 : 1.6, '#2a1a12')}/>`;
    if (fem) e += `<path d="M${x + d * 7.4} ${eyeY - 0.4}L${x + d * 10} ${eyeY - 3}M${x + d * 5.6} ${eyeY - 2.6}L${x + d * 7.8} ${eyeY - 5.2}" fill="none"${st(1.2, '#2a1a12')}/>`;
    e += `<path d="M${x - 5} ${eyeY + h * 0.7 + 1.2}C${x - 2} ${eyeY + h * 0.7 + 2.2} ${x + 2} ${eyeY + h * 0.7 + 2.2} ${x + 5} ${eyeY + h * 0.7 + 1.2}" fill="none"${st(0.7, dk(skin, 0.35))}/>`;
    return e;
  };
  o += eye(L, -1) + eye(R, 1);
  // brows
  const bw = p.brows === 'heavy' ? 3.4 : fem ? 1.8 : 2.6;
  const raise = ex === 'smirk' ? 2 : 0;
  const knit = ex === 'serious' ? 2.5 : ex === 'cool' ? 1 : 0;
  o += `<path d="M${L - 9} ${eyeY - 8}C${L - 5} ${eyeY - 12} ${L + 3} ${eyeY - 12} ${L + 8} ${eyeY - 9 + knit}" fill="none"${st(bw, browC)}/>`;
  o += `<path d="M${R + 9} ${eyeY - 8 - raise}C${R + 5} ${eyeY - 12 - raise} ${R - 3} ${eyeY - 12 - raise * 0.5} ${R - 8} ${eyeY - 9 + knit}" fill="none"${st(bw, browC)}/>`;
  // nose
  o += `<path d="M101 92C102 98 104 103 105 107C103 109.5 99 110 96 108.5" fill="none"${st(1.3, dk(skin, 0.38))}/>`;
  o += `<path d="M98 96C97 101 96 104 96 106" fill="none" stroke="#ffffff" stroke-opacity="0.35" stroke-width="2" stroke-linecap="round"/>`;
  o += `<ellipse cx="96" cy="108.6" rx="1.6" ry="0.9" fill="${dk(skin, 0.5)}"/><ellipse cx="104" cy="108.6" rx="1.6" ry="0.9" fill="${dk(skin, 0.5)}"/>`;
  // age lines
  if ((p.age || 0) > 0.45) {
    const a = Math.min(1, p.age);
    o += `<path d="M${L - 10} ${eyeY + 1}l-3 -1M${L - 10} ${eyeY + 4}l-3 1M${R + 10} ${eyeY + 1}l3 -1M${R + 10} ${eyeY + 4}l3 1M90 106C87 110 87 114 88 117M110 106C113 110 113 114 112 117M88 68C96 66 104 66 112 68" fill="none" stroke="${dk(skin, 0.3)}" stroke-opacity="${n(0.3 + a * 0.4)}" stroke-width="1" stroke-linecap="round"/>`;
  }
  if (p.freckles) {
    const r = rng(`fr${p.seed}`);
    let f = '';
    for (let i = 0; i < 12; i++) {
      const side = i % 2 ? 1 : -1;
      f += `<circle cx="${n(100 + side * (8 + r() * 12))}" cy="${n(99 + r() * 6)}" r="${n(0.45 + r() * 0.35)}" fill="${dk(skin, 0.3)}" fill-opacity="0.45"/>`;
    }
    o += f;
  }
  // mouth
  const lip = p.lips ? hex(p.lips) : dk(mix(skin, '#c0506a', 0.45), 0.12);
  const my = 117;
  if (ex === 'grin') {
    o += `<path d="M88 ${my - 2}C92 ${my + 9} 108 ${my + 9} 112 ${my - 2}C106 ${my} 94 ${my} 88 ${my - 2}Z" fill="#5a1a1a"${st(1.2, dk(lip, 0.3))}/>`;
    o += `<path d="M90 ${my - 1.4}C96 ${my + 0.4} 104 ${my + 0.4} 110 ${my - 1.4}L109 ${my + 1.8}C103 ${my + 3} 97 ${my + 3} 91 ${my + 1.8}Z" fill="#ffffff"/>`;
    o += `<path d="M95 ${my + 5}C98 ${my + 6.4} 102 ${my + 6.4} 105 ${my + 5}" fill="none" stroke="#d0606a" stroke-width="2" stroke-linecap="round"/>`;
    if (p.lips) o += `<path d="M88 ${my - 2}C94 ${my - 4.5} 98 ${my - 4} 100 ${my - 3}C102 ${my - 4} 106 ${my - 4.5} 112 ${my - 2}C106 ${my - 0.6} 94 ${my - 0.6} 88 ${my - 2}Z" fill="${lip}"/>`;
  } else {
    const curve = ex === 'smile' ? 4 : ex === 'smirk' ? 2 : ex === 'serious' ? -0.8 : 0.8;
    const tilt = ex === 'smirk' ? -3 : 0;
    if (p.lips) {
      o += `<path d="M89 ${my}C94 ${my - 3.5} 98 ${my - 3.5} 100 ${my - 2}C102 ${my - 3.5} 106 ${my - 3.5} 111 ${my + tilt}C106 ${my + 1} 94 ${my + 1} 89 ${my}Z" fill="${lip}"/>`;
      o += `<path d="M89 ${my}C94 ${my + 1 + curve} 106 ${my + 1 + curve} 111 ${my + tilt}C107 ${my + 6 + curve * 0.5} 93 ${my + 6 + curve * 0.5} 89 ${my}Z" fill="${lt(lip, 0.08)}"/>`;
      o += `<path d="M95 ${my + 3 + curve * 0.4}C98 ${my + 3.6 + curve * 0.4} 101 ${my + 3.6 + curve * 0.4} 103 ${my + 3 + curve * 0.4}" fill="none" stroke="#ffffff" stroke-opacity="0.45" stroke-width="1.2" stroke-linecap="round"/>`;
      o += `<path d="M89 ${my}C94 ${my + 1 + curve} 106 ${my + 1 + curve} 111 ${my + tilt}" fill="none"${st(1.1, dk(lip, 0.45))}/>`;
    } else {
      o += `<path d="M89 ${my}C94 ${my + curve} 106 ${my + curve} 111 ${my + tilt}" fill="none"${st(1.7, dk(lip, 0.35))}/>`;
      o += `<path d="M95 ${my + 4 + curve * 0.4}C98 ${my + 5 + curve * 0.4} 102 ${my + 5 + curve * 0.4} 105 ${my + 4 + curve * 0.4}" fill="none" stroke="${dk(skin, 0.25)}" stroke-opacity="0.6" stroke-width="1.3" stroke-linecap="round"/>`;
      if (ex === 'smile' || ex === 'smirk') o += `<path d="M${ex === 'smirk' ? 110 : 87.5} ${my - 2 + (ex === 'smirk' ? tilt : 0)}l${ex === 'smirk' ? 2 : -1.5} ${ex === 'smirk' ? -1.5 : 1.5}${ex === 'smile' ? 'M112.5 ' + (my - 2) + 'l1.5 1.5' : ''}" fill="none"${st(1.1, dk(lip, 0.35))}/>`;
    }
  }
  return o;
}

function facialHair(p, hair, cw, jw, chinY, st) {
  const f = p.facial;
  if (!f || f === 'none' || f === 'stubble') return '';
  const c = hex(p.facialColor || hair);
  const L = dk(c, 0.45);
  const fill = c;
  const hl = lt(c, 0.35);
  let o = '';
  const stache = (w = 13, droop = 3) =>
    `<path d="M100 111C96 107.5 ${100 - w * 0.6} 107 ${100 - w} 111C${100 - w - 2} 113 ${100 - w - 2} ${114 + droop} ${100 - w - 1} ${115 + droop}C${100 - w + 3} 113 ${100 - w * 0.5} 113.5 100 114.5C${100 + w * 0.5} 113.5 ${100 + w - 3} 113 ${100 + w + 1} ${115 + droop}C${100 + w + 2} ${114 + droop} ${100 + w + 2} 113 ${100 + w} 111C${100 + w * 0.6} 107 104 107.5 100 111Z" fill="${fill}"${st(1, L)}/>`;
  if (f === 'moustache') o += stache(14, 3);
  if (f === 'handlebar') {
    o += `<path d="M100 111C95 107 86 107 82 111C78 115 74 114 72 109C71 114 74 119 80 118C88 117 94 114 100 114.5C106 114 112 117 120 118C126 119 129 114 128 109C126 114 122 115 118 111C114 107 105 107 100 111Z" fill="${fill}"${st(1, L)}/>`;
  }
  if (f === 'goatee') {
    o += stache(11, 2);
    o += `<path d="M94 122C94 128 96 ${chinY + 6} 100 ${chinY + 8}C104 ${chinY + 6} 106 128 106 122C103 124 97 124 94 122Z" fill="${fill}"${st(1, L)}/>`;
  }
  if (f === 'beard' || f === 'fullbeard') {
    const full = f === 'fullbeard';
    const drop = full ? 22 : 8;
    const l = 100 - cw;
    const r = 100 + cw;
    let d = `M${l + 1} 92C${l + 2} 110 ${100 - jw - 2} ${chinY - 2 + drop * 0.4} ${100 - 10} ${chinY + drop * 0.8}C96 ${chinY + drop} 104 ${chinY + drop} ${100 + 10} ${chinY + drop * 0.8}C${100 + jw + 2} ${chinY - 2 + drop * 0.4} ${r - 2} 110 ${r - 1} 92`;
    d += `C${r - 6} 104 ${r - 10} 114 112 120C108 116 92 116 88 120C${l + 10} 114 ${l + 6} 104 ${l + 1} 92Z`;
    o += `<path d="${d}" fill="${fill}"${st(1.2, L)}/>`;
    // texture
    let t = '';
    for (let i = 0; i < 9; i++) {
      const x = 100 - cw + 8 + i * ((cw * 2 - 16) / 8);
      t += `M${n(x)} ${n(118 + Math.abs(i - 4) * 0.5)}q${n((i - 4) * 0.4)} 6 ${n((i - 4) * 0.2)} ${full ? 14 : 7}`;
    }
    o += `<path d="${t}" fill="none" stroke="${hl}" stroke-opacity="0.3" stroke-width="1" stroke-linecap="round"/>`;
    o += stache(full ? 15 : 13, full ? 4 : 2);
    // lower lip visible through beard
    o += `<path d="M94 119C98 121 102 121 106 119" fill="none" stroke="#a0505a" stroke-width="2" stroke-linecap="round"/>`;
  }
  if (f === 'muttonchops') {
    const l = 100 - cw;
    const r = 100 + cw;
    o += `<path d="M${l} 80C${l - 1} 96 ${l + 4} 110 ${l + 14} 118C${l + 18} 112 ${l + 16} 104 ${l + 10} 96C${l + 8} 90 ${l + 6} 84 ${l + 5} 78Z" fill="${fill}"${st(1, L)}/><path d="M${r} 80C${r + 1} 96 ${r - 4} 110 ${r - 14} 118C${r - 18} 112 ${r - 16} 104 ${r - 10} 96C${r - 8} 90 ${r - 6} 84 ${r - 5} 78Z" fill="${fill}"${st(1, L)}/>`;
    o += stache(15, 2);
  }
  return o;
}

function glasses(p, id, st) {
  const g = p.glasses;
  if (!g || g === 'none') return '';
  const fr = g === 'round' ? '#6b4a1e' : g === 'cateye' ? '#7a2a4a' : '#1a1a1a';
  const y = 89;
  if (g === 'monocle') {
    return `<circle cx="114" cy="${y}" r="10" fill="#dfeaf2" fill-opacity="0.15" stroke="#c9a24a" stroke-width="1.8"/><path d="M122 96C128 110 130 130 126 150" fill="none" stroke="#c9a24a" stroke-width="0.8"/>`;
  }
  if (g === 'sun' || g === 'aviator') {
    const lens = (x, d) =>
      g === 'aviator'
        ? `<path d="M${x - 11} ${y - 6}H${x + 11}C${x + 12} ${y + 2} ${x + 8} ${y + 10} ${x} ${y + 10}C${x - 8} ${y + 10} ${x - 12} ${y + 2} ${x - 11} ${y - 6}Z" fill="url(#${id}lens)" stroke="#b8a070" stroke-width="1.3"/>`
        : `<path d="M${x - 12} ${y - 6}H${x + 12}V${y + 1}C${x + 12} ${y + 7} ${x + 7} ${y + 9} ${x} ${y + 9}C${x - 7} ${y + 9} ${x - 12} ${y + 7} ${x - 12} ${y + 1}Z" fill="url(#${id}lens)"${st(2, '#111')}/>`;
    return `${lens(86, -1)}${lens(114, 1)}<path d="M98 ${y - 4}C99 ${y - 6} 101 ${y - 6} 102 ${y - 4}" fill="none"${st(2, g === 'aviator' ? '#b8a070' : '#111')}/><path d="M${74} ${y - 4}L66 ${y - 6}M126 ${y - 4}L134 ${y - 6}" stroke="${g === 'aviator' ? '#b8a070' : '#111'}" stroke-width="1.8"/><path d="M78 ${y - 4}L86 ${y + 4}M106 ${y - 4}L114 ${y + 4}" stroke="#ffffff" stroke-opacity="0.35" stroke-width="2.2"/>`;
  }
  const shape = (x) =>
    g === 'round'
      ? `<circle cx="${x}" cy="${y}" r="9.5" fill="#dfeaf2" fill-opacity="0.18"${st(1.8, fr)}/>`
      : g === 'cateye'
        ? `<path d="M${x - 11} ${y - 7}C${x - 4} ${y - 5} ${x + 4} ${y - 5} ${x + 11} ${y - 8}C${x + 11} ${y + 2} ${x + 6} ${y + 7} ${x} ${y + 7}C${x - 6} ${y + 7} ${x - 11} ${y + 2} ${x - 11} ${y - 7}Z" fill="#dfeaf2" fill-opacity="0.18"${st(2, fr)}/>`
        : `<rect x="${x - 11}" y="${y - 7}" width="22" height="14" rx="3" fill="#dfeaf2" fill-opacity="0.18"${st(1.8, fr)}/>`;
  return `${shape(86)}${shape(114)}<path d="M${g === 'round' ? 95.5 : 97} ${y - 1}C98 ${y - 4} 102 ${y - 4} ${g === 'round' ? 104.5 : 103} ${y - 1}M${g === 'round' ? 76.5 : 75} ${y - 2}L68 ${y - 4}M${g === 'round' ? 123.5 : 125} ${y - 2}L132 ${y - 4}" fill="none"${st(1.6, fr)}/><path d="M80 ${y - 3}L85 ${y + 2}M108 ${y - 3}L113 ${y + 2}" stroke="#ffffff" stroke-opacity="0.5" stroke-width="1.4"/>`;
}

function earrings(p, cw) {
  const e = p.earrings;
  if (!e || e === 'none') return '';
  const xs = [100 - cw - 3, 100 + cw + 3];
  let o = '';
  for (const x of xs) {
    if (e === 'pearl') o += `<circle cx="${x}" cy="104" r="3.2" fill="#f6f1e6" stroke="#bdb3a0" stroke-width="0.6"/><circle cx="${x - 1}" cy="103" r="1" fill="#ffffff"/>`;
    else if (e === 'hoop') o += `<circle cx="${x}" cy="110" r="7" fill="none" stroke="#e2b040" stroke-width="1.8"/>`;
    else if (e === 'diamond') o += `<path d="M${x} 101L${x + 3} 105L${x} 111L${x - 3} 105Z" fill="#dff4ff" stroke="#8ab4d0" stroke-width="0.6"/><circle cx="${x - 0.8}" cy="104" r="0.8" fill="#fff"/>`;
    else if (e === 'jade') o += `<path d="M${x} 102V106" stroke="#e2b040" stroke-width="1"/><ellipse cx="${x}" cy="110" rx="2.6" ry="4" fill="#2f9a6a" stroke="#1a5a3a" stroke-width="0.6"/>`;
    else o += `<circle cx="${x}" cy="104" r="2.6" fill="#e2b040" stroke="#9a7420" stroke-width="0.6"/>`;
  }
  return o;
}

function hat(p, id, hair, st) {
  const h = p.hat;
  if (!h || h === 'none') return '';
  const c = hex(p.hatColor || '#1c1c22');
  const L = dk(c, 0.6);
  const hi = lt(c, 0.25);
  const g = `url(#${id}hat)`;
  const grad = lin(`${id}hat`, [[0, lt(c, 0.22)], [0.6, c], [1, dk(c, 0.35)]], 0, 0, 0.4, 1);
  const wrap = (body) => `<defs>${grad}</defs>${body}`;
  switch (h) {
    case 'fedora':
      return wrap(`<path d="M44 62C56 54 144 54 156 62C150 70 50 70 44 62Z" fill="${dk(c, 0.15)}"${st(1.3, L)}/><path d="M64 60C62 40 70 22 84 20C92 24 108 24 116 20C130 22 138 40 136 60C120 64 80 64 64 60Z" fill="${g}"${st(1.3, L)}/><path d="M64 52C88 56 112 56 136 52L136 60C112 64 88 64 64 60Z" fill="${dk(c, 0.55)}"/><path d="M92 24C96 30 104 30 108 24" fill="none"${st(1, L)}/><path d="M72 40C74 30 80 24 86 22" fill="none" stroke="${hi}" stroke-opacity="0.6" stroke-width="2" stroke-linecap="round"/>`);
    case 'bowler':
      return wrap(`<path d="M52 62C60 56 140 56 148 62C142 68 58 68 52 62Z" fill="${dk(c, 0.1)}"${st(1.2, L)}/><path d="M66 60C64 34 80 22 100 22C120 22 136 34 134 60C114 64 86 64 66 60Z" fill="${g}"${st(1.3, L)}/><path d="M66 54C88 58 112 58 134 54V60C112 64 88 64 66 60Z" fill="${dk(c, 0.5)}"/><path d="M76 42C78 32 86 26 94 25" fill="none" stroke="${hi}" stroke-opacity="0.6" stroke-width="2.5" stroke-linecap="round"/>`);
    case 'flat':
      // flat-brimmed western / gambler hat
      return wrap(`<ellipse cx="100" cy="60" rx="60" ry="9" fill="${dk(c, 0.1)}"${st(1.3, L)}/><path d="M68 58V30C68 24 132 24 132 30V58C112 62 88 62 68 58Z" fill="${g}"${st(1.3, L)}/><path d="M68 50C88 54 112 54 132 50V58C112 62 88 62 68 58Z" fill="#7a2a1a"/><path d="M74 34V48" stroke="${hi}" stroke-opacity="0.5" stroke-width="2.5" stroke-linecap="round"/>`);
    case 'cowboy':
      return wrap(`<path d="M30 52C40 70 64 62 100 62C136 62 160 70 170 52C164 66 150 74 100 74C50 74 36 66 30 52Z" fill="${dk(c, 0.12)}"${st(1.3, L)}/><path d="M68 62C64 44 66 26 78 20C86 18 92 24 100 24C108 24 114 18 122 20C134 26 136 44 132 62C112 66 88 66 68 62Z" fill="${g}"${st(1.3, L)}/><path d="M68 54C88 58 112 58 132 54L132 62C112 66 88 66 68 62Z" fill="${dk(c, 0.5)}"/><circle cx="118" cy="59" r="2.6" fill="#d8c090"/><path d="M76 40C76 32 80 26 84 24" fill="none" stroke="${hi}" stroke-opacity="0.55" stroke-width="2.5" stroke-linecap="round"/>`);
    case 'cap': {
      const logo = p.capLogo ? `<path d="M100 36L103 42L100 48L97 42Z" fill="${hex(p.capLogo)}"/>` : '';
      return wrap(`<path d="M66 64C64 40 80 28 100 28C120 28 136 40 134 64Z" fill="${g}"${st(1.3, L)}/><path d="M66 62C84 58 116 58 134 62C140 66 150 70 152 74C136 70 116 68 100 68C84 68 70 68 66 62Z" fill="${dk(c, 0.2)}"${st(1.2, L)}/><path d="M100 28V60" stroke="${dk(c, 0.4)}" stroke-width="0.8"/><circle cx="100" cy="29" r="2.2" fill="${dk(c, 0.2)}"/>${logo}<path d="M76 46C78 38 84 32 92 31" fill="none" stroke="${hi}" stroke-opacity="0.5" stroke-width="2.5" stroke-linecap="round"/>`);
    }
    case 'visor':
      return wrap(`<path d="M66 60C80 54 120 54 134 60" fill="none" stroke="${dk(c, 0.3)}" stroke-width="4"/><path d="M64 60C80 56 120 56 136 60L150 72C124 66 76 66 50 72Z" fill="${c}" fill-opacity="0.72"${st(1.2, dk(c, 0.4))}/><path d="M56 70C80 65 120 65 144 70" fill="none" stroke="#ffffff" stroke-opacity="0.35" stroke-width="1.2"/>`);
    case 'tophat':
      return wrap(`<path d="M50 58C58 52 142 52 150 58C144 66 56 66 50 58Z" fill="${dk(c, 0.1)}"${st(1.3, '#000')}/><path d="M70 58L68 16C80 12 120 12 132 16L130 58C112 62 88 62 70 58Z" fill="${g}"${st(1.3, '#000')}/><path d="M69 46C88 50 112 50 131 46L130 56C112 60 88 60 70 56Z" fill="#5b2a6e"/><path d="M78 20V44" stroke="#ffffff" stroke-opacity="0.22" stroke-width="4" stroke-linecap="round"/>`);
    case 'beret':
      return wrap(`<path d="M60 62C52 48 66 32 96 30C128 28 150 40 146 54C142 62 120 60 100 60C84 60 68 64 60 62Z" fill="${g}"${st(1.3, L)}/><path d="M98 30L100 24" stroke="${L}" stroke-width="2.5" stroke-linecap="round"/><path d="M72 44C80 38 92 36 104 35" fill="none" stroke="${hi}" stroke-opacity="0.45" stroke-width="2.5" stroke-linecap="round"/>`);
    case 'tiara': {
      let jewels = '';
      for (let i = -3; i <= 3; i++) {
        const x = 100 + i * 9;
        const h = 14 - Math.abs(i) * 3;
        jewels += `<path d="M${x - 4} 46L${x} ${46 - h}L${x + 4} 46Z" fill="#e8f4fc" stroke="#9ab8d0" stroke-width="0.7"/><circle cx="${x}" cy="${46 - h}" r="1.6" fill="#ffffff"/>`;
      }
      return `<path d="M70 50C80 42 120 42 130 50L130 46C120 38 80 38 70 46Z" fill="#dfe9f2" stroke="#9ab8d0" stroke-width="0.8"/>${jewels}<path d="M100 26L103 33L100 40L97 33Z" fill="#8fd0ff" stroke="#5a8ab0" stroke-width="0.6"/>`;
    }
    case 'chef':
      return `<g transform="translate(100 64) scale(0.86) translate(-100 -64)"><path d="M68 62C66 52 64 44 66 40C52 34 56 10 76 14C80 0 102 -2 108 10C122 0 144 10 136 28C146 36 136 48 132 44C134 50 134 56 132 62C112 66 88 66 68 62Z" fill="#fbfaf7"${st(1.3, '#b8b2a8')}/><path d="M68 52C88 56 112 56 132 52L132 62C112 66 88 66 68 62Z" fill="#efebe4"${st(1, '#b8b2a8')}/><path d="M84 18C86 30 84 40 82 48M104 12C106 26 106 38 104 50M122 22C120 32 118 42 118 50" fill="none" stroke="#d8d2c8" stroke-width="1.3" stroke-linecap="round"/></g>`;
    case 'fur': {
      let tufts = '';
      for (let i = 0; i < 14; i++) {
        const x = 63 + i * 5.3;
        tufts += `M${n(x)} ${i % 2 ? 31 : 29}q2 -5 4 0`;
      }
      let tex = '';
      const r = rng(`fur${p.seed}`);
      for (let i = 0; i < 40; i++) tex += `M${n(64 + r() * 72)} ${n(32 + r() * 28)}l${n(-1 + r() * 2)} ${n(2 + r() * 3)}`;
      return wrap(`<path d="M62 64C58 48 60 34 66 30C82 24 118 24 134 30C140 34 142 48 138 64C114 68 86 68 62 64Z" fill="${g}"${st(1.3, L)}/><path d="${tufts}" fill="${c}" stroke="${L}" stroke-width="0.8"/><path d="${tex}" fill="none" stroke="${hi}" stroke-opacity="0.5" stroke-width="1" stroke-linecap="round"/><path d="M62 56C86 60 114 60 138 56V66C114 70 86 70 62 66Z" fill="${dk(c, 0.25)}"/>`);
    }
    case 'wide':
      return wrap(`<g transform="rotate(-8 100 56)"><path d="M18 60C30 44 170 44 182 60C176 72 24 72 18 60Z" fill="${dk(c, 0.1)}"${st(1.3, L)}/><path d="M64 56C62 34 78 24 100 24C122 24 138 34 136 56C114 60 86 60 64 56Z" fill="${g}"${st(1.3, L)}/><path d="M64 48C88 52 112 52 136 48V56C112 60 88 60 64 56Z" fill="#1a1a1a"/><path d="M128 50C146 30 160 24 172 26C162 32 150 42 136 54Z" fill="#1a1a1a"${st(0.8, '#000')}/><path d="M134 50C148 36 158 30 168 28" fill="none" stroke="#555" stroke-width="0.6"/><circle cx="130" cy="52" r="4" fill="#f6f1e6" stroke="#bdb3a0" stroke-width="0.6"/><path d="M76 38C80 30 88 27 96 26" fill="none" stroke="${hi}" stroke-opacity="0.5" stroke-width="2.5" stroke-linecap="round"/></g>`);
    default:
      return '';
  }
}

function clothing(p, id, c, skin, line, st, neckW) {
  const o = p.outfit || 'suit';
  const cl = `url(#${id}cl)`;
  const L = dk(c, 0.6);
  const shirt = hex(p.shirt || '#f4f1ea');
  const body = 'M8 200C10 172 28 158 58 152C72 149 84 146 100 146C116 146 128 149 142 152C172 158 190 172 192 200Z';
  let s = '';
  const tie = () => {
    const t = p.tie;
    const tc = hex(p.tieColor || '#8a1a1a');
    if (t === 'tie') return `<path d="M95 150L105 150L103 158L108 196L100 204L92 196L97 158Z" fill="${tc}"${st(1, dk(tc, 0.5))}/><path d="M95 150H105L103 158H97Z" fill="${dk(tc, 0.15)}"/><path d="M98 168L104 174M97 180L104 186" stroke="${lt(tc, 0.25)}" stroke-width="1.4"/>`;
    if (t === 'bowtie') return `<path d="M100 155L86 147L86 163ZM100 155L114 147L114 163Z" fill="${tc}"${st(1, dk(tc, 0.5))}/><rect x="96.5" y="151.5" width="7" height="7" rx="2" fill="${dk(tc, 0.15)}"${st(0.8, dk(tc, 0.5))}/>`;
    if (t === 'string') return `<path d="M96 152C96 168 94 182 92 196M104 152C104 168 106 182 108 196" fill="none" stroke="${tc}" stroke-width="1.4"/><ellipse cx="100" cy="158" rx="5" ry="4" fill="#c0c8d0" stroke="#6a7480" stroke-width="0.8"/><circle cx="100" cy="158" r="1.8" fill="#2f8a9a"/>`;
    if (t === 'cravat') return `<path d="M92 148C96 154 104 154 108 148L110 158C106 168 104 176 100 180C96 176 94 168 90 158Z" fill="${tc}"${st(1, dk(tc, 0.5))}/><circle cx="100" cy="160" r="2.2" fill="#e2c060"/>`;
    return '';
  };
  const shirtV = (depth = 200) => `<path d="M84 146L100 ${depth}L116 146Z" fill="${shirt}"${st(1, dk(shirt, 0.35))}/>`;
  const collar = () => `<path d="M86 144L100 156L94 162L82 150ZM114 144L100 156L106 162L118 150Z" fill="${shirt}"${st(1, dk(shirt, 0.35))}/>`;
  switch (o) {
    case 'suit':
    case 'tux': {
      if (p.pinstripe) {
        s += `<defs><pattern id="${id}pin" width="7" height="7" patternUnits="userSpaceOnUse"><path d="M3.5 0V7" stroke="#d8d8e0" stroke-opacity="0.35" stroke-width="0.7"/></pattern></defs>`;
      }
      if (p.tweed) {
        s += `<defs><pattern id="${id}tw" width="5" height="5" patternUnits="userSpaceOnUse"><path d="M0 5L5 0M0 0L5 5" stroke="${lt(c, 0.25)}" stroke-opacity="0.35" stroke-width="0.6"/></pattern></defs>`;
      }
      s += `<path d="${body}" fill="${cl}"${st(1.3, L)}/>`;
      if (p.pinstripe) s += `<path d="${body}" fill="url(#${id}pin)"/>`;
      if (p.tweed) s += `<path d="${body}" fill="url(#${id}tw)"/>`;
      s += shirtV(206) + collar() + tie();
      const lap = o === 'tux' ? dk(c, 0.2) : c;
      s += `<path d="M84 146L66 156L76 166L70 172L96 204L100 204L86 162Z" fill="${lap}"${st(1.2, L)}/><path d="M116 146L134 156L124 166L130 172L104 204L100 204L114 162Z" fill="${lap}"${st(1.2, L)}/>`;
      if (o === 'tux') s += `<path d="M84 146L70 158L94 200M116 146L130 158L106 200" fill="none" stroke="#ffffff" stroke-opacity="0.18" stroke-width="2"/>`;
      s += `<path d="M146 174L162 172L160 178Z" fill="${p.pocket || '#f4f1ea'}"${st(0.8, L)}/>`;
      break;
    }
    case 'vest': {
      s += `<path d="${body}" fill="${shirt}"${st(1.3, dk(shirt, 0.35))}/>`;
      s += `<path d="M40 178C44 170 50 164 56 160M160 178C156 170 150 164 144 160" fill="none" stroke="${dk(shirt, 0.15)}" stroke-width="1.5"/>`;
      s += `<path d="M58 200L60 156C70 152 78 149 86 147L100 196V200Z" fill="${cl}"${st(1.2, L)}/><path d="M142 200L140 156C130 152 122 149 114 147L100 196V200Z" fill="${cl}"${st(1.2, L)}/>`;
      s += collar() + tie();
      s += `<circle cx="96" cy="182" r="1.8" fill="#d8c070"/><circle cx="104" cy="182" r="1.8" fill="#d8c070"/>`;
      if (p.pin === 'clover') s += `<g transform="translate(126 170)"><circle cx="-3" cy="-3" r="3.2" fill="#2fa84f"/><circle cx="3" cy="-3" r="3.2" fill="#2fa84f"/><circle cx="-3" cy="3" r="3.2" fill="#2fa84f"/><circle cx="3" cy="3" r="3.2" fill="#2fa84f"/><path d="M0 0L4 9" stroke="#1f7a3a" stroke-width="1.2"/></g>`;
      break;
    }
    case 'western': {
      s += `<path d="${body}" fill="${shirt}"${st(1.3, dk(shirt, 0.35))}/>`;
      s += `<path d="M30 176C50 168 70 166 86 166M170 176C150 168 130 166 114 166" fill="none" stroke="${dk(shirt, 0.2)}" stroke-width="1.2"/>`;
      s += `<path d="M50 200L54 158C66 153 76 150 86 148L98 200Z" fill="${cl}"${st(1.2, L)}/><path d="M150 200L146 158C134 153 124 150 114 148L102 200Z" fill="${cl}"${st(1.2, L)}/>`;
      s += collar() + tie();
      s += `<path d="M138 168L146 166" stroke="#d8c070" stroke-width="1.2"/><path d="M142 166V176" stroke="#d8c070" stroke-width="0.8"/>`;
      break;
    }
    case 'denim': {
      s += `<path d="${body}" fill="${cl}"${st(1.3, L)}/>`;
      s += `<path d="M30 174C52 166 74 164 92 166M170 174C148 166 126 164 108 166" fill="none" stroke="${lt(c, 0.35)}" stroke-width="1" stroke-dasharray="2 2"/>`;
      s += `<path d="M100 150V200" stroke="${dk(c, 0.3)}" stroke-width="1.2"/><circle cx="100" cy="176" r="1.6" fill="#e8e0d0"/><circle cx="100" cy="190" r="1.6" fill="#e8e0d0"/>`;
      s += `<path d="M84 146L100 160L116 146L118 152L100 168L82 152Z" fill="${dk(c, 0.1)}"${st(1, L)}/>`;
      if (p.bandana) {
        const b = hex(p.bandana);
        s += `<path d="M${n(100 - neckW - 4)} 140C92 146 108 146 ${n(100 + neckW + 4)} 140L112 156L100 172L88 156Z" fill="${b}"${st(1, dk(b, 0.5))}/><circle cx="96" cy="154" r="1" fill="#fff"/><circle cx="104" cy="156" r="1" fill="#fff"/><circle cx="100" cy="162" r="1" fill="#fff"/>`;
      }
      break;
    }
    case 'leather': {
      s += `<path d="M84 146L100 200L116 146Z" fill="${shirt}"/>`;
      s += `<path d="${body}" fill="${cl}"${st(1.3, L)}/>`;
      s += `<path d="M84 146C80 160 86 180 96 200H104C110 184 116 166 116 146C110 150 90 150 84 146Z" fill="${shirt}"${st(1, dk(shirt, 0.4))}/>`;
      s += `<path d="M84 145L60 154L74 180L92 166Z" fill="${dk(c, 0.15)}"${st(1.2, '#000')}/><path d="M116 145L140 154L126 180L108 166Z" fill="${dk(c, 0.15)}"${st(1.2, '#000')}/>`;
      s += `<path d="M110 168L116 200" stroke="#9aa0a8" stroke-width="1.4" stroke-dasharray="1.4 1"/>`;
      s += `<path d="M40 180C46 170 56 164 64 162M64 160L70 170" fill="none" stroke="#ffffff" stroke-opacity="0.18" stroke-width="3" stroke-linecap="round"/>`;
      break;
    }
    case 'dress': {
      s += `<path d="${body}" fill="url(#${id}neck)"${st(1.2, line)}/>`;
      s += `<path d="M24 200C30 186 46 176 62 174C74 182 88 186 100 186C112 186 126 182 138 174C154 176 170 186 176 200Z" fill="${cl}"${st(1.2, L)}/>`;
      s += `<path d="M62 174L58 156M138 174L142 156" stroke="${dk(c, 0.2)}" stroke-width="2.4"/>`;
      s += `<path d="M70 180C84 188 116 188 130 180" fill="none" stroke="${lt(c, 0.3)}" stroke-opacity="0.6" stroke-width="1.2"/>`;
      break;
    }
    case 'qipao': {
      const tr = hex(p.trim || '#e2b040');
      s += `<path d="${body}" fill="${cl}"${st(1.3, L)}/>`;
      s += `<path d="M${n(100 - neckW - 2)} 128C${n(100 - neckW - 2)} 138 ${n(100 - neckW - 4)} 146 ${n(100 - neckW - 6)} 150H${n(100 + neckW + 6)}C${n(100 + neckW + 4)} 146 ${n(100 + neckW + 2)} 138 ${n(100 + neckW + 2)} 128C112 132 88 132 ${n(100 - neckW - 2)} 128Z" fill="${cl}"${st(1.2, L)}/>`;
      s += `<path d="M${n(100 - neckW - 2)} 130C88 134 112 134 ${n(100 + neckW + 2)} 130" fill="none" stroke="${tr}" stroke-width="1.6"/>`;
      s += `<path d="M100 150C110 156 120 160 134 162" fill="none" stroke="${tr}" stroke-width="2.2"/><path d="M118 158L122 162M126 160L129 164" stroke="${tr}" stroke-width="1.6"/>`;
      let fl = '';
      for (const [x, y] of [[60, 180], [150, 186], [76, 196]]) fl += `<circle cx="${x}" cy="${y}" r="5" fill="none" stroke="${tr}" stroke-opacity="0.55" stroke-width="1"/><circle cx="${x}" cy="${y}" r="1.6" fill="${tr}" fill-opacity="0.6"/>`;
      s += fl;
      break;
    }
    case 'hoodie': {
      s += `<path d="${body}" fill="${cl}"${st(1.3, L)}/>`;
      s += `<path d="M66 150C72 164 86 170 100 170C114 170 128 164 134 150C124 146 112 144 100 144C88 144 76 146 66 150Z" fill="${dk(c, 0.2)}"${st(1.2, L)}/>`;
      s += `<path d="M92 166C92 176 90 186 91 192M108 166C108 176 110 186 109 192" fill="none" stroke="#f0f0f0" stroke-width="1.6" stroke-linecap="round"/><circle cx="91" cy="193" r="1.6" fill="#ccc"/><circle cx="109" cy="193" r="1.6" fill="#ccc"/>`;
      s += `<path d="M30 190C34 176 44 168 56 162" fill="none" stroke="#ffffff" stroke-opacity="0.15" stroke-width="3" stroke-linecap="round"/>`;
      break;
    }
    case 'turtleneck': {
      s += `<path d="${body}" fill="${cl}"${st(1.3, L)}/>`;
      const tn = `M${n(100 - neckW - 3)} 124C${n(100 - neckW - 3)} 136 ${n(100 - neckW - 6)} 146 ${n(100 - neckW - 10)} 154C88 160 112 160 ${n(100 + neckW + 10)} 154C${n(100 + neckW + 6)} 146 ${n(100 + neckW + 3)} 136 ${n(100 + neckW + 3)} 124C112 128 88 128 ${n(100 - neckW - 3)} 124Z`;
      s += `<path d="${tn}" fill="${lt(c, 0.05)}"${st(1.2, L)}/>`;
      let rib = '';
      for (let i = -4; i <= 4; i++) rib += `M${100 + i * 4} 130L${100 + i * 4.6} 155`;
      s += `<path d="${rib}" stroke="${dk(c, 0.3)}" stroke-width="0.8"/>`;
      break;
    }
    case 'tiara': {
      let jewels = '';
      for (let i = -3; i <= 3; i++) {
        const x = 100 + i * 9;
        const h = 14 - Math.abs(i) * 3;
        jewels += `<path d="M${x - 4} 46L${x} ${46 - h}L${x + 4} 46Z" fill="#e8f4fc" stroke="#9ab8d0" stroke-width="0.7"/><circle cx="${x}" cy="${46 - h}" r="1.6" fill="#ffffff"/>`;
      }
      return `<path d="M70 50C80 42 120 42 130 50L130 46C120 38 80 38 70 46Z" fill="#dfe9f2" stroke="#9ab8d0" stroke-width="0.8"/>${jewels}<path d="M100 26L103 33L100 40L97 33Z" fill="#8fd0ff" stroke="#5a8ab0" stroke-width="0.6"/>`;
    }
    case 'chef': {
      s += `<path d="${body}" fill="#f7f5f0"${st(1.3, '#b8b2a8')}/>`;
      s += `<path d="M84 146C96 160 110 172 128 200" fill="none" stroke="#c8c2b8" stroke-width="1.4"/>`;
      for (const [x, y] of [[112, 166], [122, 180], [96, 170], [106, 186]]) s += `<circle cx="${x}" cy="${y}" r="2.4" fill="#e8e4dc" stroke="#a8a298" stroke-width="0.8"/>`;
      const b = hex(p.bandana || '#c0392b');
      s += `<path d="M${n(100 - neckW - 4)} 138C92 146 108 146 ${n(100 + neckW + 4)} 138L${n(100 + neckW + 6)} 148C108 154 92 154 ${n(100 - neckW - 6)} 148Z" fill="${b}"${st(1, dk(b, 0.5))}/><path d="M96 150L90 164L100 156L110 164L104 150Z" fill="${b}"${st(1, dk(b, 0.5))}/>`;
      s += `<path d="M84 142L100 150L116 142L120 150L100 158L80 150Z" fill="#fbfaf7"${st(1, '#b8b2a8')}/>`;
      break;
    }
    case 'cardigan': {
      s += `<path d="${body}" fill="${shirt}"${st(1.2, dk(shirt, 0.35))}/>`;
      s += `<path d="M8 200C10 172 28 158 58 152C70 150 80 148 86 147C88 166 90 184 92 200Z" fill="${cl}"${st(1.2, L)}/><path d="M192 200C190 172 172 158 142 152C130 150 120 148 114 147C112 166 110 184 108 200Z" fill="${cl}"${st(1.2, L)}/>`;
      s += `<path d="M86 150C96 158 104 158 114 150" fill="none" stroke="${dk(shirt, 0.25)}" stroke-width="1"/>`;
      for (const y of [168, 182, 196]) s += `<circle cx="91" cy="${y}" r="1.8" fill="${lt(c, 0.4)}"/>`;
      let knit = '';
      for (let y = 160; y < 200; y += 6) knit += `M24 ${y + 8}Q30 ${y + 4} 36 ${y + 8}M164 ${y + 8}Q170 ${y + 4} 176 ${y + 8}`;
      s += `<path d="${knit}" fill="none" stroke="${lt(c, 0.25)}" stroke-opacity="0.4" stroke-width="0.8"/>`;
      break;
    }
    case 'fur': {
      const fc = hex(p.furColor || '#f4f7fa');
      s += `<path d="${body}" fill="${cl}"${st(1.3, L)}/>`;
      const r = rng(`furcoat${p.seed}`);
      let blobs = '';
      // shawl collar: a soft fluffy band from the shoulders down to a V
      const edge = (side) => {
        let d = '';
        for (let i = 0; i <= 14; i++) {
          const t = i / 14;
          const x = 100 + side * (16 + 40 * Math.sin(t * Math.PI * 0.5) - 30 * t * t);
          const y = 146 + t * 56;
          d += `<circle cx="${n(x)}" cy="${n(y)}" r="${n(7 + r() * 3.5 + (1 - t) * 3)}" fill="${fc}"/>`;
        }
        return d;
      };
      blobs += `<path d="M${n(100 - neckW - 8)} 142C70 150 56 170 60 200H140C144 170 130 150 ${n(100 + neckW + 8)} 142C112 150 88 150 ${n(100 - neckW - 8)} 142Z" fill="${fc}"/>`;
      blobs += edge(-1) + edge(1);
      blobs += `<path d="M${n(100 - neckW + 2)} 144C92 156 108 156 ${n(100 + neckW - 2)} 144L106 200H94Z" fill="${dk(c, 0.1)}"/>`;
      s += `<g>${blobs}</g>`;
      let tex = '';
      for (let i = 0; i < 70; i++) {
        const side = i % 2 ? 1 : -1;
        tex += `M${n(100 + side * (14 + r() * 44))} ${n(146 + r() * 54)}q${n(-2 + r() * 4)} 2 ${n(-1 + r() * 2)} ${n(4 + r() * 3)}`;
      }
      s += `<path d="${tex}" fill="none" stroke="${dk(fc, 0.18)}" stroke-opacity="0.6" stroke-width="0.9" stroke-linecap="round"/>`;
      break;
    }
    default:
      s += `<path d="${body}" fill="${cl}"${st(1.3, L)}/>`;
  }
  // necklace
  if (p.necklace === 'pearl') {
    let pearls = '';
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      const x = 100 - neckW - 6 + t * (neckW * 2 + 12);
      const y = 146 + Math.sin(t * Math.PI) * 14;
      pearls += `<circle cx="${n(x)}" cy="${n(y)}" r="2.3" fill="#f6f1e6" stroke="#bdb3a0" stroke-width="0.5"/>`;
    }
    s += pearls;
  }
  return s;
}

/* ---------- blob URL cache ---------- */

const cache = new Map();

/**
 * Cached blob: URL of an avatar portrait.
 * @param {{seed:string, style?:object}} spec
 */
export function avatarURL(spec) {
  const s = typeof spec === 'string' ? { seed: spec } : spec || {};
  const key = `${s.seed}|${s.style ? JSON.stringify(s.style) : ''}`;
  let u = cache.get(key);
  if (!u) {
    const svg = avatarSVG(s);
    try {
      u = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    } catch {
      u = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    }
    cache.set(key, u);
  }
  return u;
}

/** Display names of the built-in characters (seed → name). */
export const CHARACTERS = {
  lou: 'Lucky Lou', rouge: 'Madame Rouge', doc: 'Doc Holloway', prof: 'The Professor', tony: 'Big Tony',
  ice: 'Ice Queen', jake: 'Cowboy Jake', rose: 'Grandma Rose', vik: 'Viktor "The Bear"', mei: 'Mei Lin',
  sal: 'Sal the Chef', duke: 'The Duke', zara: 'Zara Quick', hank: 'Hank the Tank', nina: 'Nina Nines',
  ollie: 'Ollie Ace',
};
