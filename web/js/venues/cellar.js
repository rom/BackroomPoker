// The wine cellar – receding brick vault, barrels, a bottle rack, candles and
// a cold shaft of moonlight full of dust.
import {
  TAU, rand, makeCanvas, lgrad, rgrad, rgba, shade, glowSprite, glow, cloudCanvas,
  perspectiveFloor, darkness, lightAdd, flame, flicker,
} from './kit.js';

function flagstones(r) {
  const S = 256;
  const c = makeCanvas(S, S);
  const g = c.getContext('2d');
  const R = rand(r);
  g.fillStyle = '#16110c';
  g.fillRect(0, 0, S, S);
  // irregular stone slabs on a jittered grid (tile-safe by wrapping)
  const n = 4, cs = S / n;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const col = shade(R.pick(['#5a4c3e', '#4e4236', '#625444', '#463a2e']), R.f(-0.15, 0.1));
    const off = (y % 2) * cs * 0.5;
    for (const dx of [-S, 0, S]) {
      const x0 = x * cs + off + dx + 3, y0 = y * cs + 3, w = cs - 6, h = cs - 6;
      g.beginPath();
      g.moveTo(x0 + R.f(0, 4), y0 + R.f(0, 4));
      g.lineTo(x0 + w - R.f(0, 4), y0 + R.f(0, 4));
      g.lineTo(x0 + w - R.f(0, 4), y0 + h - R.f(0, 4));
      g.lineTo(x0 + R.f(0, 4), y0 + h - R.f(0, 4));
      g.closePath();
      g.fillStyle = col;
      g.fill();
    }
  }
  g.globalCompositeOperation = 'multiply';
  g.drawImage(cloudCanvas(S, S, r, { octaves: 5, base: 4, color: '#6a5a48', tile: true }), 0, 0);
  g.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 400; i++) {
    g.fillStyle = rgba(R.chance(0.5) ? '#000' : '#a08a6a', R.f(0.05, 0.2));
    g.fillRect(R.f(0, S), R.f(0, S), R.f(1, 3), R.f(1, 3));
  }
  return c;
}

/** Barrel seen end-on (lying on its side). */
function barrelFace(g, x, y, r, R, chalk) {
  g.fillStyle = 'rgba(0,0,0,0.6)';
  g.beginPath(); g.ellipse(x, y + r * 0.98, r * 1.05, r * 0.14, 0, 0, TAU); g.fill();
  // bulging body seen slightly from above: draw a darker ring first
  g.beginPath(); g.arc(x, y, r * 1.06, 0, TAU);
  g.fillStyle = '#1a0f08';
  g.fill();
  // staves on the head
  g.save();
  g.beginPath(); g.arc(x, y, r, 0, TAU); g.clip();
  const n = 9;
  for (let i = 0; i < n; i++) {
    const x0 = x - r + (i * 2 * r) / n;
    g.fillStyle = lgrad(g, x0, 0, x0 + (2 * r) / n, 0, [[0, shade('#7a4e2c', R.f(-0.3, 0))], [0.5, shade('#9a6a3e', R.f(-0.2, 0.1))], [1, shade('#5a361c', -0.2)]]);
    g.fillRect(x0, y - r, (2 * r) / n + 0.5, r * 2);
    g.fillStyle = 'rgba(20,10,4,0.7)';
    g.fillRect(x0, y - r, Math.max(1, r * 0.012), r * 2);
  }
  g.globalCompositeOperation = 'multiply';
  g.drawImage(cloudCanvas(64, 64, R.r, { octaves: 4, base: 3, color: '#4a3a2a' }), x - r, y - r, r * 2, r * 2);
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = rgrad(g, x, y, r * 0.2, r, [[0, 'rgba(0,0,0,0)'], [0.85, 'rgba(0,0,0,0.25)'], [1, 'rgba(0,0,0,0.7)']], x - r * 0.3, y - r * 0.4);
  g.fillRect(x - r, y - r, r * 2, r * 2);
  g.restore();
  // chime + iron hoop
  g.lineWidth = r * 0.09;
  g.strokeStyle = '#2b1a0e';
  g.beginPath(); g.arc(x, y, r * 0.98, 0, TAU); g.stroke();
  g.lineWidth = r * 0.07;
  g.strokeStyle = lgrad(g, x - r, y - r, x + r, y + r, [[0, '#6a6460'], [0.4, '#2a2624'], [1, '#141210']]);
  g.beginPath(); g.arc(x, y, r * 1.05, 0, TAU); g.stroke();
  // bung + tap
  g.fillStyle = '#2a170a';
  g.beginPath(); g.arc(x, y + r * 0.55, r * 0.08, 0, TAU); g.fill();
  if (chalk) {
    g.save();
    g.fillStyle = 'rgba(235,228,210,0.55)';
    g.font = `italic 400 ${r * 0.28}px "Playfair Display", Georgia, serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.translate(x, y - r * 0.15);
    g.rotate(-0.08);
    g.fillText(chalk, 0, 0);
    g.restore();
  }
}

/** Freestanding diamond-lattice wine rack full of bottle ends. */
function wineRack(g, x, y, w, h, u, R) {
  g.fillStyle = '#120a05';
  g.fillRect(x, y, w, h);
  const cell = Math.max(u * 5, w / 4.5);
  g.save();
  g.beginPath(); g.rect(x, y, w, h); g.clip();
  // bottles
  for (let cy = y - cell; cy < y + h + cell; cy += cell * 0.5) {
    const row = Math.round((cy - y) / (cell * 0.5));
    for (let cx = x - cell + (row % 2 ? cell / 2 : 0); cx < x + w + cell; cx += cell) {
      const br = cell * 0.13;
      for (const [dx, dy] of [[0, cell * 0.1], [-br * 1.05, cell * 0.24], [br * 1.05, cell * 0.24], [0, cell * 0.36], [-br * 2.1, cell * 0.36], [br * 2.1, cell * 0.36]]) {
        if (R.chance(0.12)) continue;
        const bx = cx + dx, by = cy + dy;
        g.beginPath(); g.arc(bx, by, br, 0, TAU);
        g.fillStyle = rgrad(g, bx, by, 0, br, [[0, '#0b1a0e'], [0.6, R.pick(['#1d3a1f', '#2a1414', '#22301a'])], [1, '#050805']], bx - br * 0.3, by - br * 0.3);
        g.fill();
        g.beginPath(); g.arc(bx - br * 0.3, by - br * 0.35, br * 0.22, 0, TAU);
        g.fillStyle = 'rgba(255,230,190,0.55)';
        g.fill();
        g.fillStyle = 'rgba(0,0,0,0.6)';
        g.beginPath(); g.arc(bx, by, br * 0.35, 0, TAU); g.fill();
      }
    }
  }
  // diagonal slats
  g.lineWidth = u * 0.9;
  for (let d = -h; d < w + h; d += cell) {
    for (const s of [1, -1]) {
      g.strokeStyle = lgrad(g, x, y, x + w, y + h, [[0, '#6a4426'], [0.5, '#4a2c16'], [1, '#2a180a']]);
      g.beginPath();
      if (s > 0) { g.moveTo(x + d, y); g.lineTo(x + d + h, y + h); }
      else { g.moveTo(x + d, y + h); g.lineTo(x + d + h, y); }
      g.stroke();
    }
  }
  g.restore();
  // frame
  g.strokeStyle = '#3a2210';
  g.lineWidth = u * 1.6;
  g.strokeRect(x, y, w, h);
  g.fillStyle = lgrad(g, 0, y - u * 1.5, 0, y + u, [[0, '#7a5232'], [1, '#2a170a']]);
  g.fillRect(x - u, y - u * 1.6, w + u * 2, u * 2);
}

function candle(g, x, yb, w, h) {
  g.fillStyle = lgrad(g, x - w / 2, 0, x + w / 2, 0, [[0, '#9a8a6a'], [0.4, '#f2e6c8'], [1, '#8a7a5a']]);
  g.fillRect(x - w / 2, yb - h, w, h);
  // drips
  g.fillStyle = '#efe2c0';
  for (let i = 0; i < 3; i++) g.fillRect(x - w / 2 + (i * w) / 3, yb - h, w * 0.18, h * (0.15 + 0.2 * ((i * 7) % 3)));
  g.beginPath(); g.ellipse(x, yb, w * 0.9, w * 0.25, 0, 0, TAU); g.fill();
  g.strokeStyle = '#1a1208';
  g.lineWidth = Math.max(1, w * 0.08);
  g.beginPath(); g.moveTo(x, yb - h); g.lineTo(x, yb - h - w * 0.25); g.stroke();
  return { x, y: yb - h - w * 0.2 };
}

export default {
  post: {
    dof: { rx: 0.42, ry: 0.36, radius: 6, darken: 0.2 },
    vignette: 0.95,
    vignetteColor: '#030202',
    grade: { wash: '#ffa040', washAlpha: 0.16, shadow: '#1a3050', shadowAlpha: 0.25 },
    grain: 0.09,
  },

  build(g, k) {
    const { W, H, P, u } = k;
    const R = rand(k.rnd);
    const st = { candles: [] };
    const cx = W / 2, vy = H * (P ? 0.38 : 0.42);
    k.hz = vy;
    const rx0 = W * (P ? 0.78 : 0.6), ry0 = H * (P ? 0.55 : 0.78), ys0 = H * (P ? 0.55 : 0.64), fy0 = H * 1.35;
    const sEnd = P ? 0.32 : 0.26;
    const P_ = (x, y, s) => [cx + (x - cx) * s, vy + (y - vy) * s];

    // base fill
    g.fillStyle = '#120c08';
    g.fillRect(0, 0, W, H);
    // floor
    const floorTop = vy + (fy0 - vy) * sEnd;
    k.base = floorTop;
    perspectiveFloor(g, flagstones(k.rnd), k, { top: floorTop, sBottom: u * 0.11, foreshorten: 1.3 });

    // side walls with courses converging to the vanishing point
    for (const side of [-1, 1]) {
      const xf = cx + side * rx0, xe = cx + side * rx0 * sEnd;
      g.beginPath();
      g.moveTo(xf, -H);
      g.lineTo(xe, vy + (-H - vy) * sEnd);
      g.lineTo(xe, floorTop);
      g.lineTo(xf, fy0);
      g.lineTo(side < 0 ? -W : 2 * W, fy0);
      g.lineTo(side < 0 ? -W : 2 * W, -H);
      g.closePath();
      g.fillStyle = lgrad(g, xf, 0, xe, 0, [[0, '#3a2a1e'], [1, '#1c130c']]);
      g.fill();
      g.save();
      g.clip();
      g.globalCompositeOperation = 'multiply';
      g.drawImage(cloudCanvas(W / 6, H / 6, k.rnd, { octaves: 4, base: 4, color: '#806050' }), 0, 0, W, H);
      g.globalCompositeOperation = 'source-over';
      const courses = 26;
      for (let i = 0; i < courses; i++) {
        const y = ys0 - ry0 * 0.2 + ((fy0 - ys0 + ry0 * 0.2) * i) / courses;
        const [ex, ey] = P_(xf, y, sEnd);
        g.strokeStyle = 'rgba(10,6,3,0.7)';
        g.lineWidth = Math.max(1, u * 0.25);
        g.beginPath(); g.moveTo(xf, y); g.lineTo(ex, ey); g.stroke();
        // staggered joints along this course
        for (let s = 1 - (i % 2) * 0.08; s > sEnd; s *= 0.84) {
          const [jx, jy] = P_(xf, y, s);
          const [jx2, jy2] = P_(xf, y + (fy0 - ys0 + ry0 * 0.2) / courses, s);
          g.beginPath(); g.moveTo(jx, jy); g.lineTo(jx2, jy2); g.stroke();
        }
      }
      g.restore();
    }
    // end wall with a dim doorway (stairs up)
    const [eL, eT] = P_(cx - rx0, ys0, sEnd);
    const eR = cx + rx0 * sEnd;
    g.fillStyle = '#1b130d';
    g.fillRect(eL, eT - ry0 * sEnd, eR - eL, floorTop - eT + ry0 * sEnd);
    const dw = (eR - eL) * 0.28, dh = (floorTop - eT) * 1.1;
    g.beginPath();
    g.moveTo(cx - dw / 2, floorTop);
    g.lineTo(cx - dw / 2, floorTop - dh * 0.75);
    g.arc(cx, floorTop - dh * 0.75, dw / 2, Math.PI, 0);
    g.lineTo(cx + dw / 2, floorTop);
    g.fillStyle = lgrad(g, 0, floorTop - dh, 0, floorTop, [[0, '#6a3a18'], [1, '#2a1408']]);
    g.fill();

    // vault: shells between ribs, then the brick ribs themselves
    const ribs = [];
    for (let s = 1.0; s >= sEnd - 0.001; s *= 0.78) ribs.push(s);
    const ell = (s) => ({ x: cx, y: vy + (ys0 - vy) * s, rx: rx0 * s, ry: ry0 * s });
    for (let i = ribs.length - 1; i >= 0; i--) {
      const a = ell(ribs[i]);
      const b = ell(i > 0 ? ribs[i - 1] : 1.4);
      // shell band between rib i and the nearer one
      g.beginPath();
      g.ellipse(b.x, b.y, b.rx, b.ry, 0, Math.PI, TAU);
      g.lineTo(a.x + a.rx, a.y);
      g.ellipse(a.x, a.y, a.rx, a.ry, 0, 0, Math.PI, true);
      g.closePath();
      g.fillStyle = rgrad(g, cx, a.y - a.ry, 0, b.rx, [[0, '#4a3626'], [0.6, '#2a1c12'], [1, '#160e08']]);
      g.fill();
      // stone courses on the shell
      g.strokeStyle = 'rgba(8,5,2,0.55)';
      g.lineWidth = Math.max(1, u * 0.2);
      for (let j = 1; j < 14; j++) {
        const th = Math.PI + (j / 14) * Math.PI;
        g.beginPath();
        g.moveTo(a.x + Math.cos(th) * a.rx, a.y + Math.sin(th) * a.ry);
        g.lineTo(b.x + Math.cos(th) * b.rx, b.y + Math.sin(th) * b.ry);
        g.stroke();
      }
    }
    for (let i = ribs.length - 1; i >= 0; i--) {
      const a = ell(ribs[i]);
      const t = u * 3.2 * ribs[i] * (P ? 1.4 : 1);
      // rib ring
      g.beginPath();
      g.ellipse(a.x, a.y, a.rx + t, a.ry + t, 0, Math.PI, TAU);
      g.lineTo(a.x + a.rx, a.y);
      g.ellipse(a.x, a.y, a.rx, a.ry, 0, 0, Math.PI, true);
      g.closePath();
      g.fillStyle = rgrad(g, cx, a.y - a.ry, 0, a.rx * 1.2, [[0, '#8a5638'], [0.5, '#5a3420'], [1, '#2a160c']]);
      g.fill();
      // voussoir joints
      g.strokeStyle = 'rgba(15,8,3,0.75)';
      g.lineWidth = Math.max(1, u * 0.18);
      const nv = 34;
      for (let j = 0; j <= nv; j++) {
        const th = Math.PI + (j / nv) * Math.PI;
        g.beginPath();
        g.moveTo(a.x + Math.cos(th) * a.rx, a.y + Math.sin(th) * a.ry);
        g.lineTo(a.x + Math.cos(th) * (a.rx + t), a.y + Math.sin(th) * (a.ry + t));
        g.stroke();
      }
      g.strokeStyle = 'rgba(255,190,130,0.12)';
      g.beginPath(); g.ellipse(a.x, a.y, a.rx, a.ry, 0, Math.PI, TAU); g.stroke();
      // pillar faces under the rib springing
      for (const side of [-1, 1]) {
        const px = a.x + side * (a.rx + t / 2);
        const [, pb] = P_(cx + side * rx0, fy0, ribs[i]);
        g.fillStyle = lgrad(g, px - t / 2, 0, px + t / 2, 0, [[0, '#2a180c'], [0.5, '#6a4228'], [1, '#2a180c']]);
        g.fillRect(px - t / 2, a.y, t, pb - a.y);
      }
    }
    // a high grate at the crown of the second bay letting in moonlight
    const gr = ell(ribs[Math.min(2, ribs.length - 1)]);
    const gx = cx - gr.rx * 0.35, gy = gr.y - gr.ry * 0.93;
    const gw = u * (P ? 7 : 6), gh = u * (P ? 2.6 : 2.2);
    g.fillStyle = '#2a4060';
    g.fillRect(gx - gw / 2, gy - gh / 2, gw, gh);
    g.strokeStyle = '#08080a';
    g.lineWidth = Math.max(1, u * 0.35);
    for (let i = 1; i < 6; i++) { g.beginPath(); g.moveTo(gx - gw / 2 + (gw * i) / 6, gy - gh / 2); g.lineTo(gx - gw / 2 + (gw * i) / 6, gy + gh / 2); g.stroke(); }
    st.beam = { x0: gx, y0: gy, x1: cx + W * 0.08, y1: H * 0.62, w0: gw * 0.6, w1: W * (P ? 0.35 : 0.16) };

    // left: barrels stacked in the foreground
    const br = P ? W * 0.2 : Math.min(W * 0.075, H * 0.13);
    const by = H * (P ? 0.78 : 0.74);
    const bx0 = P ? -br * 0.35 : br * 0.95;
    const years = ['1961', '1982', '1990', 'Riserva', '1975', '2005'];
    // second row deeper along the wall (smaller)
    for (let i = 0; i < 3; i++) barrelFace(g, (P ? -br * 0.2 : br * 0.4) + i * br * 1.25 * 0.62, by - br * 1.7, br * 0.62, R, null);
    barrelFace(g, bx0, by, br, R, years[R.i(0, 5)]);
    barrelFace(g, bx0 + br * 2.08, by, br, R, P ? null : years[R.i(0, 5)]);
    barrelFace(g, bx0 + br * 1.04, by - br * 1.8, br, R, years[R.i(0, 5)]);
    // candle on top of the barrel stack
    const cw0 = br * 0.12;
    st.candles.push({ ...candle(g, bx0 + br * 1.04 + br * 0.15, by - br * 2.78, cw0, cw0 * 2.6), s: cw0 * 1.4 });
    st.candles.push({ ...candle(g, bx0 + br * 1.04 - br * 0.25, by - br * 2.78, cw0 * 0.8, cw0 * 1.4), s: cw0 * 1.2 });

    // right: wine rack
    const rw = P ? W * 0.3 : W * 0.19;
    const rxp = P ? W - rw * 0.55 : W - rw - u * 1.5;
    const ry = H * (P ? 0.24 : 0.22), rh = H * (P ? 0.5 : 0.56);
    wineRack(g, rxp, ry, rw, rh, u * (P ? 0.9 : 1), R);
    // candelabra on top of the rack
    const ccx = rxp + rw * (P ? 0.25 : 0.5), ccy = ry - u * 1.6;
    g.strokeStyle = '#2a2016';
    g.lineWidth = u * 0.5;
    g.beginPath();
    g.moveTo(ccx, ccy); g.lineTo(ccx, ccy - u * 4);
    g.moveTo(ccx - u * 4, ccy - u * 5); g.quadraticCurveTo(ccx - u * 4, ccy - u * 3, ccx, ccy - u * 3);
    g.quadraticCurveTo(ccx + u * 4, ccy - u * 3, ccx + u * 4, ccy - u * 5);
    g.stroke();
    g.fillStyle = '#2a2016';
    g.beginPath(); g.ellipse(ccx, ccy, u * 2.2, u * 0.6, 0, 0, TAU); g.fill();
    for (const dx of [-4, 0, 4]) {
      const top = dx === 0 ? ccy - u * 4.4 : ccy - u * 5.2;
      st.candles.push({ ...candle(g, ccx + dx * u, top, u * 0.9, u * (dx === 0 ? 3.4 : 2.6)), s: u * 1.3 });
    }
    // bottles standing on the floor in front of the rack
    // wall sconce on the far left pillar
    const sc = ell(ribs[Math.min(1, ribs.length - 1)]);
    const sx = sc.x - sc.rx - u * 2.6 * sc.rx / rx0, sy = sc.y + H * 0.05;
    if (!P) {
      g.fillStyle = '#1a140e';
      g.fillRect(sx - u * 0.4, sy, u * 2.4, u * 0.6);
      st.candles.push({ ...candle(g, sx + u * 0.8, sy, u * 0.8, u * 2), s: u * 1.1 });
    }

    // lighting
    darkness(g, k, '#080402', 0.8, [
      ...st.candles.map((c) => ({ x: c.x, y: c.y + c.s * 4, r: c.s * 30, a: 0.95 })),
      { x: cx, y: H, r: W * 0.5, sy: 0.5, a: 0.5 },
      { x: cx, y: H * 0.45, r: W * (P ? 0.7 : 0.45), sy: 0.8, a: 0.7 },
      { x: st.beam.x1, y: st.beam.y1, r: W * 0.25, sy: 0.6, a: 0.4 },
    ]);
    for (const c of st.candles) lightAdd(g, c.x, c.y + c.s * 3, c.s * 26, '#ff9a40', 0.16);
    // moonlight shaft
    g.save();
    g.globalCompositeOperation = 'screen';
    const b = st.beam;
    g.beginPath();
    g.moveTo(b.x0 - b.w0 / 2, b.y0);
    g.lineTo(b.x0 + b.w0 / 2, b.y0);
    g.lineTo(b.x1 + b.w1 / 2, b.y1);
    g.lineTo(b.x1 - b.w1 / 2, b.y1);
    g.closePath();
    g.fillStyle = lgrad(g, b.x0, b.y0, b.x1, b.y1, [[0, 'rgba(130,170,230,0.35)'], [0.6, 'rgba(110,150,220,0.12)'], [1, 'rgba(110,150,220,0)']]);
    g.fill();
    g.restore();
    lightAdd(g, b.x0, b.y0, gw * 1.5, '#9fc0ff', 0.45, 1, 0.6);

    st.sp = { warm: glowSprite('#ffae55', 0.1), hot: glowSprite('#fff0c0', 0.3), mote: glowSprite('#ffe8c8', 0.35, 32), moon: glowSprite('#cfe0ff', 0.35, 32) };
    st.motes = Array.from({ length: P ? 40 : 70 }, () => ({ a: R.f(0, 1), b: R.f(-0.5, 0.5), ph: R.f(0, TAU), sp: R.f(0.2, 0.6), s: R.f(0.15, 0.4) }));
    return st;
  },

  animate(g, t, st, k, intensity) {
    const { u } = k;
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < st.candles.length; i++) {
      const c = st.candles[i];
      const f = flicker(t, i + 1, 1 + intensity);
      glow(g, st.sp.warm, c.x, c.y - c.s * 0.5, c.s * (11 + f * 3), 0.16 + f * 0.08);
      glow(g, st.sp.hot, c.x, c.y - c.s * 0.6, c.s * 2.2, 0.45 + f * 0.2);
      flame(g, c.x, c.y, c.s * 1.6, f, Math.sin(t * 2.3 + i) * 0.3);
    }
    // dust motes drifting in the moonbeam
    const b = st.beam;
    for (const m of st.motes) {
      const a = (m.a + t * 0.012 * m.sp) % 1;
      const x = b.x0 + (b.x1 - b.x0) * a + m.b * (b.w0 + (b.w1 - b.w0) * a) + Math.sin(t * m.sp + m.ph) * u * 1.5;
      const y = b.y0 + (b.y1 - b.y0) * a + Math.cos(t * m.sp * 0.7 + m.ph) * u;
      const tw = 0.5 + 0.5 * Math.sin(t * 2 * m.sp + m.ph * 3);
      glow(g, st.sp.moon, x, y, u * m.s * 1.6, (0.25 + 0.5 * tw) * Math.sin(a * Math.PI));
    }
  },
};
