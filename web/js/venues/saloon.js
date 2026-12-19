// Wild West saloon – plank walls, batwing doors with the desert glaring
// behind, a back bar with mirror and bottles, oil lamps and dusty sunbeams.
import {
  TAU, rand, makeCanvas, lgrad, rgrad, roundRect, rgba, shade, glowSprite, glow, cloudCanvas,
  perspectiveFloor, darkness, lightAdd, woodTexture, bottle, flame, flicker,
} from './kit.js';

function desert(g, x, y, w, h, R, hz = 0.52) {
  g.save();
  g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.fillStyle = lgrad(g, 0, y, 0, y + h, [[0, '#e88a48'], [hz * 0.6, '#ffc070'], [hz, '#ffe0a0'], [hz + 0.02, '#e09858'], [1, '#a05428']]);
  g.fillRect(x, y, w, h);
  // mesas
  g.fillStyle = 'rgba(150,70,70,0.85)';
  g.beginPath();
  g.moveTo(x, y + h * hz);
  g.lineTo(x + w * 0.15, y + h * hz); g.lineTo(x + w * 0.2, y + h * (hz - 0.1)); g.lineTo(x + w * 0.45, y + h * (hz - 0.1)); g.lineTo(x + w * 0.5, y + h * hz);
  g.lineTo(x + w * 0.7, y + h * hz); g.lineTo(x + w * 0.74, y + h * (hz - 0.06)); g.lineTo(x + w * 0.86, y + h * (hz - 0.06)); g.lineTo(x + w * 0.9, y + h * hz);
  g.lineTo(x + w, y + h * hz); g.lineTo(x + w, y + h); g.lineTo(x, y + h);
  g.fill();
  g.fillStyle = lgrad(g, 0, y + h * hz, 0, y + h, [[0, '#e8a860'], [1, '#b0703a']]);
  g.fillRect(x, y + h * (hz + 0.01), w, h);
  // cactus
  const cx = x + w * 0.7, cb = y + h * (hz + 0.2), ch = h * 0.3, cw = w * 0.06;
  g.fillStyle = 'rgba(60,70,30,0.8)';
  roundRect(g, cx - cw / 2, cb - ch, cw, ch, cw / 2); g.fill();
  roundRect(g, cx - cw * 2, cb - ch * 0.75, cw * 0.8, ch * 0.35, cw / 2); g.fill();
  g.fillRect(cx - cw * 2, cb - ch * 0.45, cw * 1.8, cw * 0.7);
  roundRect(g, cx + cw * 1.2, cb - ch * 0.85, cw * 0.8, ch * 0.4, cw / 2); g.fill();
  g.fillRect(cx, cb - ch * 0.5, cw * 1.8, cw * 0.7);
  g.restore();
}

function doorLeaf(w, h, R) {
  const c = makeCanvas(w, h);
  const g = c.getContext('2d');
  const tex = woodTexture(w, h, '#8a5a30', R.r, { lines: 20, vertical: true });
  g.drawImage(tex, 0, 0);
  // frame and louvres
  g.fillStyle = 'rgba(40,20,8,0.55)';
  g.fillRect(0, 0, w, h);
  g.drawImage(tex, 0, 0, w, h * 0.12, 0, 0, w, h * 0.12);
  // scalloped top
  g.globalCompositeOperation = 'destination-out';
  g.beginPath(); g.ellipse(w * 0.5, -h * 0.02, w * 0.55, h * 0.1, 0, 0, TAU); g.fill();
  g.globalCompositeOperation = 'source-over';
  const n = 8;
  for (let i = 0; i < n; i++) {
    const y = h * 0.2 + (i * h * 0.55) / n;
    g.fillStyle = lgrad(g, 0, y, 0, y + (h * 0.55) / n, [[0, '#c08a50'], [1, '#4a2a12']]);
    g.fillRect(w * 0.12, y, w * 0.76, (h * 0.55) / n - 2);
  }
  g.fillStyle = '#5a3418';
  g.fillRect(0, 0, w * 0.1, h);
  g.fillRect(w * 0.9, 0, w * 0.1, h);
  g.fillRect(0, h * 0.88, w, h * 0.12);
  g.fillStyle = 'rgba(255,210,150,0.2)';
  g.fillRect(0, 0, w * 0.04, h);
  return c;
}

export default {
  post: {
    dof: { rx: 0.44, ry: 0.38, radius: 6, darken: 0.22 },
    vignette: 0.88,
    vignetteColor: '#0a0502',
    grade: { wash: '#ff9a3c', washAlpha: 0.22, shadow: '#3a1a08', shadowAlpha: 0.15, lift: '#ffcf8a', liftAlpha: 0.04 },
    grain: 0.1,
  },

  build(g, k) {
    const { W, H, P, u, base } = k;
    const R = rand(k.rnd);
    const st = { lamps: [] };

    // plank walls
    const wall = woodTexture(W, base, '#6a4224', k.rnd, { lines: Math.round(W / 6), plank: u * 5, vertical: true, gap: '#1a0c04', knots: 30 });
    g.drawImage(wall, 0, 0);
    g.fillStyle = lgrad(g, 0, 0, 0, base, [[0, 'rgba(20,8,2,0.55)'], [0.4, 'rgba(20,8,2,0.1)'], [1, 'rgba(20,8,2,0.4)']]);
    g.fillRect(0, 0, W, base);
    // wainscot
    const wy = base - (base * (P ? 0.25 : 0.32));
    const wain = woodTexture(W, base - wy, '#4a2a14', k.rnd, { lines: 40, plank: u * 2.4, knots: 6 });
    g.drawImage(wain, 0, wy);
    g.fillStyle = lgrad(g, 0, wy - u, 0, wy + u * 0.8, [[0, '#9a6a3a'], [0.5, '#5a3418'], [1, '#2a1406']]);
    g.fillRect(0, wy - u * 0.8, W, u * 1.6);
    // cornice
    g.fillStyle = lgrad(g, 0, 0, 0, u * 4, [[0, '#1a0c04'], [0.7, '#5a3418'], [1, '#2a1406']]);
    g.fillRect(0, 0, W, u * 3.5);

    // floor
    const ftex = woodTexture(256, 256, '#7a5030', k.rnd, { lines: 50, plank: 32, vertical: true, gap: '#1a0c04', knots: 5 });
    perspectiveFloor(g, ftex, k, { sBottom: u * 0.16 });
    g.fillStyle = lgrad(g, 0, base, 0, H, [[0, 'rgba(30,12,4,0.75)'], [0.5, 'rgba(30,12,4,0.25)'], [1, 'rgba(30,12,4,0.35)']]);
    g.fillRect(0, base, W, H - base);
    // sawdust
    for (let i = 0; i < W / 3; i++) {
      g.fillStyle = rgba('#e8c890', R.f(0.05, 0.25));
      const y = base + Math.pow(R.f(0, 1), 0.7) * (H - base);
      g.fillRect(R.f(0, W), y, u * 0.2 * (y / H), u * 0.1 * (y / H));
    }

    // doorway with batwing doors on the left
    const dX = P ? -W * 0.08 : W * 0.025, dW = P ? W * 0.34 : W * 0.15;
    const dTop = P ? H * 0.3 : H * 0.2;
    g.fillStyle = '#1a0c04';
    g.fillRect(dX - u * 1.5, dTop - H * 0.12 - u * 1.5, dW + u * 3, base - dTop + H * 0.12 + u * 1.5);
    desert(g, dX, dTop - H * 0.1, dW, base - dTop + H * 0.1, R, 0.3);
    // transom bar
    g.fillStyle = '#3a1e0a';
    g.fillRect(dX, dTop - u * 0.6, dW, u * 1.2);
    for (let i = 1; i < 3; i++) g.fillRect(dX + (dW * i) / 3 - u * 0.3, dTop - H * 0.1, u * 0.6, H * 0.1);
    lightAdd(g, dX + dW / 2, dTop + (base - dTop) * 0.3, dW * 1.3, '#ffb060', 0.18, 0.8, 1.2);
    const leafW = dW / 2, leafH = (base - dTop) * 0.48;
    st.door = { x: dX, w: dW, y: dTop + (base - dTop) * 0.22, leafW, leafH, leaf: doorLeaf(leafW, leafH, R) };
    // door frame
    g.fillStyle = lgrad(g, dX - u * 1.5, 0, dX, 0, [[0, '#2a1406'], [1, '#6a4020']]);
    g.fillRect(dX - u * 1.5, dTop - H * 0.1, u * 1.5, base - dTop + H * 0.1);
    g.fillRect(dX + dW, dTop - H * 0.1, u * 1.5, base - dTop + H * 0.1);

    // back bar on the right
    const bx = P ? W * 0.8 : W * 0.79, bw = W - bx;
    const mirTop = H * (P ? 0.2 : 0.14), mirBot = base - (base - wy) - u * 4;
    g.fillStyle = '#2a1406';
    g.fillRect(bx, mirTop - u * 4, bw, base - mirTop + u * 4);
    // ornate crest
    g.fillStyle = lgrad(g, 0, mirTop - u * 6, 0, mirTop, [[0, '#8a5a2a'], [1, '#3a1e0a']]);
    g.beginPath();
    g.moveTo(bx, mirTop);
    g.quadraticCurveTo(bx + bw * 0.5, mirTop - u * 9, bx + bw * 1.2, mirTop);
    g.fill();
    // mirror
    g.fillStyle = lgrad(g, bx, mirTop, W, mirBot, [[0, '#6a5a48'], [0.5, '#3a3028'], [1, '#2a2018']]);
    g.fillRect(bx + u * 1.5, mirTop, bw, mirBot - mirTop);
    g.fillStyle = 'rgba(255,240,210,0.08)';
    g.beginPath();
    g.moveTo(bx + u * 3, mirTop); g.lineTo(bx + u * 9, mirTop); g.lineTo(bx + u * 2, mirBot); g.lineTo(bx + u * 1.5, mirBot);
    g.fill();
    // shelves with bottles
    for (let s = 0; s < 2; s++) {
      const sy = mirTop + (mirBot - mirTop) * (0.45 + s * 0.5);
      g.fillStyle = lgrad(g, 0, sy, 0, sy + u, [[0, '#9a6a3a'], [1, '#2a1406']]);
      g.fillRect(bx, sy, bw, u);
      for (let x = bx + u * 2.5; x < W; x += u * R.f(2.2, 3)) {
        const bh = u * R.f(4, 6.5);
        bottle(g, x, sy, u * R.f(1.3, 1.8), bh, R.pick(['#6a3a10', '#3a5a20', '#8a5a1a', '#2a2a2a', '#7a1a10']), { label: R.chance(0.6) ? R.pick(['#e8d8a8', '#c8a868', '#f0e8d0']) : null, lightA: 0.4 });
      }
    }
    // counter
    const cy = wy - u * 2;
    g.fillStyle = lgrad(g, 0, cy, 0, base, [[0, '#5a3418'], [0.08, '#2a1406'], [1, '#1a0c04']]);
    g.fillRect(bx - u * 4, cy, bw + u * 4, base - cy + u);
    for (let x = bx - u * 2; x < W; x += u * 6) {
      g.fillStyle = 'rgba(0,0,0,0.4)';
      g.fillRect(x, cy + u * 3, u * 4.5, base - cy - u * 6);
      g.strokeStyle = 'rgba(200,140,80,0.25)';
      g.lineWidth = Math.max(1, u * 0.2);
      g.strokeRect(x, cy + u * 3, u * 4.5, base - cy - u * 6);
    }
    g.fillStyle = lgrad(g, 0, cy - u * 1.2, 0, cy + u * 0.6, [[0, '#c08a50'], [0.5, '#6a3a18'], [1, '#2a1406']]);
    g.fillRect(bx - u * 5, cy - u * 1.2, bw + u * 5, u * 1.8);
    // brass foot rail
    g.fillStyle = lgrad(g, 0, base - u * 2.5, 0, base - u * 1.3, [[0, '#ffe0a0'], [0.5, '#b0802a'], [1, '#4a3008']]);
    g.fillRect(bx - u * 4, base - u * 2.5, bw + u * 4, u * 1.2);
    // whisky bottle and glass on the counter
    bottle(g, bx + u * 3, cy - u * 1.2, u * 1.8, u * 6, '#7a4a12', { label: '#e8d8a8' });
    g.fillStyle = 'rgba(200,140,60,0.7)';
    g.fillRect(bx + u * 6, cy - u * 2.6, u * 1.6, u * 1.4);
    g.strokeStyle = 'rgba(255,240,210,0.5)';
    g.lineWidth = Math.max(1, u * 0.15);
    g.strokeRect(bx + u * 6, cy - u * 3.2, u * 1.6, u * 2);

    // sign board
    const sw = P ? W * 0.7 : W * 0.3, sh = P ? H * 0.055 : H * 0.085, sx = W / 2 - sw / 2, sy = H * (P ? 0.08 : 0.065);
    g.strokeStyle = '#2a1a0a';
    g.lineWidth = u * 0.3;
    g.beginPath(); g.moveTo(sx + sw * 0.15, 0); g.lineTo(sx + sw * 0.15, sy); g.moveTo(sx + sw * 0.85, 0); g.lineTo(sx + sw * 0.85, sy); g.stroke();
    g.save();
    g.shadowColor = 'rgba(0,0,0,0.6)';
    g.shadowBlur = u * 2;
    g.shadowOffsetY = u;
    g.drawImage(woodTexture(sw, sh, '#7a4a22', k.rnd, { lines: 25, knots: 2 }), sx, sy);
    g.restore();
    g.strokeStyle = '#3a1e0a';
    g.lineWidth = u * 0.6;
    g.strokeRect(sx, sy, sw, sh);
    g.font = `400 ${sh * 0.55}px "Rye", Georgia, serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#2a1406';
    g.fillText('LAST CHANCE SALOON', W / 2 + u * 0.2, sy + sh * 0.56 + u * 0.2);
    g.fillStyle = '#f2d08a';
    g.fillText('LAST CHANCE SALOON', W / 2, sy + sh * 0.54);

    // wanted poster
    const pw = P ? W * 0.18 : W * 0.07, ph = pw * 1.35;
    const posters = P ? [] : [[W * 0.24, H * 0.2], [W * 0.695, H * 0.235]];
    for (const [px, py] of posters) {
      g.save();
      g.translate(px, py);
      g.rotate(R.f(-0.05, 0.05));
      g.shadowColor = 'rgba(0,0,0,0.5)'; g.shadowBlur = u; g.shadowOffsetY = u * 0.4;
      g.fillStyle = '#d8c08a';
      g.fillRect(-pw / 2, -ph / 2, pw, ph);
      g.shadowColor = 'transparent';
      g.globalCompositeOperation = 'multiply';
      g.drawImage(cloudCanvas(48, 64, k.rnd, { octaves: 3, base: 3, color: '#a07840' }), -pw / 2, -ph / 2, pw, ph);
      g.globalCompositeOperation = 'source-over';
      g.fillStyle = '#2a1406';
      g.textAlign = 'center';
      g.font = `400 ${pw * 0.2}px "Rye", Georgia, serif`;
      g.fillText('WANTED', 0, -ph * 0.32);
      g.fillStyle = '#4a3018';
      g.fillRect(-pw * 0.28, -ph * 0.22, pw * 0.56, ph * 0.38);
      g.fillStyle = '#d8c08a';
      g.beginPath(); g.arc(0, -ph * 0.06, pw * 0.13, 0, TAU); g.fill();
      g.fillRect(-pw * 0.2, ph * 0.05, pw * 0.4, ph * 0.12);
      g.fillStyle = '#2a1406';
      g.fillRect(-pw * 0.22, -ph * 0.17, pw * 0.44, ph * 0.05);
      g.font = `400 ${pw * 0.13}px "Rye", Georgia, serif`;
      g.fillText('$500', 0, ph * 0.3);
      g.restore();
    }
    // longhorn skull above the bar
    const hx = W * 0.89, hy = mirTop + u * 5;
    g.save();
    if (P) g.beginPath(), g.rect(0, 0, 0, 0), g.clip();
    g.translate(hx, hy);
    const hs = u * (P ? 1.4 : 1.2);
    g.fillStyle = lgrad(g, -hs * 14, 0, hs * 14, 0, [[0, '#3a2a1a'], [0.2, '#e8dcc0'], [0.5, '#f8f0dc'], [0.8, '#e8dcc0'], [1, '#3a2a1a']]);
    g.beginPath();
    g.moveTo(-hs * 2, -hs);
    g.quadraticCurveTo(-hs * 8, -hs * 2, -hs * 14, -hs * 5);
    g.quadraticCurveTo(-hs * 8, hs * 0.5, -hs * 2, hs);
    g.moveTo(hs * 2, -hs);
    g.quadraticCurveTo(hs * 8, -hs * 2, hs * 14, -hs * 5);
    g.quadraticCurveTo(hs * 8, hs * 0.5, hs * 2, hs);
    g.fill();
    g.fillStyle = '#efe4cc';
    g.beginPath();
    g.moveTo(-hs * 2.4, -hs * 1.5);
    g.lineTo(hs * 2.4, -hs * 1.5);
    g.lineTo(hs * 1.2, hs * 5);
    g.lineTo(-hs * 1.2, hs * 5);
    g.closePath();
    g.fill();
    g.fillStyle = '#2a1a0a';
    g.beginPath(); g.ellipse(-hs * 1.1, 0, hs * 0.6, hs * 0.45, 0.3, 0, TAU); g.ellipse(hs * 1.1, 0, hs * 0.6, hs * 0.45, -0.3, 0, TAU); g.fill();
    g.restore();

    // oil lamps on wall brackets
    const lampXs = P ? [W * 0.12, W * 0.88] : [W * 0.355, W * 0.645, W * 0.205];
    const lampY = P ? H * 0.135 : H * 0.12;
    for (const lx of lampXs) {
      const ly = lx === W * 0.205 ? H * 0.35 : lampY;
      const s = u * (P ? 1.5 : 1.1);
      g.strokeStyle = '#1a1208';
      g.lineWidth = s * 0.5;
      g.beginPath(); g.moveTo(lx - s * 3, ly + s * 4); g.quadraticCurveTo(lx - s * 3, ly + s * 6, lx, ly + s * 6); g.stroke();
      // font (oil reservoir)
      g.fillStyle = lgrad(g, lx - s * 1.6, 0, lx + s * 1.6, 0, [[0, '#4a3008'], [0.4, '#f0c870'], [1, '#4a3008']]);
      g.beginPath(); g.ellipse(lx, ly + s * 4.6, s * 1.6, s * 1.1, 0, 0, TAU); g.fill();
      // glass chimney
      g.fillStyle = 'rgba(255,230,180,0.25)';
      g.beginPath();
      g.moveTo(lx - s * 0.6, ly + s * 3.6);
      g.bezierCurveTo(lx - s * 1.6, ly + s * 2.6, lx - s * 1.2, ly + s * 0.8, lx - s * 0.5, ly - s * 1.2);
      g.lineTo(lx + s * 0.5, ly - s * 1.2);
      g.bezierCurveTo(lx + s * 1.2, ly + s * 0.8, lx + s * 1.6, ly + s * 2.6, lx + s * 0.6, ly + s * 3.6);
      g.fill();
      st.lamps.push({ x: lx, y: ly + s * 2.7, s });
    }

    // lighting
    darkness(g, k, '#120602', 0.7, [
      { x: dX + dW / 2, y: (dTop + base) / 2, r: dW * 2.2, sy: 1, a: 0.9 },
      ...st.lamps.map((l) => ({ x: l.x, y: l.y, r: l.s * 28, a: 0.85 })),
      { x: W * 0.5, y: H * 0.5, r: W * 0.5, sy: 0.8, a: 0.6 },
      { x: bx + bw / 2, y: mirTop + u * 10, r: bw * 1.2, a: 0.5 },
    ]);
    for (const l of st.lamps) lightAdd(g, l.x, l.y, l.s * 20, '#ffa850', 0.2);

    // sunbeams from the doorway, rendered once; animated via alpha
    const beams = makeCanvas(W / 2, H / 2);
    const bg = beams.getContext('2d');
    bg.scale(0.5, 0.5);
    bg.globalCompositeOperation = 'lighter';
    const ox = dX + dW * 0.5, oy = dTop - H * 0.05;
    for (let i = 0; i < 7; i++) {
      const a0 = R.f(0.25, 0.75), spread = R.f(0.03, 0.08);
      const len = W * 0.9;
      const ang = 0.35 + a0 * 0.5;
      bg.beginPath();
      bg.moveTo(ox + R.f(-dW * 0.4, dW * 0.4), oy + R.f(0, (base - dTop) * 0.6));
      bg.lineTo(ox + Math.cos(ang - spread) * len, oy + Math.sin(ang - spread) * len);
      bg.lineTo(ox + Math.cos(ang + spread) * len, oy + Math.sin(ang + spread) * len);
      bg.closePath();
      bg.fillStyle = rgrad(bg, ox, oy, 0, len, [[0, 'rgba(255,214,150,0.22)'], [0.5, 'rgba(255,200,130,0.07)'], [1, 'rgba(255,200,130,0)']]);
      bg.fill();
    }
    st.beams = beams;
    st.beamOrigin = [ox, oy];
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 0.5;
    g.drawImage(beams, 0, 0, W, H);
    g.restore();

    st.sp = { warm: glowSprite('#ffb060', 0.1), hot: glowSprite('#fff0c8', 0.3), mote: glowSprite('#ffe8b8', 0.4, 32) };
    st.motes = Array.from({ length: P ? 50 : 90 }, () => ({ x: R.f(0, 1), y: R.f(0, 1), ph: R.f(0, TAU), sp: R.f(0.2, 0.7), s: R.f(0.15, 0.45) }));
    return st;
  },

  animate(g, t, st, k, intensity) {
    const { W, H, u } = k;
    g.globalCompositeOperation = 'lighter';
    // beams breathe as clouds pass the sun
    g.globalAlpha = 0.25 + 0.2 * (0.5 + 0.5 * Math.sin(t * 0.21) * Math.sin(t * 0.13 + 1));
    g.drawImage(st.beams, 0, 0, W, H);
    // dust motes floating in the beams
    const [ox, oy] = st.beamOrigin;
    for (const m of st.motes) {
      const a = (m.x + t * 0.004 * m.sp) % 1;
      const x = ox + a * W * 0.75 + Math.sin(t * m.sp + m.ph) * u * 2;
      const y = oy + (a * 0.6 + m.y * 0.5) * H * 0.75 + Math.cos(t * m.sp * 0.8 + m.ph) * u * 1.5;
      glow(g, st.sp.mote, x, y, u * m.s, 0.3 + 0.4 * Math.sin(t * m.sp * 2 + m.ph) ** 2);
    }
    // oil lamps
    for (let i = 0; i < st.lamps.length; i++) {
      const l = st.lamps[i];
      const f = flicker(t, i + 3, 0.6 + intensity);
      glow(g, st.sp.warm, l.x, l.y, l.s * (14 + f * 2), 0.22 + f * 0.06);
      glow(g, st.sp.hot, l.x, l.y, l.s * 1.8, 0.6);
      flame(g, l.x, l.y + l.s * 0.6, l.s * 1.6, f, 0);
    }
    // batwing doors swaying
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    const d = st.door;
    const sw = Math.sin(t * 0.9) * 0.18 + Math.sin(t * 2.1) * 0.05;
    for (const side of [0, 1]) {
      const f = Math.max(0.25, Math.cos(side ? sw : -sw * 0.8));
      const w = d.leafW * f;
      const x = side ? d.x + d.w - w : d.x;
      g.drawImage(d.leaf, x, d.y, w, d.leafH);
      g.fillStyle = `rgba(0,0,0,${(1 - f) * 0.8})`;
      g.fillRect(x, d.y, w, d.leafH);
    }
  },
};
