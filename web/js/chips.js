// Casino chips drawn as SVG, and chip stacks for amounts.
import { h } from './ui.js';

export const DENOMS = [
  { v: 100000, base: '#1aa39a', edge: '#f2e6c8', ink: '#063b37' },
  { v: 25000, base: '#e65aa0', edge: '#fff2f8', ink: '#5a0b31' },
  { v: 5000, base: '#ef7d1a', edge: '#fff3e0', ink: '#5a2600' },
  { v: 1000, base: '#e8c22a', edge: '#3b2a00', ink: '#3b2a00' },
  { v: 500, base: '#7b3fc4', edge: '#f1e6ff', ink: '#2a0d4d' },
  { v: 100, base: '#1c1c22', edge: '#f4f0e6', ink: '#f4f0e6' },
  { v: 25, base: '#18843f', edge: '#f4f0e6', ink: '#073a1a' },
  { v: 5, base: '#c62a2f', edge: '#fbefe6', ink: '#4a0709' },
  { v: 1, base: '#eeeae0', edge: '#2a5bc6', ink: '#1d3c80' },
];

const cache = new Map();

function label(v) {
  if (v >= 1000) return (v / 1000) + 'K';
  return String(v);
}

/** Top view of a chip (used for icons and the pot). */
export function chipSVG(d, id = 'c') {
  const spots = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const x = 50 + Math.cos(a) * 41, y = 50 + Math.sin(a) * 41;
    spots.push(`<rect x="${(x - 6).toFixed(2)}" y="${(y - 9).toFixed(2)}" width="12" height="18" rx="2" fill="${d.edge}" transform="rotate(${(a * 180 / Math.PI + 90).toFixed(1)} ${x.toFixed(2)} ${y.toFixed(2)})"/>`);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
<defs><radialGradient id="${id}g" cx="40%" cy="35%" r="75%"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".35"/></radialGradient></defs>
<circle cx="50" cy="50" r="49" fill="${d.base}"/>${spots.join('')}
<circle cx="50" cy="50" r="31" fill="none" stroke="${d.edge}" stroke-width="2" stroke-dasharray="4 3"/>
<circle cx="50" cy="50" r="27" fill="${d.edge}" opacity=".92"/>
<circle cx="50" cy="50" r="27" fill="${d.base}" opacity=".18"/>
<text x="50" y="57" text-anchor="middle" font-family="Inter, system-ui, sans-serif" font-weight="800" font-size="${label(d.v).length > 2 ? 17 : 21}" fill="${d.ink}">${label(d.v)}</text>
<circle cx="50" cy="50" r="49" fill="url(#${id}g)"/>
<circle cx="50" cy="50" r="48.5" fill="none" stroke="#000" stroke-opacity=".35"/></svg>`;
}

/** Side view of a chip (an ellipse with edge stripes), used in stacks. */
function chipSideSVG(d) {
  const stripes = [];
  for (let i = 0; i < 6; i++) {
    const x = 8 + i * 17;
    stripes.push(`<rect x="${x}" y="24" width="7" height="13" fill="${d.edge}"/>`);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 110 44">
<defs><linearGradient id="s" x1="0" x2="1"><stop offset="0" stop-color="#000" stop-opacity=".35"/><stop offset=".35" stop-color="#fff" stop-opacity=".18"/><stop offset=".7" stop-color="#000" stop-opacity=".05"/><stop offset="1" stop-color="#000" stop-opacity=".4"/></linearGradient></defs>
<path d="M2 20 V30 A53 13 0 0 0 108 30 V20 Z" fill="${d.base}"/>${stripes.join('')}
<path d="M2 20 V30 A53 13 0 0 0 108 30 V20 Z" fill="url(#s)"/>
<ellipse cx="55" cy="20" rx="53" ry="13" fill="${d.base}"/>
<ellipse cx="55" cy="20" rx="44" ry="10.5" fill="none" stroke="${d.edge}" stroke-width="5" stroke-dasharray="9 8"/>
<ellipse cx="55" cy="20" rx="30" ry="7.2" fill="${d.edge}" opacity=".85"/>
<ellipse cx="50" cy="17" rx="40" ry="7" fill="#fff" opacity=".12"/>
<ellipse cx="55" cy="20" rx="53" ry="13" fill="none" stroke="#000" stroke-opacity=".3"/></svg>`;
}

function url(key, svg) {
  if (!cache.has(key)) cache.set(key, URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })));
  return cache.get(key);
}

export function chipURL(d) { return url('top' + d.v, chipSVG(d, 'c' + d.v)); }
export function chipSideURL(d) { return url('side' + d.v, chipSideSVG(d)); }

/** Break an amount into chips (largest first), at most `max` chips. */
export function breakdown(amount, max = 24) {
  const out = [];
  let rest = Math.max(0, Math.round(amount));
  for (const d of DENOMS) {
    while (rest >= d.v && out.length < max) {
      out.push(d);
      rest -= d.v;
    }
  }
  if (!out.length && amount > 0) out.push(DENOMS[DENOMS.length - 1]);
  return out;
}

/**
 * Build a chip pile element: up to `columns` stacks side by side, chips
 * stacked upwards. The element is sized in em, so it scales with font-size.
 */
export function chipPile(amount, { columns = 3, max = 30 } = {}) {
  const list = breakdown(amount, max);
  // group by denomination, one stack per denomination (largest left)
  const groups = [];
  for (const d of list) {
    const g = groups.find((x) => x.d === d);
    if (g) g.n++; else groups.push({ d, n: 1 });
  }
  const stacks = groups.slice(0, columns);
  const el = h('div', { class: 'pile' });
  stacks.forEach((g, i) => {
    const col = h('div', { class: 'pile-col' });
    col.style.setProperty('--i', i);
    const n = Math.min(g.n, 12);
    for (let k = 0; k < n; k++) {
      const img = h('img', { src: chipSideURL(g.d), alt: '', draggable: 'false' });
      img.style.setProperty('--k', k);
      col.append(img);
    }
    el.append(col);
  });
  el.style.setProperty('--cols', stacks.length);
  return el;
}
