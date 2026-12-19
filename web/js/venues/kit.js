// BackroomPoker – painting toolkit shared by the procedural venue backdrops.
// Everything here is plain Canvas 2D; no images are loaded.

export const TAU = Math.PI * 2;

/** Deterministic PRNG (mulberry32). Returns () => [0,1). */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Random helpers bound to a PRNG. */
export function rand(r) {
  return {
    r,
    f: (a = 0, b = 1) => a + (b - a) * r(),
    i: (a, b) => Math.floor(a + (b - a + 1) * r()),
    pick: (arr) => arr[Math.floor(r() * arr.length)],
    chance: (p) => r() < p,
  };
}

/** Create an offscreen canvas (a real <canvas>, which works everywhere). */
export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

export function hexToRgb(hex) {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map((x) => x + x).join('');
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** CSS rgba() from a hex colour or [r,g,b] array. */
export function rgba(c, a = 1) {
  const [r, g, b] = Array.isArray(c) ? c : hexToRgb(c);
  return `rgba(${r | 0},${g | 0},${b | 0},${a})`;
}

/** Mix two hex colours, returns hex. */
export function mix(c1, c2, t) {
  const a = hexToRgb(c1), b = hexToRgb(c2);
  const m = a.map((v, i) => Math.round(v + (b[i] - v) * t));
  return '#' + m.map((v) => v.toString(16).padStart(2, '0')).join('');
}

export const shade = (c, t) => (t < 0 ? mix(c, '#000000', -t) : mix(c, '#ffffff', t));

export function lgrad(g, x0, y0, x1, y1, stops) {
  const gr = g.createLinearGradient(x0, y0, x1, y1);
  for (const [o, c] of stops) gr.addColorStop(Math.min(1, Math.max(0, o)), c);
  return gr;
}

export function rgrad(g, x, y, r0, r1, stops, x0 = x, y0 = y) {
  const gr = g.createRadialGradient(x0, y0, r0, x, y, r1);
  for (const [o, c] of stops) gr.addColorStop(Math.min(1, Math.max(0, o)), c);
  return gr;
}

export function roundRect(g, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

/** Fill an ellipse-shaped radial gradient (stops in [0,1] of radius). */
export function ellipseGlow(g, x, y, rx, ry, stops) {
  g.save();
  g.translate(x, y);
  g.scale(rx / ry, 1);
  g.fillStyle = rgrad(g, 0, 0, 0, ry, stops);
  g.fillRect(-ry, -ry, ry * 2, ry * 2);
  g.restore();
}

const spriteCache = new Map();
/**
 * Cached soft glow sprite. `core` (0..1) controls how hot the centre is.
 * Used for every animated light so per-frame cost is one drawImage.
 */
export function glowSprite(color, core = 0.15, size = 128) {
  const key = color + core + size;
  let c = spriteCache.get(key);
  if (c) return c;
  c = makeCanvas(size, size);
  const g = c.getContext('2d');
  const h = size / 2;
  const rgb = hexToRgb(color);
  const gr = g.createRadialGradient(h, h, 0, h, h, h);
  gr.addColorStop(0, rgba(rgb, 1));
  gr.addColorStop(core, rgba(rgb, 0.55));
  gr.addColorStop(Math.min(0.95, core + 0.3), rgba(rgb, 0.16));
  gr.addColorStop(0.75, rgba(rgb, 0.05));
  gr.addColorStop(1, rgba(rgb, 0));
  g.fillStyle = gr;
  g.fillRect(0, 0, size, size);
  spriteCache.set(key, c);
  return c;
}

/** Bokeh disc sprite: flat disc with a slightly brighter rim. */
export function bokehSprite(color, size = 96) {
  const key = 'bokeh' + color + size;
  let c = spriteCache.get(key);
  if (c) return c;
  c = makeCanvas(size, size);
  const g = c.getContext('2d');
  const h = size / 2;
  const rgb = hexToRgb(color);
  const gr = g.createRadialGradient(h, h, 0, h, h, h);
  gr.addColorStop(0, rgba(rgb, 0.35));
  gr.addColorStop(0.72, rgba(rgb, 0.45));
  gr.addColorStop(0.86, rgba(rgb, 0.7));
  gr.addColorStop(0.93, rgba(rgb, 0.3));
  gr.addColorStop(1, rgba(rgb, 0));
  g.fillStyle = gr;
  g.fillRect(0, 0, size, size);
  spriteCache.set(key, c);
  return c;
}

/** Draw a sprite centred at (x,y) with radius r and alpha a. */
export function glow(g, sprite, x, y, r, a = 1, sy = 1) {
  if (a <= 0.003 || r <= 0) return;
  g.globalAlpha = Math.min(1, a);
  g.drawImage(sprite, x - r, y - r * sy, r * 2, r * 2 * sy);
}

/**
 * Smooth fractal noise as a greyscale canvas (white with varying alpha),
 * built by upscaling random low-res canvases (cheap, no per-pixel maths).
 */
export function cloudCanvas(w, h, r, { octaves = 5, base = 4, alpha = 1, color = '#ffffff', tile = false } = {}) {
  const c = makeCanvas(w, h);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  const rgb = hexToRgb(color);
  let amp = 0.55;
  for (let o = 0; o < octaves; o++) {
    const n = base * (1 << o);
    const nw = n, nh = Math.max(2, Math.round((n * h) / w));
    const s = makeCanvas(nw + (tile ? 0 : 2), nh + (tile ? 0 : 2));
    const sg = s.getContext('2d');
    const img = sg.createImageData(s.width, s.height);
    for (let i = 0; i < img.data.length; i += 4) {
      img.data[i] = rgb[0];
      img.data[i + 1] = rgb[1];
      img.data[i + 2] = rgb[2];
      img.data[i + 3] = 255 * r();
    }
    sg.putImageData(img, 0, 0);
    g.globalAlpha = amp * alpha;
    if (tile) {
      // draw with wrap so the result tiles horizontally
      const cw = w / nw;
      g.drawImage(s, -cw / 2, -h / nh / 2, w + cw, h + h / nh);
    } else {
      g.drawImage(s, 1, 1, nw, nh, 0, 0, w, h);
    }
    amp *= 0.55;
  }
  g.globalAlpha = 1;
  return c;
}

let grainTileCache = null;
function grainTile() {
  if (grainTileCache) return grainTileCache;
  const c = makeCanvas(256, 256);
  const g = c.getContext('2d');
  const img = g.createImageData(256, 256);
  const r = rng(1234);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 128 + (r() + r() + r() - 1.5) * 120;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  grainTileCache = c;
  return c;
}

/** Film grain overlay. */
export function grain(g, W, H, amount = 0.08) {
  g.save();
  g.globalCompositeOperation = 'overlay';
  g.globalAlpha = amount;
  g.fillStyle = g.createPattern(grainTile(), 'repeat');
  g.fillRect(0, 0, W, H);
  g.restore();
}

/**
 * Pseudo-3D floor: maps a tiling texture onto the ground plane below `top`
 * with a vanishing line at k.hz. sBottom = screen px per texel at the bottom edge.
 */
export function perspectiveFloor(g, tex, k, { top = k.base, sBottom = 1, foreshorten = 1.7, xShift = 0, zShift = 0 } = {}) {
  const { W, H, hz } = k;
  const pat = g.createPattern(tex, 'repeat');
  const camH = (H - hz) / sBottom;
  const f = (H - hz) * foreshorten;
  g.save();
  g.fillStyle = pat;
  for (let y = Math.floor(top); y < H; y++) {
    const dist = y + 0.5 - hz;
    if (dist <= 0) continue;
    const s = dist / camH;
    const Z = (f * camH) / dist + zShift;
    g.setTransform(s, 0, 0, s, W / 2 + xShift * s, y - s * Z);
    g.fillRect(-W / 2 / s - xShift - 2, Z, W / s + 4, 1.02 / s);
  }
  g.restore();
}

/** Mirror the band [y0,y1) downward below y1 to fake a glossy floor. */
export function reflect(g, k, y0, y1, alpha = 0.25, fadeLen = 0.5) {
  const { W, H } = k;
  const hgt = Math.min(y1 - y0, H - y1);
  if (hgt <= 0) return;
  const tmp = makeCanvas(W, hgt);
  const tg = tmp.getContext('2d');
  tg.translate(0, hgt);
  tg.scale(1, -1);
  tg.drawImage(g.canvas, 0, y1 - hgt, W, hgt, 0, 0, W, hgt);
  tg.setTransform(1, 0, 0, 1, 0, 0);
  tg.globalCompositeOperation = 'destination-in';
  tg.fillStyle = lgrad(tg, 0, 0, 0, hgt, [[0, 'rgba(0,0,0,1)'], [fadeLen, 'rgba(0,0,0,0.25)'], [1, 'rgba(0,0,0,0)']]);
  tg.fillRect(0, 0, W, hgt);
  g.save();
  g.globalAlpha = alpha;
  if (typeof g.filter === 'string') g.filter = `blur(${Math.max(1, k.u * 0.25)}px)`;
  g.drawImage(tmp, 0, y1);
  g.restore();
}

/** Blur a whole canvas cheaply (filter when available, else down/up-scale). */
export function blurred(src, radius) {
  const W = src.width, H = src.height;
  const out = makeCanvas(W, H);
  const og = out.getContext('2d');
  if (typeof og.filter === 'string' && radius > 0) {
    og.filter = `blur(${radius}px)`;
    og.drawImage(src, 0, 0);
    og.filter = 'none';
    // filter darkens edges by sampling transparent pixels: patch the border
    return out;
  }
  const f = Math.max(2, radius / 1.5);
  const s1 = makeCanvas(W / f, H / f);
  const g1 = s1.getContext('2d');
  g1.imageSmoothingQuality = 'high';
  g1.drawImage(src, 0, 0, s1.width, s1.height);
  og.imageSmoothingQuality = 'high';
  og.drawImage(s1, 0, 0, W, H);
  return out;
}

/**
 * Depth-of-field: blends a blurred copy of the canvas into an elliptical
 * zone around (cx,cy) – the table area – and optionally darkens it.
 */
export function depthOfField(g, k, { rx = 0.46, ry = 0.42, cy = 0.52, radius = 6, darken = 0.25 } = {}) {
  const { W, H } = k;
  const b = blurred(g.canvas, radius * k.u * 0.12);
  const bg = b.getContext('2d');
  bg.globalCompositeOperation = 'destination-in';
  const R = Math.max(W * rx, H * ry);
  bg.save();
  bg.translate(W / 2, H * cy);
  bg.scale((W * rx) / R, (H * ry) / R);
  bg.fillStyle = rgrad(bg, 0, 0, 0, R, [[0, 'rgba(0,0,0,1)'], [0.62, 'rgba(0,0,0,0.92)'], [1, 'rgba(0,0,0,0)']]);
  bg.fillRect(-R, -R, R * 2, R * 2);
  bg.restore();
  g.drawImage(b, 0, 0);
  if (darken > 0) {
    ellipseGlow(g, W / 2, H * cy, W * rx, H * ry, [[0, `rgba(0,0,0,${darken})`], [0.7, `rgba(0,0,0,${darken * 0.6})`], [1, 'rgba(0,0,0,0)']]);
  }
}

/** Elliptical vignette. */
export function vignette(g, k, strength = 0.75, color = '#000000', inner = 0.45) {
  const { W, H } = k;
  const R = Math.hypot(W, H) / 2;
  g.save();
  g.translate(W / 2, H / 2);
  g.scale(W / 2 / R * 1.18, H / 2 / R * 1.18);
  g.fillStyle = rgrad(g, 0, 0, 0, R, [[0, rgba(color, 0)], [inner, rgba(color, 0)], [0.8, rgba(color, strength * 0.55)], [1, rgba(color, strength)]]);
  g.fillRect(-R, -R, R * 2, R * 2);
  g.restore();
}

/** Colour grade: soft-light wash + shadow tint (multiply). */
export function grade(g, k, { wash = null, washAlpha = 0.25, shadow = null, shadowAlpha = 0.2, lift = null, liftAlpha = 0.06 } = {}) {
  const { W, H } = k;
  g.save();
  if (wash) {
    g.globalCompositeOperation = 'soft-light';
    g.globalAlpha = washAlpha;
    g.fillStyle = wash;
    g.fillRect(0, 0, W, H);
  }
  if (shadow) {
    g.globalCompositeOperation = 'multiply';
    g.globalAlpha = shadowAlpha;
    g.fillStyle = shadow;
    g.fillRect(0, 0, W, H);
  }
  if (lift) {
    g.globalCompositeOperation = 'screen';
    g.globalAlpha = liftAlpha;
    g.fillStyle = lift;
    g.fillRect(0, 0, W, H);
  }
  g.restore();
}

/** Lighting pass: multiply darkness everywhere except under the given lights. */
export function darkness(g, k, color, alpha, lights = []) {
  const { W, H } = k;
  const L = makeCanvas(W, H);
  const lg = L.getContext('2d');
  lg.fillStyle = rgba(color, alpha);
  lg.fillRect(0, 0, W, H);
  lg.globalCompositeOperation = 'destination-out';
  for (const l of lights) {
    const sx = l.sx || 1, sy = l.sy || 1;
    lg.save();
    lg.translate(l.x, l.y);
    lg.scale(sx, sy);
    lg.fillStyle = rgrad(lg, 0, 0, 0, l.r, [[0, `rgba(0,0,0,${l.a ?? 1})`], [0.4, `rgba(0,0,0,${(l.a ?? 1) * 0.6})`], [1, 'rgba(0,0,0,0)']]);
    lg.fillRect(-l.r, -l.r, l.r * 2, l.r * 2);
    lg.restore();
  }
  g.save();
  g.globalCompositeOperation = 'multiply';
  g.drawImage(L, 0, 0);
  g.restore();
}

/** Additive warm light blob baked into the static layer. */
export function lightAdd(g, x, y, r, color, a = 0.5, sx = 1, sy = 1, mode = 'lighter') {
  g.save();
  g.globalCompositeOperation = mode;
  g.translate(x, y);
  g.scale(sx, sy);
  g.fillStyle = rgrad(g, 0, 0, 0, r, [[0, rgba(color, a)], [0.25, rgba(color, a * 0.5)], [0.6, rgba(color, a * 0.15)], [1, rgba(color, 0)]]);
  g.fillRect(-r, -r, r * 2, r * 2);
  g.restore();
}

/** Simple wood grain texture (horizontal grain). */
export function woodTexture(w, h, base, r, { dark = 0.35, lines = 60, plank = 0, vertical = false, gap = '#000000', knots = 4 } = {}) {
  const c = makeCanvas(w, h);
  const g = c.getContext('2d');
  const R = rand(r);
  g.fillStyle = base;
  g.fillRect(0, 0, w, h);
  if (vertical) {
    g.translate(w, 0);
    g.rotate(Math.PI / 2);
    [w, h] = [h, w];
  }
  // broad colour variation
  const cl = cloudCanvas(w, h, r, { octaves: 4, base: 3, color: shade(base, -0.5) });
  g.globalAlpha = 0.5;
  g.drawImage(cl, 0, 0);
  g.globalAlpha = 1;
  for (let i = 0; i < lines; i++) {
    const y = R.f(0, h);
    g.strokeStyle = rgba(R.chance(0.3) ? shade(base, 0.25) : shade(base, -0.5), R.f(0.08, dark));
    g.lineWidth = R.f(0.5, 2.2);
    g.beginPath();
    g.moveTo(0, y);
    const a = R.f(1, 4), fq = R.f(0.002, 0.01), ph = R.f(0, TAU);
    for (let x = 0; x <= w; x += 8) g.lineTo(x, y + Math.sin(x * fq + ph) * a);
    g.stroke();
  }
  for (let i = 0; i < knots; i++) {
    const x = R.f(0, w), y = R.f(0, h), rr = R.f(3, 8);
    g.fillStyle = rgba(shade(base, -0.6), 0.5);
    g.beginPath();
    g.ellipse(x, y, rr * 2.2, rr, 0, 0, TAU);
    g.fill();
  }
  if (plank > 0) {
    for (let y = 0; y < h; y += plank) {
      g.fillStyle = rgba(gap, 0.75);
      g.fillRect(0, y, w, 1.6);
      g.fillStyle = rgba('#ffffff', 0.06);
      g.fillRect(0, y + 2, w, 1);
      // butt joints
      const jx = R.f(0, w);
      g.fillStyle = rgba(gap, 0.6);
      g.fillRect(jx, y, 1.5, plank);
      // per-plank tone
      g.fillStyle = rgba(R.chance(0.5) ? '#000000' : '#ffffff', R.f(0, 0.08));
      g.fillRect(0, y, w, plank);
    }
  }
  return c;
}

/** Draw text with neon tubes (outer glow + core). Used in static sprites. */
export function neonText(g, text, x, y, font, color, { core = '#ffffff', glowSize = 18, width = 4, align = 'center' } = {}) {
  g.save();
  g.font = font;
  g.textAlign = align;
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.shadowColor = color;
  for (const [blur, a, lw] of [[glowSize * 2.2, 0.55, width * 2.4], [glowSize, 0.9, width * 1.4]]) {
    g.shadowBlur = blur;
    g.globalAlpha = a;
    g.strokeStyle = color;
    g.lineWidth = lw;
    g.strokeText(text, x, y);
  }
  g.shadowBlur = glowSize * 0.4;
  g.globalAlpha = 1;
  g.strokeStyle = core;
  g.lineWidth = Math.max(1, width * 0.45);
  g.strokeText(text, x, y);
  g.restore();
}

/** A glass bottle silhouette standing on (x, yBase). */
export function bottle(g, x, yBase, w, h, color, { label = null, neck = 0.38, shoulder = 0.16, light = '#ffffff', lightA = 0.35, cap = null } = {}) {
  const bodyH = h * (1 - neck);
  const nw = w * 0.32;
  g.save();
  g.beginPath();
  g.moveTo(x - w / 2, yBase);
  g.lineTo(x - w / 2, yBase - bodyH + h * shoulder);
  g.quadraticCurveTo(x - w / 2, yBase - bodyH, x - nw / 2, yBase - bodyH - h * shoulder * 0.6);
  g.lineTo(x - nw / 2, yBase - h);
  g.lineTo(x + nw / 2, yBase - h);
  g.lineTo(x + nw / 2, yBase - bodyH - h * shoulder * 0.6);
  g.quadraticCurveTo(x + w / 2, yBase - bodyH, x + w / 2, yBase - bodyH + h * shoulder);
  g.lineTo(x + w / 2, yBase);
  g.closePath();
  g.fillStyle = lgrad(g, x - w / 2, 0, x + w / 2, 0, [[0, shade(color, -0.6)], [0.3, color], [0.55, shade(color, 0.1)], [1, shade(color, -0.7)]]);
  g.fill();
  if (label) {
    g.fillStyle = label;
    g.fillRect(x - w / 2, yBase - bodyH * 0.62, w, bodyH * 0.34);
    g.fillStyle = 'rgba(0,0,0,0.25)';
    g.fillRect(x - w / 2, yBase - bodyH * 0.62, w * 0.25, bodyH * 0.34);
  }
  if (cap) {
    g.fillStyle = cap;
    g.fillRect(x - nw / 2 - 0.5, yBase - h, nw + 1, h * 0.09);
  }
  // specular streak
  g.fillStyle = rgba(light, lightA);
  g.fillRect(x - w * 0.28, yBase - bodyH + h * shoulder, Math.max(1, w * 0.1), bodyH * 0.8 - h * shoulder);
  g.fillRect(x - nw * 0.25, yBase - h * 0.95, Math.max(0.6, nw * 0.18), h * neck * 0.6);
  g.restore();
}

/** Flame drawn at runtime (small), base at (x,y). */
export function flame(g, x, y, h, flick, sway = 0) {
  const w = h * 0.32;
  g.save();
  g.translate(x, y);
  g.globalCompositeOperation = 'lighter';
  g.globalAlpha = 1;
  const hh = h * (0.85 + 0.25 * flick);
  g.beginPath();
  g.moveTo(0, 0);
  g.bezierCurveTo(-w, -hh * 0.2, -w * 0.4, -hh * 0.75, sway * w, -hh);
  g.bezierCurveTo(w * 0.4, -hh * 0.75, w, -hh * 0.2, 0, 0);
  g.fillStyle = rgrad(g, 0, -hh * 0.3, 0, hh * 0.75, [[0, 'rgba(255,250,220,0.95)'], [0.35, 'rgba(255,200,90,0.85)'], [0.8, 'rgba(255,110,20,0.35)'], [1, 'rgba(255,60,0,0)']]);
  g.fill();
  g.beginPath();
  g.ellipse(0, -hh * 0.12, w * 0.3, hh * 0.16, 0, 0, TAU);
  g.fillStyle = 'rgba(120,160,255,0.35)';
  g.fill();
  g.restore();
}

/** Smooth 1-D pseudo noise for flicker (sum of incommensurate sines). */
export function flicker(t, seed = 0, speed = 1) {
  const s = seed * 12.9898;
  const v = Math.sin(t * 7.1 * speed + s) * 0.5 + Math.sin(t * 13.7 * speed + s * 1.7) * 0.3 + Math.sin(t * 23.3 * speed + s * 2.3) * 0.2;
  return 0.5 + v * 0.5;
}
