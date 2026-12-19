// Monte Carlo salon – belle-époque marble and gilding, crystal chandeliers,
// tall arched windows onto the Riviera at night, a polished marble floor.
import {
  TAU, rand, makeCanvas, lgrad, rgrad, roundRect, rgba, shade, glowSprite, glow, cloudCanvas,
  perspectiveFloor, darkness, lightAdd, reflect,
} from './kit.js';

const GOLD = [[0, '#5a3c0c'], [0.3, '#e8c878'], [0.5, '#fff4c8'], [0.7, '#b08a3a'], [1, '#4a300a']];

function marbleTex(w, h, base, vein, r) {
  const c = makeCanvas(w, h);
  const g = c.getContext('2d');
  const R = rand(r);
  g.fillStyle = base;
  g.fillRect(0, 0, w, h);
  g.globalAlpha = 0.5;
  g.drawImage(cloudCanvas(w, h, r, { octaves: 5, base: 3, color: shade(base, -0.25) }), 0, 0);
  g.globalAlpha = 1;
  for (let i = 0; i < (w * h) / 6000; i++) {
    g.strokeStyle = rgba(vein, R.f(0.08, 0.3));
    g.lineWidth = R.f(0.4, 1.6);
    g.beginPath();
    let x = R.f(0, w), y = R.f(0, h);
    g.moveTo(x, y);
    for (let j = 0; j < 12; j++) {
      x += R.f(-6, 16);
      y += R.f(-10, 10);
      g.lineTo(x, y);
    }
    g.stroke();
  }
  return c;
}

function floorTex(r) {
  const S = 256, T = 128;
  const white = marbleTex(T, T, '#e8e2d4', '#7a7060', r);
  const black = marbleTex(T, T, '#141214', '#8a8070', r);
  const c = makeCanvas(S, S);
  const g = c.getContext('2d');
  g.drawImage(white, 0, 0); g.drawImage(white, T, T);
  g.drawImage(black, T, 0); g.drawImage(black, 0, T);
  g.strokeStyle = 'rgba(180,150,80,0.6)';
  g.lineWidth = 2;
  g.strokeRect(0, 0, T, T); g.strokeRect(T, T, T, T); g.strokeRect(T, 0, T, T); g.strokeRect(0, T, T, T);
  return c;
}

function rivieraWindow(g, x, y, w, h, R, st, u) {
  // night view
  g.save();
  g.beginPath();
  g.moveTo(x, y + h);
  g.lineTo(x, y + w / 2);
  g.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0);
  g.lineTo(x + w, y + h);
  g.closePath();
  g.clip();
  const hor = y + h * 0.62;
  g.fillStyle = lgrad(g, 0, y, 0, hor, [[0, '#040a22'], [0.6, '#10245a'], [1, '#3a3e78']]);
  g.fillRect(x, y, w, hor - y);
  for (let i = 0; i < (w * h) / (u * u * 3); i++) {
    const sx = R.f(x, x + w), sy = R.f(y, hor - h * 0.12);
    g.fillStyle = rgba('#ffffff', R.f(0.3, 0.9));
    g.fillRect(sx, sy, 1.2, 1.2);
    if (R.chance(0.2) && sx > x + w * 0.33 && sx < x + w * 0.67 && sy > y + w * 0.25) st.stars.push({ x: sx, y: sy, ph: R.f(0, TAU) });
  }
  // moon
  const mx = x + w * 0.68, my = y + h * 0.2;
  g.fillStyle = rgrad(g, mx, my, 0, w * 0.3, [[0, 'rgba(220,230,255,0.4)'], [1, 'rgba(220,230,255,0)']]);
  g.fillRect(x, y, w, h);
  g.fillStyle = '#f4f0e0';
  g.beginPath(); g.arc(mx, my, w * 0.05, 0, TAU); g.fill();
  // hills of Monaco with lights
  g.fillStyle = '#0a1028';
  g.beginPath();
  g.moveTo(x, hor);
  g.lineTo(x, hor - h * 0.12);
  g.quadraticCurveTo(x + w * 0.3, hor - h * 0.2, x + w * 0.55, hor - h * 0.06);
  g.quadraticCurveTo(x + w * 0.8, hor - h * 0.1, x + w, hor - h * 0.04);
  g.lineTo(x + w, hor);
  g.fill();
  for (let i = 0; i < w / 3; i++) {
    const lx = R.f(x, x + w * 0.7), ly = hor - R.f(0, h * 0.1) * (1 - (lx - x) / w);
    g.fillStyle = rgba(R.pick(['#ffd890', '#fff0c8', '#ffb060']), R.f(0.4, 1));
    g.fillRect(lx, ly, 1.4, 1.4);
  }
  // sea
  g.fillStyle = lgrad(g, 0, hor, 0, y + h, [[0, '#1a2a5a'], [1, '#050a1a']]);
  g.fillRect(x, hor, w, y + h - hor);
  st.seas.push({ x, w, y: hor, h: y + h - hor, mx });
  // yacht
  g.fillStyle = '#e8e8f0';
  g.fillRect(x + w * 0.2, hor + h * 0.03, w * 0.16, h * 0.012);
  g.fillStyle = '#ffd890';
  g.fillRect(x + w * 0.22, hor + h * 0.025, w * 0.1, h * 0.006);
  g.restore();
  // glazing bars
  g.strokeStyle = '#d8c8a0';
  g.lineWidth = Math.max(1, u * 0.35);
  for (let i = 1; i < 3; i++) { g.beginPath(); g.moveTo(x + (w * i) / 3, y + w * 0.15); g.lineTo(x + (w * i) / 3, y + h); g.stroke(); }
  for (let j = 1; j < 5; j++) { const yy = y + w / 2 + ((h - w / 2) * j) / 5; g.beginPath(); g.moveTo(x, yy); g.lineTo(x + w, yy); g.stroke(); }
  g.beginPath(); g.arc(x + w / 2, y + w / 2, w * 0.25, Math.PI, 0); g.stroke();
  // gilded frame
  g.lineWidth = u * 1.4;
  g.strokeStyle = lgrad(g, x, y, x + w, y + h, GOLD);
  g.beginPath();
  g.moveTo(x, y + h);
  g.lineTo(x, y + w / 2);
  g.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0);
  g.lineTo(x + w, y + h);
  g.stroke();
  st.windows.push({ x, y, w, h });
}

function drape(g, x, w, top, bottom, side, u) {
  // swagged burgundy drape hanging at one side of a window
  const folds = 4;
  const stops = [];
  for (let i = 0; i <= folds * 2; i++) stops.push([i / (folds * 2), i % 2 ? '#8a1020' : '#30040a']);
  const tie = top + (bottom - top) * 0.55;
  const x1 = x + side * w;
  g.beginPath();
  g.moveTo(x, top);
  g.lineTo(x1, top);
  g.quadraticCurveTo(x1 - side * w * 0.2, tie - (tie - top) * 0.3, x + side * w * 0.35, tie);
  g.quadraticCurveTo(x1, tie + (bottom - tie) * 0.6, x1 + side * w * 0.1, bottom);
  g.lineTo(x - side * w * 0.05, bottom);
  g.closePath();
  g.fillStyle = lgrad(g, Math.min(x, x1), 0, Math.max(x, x1), 0, stops);
  g.fill();
  g.fillStyle = lgrad(g, x, tie - u, x, tie + u, GOLD);
  g.fillRect(x + side * w * 0.35 - u * 1.5, tie - u * 0.6, u * 3, u * 1.2);
}

function pilaster(g, x, top, bottom, w, marble) {
  g.drawImage(marble, x - w / 2, top, w, bottom - top);
  g.fillStyle = lgrad(g, x - w / 2, 0, x + w / 2, 0, [[0, 'rgba(0,0,0,0.35)'], [0.3, 'rgba(255,255,255,0.12)'], [1, 'rgba(0,0,0,0.4)']]);
  g.fillRect(x - w / 2, top, w, bottom - top);
  g.strokeStyle = 'rgba(180,140,60,0.7)';
  g.lineWidth = Math.max(1, w * 0.03);
  g.strokeRect(x - w * 0.36, top + w * 0.9, w * 0.72, bottom - top - w * 1.6);
  // capital
  g.fillStyle = lgrad(g, x - w * 0.7, 0, x + w * 0.7, 0, GOLD);
  g.fillRect(x - w * 0.7, top, w * 1.4, w * 0.25);
  g.beginPath();
  g.moveTo(x - w * 0.6, top + w * 0.25);
  g.quadraticCurveTo(x - w * 0.75, top + w * 0.5, x - w * 0.45, top + w * 0.65);
  g.lineTo(x + w * 0.45, top + w * 0.65);
  g.quadraticCurveTo(x + w * 0.75, top + w * 0.5, x + w * 0.6, top + w * 0.25);
  g.fill();
  for (const s of [-1, 1]) {
    g.beginPath(); g.arc(x + s * w * 0.5, top + w * 0.42, w * 0.14, 0, TAU);
    g.fillStyle = '#7a5418'; g.fill();
  }
  g.fillStyle = lgrad(g, x - w * 0.65, 0, x + w * 0.65, 0, GOLD);
  g.fillRect(x - w * 0.65, bottom - w * 0.35, w * 1.3, w * 0.35);
}

/** Crystal chandelier. Returns lights + sparkle points. */
function chandelier(g, x, y, s, R) {
  const out = { lights: [], sparks: [] };
  g.save();
  g.strokeStyle = '#8a6a2a';
  g.lineWidth = s * 0.02;
  g.beginPath(); g.moveTo(x, 0); g.lineTo(x, y); g.stroke();
  // crown
  for (let i = 0; i < 9; i++) {
    const a = (i / 8) * Math.PI;
    const cx = x + Math.cos(a) * s * 0.22, cy = y + s * 0.05 - Math.sin(a) * s * 0.04;
    g.strokeStyle = 'rgba(230,240,255,0.55)';
    g.lineWidth = s * 0.008;
    g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx, cy - s * 0.12); g.stroke();
    out.sparks.push([cx, cy - s * 0.12]);
  }
  // column
  g.fillStyle = lgrad(g, x - s * 0.05, 0, x + s * 0.05, 0, GOLD);
  g.beginPath();
  g.ellipse(x, y + s * 0.12, s * 0.05, s * 0.08, 0, 0, TAU);
  g.ellipse(x, y + s * 0.3, s * 0.08, s * 0.06, 0, 0, TAU);
  g.ellipse(x, y + s * 0.48, s * 0.05, s * 0.1, 0, 0, TAU);
  g.fill();
  g.fillRect(x - s * 0.02, y, s * 0.04, s * 0.6);
  // two tiers of arms with candles
  for (const [ty, rx, n] of [[y + s * 0.42, s * 0.5, 10], [y + s * 0.24, s * 0.3, 6]]) {
    const ry = rx * 0.22;
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + 0.3;
      pts.push({ x: x + Math.cos(a) * rx, y: ty + Math.sin(a) * ry, back: Math.sin(a) < 0 });
    }
    pts.sort((a, b) => a.y - b.y);
    for (const p of pts) {
      g.globalAlpha = p.back ? 0.6 : 1;
      g.strokeStyle = lgrad(g, x, ty, p.x, p.y, GOLD);
      g.lineWidth = s * 0.018;
      g.beginPath();
      g.moveTo(x, ty + s * 0.06);
      g.bezierCurveTo(x + (p.x - x) * 0.3, ty + s * 0.16, p.x, p.y + s * 0.14, p.x, p.y + s * 0.02);
      g.stroke();
      // bobeche + candle
      g.fillStyle = lgrad(g, p.x - s * 0.04, 0, p.x + s * 0.04, 0, GOLD);
      g.beginPath(); g.ellipse(p.x, p.y, s * 0.045, s * 0.012, 0, 0, TAU); g.fill();
      g.fillStyle = '#f8f2e4';
      g.fillRect(p.x - s * 0.012, p.y - s * 0.08, s * 0.024, s * 0.08);
      out.lights.push({ x: p.x, y: p.y - s * 0.095, back: p.back });
      // pendant drops
      for (let j = 1; j <= 3; j++) {
        const dy = p.y + s * 0.03 + j * s * 0.035;
        g.fillStyle = 'rgba(220,235,255,0.55)';
        g.beginPath(); g.arc(p.x, dy, s * 0.009, 0, TAU); g.fill();
        out.sparks.push([p.x, dy]);
      }
      g.beginPath();
      g.moveTo(p.x, p.y + s * 0.16); g.lineTo(p.x - s * 0.012, p.y + s * 0.19); g.lineTo(p.x, p.y + s * 0.24); g.lineTo(p.x + s * 0.012, p.y + s * 0.19);
      g.fillStyle = 'rgba(230,240,255,0.7)';
      g.fill();
      out.sparks.push([p.x, p.y + s * 0.2]);
    }
    g.globalAlpha = 1;
    // bead swags between arms (front half)
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI;
      const bx = x + Math.cos(a) * rx * 0.95, by = ty + Math.sin(a) * ry + s * 0.08 + Math.sin(a * 5) ** 2 * s * 0.03;
      g.fillStyle = 'rgba(230,240,255,0.6)';
      g.beginPath(); g.arc(bx, by, s * 0.007, 0, TAU); g.fill();
      if (i % 2) out.sparks.push([bx, by]);
    }
  }
  // finial drop
  g.fillStyle = 'rgba(230,240,255,0.8)';
  g.beginPath(); g.moveTo(x, y + s * 0.6); g.lineTo(x - s * 0.03, y + s * 0.68); g.lineTo(x, y + s * 0.8); g.lineTo(x + s * 0.03, y + s * 0.68); g.fill();
  out.sparks.push([x, y + s * 0.7]);
  g.restore();
  return out;
}

function sparkSprite() {
  const S = 64;
  const c = makeCanvas(S, S);
  const g = c.getContext('2d');
  g.fillStyle = rgrad(g, S / 2, S / 2, 0, S / 2, [[0, 'rgba(255,255,255,1)'], [0.15, 'rgba(220,235,255,0.6)'], [1, 'rgba(200,220,255,0)']]);
  g.fillRect(0, 0, S, S);
  g.fillStyle = 'rgba(255,255,255,0.8)';
  for (const [w, h] of [[S, S * 0.04], [S * 0.04, S]]) {
    g.fillStyle = rgrad(g, S / 2, S / 2, 0, S / 2, [[0, 'rgba(255,255,255,0.9)'], [1, 'rgba(255,255,255,0)']]);
    g.fillRect(S / 2 - w / 2, S / 2 - h / 2, w, h);
  }
  return c;
}

export default {
  post: {
    dof: { rx: 0.44, ry: 0.38, radius: 6, darken: 0.22 },
    vignette: 0.8,
    vignetteColor: '#06040a',
    grade: { wash: '#ffd890', washAlpha: 0.14, shadow: '#1a2040', shadowAlpha: 0.15 },
    grain: 0.06,
  },

  build(g, k) {
    const { W, H, P, u, base } = k;
    const R = rand(k.rnd);
    const st = { stars: [], seas: [], windows: [], lights: [], sparks: [] };
    const cornice = H * (P ? 0.05 : 0.07);

    // marble walls
    const wallM = marbleTex(Math.round(W / 2), Math.round(base / 2), '#d8cdb4', '#8a7a5a', k.rnd);
    g.drawImage(wallM, 0, 0, W, base);
    g.fillStyle = lgrad(g, 0, 0, 0, base, [[0, 'rgba(60,40,20,0.35)'], [0.5, 'rgba(0,0,0,0)'], [1, 'rgba(40,25,10,0.3)']]);
    g.fillRect(0, 0, W, base);
    // dado
    const dado = base - base * 0.2;
    g.fillStyle = '#6a2a22';
    g.drawImage(marbleTex(Math.round(W / 2), Math.round((base - dado) / 2) + 1, '#5a1a18', '#c09080', k.rnd), 0, dado, W, base - dado);
    g.fillStyle = lgrad(g, 0, dado - u, 0, dado + u * 0.6, GOLD.map(([o, c]) => [o, c]));
    g.fillRect(0, dado - u * 0.6, W, u * 1.2);
    // cornice with dentils
    g.fillStyle = lgrad(g, 0, 0, 0, cornice, [[0, '#2a1e10'], [1, '#e8dcc0']]);
    g.fillRect(0, 0, W, cornice);
    g.fillStyle = lgrad(g, 0, cornice, 0, cornice + u * 1.6, GOLD);
    g.fillRect(0, cornice, W, u * 1.6);
    for (let x = 0; x < W; x += u * 1.6) {
      g.fillStyle = '#7a5418';
      g.fillRect(x, cornice - u * 1.3, u * 0.8, u * 1.1);
    }
    // gilded wall panels
    const panelW = P ? W * 0.3 : W * 0.16;
    for (const fx of P ? [0.5] : [0.36, 0.64]) {
      const px = W * fx - panelW / 2, py = cornice + u * 5;
      g.strokeStyle = lgrad(g, px, py, px + panelW, dado, GOLD);
      g.lineWidth = u * 0.6;
      roundRect(g, px, py, panelW, dado - py - u * 4, u * 2);
      g.stroke();
      roundRect(g, px + u * 1.4, py + u * 1.4, panelW - u * 2.8, dado - py - u * 6.8, u * 1.2);
      g.lineWidth = u * 0.25;
      g.stroke();
    }

    // floor (polished marble checker), then reflection of the wall
    perspectiveFloor(g, floorTex(k.rnd), k, { sBottom: u * 0.07 });

    // windows
    const ww = P ? W * 0.26 : W * 0.13;
    const wh = P ? base - H * 0.12 : base - H * 0.15;
    const wy = P ? H * 0.12 : H * 0.12;
    const wxs = P ? [W * 0.02, W * 0.72] : [W * 0.055, W * 0.815];
    for (const wx of wxs) {
      g.fillStyle = 'rgba(0,0,0,0.5)';
      g.fillRect(wx - u, wy + ww / 2, ww + u * 2, wh - ww / 2 + u);
      rivieraWindow(g, wx, wy, ww, wh - u * 2, R, st, u);
    }
    // pilasters
    const pw = P ? u * 5 : u * 4;
    const pxs = P ? [] : [W * 0.025, W * 0.235, W * 0.765, W * 0.975];
    for (const px of pxs) pilaster(g, px, cornice + u * 1.6, base, pw, wallM);
    // drapes framing the windows
    for (const wx of wxs) {
      drape(g, wx - u * 2, ww * 0.38, cornice + u * 1.6, base, 1, u);
      drape(g, wx + ww + u * 2, ww * 0.38, cornice + u * 1.6, base, -1, u);
      // pelmet
      g.fillStyle = lgrad(g, 0, cornice + u * 1.6, 0, cornice + u * 6, [[0, '#9a1828'], [1, '#3a040a']]);
      g.beginPath();
      g.moveTo(wx - u * 3, cornice + u * 1.6);
      g.lineTo(wx + ww + u * 3, cornice + u * 1.6);
      g.lineTo(wx + ww + u * 3, cornice + u * 5);
      for (let i = 0; i < 3; i++) {
        const x0 = wx + ww + u * 3 - (i * (ww + u * 6)) / 3;
        g.quadraticCurveTo(x0 - (ww + u * 6) / 6, cornice + u * 9, x0 - (ww + u * 6) / 3, cornice + u * 5);
      }
      g.closePath();
      g.fill();
      g.strokeStyle = lgrad(g, wx, 0, wx + ww, 0, GOLD);
      g.lineWidth = u * 0.5;
      g.stroke();
    }

    // reflections on the polished floor
    reflect(g, k, 0, base, 0.3, 0.45);
    g.fillStyle = lgrad(g, 0, base, 0, H, [[0, 'rgba(10,6,4,0.55)'], [0.4, 'rgba(10,6,4,0.4)'], [1, 'rgba(10,6,4,0.62)']]);
    g.fillRect(0, base, W, H - base);
    g.fillStyle = lgrad(g, 0, base - u, 0, base + u * 0.5, [[0, '#2a1810'], [1, '#0a0604']]);
    g.fillRect(0, base - u * 0.8, W, u * 1.2);

    // chandeliers
    const chs = P ? [[W * 0.5, H * 0.035, W * 0.5]] : [[W * 0.5, H * 0.03, W * 0.24], [W * 0.27, H * 0.035, W * 0.12], [W * 0.73, H * 0.035, W * 0.12]];
    for (const [cx, cy, s] of chs) {
      const ch = chandelier(g, cx, cy, s * (P ? 0.6 : 1), R);
      st.lights.push(...ch.lights.map((l) => ({ ...l, s: s * (P ? 0.6 : 1) })));
      st.sparks.push(...ch.sparks.map(([x, y]) => ({ x, y, ph: R.f(0, TAU), sp: R.f(1, 3), s: s * (P ? 0.6 : 1) })));
      lightAdd(g, cx, cy + s * 0.35, s * 1.3, '#ffd8a0', 0.25, 1, 0.7);
    }

    darkness(g, k, '#0a0610', 0.42, [
      ...chs.map(([cx, cy, s]) => ({ x: cx, y: cy + s * 0.4, r: s * 2.6, sy: 0.8, a: 0.9 })),
      ...st.windows.map((w) => ({ x: w.x + w.w / 2, y: w.y + w.h * 0.5, r: w.w * 1.4, sy: 1.8, a: 0.5 })),
      { x: W / 2, y: H * 0.5, r: W * 0.5, sy: 0.8, a: 0.5 },
    ]);
    st.sp = { warm: glowSprite('#ffd49a', 0.15), spark: sparkSprite(), star: glowSprite('#ffffff', 0.4, 16), sea: glowSprite('#cfe0ff', 0.3, 32) };
    return st;
  },

  animate(g, t, st, k, intensity) {
    const { u } = k;
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < st.lights.length; i++) {
      const l = st.lights[i];
      const f = 0.85 + 0.15 * Math.sin(t * (5 + intensity * 4) + i * 1.9) * Math.sin(t * 2.3 + i);
      const s = l.small ? u * 10 : l.s * 0.08;
      glow(g, st.sp.warm, l.x, l.y, s * 1.4 * f, l.back ? 0.35 : 0.6);
      glow(g, st.sp.warm, l.x, l.y, s * 0.35, 0.9);
    }
    for (const p of st.sparks) {
      const v = Math.sin(t * p.sp + p.ph);
      if (v > 0.75) glow(g, st.sp.spark, p.x, p.y, p.s * 0.035 * (v - 0.6) * 2.5, (v - 0.75) * 4);
    }
    for (const s of st.stars) glow(g, st.sp.star, s.x, s.y, u * 0.5, 0.4 + 0.6 * Math.abs(Math.sin(t * 0.8 + s.ph)));
    // moonlight glitter on the sea
    for (const sea of st.seas) {
      for (let i = 0; i < 14; i++) {
        const y = sea.y + sea.h * (0.06 + i * 0.05);
        const w = sea.w * (0.04 + i * 0.012) * (0.5 + 0.5 * Math.sin(t * 2 + i * 1.3));
        g.globalAlpha = 0.45 - i * 0.025;
        g.fillStyle = '#dfe8ff';
        g.fillRect(sea.mx - w / 2 + Math.sin(t + i) * sea.w * 0.02, y, w, Math.max(1, u * 0.15));
      }
    }
  },
};
