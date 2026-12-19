// High-roller penthouse – glass walls onto a night skyline, an infinity pool
// glowing on the terrace, LED coves, a lounge and a backlit bar.
import {
  TAU, rand, makeCanvas, lgrad, rgrad, roundRect, rgba, shade, glowSprite, glow, cloudCanvas,
  perspectiveFloor, darkness, lightAdd, reflect, bottle,
} from './kit.js';

function stoneTex(r) {
  const S = 256;
  const c = makeCanvas(S, S);
  const g = c.getContext('2d');
  g.fillStyle = '#16151c';
  g.fillRect(0, 0, S, S);
  g.globalAlpha = 0.6;
  g.drawImage(cloudCanvas(S, S, r, { octaves: 5, base: 4, color: '#2a2834', tile: true }), 0, 0);
  g.globalAlpha = 1;
  g.strokeStyle = 'rgba(0,0,0,0.6)';
  g.lineWidth = 2;
  g.strokeRect(0, 0, S, S / 2);
  g.strokeRect(0, S / 2, S, S / 2);
  g.beginPath(); g.moveTo(S / 2, 0); g.lineTo(S / 2, S / 2); g.stroke();
  return c;
}

function skyline(g, x0, y0, w, h, hor, R, st, u) {
  // sky
  g.fillStyle = lgrad(g, 0, y0, 0, hor, [[0, '#06041a'], [0.45, '#1a1046'], [0.8, '#4a2068'], [0.95, '#a8406a'], [1, '#e07a5a']]);
  g.fillRect(x0, y0, w, hor - y0);
  for (let i = 0; i < w / (u * 2); i++) {
    g.fillStyle = rgba('#ffffff', R.f(0.2, 0.8));
    g.fillRect(R.f(x0, x0 + w), R.f(y0, hor - h * 0.3), 1, 1);
  }
  // clouds lit from below by the city
  g.save();
  g.globalCompositeOperation = 'screen';
  g.globalAlpha = 0.35;
  const cl = cloudCanvas(Math.round(w / 6), Math.round((hor - y0) / 6) + 1, R.r, { octaves: 5, base: 3, color: '#6a3a8a' });
  const clg = cl.getContext('2d');
  clg.globalCompositeOperation = 'destination-in';
  clg.fillStyle = lgrad(clg, 0, 0, 0, cl.height, [[0, 'rgba(0,0,0,0.2)'], [0.6, 'rgba(0,0,0,0.9)'], [1, 'rgba(0,0,0,0.3)']]);
  clg.fillRect(0, 0, cl.width, cl.height);
  g.drawImage(cl, x0, y0, w, hor - y0);
  g.restore();
  // moon
  const mx = x0 + w * 0.78, my = y0 + h * 0.12;
  g.fillStyle = rgrad(g, mx, my, 0, u * 12, [[0, 'rgba(255,240,230,0.35)'], [1, 'rgba(255,240,230,0)']]);
  g.fillRect(mx - u * 12, my - u * 12, u * 24, u * 24);
  g.fillStyle = '#fbf2e8';
  g.beginPath(); g.arc(mx, my, u * 1.6, 0, TAU); g.fill();
  // city glow below horizon
  g.fillStyle = lgrad(g, 0, hor, 0, y0 + h, [[0, '#2a1838'], [1, '#0a0814']]);
  g.fillRect(x0, hor, w, y0 + h - hor);
  // street grid lights below the horizon (perspective-ish)
  for (let i = 0; i < 40; i++) {
    const yy = hor + Math.pow(i / 40, 1.6) * (y0 + h - hor);
    const dens = 0.3 + (i / 40) * 0.7;
    for (let j = 0; j < w / (u * 1.2) * dens; j++) {
      g.fillStyle = rgba(R.pick(['#ffd08a', '#ffb060', '#ffffff', '#9ad0ff']), R.f(0.2, 0.7));
      const s = 0.6 + (i / 40) * 1.6;
      g.fillRect(R.f(x0, x0 + w), yy + R.f(-1, 1), s, s);
    }
  }
  // highway with moving cars, stored for animation
  st.road = { y: hor + (y0 + h - hor) * 0.45, x0, w };
  g.strokeStyle = 'rgba(255,170,90,0.25)';
  g.lineWidth = u * 0.4;
  g.beginPath(); g.moveTo(x0, st.road.y + u * 2); g.lineTo(x0 + w, st.road.y - u * 2); g.stroke();
  // building layers
  const layers = [
    { col: '#1d1636', hmin: 0.02, hmax: 0.1, wmin: 1.5, wmax: 4, lit: 0.3, win: 0.5 },
    { col: '#151030', hmin: 0.06, hmax: 0.24, wmin: 3, wmax: 7, lit: 0.45, win: 0.8 },
    { col: '#0c0a1e', hmin: 0.12, hmax: 0.4, wmin: 5, wmax: 10, lit: 0.5, win: 1.1 },
  ];
  st.winLights = [];
  st.beacons = [];
  for (let li = 0; li < layers.length; li++) {
    const L = layers[li];
    let x = x0 - R.f(0, u * 5);
    while (x < x0 + w) {
      const bw = u * R.f(L.wmin, L.wmax);
      // taller near the edges, lower behind the centre of the table
      const edge = Math.abs((x - x0) / w - 0.5) * 2;
      const bh = h * R.f(L.hmin, L.hmax) * (0.6 + edge * 0.7);
      const top = hor - bh + (li === 0 ? 0 : h * 0.03 * li);
      g.fillStyle = L.col;
      g.fillRect(x, top, bw, hor + h * 0.15 - top);
      // crown / spire
      if (li === 2 && R.chance(0.35)) {
        g.beginPath(); g.moveTo(x + bw * 0.2, top); g.lineTo(x + bw / 2, top - bh * 0.12); g.lineTo(x + bw * 0.8, top); g.fill();
        g.fillRect(x + bw / 2 - 0.6, top - bh * 0.2, 1.2, bh * 0.1);
        st.beacons.push({ x: x + bw / 2, y: top - bh * 0.2, ph: R.f(0, TAU) });
      }
      // a subtle rim of moonlight on one side
      g.fillStyle = 'rgba(160,140,220,0.08)';
      g.fillRect(x + bw - Math.max(1, u * 0.2), top, Math.max(1, u * 0.2), hor - top);
      // windows
      const ws = u * L.win * 0.9;
      for (let wy = top + ws; wy < hor + h * 0.1; wy += ws * 1.6) {
        for (let wx = x + ws * 0.5; wx < x + bw - ws; wx += ws * 1.4) {
          if (R.chance(L.lit)) {
            const c = R.pick(['#ffd890', '#ffe8b8', '#bfe0ff', '#ffc070']);
            g.fillStyle = rgba(c, R.f(0.5, 0.95));
            g.fillRect(wx, wy, ws * 0.8, ws * 0.9);
            if (li > 0 && R.chance(0.04)) st.winLights.push({ x: wx, y: wy, w: ws * 0.8, h: ws * 0.9, c, ph: R.f(0, 100), sp: R.f(0.02, 0.08) });
          }
        }
      }
      x += bw + u * R.f(0, 1.5) * (li === 0 ? 0.2 : 1);
    }
  }
  // haze over the horizon
  g.fillStyle = lgrad(g, 0, hor - h * 0.15, 0, hor + h * 0.05, [[0, 'rgba(200,90,120,0)'], [0.7, 'rgba(200,90,120,0.18)'], [1, 'rgba(200,90,120,0)']]);
  g.fillRect(x0, hor - h * 0.15, w, h * 0.2);
}

function monstera(g, x, y, s, R) {
  // painted on its own layer so the leaf slits can be cut out
  const c = makeCanvas(s * 4, s * 3.2);
  const p = c.getContext('2d');
  const ox = s * 2, oy = s * 3.2;
  const leaves = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + R.f(-1.25, 1.25);
    const len = s * R.f(1, 1.9);
    leaves.push({ a, len, ls: s * R.f(0.42, 0.62), rot: R.f(-0.4, 0.4) });
  }
  leaves.sort((l1, l2) => l2.len - l1.len);
  for (const L of leaves) {
    const lx = ox + Math.cos(L.a) * L.len, ly = oy - s * 0.6 + Math.sin(L.a) * L.len;
    p.strokeStyle = '#123a1e';
    p.lineWidth = s * 0.035;
    p.beginPath(); p.moveTo(ox, oy - s * 0.6); p.quadraticCurveTo(ox + Math.cos(L.a) * L.len * 0.3, ly + s * 0.25, lx, ly); p.stroke();
    p.save();
    p.translate(lx, ly);
    p.rotate(L.a + Math.PI / 2 + L.rot);
    const ls = L.ls;
    p.beginPath();
    p.moveTo(0, ls * 0.6);
    p.bezierCurveTo(-ls * 0.95, ls * 0.3, -ls * 0.85, -ls * 0.75, 0, -ls * 0.5);
    p.bezierCurveTo(ls * 0.85, -ls * 0.75, ls * 0.95, ls * 0.3, 0, ls * 0.6);
    p.fillStyle = lgrad(p, -ls, -ls, ls, ls, [[0, '#2f7a40'], [0.45, '#1c5a2c'], [1, '#0a2a14']]);
    p.fill();
    p.strokeStyle = 'rgba(180,140,255,0.35)';
    p.lineWidth = ls * 0.03;
    p.stroke();
    p.strokeStyle = 'rgba(160,220,150,0.35)';
    p.lineWidth = ls * 0.03;
    p.beginPath(); p.moveTo(0, ls * 0.6); p.lineTo(0, -ls * 0.45); p.stroke();
    p.globalCompositeOperation = 'destination-out';
    p.lineWidth = ls * 0.07;
    p.lineCap = 'round';
    for (let j = -3; j <= 3; j++) {
      if (!j) continue;
      for (const sd of [-1, 1]) {
        p.beginPath(); p.moveTo(sd * ls * 0.4, j * ls * 0.13); p.lineTo(sd * ls * 1.0, j * ls * 0.2); p.stroke();
      }
    }
    p.restore();
  }
  // pot
  p.fillStyle = lgrad(p, ox - s * 0.35, 0, ox + s * 0.35, 0, [[0, '#4a4a52'], [0.4, '#e8e8f0'], [1, '#2a2a32']]);
  p.beginPath(); p.moveTo(ox - s * 0.38, oy - s * 0.62); p.lineTo(ox + s * 0.38, oy - s * 0.62); p.lineTo(ox + s * 0.3, oy); p.lineTo(ox - s * 0.3, oy); p.fill();
  g.drawImage(c, x - ox, y - oy);
}

export default {
  post: {
    dof: { rx: 0.44, ry: 0.38, radius: 6, darken: 0.28 },
    vignette: 0.72,
    vignetteColor: '#04020a',
    grade: { wash: '#8a6aff', washAlpha: 0.12, shadow: '#1a1040', shadowAlpha: 0.2 },
    grain: 0.05,
  },

  build(g, k) {
    const { W, H, P, u, base } = k;
    const R = rand(k.rnd);
    const st = {};
    const ceil = H * (P ? 0.04 : 0.06);
    const hor = H * (P ? 0.3 : 0.4);
    const poolTop = base - H * (P ? 0.05 : 0.075);

    skyline(g, 0, ceil, W, base - ceil, hor, R, st, u);
    // terrace + infinity pool outside the glass
    g.fillStyle = lgrad(g, 0, poolTop, 0, base, [[0, '#2affe8'], [0.1, '#17b8d0'], [0.5, '#0a6a90'], [1, '#063a5a']]);
    g.fillRect(0, poolTop, W, base - poolTop);
    // skyline reflection streaks in the pool
    for (let i = 0; i < W / u; i++) {
      g.fillStyle = rgba(R.pick(['#ffe0a0', '#bfe8ff', '#ff9ad0']), R.f(0.08, 0.3));
      g.fillRect(R.f(0, W), poolTop + R.f(0, (base - poolTop) * 0.8), R.f(0.3, 1.2) * u, Math.max(1, u * 0.15));
    }
    g.fillStyle = 'rgba(200,255,250,0.9)';
    g.fillRect(0, poolTop - Math.max(1, u * 0.2), W, Math.max(1.5, u * 0.3));
    lightAdd(g, W / 2, poolTop, W * 0.7, '#28e0ff', 0.25, 1, 0.12);
    st.pool = { y: poolTop, h: base - poolTop };

    // glass mullions
    const bay = P ? W / 2.2 : W / 6.2;
    for (let x = (W / 2) % bay - bay / 2; x < W + bay; x += bay) {
      g.fillStyle = lgrad(g, x - u * 0.6, 0, x + u * 0.6, 0, [[0, '#0a0a10'], [0.5, '#4a4a58'], [1, '#0a0a10']]);
      g.fillRect(x - u * 0.5, ceil, u, base - ceil);
      // glass reflections
      g.fillStyle = lgrad(g, x, ceil, x + bay * 0.6, base, [[0, 'rgba(255,255,255,0.05)'], [0.4, 'rgba(255,255,255,0)'], [0.6, 'rgba(255,255,255,0.025)'], [1, 'rgba(255,255,255,0)']]);
      g.beginPath();
      g.moveTo(x + bay * 0.2, ceil); g.lineTo(x + bay * 0.35, ceil); g.lineTo(x + bay * 0.05, base); g.lineTo(x - bay * 0.1, base);
      g.fill();
    }
    g.fillStyle = '#121218';
    g.fillRect(0, base - u * 0.8, W, u * 0.8);

    // ceiling with LED cove
    g.fillStyle = lgrad(g, 0, 0, 0, ceil, [[0, '#08070c'], [1, '#15131c']]);
    g.fillRect(0, 0, W, ceil);
    g.fillStyle = lgrad(g, 0, 0, W, 0, [[0, '#b05cff'], [0.5, '#5ad8ff'], [1, '#b05cff']]);
    g.fillRect(0, ceil - Math.max(1.5, u * 0.3), W, Math.max(1.5, u * 0.3));
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = lgrad(g, 0, ceil - u * 4, 0, ceil + u * 6, [[0, 'rgba(140,90,255,0)'], [0.4, 'rgba(140,90,255,0.35)'], [0.5, 'rgba(120,200,255,0.4)'], [1, 'rgba(120,200,255,0)']]);
    g.fillRect(0, ceil - u * 4, W, u * 10);
    g.restore();

    // floor: polished stone with reflections of the glass wall
    perspectiveFloor(g, stoneTex(k.rnd), k, { sBottom: u * 0.22 });
    reflect(g, k, ceil, base, 0.6, 0.45);
    g.fillStyle = lgrad(g, 0, base, 0, H, [[0, 'rgba(6,4,12,0.2)'], [0.5, 'rgba(6,4,12,0.25)'], [1, 'rgba(6,4,12,0.45)']]);
    g.fillRect(0, base, W, H - base);

    // lounge: sofa + plant on the left
    const sx = P ? -W * 0.2 : W * 0.0, sw = P ? W * 0.45 : W * 0.24, sy = base + H * (P ? 0.08 : 0.12), sh = H * (P ? 0.07 : 0.11);
    roundRect(g, sx, sy - sh, sw, sh, sh * 0.25);
    g.fillStyle = lgrad(g, 0, sy - sh, 0, sy, [[0, '#4a4458'], [0.3, '#2a2634'], [1, '#121018']]);
    g.fill();
    for (let i = 0; i < 3; i++) {
      roundRect(g, sx + sw * (0.06 + i * 0.3), sy - sh * 1.45, sw * 0.27, sh * 0.6, sh * 0.15);
      g.fillStyle = lgrad(g, 0, sy - sh * 1.45, 0, sy - sh * 0.85, [[0, '#5a5470'], [1, '#2a2638']]);
      g.fill();
    }
    roundRect(g, sx + sw * 0.62, sy - sh * 1.3, sw * 0.16, sh * 0.4, sh * 0.1);
    g.fillStyle = '#8a3aa8';
    g.fill();
    g.fillStyle = 'rgba(0,0,0,0.5)';
    g.fillRect(sx, sy, sw, H * 0.01);
    monstera(g, P ? W * 0.06 : W * 0.035, base + H * 0.03, H * (P ? 0.12 : 0.17), R);

    // bar on the right
    const bx = P ? W * 0.78 : W * 0.82, bw = W - bx;
    const by = base + H * (P ? 0.1 : 0.14), bh = H * (P ? 0.12 : 0.17);
    // backlit shelf (standing in front of glass)
    const shTop = H * (P ? 0.22 : 0.3);
    g.fillStyle = 'rgba(10,10,16,0.92)';
    g.fillRect(bx + u * 2, shTop, bw, base - shTop + u * 2);
    for (let s = 0; s < 3; s++) {
      const y = shTop + (base - shTop) * (0.3 + s * 0.3);
      g.fillStyle = 'rgba(200,230,255,0.9)';
      g.fillRect(bx + u * 2, y, bw, Math.max(1, u * 0.3));
      lightAdd(g, bx + bw / 2 + u * 2, y - u * 2, bw * 0.6, '#a8d8ff', 0.25, 1, 0.3);
      for (let x = bx + u * 3.5; x < W; x += u * R.f(2, 3)) bottle(g, x, y, u * R.f(1.1, 1.6), u * R.f(3.4, 5.5), R.pick(['#c8d8e8', '#6a2a8a', '#2a5a7a', '#c89a40', '#1a1a1a']), { lightA: 0.5, light: '#e0f0ff' });
    }
    // counter
    g.fillStyle = lgrad(g, 0, by - bh, 0, by, [[0, '#e8e8f0'], [0.05, '#8a8a98'], [0.1, '#1a1a22'], [1, '#08080c']]);
    g.fillRect(bx, by - bh, bw, bh);
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = lgrad(g, 0, by - u, 0, by + u * 3, [[0, 'rgba(170,110,255,0.8)'], [1, 'rgba(170,110,255,0)']]);
    g.fillRect(bx, by - u * 0.5, bw, u * 3.5);
    g.restore();
    // stools
    for (let i = 0; i < 3; i++) {
      const x = bx - u * 3 + i * u * 9;
      g.fillStyle = lgrad(g, x - u * 0.3, 0, x + u * 0.3, 0, [[0, '#4a4a55'], [0.5, '#f0f0f8'], [1, '#4a4a55']]);
      g.fillRect(x - u * 0.3, by - bh * 0.55, u * 0.6, bh * 0.55 + H * 0.02);
      g.beginPath(); g.ellipse(x, by - bh * 0.55, u * 2.4, u * 0.7, 0, 0, TAU); g.fillStyle = '#1a1a22'; g.fill();
      g.beginPath(); g.ellipse(x, by + H * 0.02, u * 1.8, u * 0.4, 0, 0, TAU); g.fillStyle = '#9a9aa8'; g.fill();
    }

    darkness(g, k, '#05030c', 0.18, [
      { x: W / 2, y: hor, r: W * 0.7, sy: 0.5, a: 0.8 },
      { x: W / 2, y: poolTop, r: W * 0.6, sy: 0.3, a: 0.8 },
    ]);
    st.sp = {
      red: glowSprite('#ff3030', 0.25, 32),
      white: glowSprite('#ffffff', 0.3, 32),
      cyan: glowSprite('#40e8ff', 0.1),
      car: glowSprite('#ffe8c0', 0.4, 16),
      tail: glowSprite('#ff3a2a', 0.4, 16),
    };
    st.cars = Array.from({ length: P ? 14 : 30 }, () => ({ p: R.f(0, 1), sp: R.f(0.01, 0.025), dir: R.chance(0.5) ? 1 : -1 }));
    st.caustics = Array.from({ length: 10 }, () => ({ x: R.f(0, 1), ph: R.f(0, TAU), s: R.f(0.5, 1.5) }));
    st.ceil = ceil;
    return st;
  },

  animate(g, t, st, k, intensity) {
    const { W, H, u } = k;
    // windows switching on/off
    g.globalCompositeOperation = 'source-over';
    for (const w of st.winLights) {
      const on = Math.sin(t * w.sp + w.ph) > 0;
      g.globalAlpha = 0.95;
      g.fillStyle = on ? w.c : '#0a0818';
      g.fillRect(w.x, w.y, w.w, w.h);
    }
    g.globalCompositeOperation = 'lighter';
    // aircraft warning beacons
    for (const b of st.beacons) {
      const v = Math.sin(t * 2.2 + b.ph);
      if (v > 0.3) glow(g, st.sp.red, b.x, b.y, u * 1.4, v);
    }
    // traffic on the highway
    const r = st.road;
    for (const c of st.cars) {
      const p = (c.p + t * c.sp * c.dir + 10) % 1;
      const x = r.x0 + p * r.w;
      const y = r.y + u * 2 - p * u * 4 + (c.dir > 0 ? 0 : u * 0.6);
      glow(g, c.dir > 0 ? st.sp.car : st.sp.tail, x, y, u * 0.6, 0.9);
    }
    // plane crossing the sky
    const pp = ((t * 0.012) % 1.4) - 0.2;
    const px = pp * W, py = H * 0.1 + pp * H * 0.04;
    if (Math.sin(t * 6) > 0.6) glow(g, st.sp.red, px, py, u * 0.8, 1);
    glow(g, st.sp.white, px + u * 0.6, py, u * 0.5, Math.sin(t * 6 + 2) > 0.8 ? 1 : 0.3);
    // pool shimmer + caustic light on the ceiling
    const pl = st.pool;
    for (const c of st.caustics) {
      const x = ((c.x + Math.sin(t * 0.2 * c.s + c.ph) * 0.05) % 1) * W;
      g.globalAlpha = 0.25 + 0.2 * Math.sin(t * 1.5 * c.s + c.ph);
      g.fillStyle = '#c8fff8';
      g.fillRect(x, pl.y + pl.h * (0.2 + 0.5 * (0.5 + 0.5 * Math.sin(t * 0.7 + c.ph))), u * 3 * c.s, Math.max(1, u * 0.2));
      glow(g, st.sp.cyan, x, st.ceil + u * 2, u * 10 * c.s, 0.1 + 0.08 * Math.sin(t * 1.1 * c.s + c.ph), 0.3);
    }
    glow(g, st.sp.cyan, W / 2, pl.y, W * 0.45, 0.12 + 0.04 * Math.sin(t * 0.9) + intensity * 0.1, 0.15);
  },
};
