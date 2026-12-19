// Mississippi riverboat – mahogany panelling, white & gold gingerbread trim,
// brass portholes with the moonlit river sliding past, velvet drapes.
import {
  TAU, rand, makeCanvas, lgrad, rgrad, roundRect, rgba, shade, glowSprite, glow, cloudCanvas,
  perspectiveFloor, darkness, lightAdd, woodTexture,
} from './kit.js';

/** Panorama strip of the river bank at night (tiles horizontally). */
function riverStrip(w, h, R) {
  const c = makeCanvas(w, h);
  const g = c.getContext('2d');
  const hor = h * 0.52;
  g.fillStyle = lgrad(g, 0, 0, 0, hor, [[0, '#050b1e'], [0.6, '#0f2347'], [1, '#2b4a72']]);
  g.fillRect(0, 0, w, hor);
  for (let i = 0; i < w / 6; i++) {
    g.fillStyle = rgba('#ffffff', R.f(0.2, 0.9));
    const s = R.f(0.4, 1.3);
    g.fillRect(R.f(0, w), R.f(0, hor * 0.85), s, s);
  }
  // far bank: tree line silhouettes (seamless: loop over 0..w and wrap)
  const tree = (x, base, hh, col) => {
    g.fillStyle = col;
    g.beginPath();
    g.ellipse(x, base - hh * 0.55, hh * 0.32, hh * 0.5, 0, 0, TAU);
    g.ellipse(x - hh * 0.2, base - hh * 0.35, hh * 0.25, hh * 0.35, 0, 0, TAU);
    g.ellipse(x + hh * 0.2, base - hh * 0.4, hh * 0.27, hh * 0.38, 0, 0, TAU);
    g.fill();
  };
  for (const [col, hmin, hmax, step] of [['#0c1a2a', h * 0.12, h * 0.22, h * 0.07], ['#060e18', h * 0.06, h * 0.16, h * 0.05]]) {
    for (let x = 0; x < w; x += step * R.f(0.6, 1.4)) {
      const hh = R.f(hmin, hmax);
      for (const dx of [0, w, -w]) tree(x + dx, hor + 1, hh, col);
    }
  }
  g.fillStyle = '#060e18';
  g.fillRect(0, hor - h * 0.02, w, h * 0.03);
  // a lit cabin on the bank
  const lx = w * 0.37;
  g.fillStyle = '#ffcf7a';
  g.fillRect(lx, hor - h * 0.04, h * 0.02, h * 0.018);
  g.fillStyle = 'rgba(255,190,100,0.25)';
  g.beginPath(); g.arc(lx, hor - h * 0.03, h * 0.05, 0, TAU); g.fill();
  // water
  g.fillStyle = lgrad(g, 0, hor, 0, h, [[0, '#1a3354'], [0.3, '#0c1c33'], [1, '#040a14']]);
  g.fillRect(0, hor, w, h - hor);
  // reflections of the trees, broken
  for (let y = hor; y < h; y += 2) {
    g.fillStyle = rgba('#7aa0d0', 0.05 + 0.08 * R.f());
    g.fillRect(0, y, w, 1);
  }
  return c;
}

function porthole(g, x, y, r, u) {
  // brass rim with bolts, drawn as an overlay sprite (transparent glass)
  g.save();
  g.beginPath();
  g.arc(x, y, r * 1.32, 0, TAU);
  g.arc(x, y, r, 0, TAU, true);
  g.fillStyle = lgrad(g, x - r, y - r, x + r, y + r, [[0, '#fff0b0'], [0.3, '#c8962e'], [0.6, '#6a4410'], [1, '#e8c060']]);
  g.fill();
  g.beginPath();
  g.arc(x, y, r * 1.12, 0, TAU);
  g.arc(x, y, r * 1.05, 0, TAU, true);
  g.fillStyle = 'rgba(60,35,5,0.6)';
  g.fill();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + 0.2;
    const bx = x + Math.cos(a) * r * 1.2, by = y + Math.sin(a) * r * 1.2;
    g.beginPath(); g.arc(bx, by, r * 0.045, 0, TAU);
    g.fillStyle = rgrad(g, bx, by, 0, r * 0.045, [[0, '#fff4c0'], [1, '#5a3a08']], bx - r * 0.015, by - r * 0.015);
    g.fill();
  }
  g.restore();
}

function curtain(g, x, w, top, bottom, side, u, R) {
  const folds = 5;
  g.save();
  g.beginPath();
  // tied back at ~60% height
  const tie = top + (bottom - top) * 0.6;
  const inner = x + (side < 0 ? w : -w);
  g.moveTo(x, top);
  g.lineTo(inner, top);
  g.quadraticCurveTo(inner + side * w * 0.1, tie - (tie - top) * 0.4, x + (side < 0 ? w * 0.45 : -w * 0.45), tie);
  g.quadraticCurveTo(inner, tie + (bottom - tie) * 0.5, inner + side * -w * 0.1, bottom);
  g.lineTo(x, bottom);
  g.closePath();
  const x0 = Math.min(x, inner), x1 = Math.max(x, inner);
  const stops = [];
  for (let i = 0; i <= folds * 2; i++) stops.push([i / (folds * 2), i % 2 ? '#9a1424' : '#3a040c']);
  g.fillStyle = lgrad(g, x0, 0, x1, 0, stops);
  g.fill();
  g.globalCompositeOperation = 'multiply';
  g.fillStyle = lgrad(g, 0, top, 0, bottom, [[0, '#ffffff'], [0.5, '#c8a0a0'], [1, '#603030']]);
  g.fill();
  g.restore();
  // tassel
  const tx = x + (side < 0 ? w * 0.45 : -w * 0.45);
  g.fillStyle = lgrad(g, tx - u, 0, tx + u, 0, [[0, '#7a5010'], [0.5, '#ffd870'], [1, '#7a5010']]);
  g.fillRect(tx - u * 1.6, tie - u * 0.6, u * 3.2, u * 1.2);
  g.beginPath();
  g.moveTo(tx - u * 0.8, tie); g.lineTo(tx + u * 0.8, tie); g.lineTo(tx + u * 1.2, tie + u * 4); g.lineTo(tx - u * 1.2, tie + u * 4);
  g.fill();
}

export default {
  post: {
    dof: { rx: 0.44, ry: 0.38, radius: 6, darken: 0.22 },
    vignette: 0.86,
    vignetteColor: '#040206',
    grade: { wash: '#ffb060', washAlpha: 0.14, shadow: '#1a2a50', shadowAlpha: 0.22 },
    grain: 0.08,
  },

  build(g, k) {
    const { W, H, P, u, base } = k;
    const R = rand(k.rnd);
    const st = { ports: [], sconces: [] };
    const ceil = H * (P ? 0.05 : 0.075);

    // mahogany panelling
    const wood = woodTexture(W, base, '#5a1c0e', k.rnd, { lines: Math.round(W / 8), knots: 0, vertical: true, plank: u * 1.6, gap: '#1a0503' });
    g.drawImage(wood, 0, 0);
    const pw = P ? W / 3 : Math.max(u * 18, W / 8);
    const railY = base - base * (P ? 0.28 : 0.33);
    for (let x = (W / 2) % pw - pw; x < W; x += pw) {
      for (const [y0, y1] of [[ceil + u * 6, railY - u * 2], [railY + u * 2, base - u * 2.5]]) {
        const px = x + u * 1.6, w = pw - u * 3.2;
        g.fillStyle = 'rgba(0,0,0,0.35)';
        g.fillRect(px, y0, w, y1 - y0);
        g.fillStyle = lgrad(g, px, y0, px + w, y1, [[0, 'rgba(255,170,120,0.12)'], [0.5, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,0.25)']]);
        g.fillRect(px + u * 0.6, y0 + u * 0.6, w - u * 1.2, y1 - y0 - u * 1.2);
        g.strokeStyle = 'rgba(255,190,140,0.18)';
        g.lineWidth = Math.max(1, u * 0.2);
        g.strokeRect(px + u * 0.3, y0 + u * 0.3, w - u * 0.6, y1 - y0 - u * 0.6);
      }
    }
    // brass chair rail
    g.fillStyle = lgrad(g, 0, railY - u, 0, railY + u, [[0, '#fff0b0'], [0.4, '#c8962e'], [1, '#4a2a08']]);
    g.fillRect(0, railY - u * 0.8, W, u * 1.6);
    // ceiling and gingerbread trim
    g.fillStyle = lgrad(g, 0, 0, 0, ceil, [[0, '#8a8070'], [1, '#e8dcc4']]);
    g.fillRect(0, 0, W, ceil);
    // ceiling beams converging slightly, with gold pinstripes
    for (let x = (W / 2) % (u * 14) - u * 14; x < W + u * 14; x += u * 14) {
      const xb = W / 2 + (x - W / 2) * 1.08;
      g.fillStyle = 'rgba(60,40,20,0.25)';
      g.beginPath(); g.moveTo(x - u, 0); g.lineTo(x + u, 0); g.lineTo(xb + u * 1.2, ceil); g.lineTo(xb - u * 1.2, ceil); g.fill();
      g.strokeStyle = 'rgba(200,150,60,0.6)';
      g.lineWidth = Math.max(1, u * 0.12);
      g.beginPath(); g.moveTo(x, 0); g.lineTo(xb, ceil); g.stroke();
    }
    g.fillStyle = lgrad(g, 0, ceil, 0, ceil + u * 1.4, [[0, '#ffe8a0'], [1, '#8a6020']]);
    g.fillRect(0, ceil, W, u * 1.4);
    const aw = u * (P ? 6 : 5.5);
    for (let x = (W / 2) % aw - aw; x < W + aw; x += aw) {
      g.beginPath();
      g.moveTo(x, ceil + u * 1.4);
      g.lineTo(x + aw, ceil + u * 1.4);
      g.lineTo(x + aw, ceil + u * 4.4);
      g.quadraticCurveTo(x + aw / 2, ceil + u * 1.2, x, ceil + u * 4.4);
      g.closePath();
      g.fillStyle = '#efe6d0';
      g.fill();
      g.beginPath(); g.arc(x + aw / 2, ceil + u * 2.3, u * 0.5, 0, TAU); g.fillStyle = '#c8962e'; g.fill();
      g.fillStyle = '#efe6d0';
      g.fillRect(x - u * 0.3, ceil + u * 1.4, u * 0.6, u * 4.6);
    }
    // floor: Victorian carpet, burgundy with gold lattice and navy medallions
    const deck = makeCanvas(128, 128);
    const dg = deck.getContext('2d');
    dg.fillStyle = '#4a0c16';
    dg.fillRect(0, 0, 128, 128);
    dg.globalAlpha = 0.5;
    dg.drawImage(cloudCanvas(128, 128, k.rnd, { octaves: 3, base: 4, color: '#1a0206', tile: true }), 0, 0);
    dg.globalAlpha = 1;
    dg.strokeStyle = '#b8862e';
    dg.lineWidth = 2;
    dg.beginPath();
    dg.moveTo(0, 0); dg.lineTo(128, 128); dg.moveTo(128, 0); dg.lineTo(0, 128);
    dg.moveTo(64, -64); dg.lineTo(192, 64); dg.moveTo(-64, 64); dg.lineTo(64, 192);
    dg.moveTo(64, -64); dg.lineTo(-64, 64); dg.moveTo(192, 64); dg.lineTo(64, 192);
    dg.stroke();
    for (const [mx, my] of [[64, 0], [0, 64], [128, 64], [64, 128]]) {
      dg.fillStyle = '#16244a';
      for (let i = 0; i < 4; i++) {
        dg.beginPath();
        dg.arc(mx + Math.cos((i * Math.PI) / 2) * 9, my + Math.sin((i * Math.PI) / 2) * 9, 9, 0, TAU);
        dg.fill();
      }
      dg.fillStyle = '#d8a84a';
      dg.beginPath(); dg.arc(mx, my, 5, 0, TAU); dg.fill();
    }
    for (const [mx, my] of [[0, 0], [128, 0], [0, 128], [128, 128], [64, 64]]) {
      dg.fillStyle = '#c8962e';
      dg.beginPath(); dg.arc(mx, my, 3, 0, TAU); dg.fill();
    }
    perspectiveFloor(g, deck, k, { sBottom: u * 0.16, foreshorten: 1.4 });
    g.fillStyle = lgrad(g, 0, base, 0, H, [[0, 'rgba(10,3,2,0.8)'], [0.5, 'rgba(10,3,2,0.3)'], [1, 'rgba(10,3,2,0.4)']]);
    g.fillRect(0, base, W, H - base);
    g.fillStyle = '#1a0603';
    g.fillRect(0, base - u * 1.2, W, u * 1.4);

    // portholes
    const pr = P ? W * 0.1 : H * 0.07;
    const py = P ? H * 0.178 : H * 0.235;
    const pxs = P ? [0.2, 0.5, 0.8] : [0.085, 0.275, 0.725, 0.915];
    st.strip = riverStrip(Math.round(pr * 8), Math.round(pr * 2), R);
    for (const fx of pxs) {
      const x = W * fx;
      st.ports.push({ x, y: py, r: pr, off: R.f(0, st.strip.width), moon: fx === pxs[pxs.length - 2] || (P && fx === 0.8) });
      g.fillStyle = '#0a1830';
      g.beginPath(); g.arc(x, py, pr, 0, TAU); g.fill();
      porthole(g, x, py, pr, u);
      lightAdd(g, x, py, pr * 2.4, '#5a80c0', 0.12);
    }
    // rim overlay sprite for per-frame use (glass glint)
    const gl = makeCanvas(pr * 2, pr * 2);
    const gg = gl.getContext('2d');
    gg.fillStyle = rgrad(gg, pr, pr, pr * 0.5, pr, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,0.6)']]);
    gg.beginPath(); gg.arc(pr, pr, pr, 0, TAU); gg.fill();
    gg.fillStyle = 'rgba(255,255,255,0.08)';
    gg.beginPath(); gg.ellipse(pr * 0.7, pr * 0.6, pr * 0.5, pr * 0.22, -0.7, 0, TAU); gg.fill();
    st.glass = gl;

    // brass sconces with tulip shades between portholes
    const sxs = P ? [] : [0.18, 0.39, 0.61, 0.82];
    for (const fx of sxs) {
      const x = W * fx, y = py - pr * 0.2, s = u * 1.2;
      g.fillStyle = lgrad(g, x - s, 0, x + s, 0, [[0, '#5a3a08'], [0.5, '#ffe090'], [1, '#5a3a08']]);
      g.fillRect(x - s * 0.8, y + s * 2, s * 1.6, s * 3);
      g.strokeStyle = '#c8962e';
      g.lineWidth = s * 0.4;
      g.beginPath(); g.moveTo(x, y + s * 3); g.quadraticCurveTo(x, y + s * 1, x, y + s * 0.6); g.stroke();
      g.beginPath();
      g.moveTo(x - s * 1.8, y - s * 1.5);
      g.quadraticCurveTo(x - s * 1.6, y + s * 0.8, x, y + s * 0.9);
      g.quadraticCurveTo(x + s * 1.6, y + s * 0.8, x + s * 1.8, y - s * 1.5);
      g.closePath();
      g.fillStyle = rgrad(g, x, y, 0, s * 2.5, [[0, '#fff8e0'], [0.6, '#f8d8a0'], [1, '#c89050']]);
      g.fill();
      st.sconces.push({ x, y: y - s * 0.4, s });
    }
    // name plaque
    const nw = P ? W * 0.7 : W * 0.26, nh = P ? H * 0.04 : H * 0.06;
    const ny = P ? H * 0.065 : ceil + u * 6.5;
    {
      roundRect(g, W / 2 - nw / 2, ny, nw, nh, nh * 0.2);
      g.fillStyle = lgrad(g, 0, ny, 0, ny + nh, [[0, '#fff0b0'], [0.5, '#a87a20'], [1, '#e8c060']]);
      g.fill();
      roundRect(g, W / 2 - nw / 2 + u * 0.5, ny + u * 0.5, nw - u, nh - u, nh * 0.15);
      g.fillStyle = '#1a0805';
      g.fill();
      g.font = `italic 400 ${nh * 0.56}px "Playfair Display", Georgia, serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = '#f2d27e';
      g.fillText('~ Belle of the Delta ~', W / 2, ny + nh * 0.52);
    }
    // life ring
    if (!P) {
      const lx = W * 0.18, ly = railY + (base - railY) * 0.45, lr = u * 4.4;
      g.beginPath(); g.arc(lx, ly, lr, 0, TAU); g.arc(lx, ly, lr * 0.55, 0, TAU, true);
      g.fillStyle = rgrad(g, lx, ly, lr * 0.55, lr, [[0, '#c8c0b0'], [0.5, '#fff8ec'], [1, '#b0a898']]);
      g.fill('evenodd');
      g.fillStyle = '#c0161e';
      for (let i = 0; i < 4; i++) {
        g.beginPath();
        g.arc(lx, ly, lr, (i / 4) * TAU, (i / 4) * TAU + 0.45);
        g.arc(lx, ly, lr * 0.55, (i / 4) * TAU + 0.45, (i / 4) * TAU, true);
        g.fill();
      }
    }
    // velvet drapes at the edges
    const cwid = P ? W * 0.14 : W * 0.06;
    curtain(g, 0, cwid, ceil + u * 1.4, base + u, -1, u, R);
    curtain(g, W, cwid, ceil + u * 1.4, base + u, 1, u, R);
    // valance
    g.fillStyle = lgrad(g, 0, ceil, 0, ceil + u * 3, [[0, '#7a0a18'], [1, '#3a0408']]);
    for (const x0 of [0, W - cwid * 1.4]) {
      g.beginPath();
      g.moveTo(x0, ceil + u * 1.4);
      g.lineTo(x0 + cwid * 1.4, ceil + u * 1.4);
      for (let i = 0; i <= 3; i++) g.quadraticCurveTo(x0 + cwid * 1.4 - (i + 0.5) * cwid * 0.35, ceil + u * 5.5, x0 + cwid * 1.4 - (i + 1) * cwid * 0.35, ceil + u * 3.2);
      g.lineTo(x0, ceil + u * 1.4);
      g.fill();
    }

    darkness(g, k, '#0a0306', 0.66, [
      ...st.sconces.map((s) => ({ x: s.x, y: s.y, r: s.s * 22, a: 0.9 })),
      ...st.ports.map((p) => ({ x: p.x, y: p.y, r: p.r * 2.2, a: 0.6 })),
      { x: W / 2, y: H * 0.5, r: W * 0.5, sy: 0.75, a: 0.6 },
      { x: W / 2, y: ny, r: nw * 0.8, sy: 0.5, a: 0.5 },
    ]);
    for (const s of st.sconces) lightAdd(g, s.x, s.y, s.s * 18, '#ffb868', 0.22);
    st.sp = { warm: glowSprite('#ffc078', 0.12), moon: glowSprite('#e8f0ff', 0.4), shim: glowSprite('#cfe0ff', 0.3, 32) };
    return st;
  },

  animate(g, t, st, k, intensity) {
    const { u } = k;
    const strip = st.strip;
    const sw = strip.width;
    for (const p of st.ports) {
      const { x, y, r } = p;
      g.save();
      g.beginPath(); g.arc(x, y, r, 0, TAU); g.clip();
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1;
      const bob = Math.sin(t * 0.6 + p.off) * r * 0.03;
      const off = (p.off + t * r * 0.05) % sw;
      g.drawImage(strip, -off + x - r, y - r + bob, sw, r * 2);
      g.drawImage(strip, -off + sw + x - r, y - r + bob, sw, r * 2);
      const hor = y - r + bob + r * 2 * 0.52;
      if (p.moon) {
        const mx = x + r * 0.3, my = y - r * 0.45 + bob;
        g.globalCompositeOperation = 'lighter';
        glow(g, st.sp.moon, mx, my, r * 0.55, 0.5);
        g.globalCompositeOperation = 'source-over';
        g.fillStyle = '#f4f2e6';
        g.beginPath(); g.arc(mx, my, r * 0.13, 0, TAU); g.fill();
        // moon path on the water
        g.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 10; i++) {
          const yy = hor + r * 0.06 + i * r * 0.085;
          const w = r * (0.1 + i * 0.03) * (0.6 + 0.4 * Math.sin(t * 2.3 + i * 1.7));
          g.globalAlpha = 0.5 - i * 0.03;
          g.fillStyle = '#dfe8ff';
          g.fillRect(mx - w / 2 + Math.sin(t * 1.3 + i) * r * 0.04, yy, w, Math.max(1, r * 0.018));
        }
      }
      // ripples
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 6; i++) {
        const yy = hor + r * 0.1 + ((i * 0.15 + t * 0.03) % 0.9) * r * 0.9;
        const xx = x - r + ((i * 0.37 * 2 * r + t * r * 0.08) % (2 * r));
        g.globalAlpha = 0.18;
        g.fillStyle = '#9ab8e8';
        g.fillRect(xx, yy, r * 0.25, Math.max(1, r * 0.012));
      }
      g.restore();
      g.globalAlpha = 1;
      g.drawImage(st.glass, x - r, y - r, r * 2, r * 2);
    }
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < st.sconces.length; i++) {
      const s = st.sconces[i];
      const f = 0.9 + 0.1 * Math.sin(t * (3 + intensity * 4) + i * 2.1) * Math.sin(t * 7.7 + i);
      glow(g, st.sp.warm, s.x, s.y, s.s * 10 * f, 0.35);
      glow(g, st.sp.warm, s.x, s.y, s.s * 3, 0.6 * f);
    }
  },
};
