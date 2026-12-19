// Las Vegas Strip – casino floor at night: neon sign, banks of slot machines,
// gold columns, jackpot boards, bokeh lights and a loud patterned carpet.
import {
  TAU, rand, makeCanvas, lgrad, rgrad, roundRect, rgba, shade, glowSprite, bokehSprite, glow,
  perspectiveFloor, darkness, lightAdd, neonText, cloudCanvas,
} from './kit.js';

const HUES = ['#e0245e', '#7b2ff7', '#00b3c7', '#f6a700', '#19b34a', '#ff5a1f', '#2f7bff'];

function carpet(r) {
  const S = 256;
  const c = makeCanvas(S, S);
  const g = c.getContext('2d');
  const R = rand(r);
  g.fillStyle = '#3a0819';
  g.fillRect(0, 0, S, S);
  g.globalAlpha = 0.35;
  g.drawImage(cloudCanvas(S, S, r, { octaves: 3, base: 4, color: '#12020a', tile: true }), 0, 0);
  g.globalAlpha = 1;
  // swirling gold arcs centred on the tile corners/edges (tile-safe)
  g.lineCap = 'round';
  for (const [x, y] of [[0, 0], [S, 0], [0, S], [S, S], [S / 2, S / 2]]) {
    for (const [rad, col, lw] of [[78, '#c9962c', 5], [64, '#0f7d86', 3], [100, '#c9962c', 2]]) {
      g.strokeStyle = col;
      g.lineWidth = lw;
      g.beginPath();
      g.arc(x, y, rad, 0, TAU);
      g.stroke();
    }
  }
  // starbursts
  const burst = (x, y, rr, col, n) => {
    g.fillStyle = col;
    for (let i = 0; i < n; i++) {
      g.save();
      g.translate(x, y);
      g.rotate((i / n) * TAU);
      g.beginPath();
      g.ellipse(rr * 0.55, 0, rr * 0.5, rr * 0.16, 0, 0, TAU);
      g.fill();
      g.restore();
    }
  };
  for (const [x, y] of [[S / 2, 0], [0, S / 2], [S, S / 2], [S / 2, S]]) {
    g.save();
    g.translate(x, y);
    g.rotate(Math.PI / 4);
    g.fillStyle = '#0d6b74';
    g.fillRect(-26, -26, 52, 52);
    g.strokeStyle = '#d8a63a';
    g.lineWidth = 3;
    g.strokeRect(-26, -26, 52, 52);
    g.fillStyle = '#a3123c';
    g.fillRect(-12, -12, 24, 24);
    g.restore();
  }
  for (const [x, y] of [[0, 0], [S, 0], [0, S], [S, S], [S / 2, S / 2]]) {
    burst(x, y, 34, '#e3b045', 8);
    burst(x, y, 16, '#c21a4c', 8);
    g.fillStyle = '#1a0610';
    g.beginPath();
    g.arc(x, y, 6, 0, TAU);
    g.fill();
  }
  for (let i = 0; i < 260; i++) {
    g.fillStyle = rgba(R.pick(['#e3b045', '#1fa3ad', '#ff4f7b']), R.f(0.25, 0.7));
    g.fillRect(R.f(0, S), R.f(0, S), 2, 2);
  }
  return c;
}

/** One slot machine. Returns positions of the chase bulbs and screen. */
function slotMachine(g, x, yBase, w, h, hue, R, dim) {
  const out = { bulbs: [], screen: null, hue, topper: null };
  const topH = h * 0.24, screenY = yBase - h * 0.7, screenH = h * 0.24;
  // shadow on floor
  g.fillStyle = 'rgba(0,0,0,0.55)';
  g.beginPath();
  g.ellipse(x, yBase, w * 0.7, h * 0.03, 0, 0, TAU);
  g.fill();
  // cabinet
  roundRect(g, x - w / 2, yBase - h * 0.78, w, h * 0.78, w * 0.08);
  g.fillStyle = lgrad(g, x - w / 2, 0, x + w / 2, 0, [[0, '#0a070e'], [0.12, '#3a3442'], [0.2, '#16121c'], [0.8, '#1c1724'], [0.9, '#4a4454'], [1, '#08060b']]);
  g.fill();
  // topper (rounded top sign)
  const tx = x - w * 0.46, ty = yBase - h, tw = w * 0.92;
  g.beginPath();
  g.moveTo(tx, ty + topH);
  g.lineTo(tx, ty + topH * 0.45);
  g.quadraticCurveTo(x, ty - topH * 0.25, tx + tw, ty + topH * 0.45);
  g.lineTo(tx + tw, ty + topH);
  g.closePath();
  g.fillStyle = lgrad(g, 0, ty, 0, ty + topH, [[0, shade(hue, 0.35)], [0.5, hue], [1, shade(hue, -0.55)]]);
  g.fill();
  g.strokeStyle = '#d9b25a';
  g.lineWidth = Math.max(1, w * 0.025);
  g.stroke();
  // topper art: "7" or star or cherry
  g.save();
  g.font = `900 ${topH * 0.62}px "Playfair Display", Georgia, serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#fff3c4';
  g.shadowColor = '#fff1a0';
  g.shadowBlur = topH * 0.25;
  g.fillText(R.pick(['777', '$$$', 'BAR', '★7★', 'WIN']), x, ty + topH * 0.62);
  g.restore();
  out.topper = { x, y: ty + topH * 0.55, w: tw, h: topH };
  // bulbs around the topper arch
  const nb = 9;
  for (let i = 0; i < nb; i++) {
    const a = i / (nb - 1);
    const bx = tx + tw * a;
    const by = ty + topH * 0.45 - Math.sin(a * Math.PI) * topH * 0.35;
    out.bulbs.push([bx, by]);
    g.fillStyle = '#5a4a2a';
    g.beginPath();
    g.arc(bx, by, w * 0.025, 0, TAU);
    g.fill();
  }
  // screen bezel and reels
  const sx = x - w * 0.38, sw = w * 0.76;
  roundRect(g, sx - w * 0.04, screenY - w * 0.04, sw + w * 0.08, screenH + w * 0.08, w * 0.05);
  g.fillStyle = lgrad(g, 0, screenY, 0, screenY + screenH, [[0, '#e8d08a'], [0.5, '#8a6a2a'], [1, '#d9b25a']]);
  g.fill();
  const rw = sw / 3;
  for (let i = 0; i < 3; i++) {
    const rx = sx + i * rw;
    g.fillStyle = lgrad(g, 0, screenY, 0, screenY + screenH, [[0, '#4a4a55'], [0.3, '#f4f1ea'], [0.7, '#f4f1ea'], [1, '#4a4a55']]);
    g.fillRect(rx + 1, screenY, rw - 2, screenH);
    const sym = R.i(0, 3), cxr = rx + rw / 2, cyr = screenY + screenH / 2, s = rw * 0.3;
    if (sym === 0) {
      g.fillStyle = '#c8102e';
      g.font = `900 ${s * 2.2}px "Playfair Display", Georgia, serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('7', cxr, cyr + s * 0.1);
    } else if (sym === 1) {
      g.fillStyle = '#111';
      g.fillRect(cxr - s, cyr - s * 0.45, s * 2, s * 0.9);
      g.fillStyle = '#f4f1ea';
      g.font = `700 ${s * 0.7}px "Inter", system-ui, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('BAR', cxr, cyr);
    } else if (sym === 2) {
      g.fillStyle = '#d4142a';
      g.beginPath();
      g.arc(cxr - s * 0.4, cyr + s * 0.3, s * 0.45, 0, TAU);
      g.arc(cxr + s * 0.45, cyr + s * 0.35, s * 0.45, 0, TAU);
      g.fill();
      g.strokeStyle = '#2d7a2d';
      g.lineWidth = s * 0.15;
      g.beginPath();
      g.moveTo(cxr - s * 0.4, cyr);
      g.quadraticCurveTo(cxr, cyr - s, cxr + s * 0.5, cyr - s * 0.8);
      g.lineTo(cxr + s * 0.45, cyr);
      g.stroke();
    } else {
      g.fillStyle = '#f2b100';
      g.beginPath();
      for (let j = 0; j < 10; j++) {
        const rr = j % 2 ? s * 0.45 : s;
        const a = -Math.PI / 2 + (j / 10) * TAU;
        g.lineTo(cxr + Math.cos(a) * rr, cyr + Math.sin(a) * rr);
      }
      g.fill();
    }
  }
  out.screen = { x: sx, y: screenY, w: sw, h: screenH };
  // payline
  g.fillStyle = 'rgba(220,20,40,0.8)';
  g.fillRect(sx, screenY + screenH / 2 - 1, sw, 2);
  // belly glass art
  const by0 = yBase - h * 0.38, bh = h * 0.2;
  roundRect(g, x - w * 0.4, by0, w * 0.8, bh, w * 0.04);
  g.fillStyle = lgrad(g, 0, by0, 0, by0 + bh, [[0, shade(hue, -0.2)], [1, shade(hue, -0.7)]]);
  g.fill();
  g.fillStyle = rgba('#ffe9a8', 0.85);
  g.font = `700 ${bh * 0.32}px "Cinzel", Georgia, serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(R.pick(['JACKPOT', 'LUCKY', 'DIAMOND', 'BONUS', 'WILD']), x, by0 + bh / 2);
  // button deck
  g.fillStyle = '#2b2531';
  g.fillRect(x - w * 0.5, yBase - h * 0.46, w, h * 0.05);
  for (let i = 0; i < 4; i++) {
    g.fillStyle = ['#e33', '#fc3', '#3c6', '#39f'][i];
    g.fillRect(x - w * 0.36 + i * w * 0.2, yBase - h * 0.455, w * 0.12, h * 0.02);
  }
  // lever
  g.strokeStyle = '#b9bcc4';
  g.lineWidth = w * 0.035;
  g.beginPath();
  g.moveTo(x + w * 0.5, yBase - h * 0.55);
  g.lineTo(x + w * 0.62, yBase - h * 0.6);
  g.lineTo(x + w * 0.62, yBase - h * 0.82);
  g.stroke();
  g.fillStyle = '#d0142c';
  g.beginPath();
  g.arc(x + w * 0.62, yBase - h * 0.84, w * 0.06, 0, TAU);
  g.fill();
  // stool
  g.fillStyle = '#100a0e';
  g.fillRect(x - w * 0.04, yBase - h * 0.22, w * 0.08, h * 0.22);
  roundRect(g, x - w * 0.32, yBase - h * 0.27, w * 0.64, h * 0.07, h * 0.03);
  g.fillStyle = lgrad(g, 0, yBase - h * 0.27, 0, yBase - h * 0.2, [[0, '#a3122f'], [1, '#3a0510']]);
  g.fill();
  if (dim) {
    g.fillStyle = `rgba(10,4,20,${dim})`;
    g.fillRect(x - w * 0.7, yBase - h * 1.05, w * 1.4, h * 1.06);
  }
  return out;
}

function column(g, x, y0, y1, w) {
  g.fillStyle = lgrad(g, x - w / 2, 0, x + w / 2, 0, [[0, '#1b0e06'], [0.25, '#8a6224'], [0.45, '#f2d283'], [0.6, '#a57a2c'], [1, '#1b0e06']]);
  g.fillRect(x - w / 2, y0, w, y1 - y0);
  // fluting
  g.strokeStyle = 'rgba(0,0,0,0.25)';
  g.lineWidth = Math.max(1, w * 0.04);
  for (let i = 1; i < 6; i++) {
    g.beginPath();
    g.moveTo(x - w / 2 + (w * i) / 6, y0);
    g.lineTo(x - w / 2 + (w * i) / 6, y1);
    g.stroke();
  }
  // capital and base
  for (const [yy, hh] of [[y0, w * 0.35], [y1 - w * 0.45, w * 0.45]]) {
    g.fillStyle = lgrad(g, x - w * 0.75, 0, x + w * 0.75, 0, [[0, '#2a1606'], [0.45, '#ffe6a0'], [1, '#2a1606']]);
    g.fillRect(x - w * 0.75, yy, w * 1.5, hh);
  }
}

export default {
  post: {
    dof: { rx: 0.44, ry: 0.4, radius: 7, darken: 0.32 },
    vignette: 0.85,
    vignetteColor: '#06000c',
    grade: { wash: '#ff3c8a', washAlpha: 0.12, shadow: '#3a1a6a', shadowAlpha: 0.18 },
    grain: 0.07,
    pool: '#ffb347',
  },

  build(g, k) {
    const { W, H, P, u, base } = k;
    const R = rand(k.rnd);
    const st = { slots: [], bokeh: [], jackpots: [] };
    const ceilY = H * (P ? 0.035 : 0.05);

    // back wall: deep violet with mirrored panels
    g.fillStyle = lgrad(g, 0, 0, 0, base, [[0, '#0b0518'], [0.5, '#1d0b33'], [1, '#2a0f3a']]);
    g.fillRect(0, 0, W, base);
    const panelW = Math.max(14 * u, W / (P ? 3 : 7));
    for (let x = (W / 2) % panelW - panelW; x < W; x += panelW) {
      g.fillStyle = lgrad(g, x, 0, x + panelW, base, [[0, 'rgba(255,255,255,0.03)'], [0.5, 'rgba(255,190,255,0.07)'], [1, 'rgba(0,0,0,0.12)']]);
      g.fillRect(x + u * 0.6, ceilY + u * 2, panelW - u * 1.2, base - ceilY - u * 2);
      g.strokeStyle = 'rgba(214,170,80,0.35)';
      g.lineWidth = Math.max(1, u * 0.2);
      g.strokeRect(x + u * 0.6, ceilY + u * 2, panelW - u * 1.2, base - ceilY - u * 2);
    }
    // ceiling with marquee trim
    g.fillStyle = lgrad(g, 0, 0, 0, ceilY, [[0, '#050208'], [1, '#160a1f']]);
    g.fillRect(0, 0, W, ceilY);
    g.fillStyle = lgrad(g, 0, ceilY, 0, ceilY + u * 1.6, [[0, '#f5d27c'], [0.5, '#8a5f1c'], [1, '#3a2408']]);
    g.fillRect(0, ceilY, W, u * 1.6);
    st.marquee = [];
    for (let x = u * 2; x < W; x += u * 3) st.marquee.push([x, ceilY + u * 0.8]);

    // floor
    perspectiveFloor(g, carpet(k.rnd), k, { sBottom: u * 0.09 });
    g.fillStyle = lgrad(g, 0, base, 0, H, [[0, 'rgba(8,0,14,0.85)'], [0.35, 'rgba(8,0,14,0.35)'], [1, 'rgba(8,0,14,0.15)']]);
    g.fillRect(0, base, W, H - base);

    // columns
    const cols = P ? [0.03, 0.97] : [0.045, 0.33, 0.67, 0.955];
    const colW = u * (P ? 4 : 3.4);

    // slot banks between columns
    const sh = P ? Math.min(H * 0.2, 34 * u) : H * 0.3;
    const sw = sh * 0.5;
    const gap = sw * 1.14;
    const n = Math.ceil(W / gap) + 2;
    const offs = (W / 2) % gap - gap;
    for (let i = 0; i < n; i++) {
      const x = offs + i * gap;
      if (cols.some((c) => Math.abs(c * W - x) < colW * 0.5 + sw * 0.55)) continue;
      st.slots.push(slotMachine(g, x, base + sh * 0.04, sw, sh, R.pick(HUES), R, 0));
    }
    // floor glow in front of the slots
    for (const s of st.slots) lightAdd(g, s.screen.x + s.screen.w / 2, base + sh * 0.06, sw * 0.9, s.hue, 0.25, 1, 0.25);
    for (const c of cols) column(g, c * W, ceilY + u * 1.6, base + u * 1.5, colW);
    for (const c of cols) {
      st.ring = st.ring || [];
      st.ring.push([c * W, ceilY + u * 6]);
    }

    // jackpot boards
    const jb = P
      ? [{ x: W / 2, y: H * 0.152, w: W * 0.62, h: H * 0.045 }]
      : [{ x: W * 0.19, y: H * 0.205, w: W * 0.2, h: H * 0.07 }, { x: W * 0.81, y: H * 0.205, w: W * 0.2, h: H * 0.07 }];
    for (const b of jb) {
      roundRect(g, b.x - b.w / 2 - u * 0.6, b.y - b.h / 2 - u * 0.6, b.w + u * 1.2, b.h + u * 1.2, u);
      g.fillStyle = lgrad(g, 0, b.y - b.h / 2, 0, b.y + b.h / 2, [[0, '#f8dc8a'], [0.5, '#7d5512'], [1, '#e6c165']]);
      g.fill();
      roundRect(g, b.x - b.w / 2, b.y - b.h / 2, b.w, b.h, u * 0.6);
      g.fillStyle = '#080204';
      g.fill();
      g.fillStyle = rgba('#ffd27a', 0.9);
      g.font = `700 ${b.h * 0.22}px "Cinzel", Georgia, serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('PROGRESSIVE JACKPOT', b.x, b.y - b.h * 0.3);
      st.jackpots.push({ ...b, base: 1000000 + R.f(0, 2500000), rate: R.f(4, 19) });
    }

    // neon sign
    const fs = P ? Math.min(H * 0.065, W * 0.16) : H * 0.095;
    const sy = P ? H * 0.072 : H * 0.1;
    const signW = fs * 6, signH = fs * 2.1;
    const sc = makeCanvas(signW, signH);
    const sg = sc.getContext('2d');
    neonText(sg, 'Las Vegas', signW / 2, signH * 0.42, `italic 400 ${fs}px "Playfair Display", Georgia, serif`, '#ff2fa0', { glowSize: fs * 0.22, width: fs * 0.05 });
    neonText(sg, '★  C A S I N O  ★', signW / 2, signH * 0.76, `700 ${fs * 0.26}px "Cinzel", Georgia, serif`, '#25e6ff', { glowSize: fs * 0.12, width: fs * 0.025 });
    st.sign = { c: sc, x: W / 2 - signW / 2, y: sy - signH * 0.42, w: signW, h: signH };
    // unlit tubes (visible when the sign flickers off)
    g.save();
    g.font = `italic 400 ${fs}px "Playfair Display", Georgia, serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.strokeStyle = 'rgba(255,170,210,0.25)';
    g.lineWidth = fs * 0.04;
    g.strokeText('Las Vegas', W / 2, sy);
    g.restore();
    lightAdd(g, W / 2, sy, fs * 4, '#ff2f9a', 0.22, 1, 0.55);

    // lighting: darken everything except near the light sources
    darkness(g, k, '#0a0014', 0.5, [
      { x: W / 2, y: sy, r: fs * 4, sy: 0.6 },
      ...jb.map((b) => ({ x: b.x, y: b.y, r: b.w * 0.8, sy: 0.6, a: 0.8 })),
      ...st.slots.map((s) => ({ x: s.screen.x + s.screen.w / 2, y: s.screen.y, r: sw * 1.4, a: 0.7 })),
    ]);

    // bokeh: big out-of-focus lights hanging in the air
    const bcols = ['#ffcf6b', '#ff4fa6', '#4fe0ff', '#ffe9b0', '#b06bff'];
    const nb = Math.round((W * H) / (u * u * 90));
    for (let i = 0; i < nb; i++) {
      const y = R.f(0, base * 0.95);
      const x = R.f(0, W);
      const b = { x, y, r: R.f(1.2, 5) * u * (P ? 0.9 : 1), c: bcols[R.i(0, bcols.length - 1)], a: R.f(0.12, 0.4), ph: R.f(0, TAU), sp: R.f(0.3, 1.2) };
      if (R.chance(0.4)) st.bokeh.push(b);
      else {
        g.save();
        g.globalCompositeOperation = 'screen';
        glow(g, bokehSprite(b.c), b.x, b.y, b.r, b.a);
        g.restore();
      }
    }
    // sprites used per frame
    st.sp = {
      gold: glowSprite('#ffd27a', 0.18),
      warm: glowSprite('#fff0c0', 0.3),
      red: glowSprite('#ff3b3b', 0.2),
    };
    st.fs = fs;
    st.u = u;
    return st;
  },

  animate(g, t, st, k) {
    const { u } = k;
    g.globalCompositeOperation = 'lighter';
    // chase lights on slot toppers
    const step = Math.floor(t * 9);
    for (let s = 0; s < st.slots.length; s++) {
      const sl = st.slots[s];
      for (let i = 0; i < sl.bulbs.length; i++) {
        const on = (i + step + s) % 3 === 0;
        const [x, y] = sl.bulbs[i];
        glow(g, st.sp.gold, x, y, u * (on ? 1.3 : 0.6), on ? 0.95 : 0.35);
      }
      // screen glow pulse
      const p = 0.5 + 0.5 * Math.sin(t * 1.7 + s * 1.3);
      const sc = sl.screen;
      g.globalAlpha = 0.06 + 0.1 * p;
      g.fillStyle = sl.hue;
      g.fillRect(sc.x, sc.y, sc.w, sc.h);
      glow(g, glowSprite(sl.hue, 0.1), sl.topper.x, sl.topper.y, sl.topper.w * 0.8, 0.18 + 0.12 * p, 0.6);
    }
    // marquee lights along the ceiling trim
    const ms = Math.floor(t * 6);
    for (let i = 0; i < st.marquee.length; i++) {
      const [x, y] = st.marquee[i];
      const on = (i + ms) % 4 < 2;
      glow(g, st.sp.warm, x, y, u * (on ? 1.1 : 0.5), on ? 0.8 : 0.25);
    }
    // neon sign with the odd flicker
    const fl = Math.sin(t * 0.37 + 1) > 0.985 && Math.sin(t * 43) > 0 ? 0.25 : 1;
    g.globalAlpha = fl * (0.92 + 0.08 * Math.sin(t * 50));
    g.drawImage(st.sign.c, st.sign.x, st.sign.y);
    // bokeh twinkle
    for (const b of st.bokeh) glow(g, bokehSprite(b.c), b.x, b.y, b.r, b.a * (0.55 + 0.45 * Math.sin(t * b.sp + b.ph)));
    // jackpot counters
    g.globalCompositeOperation = 'source-over';
    for (const j of st.jackpots) {
      const v = j.base + t * j.rate;
      const txt = '$' + Math.floor(v).toLocaleString('en-US') + '.' + String(Math.floor((v % 1) * 100)).padStart(2, '0');
      g.globalAlpha = 1;
      g.font = `700 ${j.h * 0.48}px "Inter", system-ui, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = '#ff2a2a';
      g.fillText(txt, j.x, j.y + j.h * 0.14);
      g.globalCompositeOperation = 'lighter';
      glow(g, st.sp.red, j.x, j.y + j.h * 0.14, j.w * 0.55, 0.3, 0.3);
      g.globalCompositeOperation = 'source-over';
    }
  },
};
