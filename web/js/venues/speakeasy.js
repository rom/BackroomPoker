// 1920s speakeasy – black lacquer and art-deco gold, a backlit bar, a jazz
// band in silhouette on a small stage, spotlights cutting through smoke.
import {
  TAU, rand, makeCanvas, lgrad, rgrad, roundRect, rgba, shade, glowSprite, glow, cloudCanvas,
  perspectiveFloor, darkness, lightAdd, bottle,
} from './kit.js';

const GOLD = [[0, '#5a3a0a'], [0.35, '#e8c470'], [0.5, '#fff0c0'], [0.65, '#c8a04a'], [1, '#4a3008']];

function tiles(r) {
  const S = 256;
  const c = makeCanvas(S, S);
  const g = c.getContext('2d');
  g.fillStyle = '#0c0c0e';
  g.fillRect(0, 0, S, S);
  // diamonds
  for (const [x, y] of [[0, 0], [S, 0], [0, S], [S, S], [S / 2, S / 2]]) {
    g.beginPath();
    g.moveTo(x, y - S / 2); g.lineTo(x + S / 2, y); g.lineTo(x, y + S / 2); g.lineTo(x - S / 2, y); g.closePath();
    g.fillStyle = '#d8d0bc';
    g.fill();
    g.beginPath();
    g.moveTo(x, y - S / 4); g.lineTo(x + S / 4, y); g.lineTo(x, y + S / 4); g.lineTo(x - S / 4, y); g.closePath();
    g.fillStyle = '#0d3f44';
    g.fill();
  }
  g.strokeStyle = '#b8902a';
  g.lineWidth = 3;
  for (const [x, y] of [[0, 0], [S, 0], [0, S], [S, S], [S / 2, S / 2]]) {
    g.beginPath();
    g.moveTo(x, y - S / 2); g.lineTo(x + S / 2, y); g.lineTo(x, y + S / 2); g.lineTo(x - S / 2, y); g.closePath();
    g.stroke();
  }
  g.globalCompositeOperation = 'multiply';
  g.drawImage(cloudCanvas(S, S, r, { octaves: 4, base: 4, color: '#9a9080', tile: true }), 0, 0);
  return c;
}

/** Musician silhouettes on transparent canvases. */
function musician(kind, h) {
  const w = h * 0.7;
  const c = makeCanvas(w, h);
  const g = c.getContext('2d');
  g.fillStyle = '#050405';
  g.strokeStyle = '#050405';
  g.lineCap = 'round';
  const cx = w / 2;
  const head = (x, y, r, hat) => {
    g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    if (hat) {
      g.beginPath(); g.ellipse(x, y - r * 0.6, r * 1.7, r * 0.3, 0, 0, TAU); g.fill();
      roundRect(g, x - r * 1.05, y - r * 1.6, r * 2.1, r * 1.1, r * 0.3); g.fill();
    }
  };
  if (kind === 'bass') {
    // upright bass
    g.beginPath();
    g.ellipse(cx + w * 0.12, h * 0.72, w * 0.2, h * 0.14, 0.15, 0, TAU);
    g.ellipse(cx + w * 0.08, h * 0.52, w * 0.15, h * 0.1, 0.15, 0, TAU);
    g.fill();
    g.lineWidth = w * 0.04;
    g.beginPath(); g.moveTo(cx + w * 0.06, h * 0.45); g.lineTo(cx - w * 0.06, h * 0.05); g.stroke();
    g.beginPath(); g.moveTo(cx + w * 0.16, h * 0.86); g.lineTo(cx + w * 0.2, h); g.stroke();
    // player behind
    head(cx - w * 0.18, h * 0.16, h * 0.05, true);
    g.beginPath();
    g.moveTo(cx - w * 0.32, h * 0.24); g.lineTo(cx - w * 0.04, h * 0.24); g.lineTo(cx, h * 0.62); g.lineTo(cx - w * 0.34, h * 0.62);
    g.fill();
    g.lineWidth = w * 0.07;
    g.beginPath(); g.moveTo(cx - w * 0.06, h * 0.28); g.lineTo(cx + w * 0.02, h * 0.3); g.lineTo(cx - w * 0.02, h * 0.18); g.stroke();
    g.beginPath(); g.moveTo(cx - w * 0.28, h * 0.6); g.lineTo(cx - w * 0.3, h); g.moveTo(cx - w * 0.1, h * 0.6); g.lineTo(cx - w * 0.06, h); g.stroke();
  } else if (kind === 'trumpet') {
    head(cx, h * 0.17, h * 0.05, true);
    g.beginPath();
    g.moveTo(cx - w * 0.14, h * 0.25); g.lineTo(cx + w * 0.14, h * 0.25); g.lineTo(cx + w * 0.12, h * 0.6); g.lineTo(cx - w * 0.12, h * 0.6);
    g.fill();
    g.lineWidth = w * 0.06;
    g.beginPath(); g.moveTo(cx - w * 0.1, h * 0.6); g.lineTo(cx - w * 0.14, h); g.moveTo(cx + w * 0.1, h * 0.6); g.lineTo(cx + w * 0.16, h); g.stroke();
    // arms up holding the horn
    g.beginPath(); g.moveTo(cx + w * 0.1, h * 0.28); g.lineTo(cx + w * 0.22, h * 0.24); g.moveTo(cx - w * 0.1, h * 0.28); g.lineTo(cx + w * 0.12, h * 0.2); g.stroke();
    g.lineWidth = w * 0.03;
    g.beginPath(); g.moveTo(cx + w * 0.04, h * 0.17); g.lineTo(cx + w * 0.36, h * 0.08); g.stroke();
    g.beginPath(); g.moveTo(cx + w * 0.34, h * 0.08); g.lineTo(cx + w * 0.46, h * 0.0); g.lineTo(cx + w * 0.48, h * 0.1); g.closePath(); g.fill();
  } else if (kind === 'singer') {
    head(cx, h * 0.14, h * 0.045, false);
    g.beginPath(); g.ellipse(cx - w * 0.02, h * 0.11, h * 0.06, h * 0.035, -0.3, 0, TAU); g.fill(); // bob hair
    g.beginPath();
    g.moveTo(cx - w * 0.08, h * 0.2);
    g.lineTo(cx + w * 0.08, h * 0.2);
    g.quadraticCurveTo(cx + w * 0.06, h * 0.42, cx + w * 0.16, h);
    g.lineTo(cx - w * 0.16, h);
    g.quadraticCurveTo(cx - w * 0.06, h * 0.42, cx - w * 0.08, h * 0.2);
    g.fill();
    g.lineWidth = w * 0.035;
    g.beginPath(); g.moveTo(cx + w * 0.06, h * 0.22); g.lineTo(cx + w * 0.16, h * 0.3); g.lineTo(cx + w * 0.17, h * 0.17); g.stroke();
    // mic stand
    g.lineWidth = w * 0.02;
    g.beginPath(); g.moveTo(cx + w * 0.2, h * 0.16); g.lineTo(cx + w * 0.22, h); g.stroke();
    g.beginPath(); g.ellipse(cx + w * 0.19, h * 0.15, w * 0.035, h * 0.022, 0, 0, TAU); g.fill();
  } else {
    // pianist at an upright piano
    g.fillRect(w * 0.05, h * 0.42, w * 0.55, h * 0.58);
    g.fillRect(0, h * 0.62, w * 0.65, h * 0.06);
    head(w * 0.78, h * 0.42, h * 0.05, true);
    g.beginPath();
    g.moveTo(w * 0.66, h * 0.5); g.lineTo(w * 0.9, h * 0.5); g.lineTo(w * 0.92, h * 0.78); g.lineTo(w * 0.7, h * 0.78);
    g.fill();
    g.lineWidth = w * 0.06;
    g.beginPath(); g.moveTo(w * 0.7, h * 0.56); g.lineTo(w * 0.6, h * 0.64); g.stroke();
    g.fillRect(w * 0.68, h * 0.78, w * 0.26, h * 0.04);
    g.beginPath(); g.moveTo(w * 0.72, h * 0.8); g.lineTo(w * 0.62, h * 0.82); g.lineTo(w * 0.62, h); g.stroke();
  }
  return c;
}

function sunburst(g, x, y, r, u) {
  g.save();
  g.beginPath();
  g.arc(x, y, r, Math.PI, TAU);
  g.closePath();
  g.fillStyle = '#0a0a0c';
  g.fill();
  const n = 17;
  for (let i = 0; i < n; i++) {
    const a0 = Math.PI + (i / n) * Math.PI, a1 = Math.PI + ((i + 0.5) / n) * Math.PI;
    g.beginPath();
    g.moveTo(x, y);
    g.arc(x, y, r * (i % 2 ? 0.92 : 1), a0, a1);
    g.closePath();
    g.fillStyle = lgrad(g, x - r, y - r, x + r, y, GOLD);
    g.globalAlpha = 0.85;
    g.fill();
  }
  g.globalAlpha = 1;
  for (const [rr, lw] of [[r * 0.42, u * 0.6], [r * 0.48, u * 0.25], [r * 1.04, u * 0.5], [r * 1.1, u * 0.25]]) {
    g.beginPath(); g.arc(x, y, rr, Math.PI, TAU);
    g.strokeStyle = lgrad(g, x - r, 0, x + r, 0, GOLD);
    g.lineWidth = lw;
    g.stroke();
  }
  g.beginPath(); g.arc(x, y, r * 0.4, Math.PI, TAU); g.closePath();
  g.fillStyle = '#0b2a2e';
  g.fill();
  g.restore();
}

export default {
  post: {
    dof: { rx: 0.44, ry: 0.38, radius: 6, darken: 0.25 },
    vignette: 0.9,
    vignetteColor: '#020304',
    grade: { wash: '#ffb860', washAlpha: 0.14, shadow: '#0a3a40', shadowAlpha: 0.22 },
    grain: 0.1,
  },

  build(g, k) {
    const { W, H, P, u, base } = k;
    const R = rand(k.rnd);
    const st = { lamps: [] };

    // black lacquer wall with gold deco pinstripes
    g.fillStyle = lgrad(g, 0, 0, 0, base, [[0, '#060607'], [0.6, '#121214'], [1, '#0a0a0b']]);
    g.fillRect(0, 0, W, base);
    const bay = P ? W / 3 : W / 9;
    for (let x = (W / 2) % bay; x < W; x += bay) {
      g.fillStyle = lgrad(g, x - bay / 2, 0, x + bay / 2, 0, [[0, 'rgba(255,255,255,0)'], [0.5, 'rgba(255,255,255,0.025)'], [1, 'rgba(255,255,255,0)']]);
      g.fillRect(x - bay / 2, 0, bay, base);
      for (const dx of [-u * 0.9, 0, u * 0.9]) {
        g.fillStyle = lgrad(g, 0, 0, 0, base, GOLD);
        g.globalAlpha = dx ? 0.45 : 0.75;
        g.fillRect(x - bay / 2 + dx, H * 0.1, Math.max(1, u * 0.18), base - H * 0.1);
      }
      g.globalAlpha = 1;
      // stepped ziggurat cap
      g.strokeStyle = lgrad(g, x - bay / 2, 0, x + bay / 2, 0, GOLD);
      g.lineWidth = Math.max(1, u * 0.2);
      g.beginPath();
      const zy = H * 0.1;
      g.moveTo(x - bay / 2 - u * 2, zy);
      g.lineTo(x - bay / 2 - u * 2, zy - u);
      g.lineTo(x - bay / 2 - u, zy - u); g.lineTo(x - bay / 2 - u, zy - u * 2);
      g.lineTo(x - bay / 2 + u, zy - u * 2); g.lineTo(x - bay / 2 + u, zy - u);
      g.lineTo(x - bay / 2 + u * 2, zy - u); g.lineTo(x - bay / 2 + u * 2, zy);
      g.stroke();
    }
    // frieze
    g.fillStyle = lgrad(g, 0, H * 0.035, 0, H * 0.06, GOLD);
    g.fillRect(0, H * 0.04, W, Math.max(2, u * 0.4));
    g.fillRect(0, H * 0.055, W, Math.max(1, u * 0.2));
    for (let x = 0; x < W; x += u * 3) {
      g.beginPath();
      g.moveTo(x, H * 0.04); g.lineTo(x + u * 1.5, H * 0.04 - u * 1.4); g.lineTo(x + u * 3, H * 0.04);
      g.strokeStyle = 'rgba(220,180,90,0.6)';
      g.lineWidth = Math.max(1, u * 0.15);
      g.stroke();
    }
    // teal wainscot
    const wy = base - base * 0.18;
    g.fillStyle = lgrad(g, 0, wy, 0, base, [[0, '#0d3a3e'], [1, '#04181a']]);
    g.fillRect(0, wy, W, base - wy);
    g.fillStyle = lgrad(g, 0, wy - u * 0.6, 0, wy + u * 0.6, GOLD);
    g.fillRect(0, wy - u * 0.4, W, u * 0.8);
    for (let x = (W / 2) % (u * 6); x < W; x += u * 6) {
      g.strokeStyle = 'rgba(220,180,90,0.35)';
      g.lineWidth = Math.max(1, u * 0.15);
      g.beginPath(); g.moveTo(x, wy + u * 2); g.lineTo(x + u * 3, base - u * 2); g.lineTo(x + u * 6, wy + u * 2); g.stroke();
    }

    // floor
    perspectiveFloor(g, tiles(k.rnd), k, { sBottom: u * 0.1 });
    g.fillStyle = lgrad(g, 0, base, 0, H, [[0, 'rgba(2,4,5,0.85)'], [0.5, 'rgba(2,4,5,0.45)'], [1, 'rgba(2,4,5,0.55)']]);
    g.fillRect(0, base, W, H - base);

    // sunburst + name
    const sr = P ? W * 0.42 : H * 0.185;
    const sy = P ? H * 0.19 : H * 0.19;
    sunburst(g, W / 2, sy, sr, u);
    // name plate in the teal centre of the sunburst
    let fs = sr * 0.2;
    g.font = `700 ${fs}px "Cinzel", Georgia, serif`;
    const tw = g.measureText('BLIND TIGER').width;
    if (tw > sr * 0.7) fs *= (sr * 0.7) / tw;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `700 ${fs * 0.55}px "Cinzel", Georgia, serif`;
    g.fillStyle = '#c8a860';
    g.fillText('THE', W / 2, sy - sr * 0.29);
    g.font = `700 ${fs}px "Cinzel", Georgia, serif`;
    g.fillStyle = '#ffe2a0';
    g.shadowColor = 'rgba(255,200,100,0.6)';
    g.shadowBlur = fs * 0.4;
    g.fillText('BLIND TIGER', W / 2, sy - sr * 0.15);
    g.shadowBlur = 0;

    // stage with band on the left
    const stX = P ? -W * 0.25 : -W * 0.01, stW = P ? W * 0.5 : W * 0.25;
    const stTop = P ? H * 0.26 : H * 0.16;
    const stFloor = base - u * 2;
    // backdrop curtain lit from behind
    g.save();
    g.beginPath(); g.rect(stX, stTop, stW, stFloor - stTop); g.clip();
    const stops = [];
    for (let i = 0; i <= 20; i++) stops.push([i / 20, i % 2 ? '#3a0a14' : '#14030a']);
    g.fillStyle = lgrad(g, stX, 0, stX + stW, 0, stops);
    g.fillRect(stX, stTop, stW, stFloor - stTop);
    g.restore();
    lightAdd(g, stX + stW * 0.55, stFloor - (stFloor - stTop) * 0.35, stW * 0.6, '#ff9a50', 0.55, 1, 1.1);
    lightAdd(g, stX + stW * 0.55, stFloor - (stFloor - stTop) * 0.35, stW * 0.3, '#ffe0b0', 0.35);
    // proscenium
    g.strokeStyle = lgrad(g, stX, stTop, stX + stW, stTop, GOLD);
    g.lineWidth = u * 0.9;
    g.strokeRect(stX, stTop, stW, stFloor - stTop);
    g.fillStyle = lgrad(g, 0, stFloor, 0, stFloor + u * 2.5, [[0, '#3a2a14'], [1, '#0a0604']]);
    g.fillRect(stX - u, stFloor, stW + u * 2, u * 2.5);
    const mh = (stFloor - stTop) * 0.72;
    st.band = ['bass', 'singer', 'trumpet', 'piano'].map((kind, i) => ({
      c: musician(kind, kind === 'piano' ? mh * 0.95 : mh),
      x: stX + stW * [0.16, 0.48, 0.74, 0.97][i],
      y: stFloor,
      h: kind === 'piano' ? mh * 0.95 : mh,
      ph: i * 1.3,
      kind,
    }));
    if (P) st.band = st.band.filter((b) => b.x < W * 0.2 && b.x > -W * 0.1);
    st.stage = { x: stX, w: stW, top: stTop, floor: stFloor };

    // bar on the right with backlit bottles
    const bx = P ? W * 0.82 : W * 0.8, bw = W - bx;
    const shTop = H * (P ? 0.24 : 0.14), cy = wy - u * 1.5;
    g.fillStyle = '#0a0806';
    g.fillRect(bx, shTop, bw, cy - shTop);
    lightAdd(g, bx + bw / 2, shTop + (cy - shTop) * 0.5, bw * 0.9, '#ffb050', 0.45, 1, 1.4);
    // deco mirror arch
    g.strokeStyle = lgrad(g, bx, 0, W, 0, GOLD);
    g.lineWidth = u * 0.6;
    g.beginPath();
    g.moveTo(bx + u, cy); g.lineTo(bx + u, shTop + bw * 0.3);
    g.quadraticCurveTo(bx + bw / 2, shTop - bw * 0.15, W + u, shTop + bw * 0.3);
    g.stroke();
    for (let s = 0; s < 3; s++) {
      const y = shTop + (cy - shTop) * (0.32 + s * 0.26);
      g.fillStyle = 'rgba(255,220,160,0.7)';
      g.fillRect(bx, y, bw, Math.max(1, u * 0.35));
      for (let x = bx + u * 2; x < W; x += u * R.f(2, 2.8)) {
        bottle(g, x, y, u * R.f(1.2, 1.7), u * R.f(3.5, 6), R.pick(['#8a4a10', '#b07020', '#2a4a1a', '#6a1010', '#c89030', '#3a3a3a']), { label: R.chance(0.5) ? '#e8dcc0' : null, lightA: 0.5, light: '#ffe0a0' });
      }
    }
    // counter
    g.fillStyle = lgrad(g, 0, cy, 0, base, [[0, '#1a1410'], [1, '#050404']]);
    g.fillRect(bx - u * 3, cy, bw + u * 3, base - cy);
    g.fillStyle = lgrad(g, 0, cy - u, 0, cy + u * 0.4, GOLD);
    g.fillRect(bx - u * 4, cy - u * 0.8, bw + u * 4, u * 1.2);
    for (let x = bx; x < W; x += u * 4) {
      g.strokeStyle = 'rgba(220,180,90,0.4)';
      g.lineWidth = Math.max(1, u * 0.15);
      g.beginPath(); g.moveTo(x, cy + u); g.lineTo(x, base - u); g.stroke();
    }
    // martini glass on the counter
    const gx = bx + u * 3;
    g.strokeStyle = 'rgba(255,240,220,0.7)';
    g.lineWidth = Math.max(1, u * 0.15);
    g.beginPath(); g.moveTo(gx - u * 1.2, cy - u * 3.5); g.lineTo(gx, cy - u * 2); g.lineTo(gx + u * 1.2, cy - u * 3.5); g.moveTo(gx, cy - u * 2); g.lineTo(gx, cy - u * 0.8); g.stroke();

    // deco pendant lamps
    const lxs = P ? [] : [W * 0.31, W * 0.69];
    for (const lx of lxs) {
      const ly = P ? H * 0.075 : H * 0.12, s = u * (P ? 2.2 : 1.8);
      g.strokeStyle = '#1a1408';
      g.lineWidth = Math.max(1, u * 0.2);
      g.beginPath(); g.moveTo(lx, 0); g.lineTo(lx, ly - s * 2); g.stroke();
      g.beginPath();
      g.moveTo(lx - s * 0.6, ly - s * 2);
      g.lineTo(lx + s * 0.6, ly - s * 2);
      g.lineTo(lx + s * 3, ly);
      g.lineTo(lx - s * 3, ly);
      g.closePath();
      g.fillStyle = lgrad(g, 0, ly - s * 2, 0, ly, [[0, '#f8e0b0'], [1, '#d89a50']]);
      g.fill();
      g.strokeStyle = lgrad(g, lx - s * 3, 0, lx + s * 3, 0, GOLD);
      g.lineWidth = Math.max(1, u * 0.25);
      for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(lx + i * s * 0.25, ly - s * 2); g.lineTo(lx + i * s * 1.3, ly); g.stroke(); }
      st.lamps.push({ x: lx, y: ly, s });
    }

    darkness(g, k, '#020304', 0.52, [
      { x: st.stage.x + st.stage.w * 0.55, y: (stTop + stFloor) / 2, r: stW * 0.9, sy: 1, a: 0.85 },
      { x: bx + bw / 2, y: (shTop + cy) / 2, r: bw * 1.4, sy: 1.2, a: 0.85 },
      ...st.lamps.map((l) => ({ x: l.x, y: l.y + l.s * 4, r: l.s * 22, sy: 1.2, a: 0.9 })),
      { x: W / 2, y: sy - sr * 0.4, r: sr * 1.4, sy: 0.6, a: 0.6 },
      { x: W / 2, y: H * 0.5, r: W * 0.45, sy: 0.8, a: 0.5 },
    ]);
    for (const l of st.lamps) lightAdd(g, l.x, l.y + l.s, l.s * 16, '#ffc070', 0.35, 1, 0.8);

    // smoke layers (tile horizontally), at low resolution
    const sw = Math.round(W / 3), sh = Math.round(H / 3);
    st.smoke = [0, 1].map((i) => {
      const c = cloudCanvas(sw, sh, k.rnd, { octaves: 4, base: 3, color: i ? '#c8d8d8' : '#e8d0b0', tile: true });
      const cg = c.getContext('2d');
      cg.globalCompositeOperation = 'destination-in';
      cg.fillStyle = lgrad(cg, 0, 0, 0, sh, [[0, 'rgba(0,0,0,0.5)'], [0.45, 'rgba(0,0,0,1)'], [1, 'rgba(0,0,0,0.25)']]);
      cg.fillRect(0, 0, sw, sh);
      return c;
    });
    st.smokeBuf = makeCanvas(sw, sh);
    st.spot = { x: P ? W * 0.05 : W * 0.03, y: 0 };
    st.sp = { warm: glowSprite('#ffc078', 0.12), hot: glowSprite('#fff0d0', 0.3) };
    return st;
  },

  animate(g, t, st, k, intensity) {
    const { W, H, u } = k;
    // band (sways to the beat, ~ 160 bpm)
    g.globalCompositeOperation = 'source-over';
    const beat = t * (160 / 60) * Math.PI;
    for (const b of st.band) {
      const bob = b.kind === 'piano' ? Math.abs(Math.sin(beat)) * u * 0.25 : Math.abs(Math.sin(beat + b.ph)) * u * 0.5;
      const lean = b.kind === 'trumpet' ? Math.sin(t * 0.8) * 0.06 : Math.sin(beat * 0.5 + b.ph) * 0.02;
      g.save();
      g.translate(b.x, b.y);
      g.rotate(lean);
      g.globalAlpha = 1;
      g.drawImage(b.c, -b.c.width / 2, -b.h - bob * 0.3, b.c.width, b.h + bob * 0.3);
      g.restore();
    }
    // spotlight beam onto the stage
    g.globalCompositeOperation = 'lighter';
    const s = st.stage;
    const tx = s.x + s.w * 0.5 + Math.sin(t * 0.4) * s.w * 0.08, ty = s.floor;
    g.globalAlpha = 0.55 + intensity * 0.2;
    g.beginPath();
    g.moveTo(st.spot.x + W * 0.12, 0);
    g.lineTo(st.spot.x + W * 0.15, 0);
    g.lineTo(tx + s.w * 0.25, ty);
    g.lineTo(tx - s.w * 0.22, ty);
    g.closePath();
    g.fillStyle = lgrad(g, 0, 0, 0, ty, [[0, 'rgba(255,220,170,0.18)'], [1, 'rgba(255,200,140,0.04)']]);
    g.fill();
    glow(g, st.sp.warm, tx, ty - u, s.w * 0.35, 0.25, 0.25);
    // lamp glow
    for (let i = 0; i < st.lamps.length; i++) {
      const l = st.lamps[i];
      const f = 0.92 + 0.08 * Math.sin(t * 9 + i * 3) * Math.sin(t * 3.1 + i);
      glow(g, st.sp.warm, l.x, l.y, l.s * 9 * f, 0.35);
      glow(g, st.sp.hot, l.x, l.y + l.s * 0.2, l.s * 2.5, 0.5);
    }
    // drifting smoke: both layers composed in a small buffer, one upscaled blit
    const sb = st.smokeBuf;
    const sg = sb.getContext('2d');
    sg.globalCompositeOperation = 'copy';
    for (let i = 0; i < st.smoke.length; i++) {
      const c = st.smoke[i];
      const ox = ((t * (i ? 6 : -9) * u * 0.2 * (sb.width / W)) % sb.width + sb.width) % sb.width;
      sg.globalAlpha = 0.09 + i * 0.04 + intensity * 0.05;
      sg.drawImage(c, ox - sb.width, 0, sb.width, sb.height);
      sg.globalCompositeOperation = 'lighter';
      sg.drawImage(c, ox, 0, sb.width, sb.height);
    }
    g.globalCompositeOperation = 'screen';
    g.globalAlpha = 1;
    g.drawImage(sb, 0, 0, W, H);
  },
};
