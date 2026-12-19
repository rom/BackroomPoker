// Backroom behind the kitchen – grimy subway tiles, steel shelves, copper pots,
// crates of produce, a swinging door to the kitchen and one swinging lamp.
import {
  TAU, rand, makeCanvas, lgrad, rgrad, roundRect, rgba, shade, glowSprite, glow, cloudCanvas,
  perspectiveFloor, darkness, lightAdd,
} from './kit.js';

function floorTex(r) {
  const S = 256, T = 128;
  const c = makeCanvas(S, S);
  const g = c.getContext('2d');
  const R = rand(r);
  for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) {
    const light = (x + y) % 2 === 0;
    g.fillStyle = light ? shade('#cbbf9c', R.f(-0.12, 0.02)) : shade('#22201b', R.f(-0.2, 0.15));
    g.fillRect(x * T, y * T, T, T);
  }
  g.globalCompositeOperation = 'multiply';
  g.drawImage(cloudCanvas(S, S, r, { octaves: 5, base: 3, color: '#5a4a30', tile: true }), 0, 0);
  g.globalCompositeOperation = 'source-over';
  g.strokeStyle = 'rgba(30,25,15,0.8)';
  g.lineWidth = 3;
  for (let i = 0; i <= 2; i++) {
    g.beginPath(); g.moveTo(i * T, 0); g.lineTo(i * T, S); g.stroke();
    g.beginPath(); g.moveTo(0, i * T); g.lineTo(S, i * T); g.stroke();
  }
  for (let i = 0; i < 6; i++) { // cracks and chips
    g.strokeStyle = 'rgba(0,0,0,0.35)';
    g.lineWidth = 1;
    g.beginPath();
    let x = R.f(0, S), y = R.f(0, S);
    g.moveTo(x, y);
    for (let j = 0; j < 5; j++) { x += R.f(-14, 14); y += R.f(-14, 14); g.lineTo(x, y); }
    g.stroke();
  }
  return c;
}

function subwayTiles(g, x0, y0, x1, y1, u, R) {
  const tw = u * 3.2, th = u * 1.6;
  let row = 0;
  for (let y = y0; y < y1; y += th, row++) {
    for (let x = x0 - (row % 2 ? tw / 2 : 0); x < x1; x += tw) {
      const tone = R.f(-0.08, 0.04);
      g.fillStyle = lgrad(g, 0, y, 0, y + th, [[0, shade('#e4dcc4', tone + 0.05)], [1, shade('#bfb497', tone)]]);
      g.fillRect(x + 1, y + 1, tw - 2, th - 2);
      g.fillStyle = 'rgba(255,255,255,0.18)';
      g.fillRect(x + 2, y + 2, tw - 4, Math.max(1, th * 0.12));
    }
  }
}

function jar(g, x, yb, w, h, content, R) {
  roundRect(g, x - w / 2, yb - h, w, h, w * 0.15);
  g.fillStyle = lgrad(g, x - w / 2, 0, x + w / 2, 0, [[0, shade(content, -0.6)], [0.4, content], [1, shade(content, -0.7)]]);
  g.fill();
  for (let i = 0; i < 5; i++) {
    g.fillStyle = rgba(shade(content, R.f(-0.3, 0.3)), 0.8);
    g.beginPath();
    g.arc(x + R.f(-w * 0.3, w * 0.3), yb - R.f(h * 0.1, h * 0.75), w * R.f(0.1, 0.2), 0, TAU);
    g.fill();
  }
  g.fillStyle = '#8a8f96';
  g.fillRect(x - w * 0.42, yb - h - w * 0.15, w * 0.84, w * 0.2);
  g.fillStyle = 'rgba(255,255,255,0.3)';
  g.fillRect(x - w * 0.32, yb - h * 0.9, w * 0.1, h * 0.75);
}

function can(g, x, yb, w, h, label) {
  g.fillStyle = lgrad(g, x - w / 2, 0, x + w / 2, 0, [[0, '#4a4d52'], [0.35, '#c9ccd2'], [1, '#3a3c40']]);
  g.fillRect(x - w / 2, yb - h, w, h);
  g.fillStyle = lgrad(g, x - w / 2, 0, x + w / 2, 0, [[0, shade(label, -0.5)], [0.35, label], [1, shade(label, -0.6)]]);
  g.fillRect(x - w / 2, yb - h * 0.82, w, h * 0.62);
  g.fillStyle = 'rgba(255,240,200,0.6)';
  g.fillRect(x - w * 0.3, yb - h * 0.6, w * 0.6, h * 0.12);
}

function stockpot(g, x, yb, w, h) {
  g.fillStyle = lgrad(g, x - w / 2, 0, x + w / 2, 0, [[0, '#2a2c30'], [0.3, '#b8bcc4'], [0.45, '#eef0f4'], [0.7, '#6a6e76'], [1, '#1c1d20']]);
  g.fillRect(x - w / 2, yb - h, w, h);
  g.beginPath();
  g.ellipse(x, yb - h, w / 2, w * 0.08, 0, 0, TAU);
  g.fillStyle = '#4a4e55';
  g.fill();
  g.fillStyle = '#25272b';
  g.fillRect(x - w * 0.62, yb - h * 0.85, w * 0.12, h * 0.08);
  g.fillRect(x + w * 0.5, yb - h * 0.85, w * 0.12, h * 0.08);
}

function plates(g, x, yb, w, n) {
  for (let i = 0; i < n; i++) {
    const y = yb - i * w * 0.06;
    g.beginPath();
    g.ellipse(x, y, w / 2, w * 0.1, 0, 0, TAU);
    g.fillStyle = i % 2 ? '#d8d4c8' : '#efebe0';
    g.fill();
    g.strokeStyle = 'rgba(60,50,30,0.35)';
    g.lineWidth = 1;
    g.stroke();
  }
}

function hangingPan(g, x, y, s, kind, R) {
  const cop = ['#3a1a0a', '#9a4e22', '#e89a5a', '#b4602a', '#2a1006'];
  // hook
  g.strokeStyle = '#7a7d82';
  g.lineWidth = Math.max(1, s * 0.05);
  g.beginPath();
  g.arc(x, y + s * 0.12, s * 0.1, -Math.PI, 0.6);
  g.stroke();
  const top = y + s * 0.22;
  if (kind === 0) { // frying pan, hanging by handle
    g.fillStyle = '#1c1b1c';
    g.fillRect(x - s * 0.06, top, s * 0.12, s * 0.9);
    g.beginPath();
    g.arc(x, top + s * 1.45, s * 0.62, 0, TAU);
    g.fillStyle = rgrad(g, x, top + s * 1.45, 0, s * 0.62, [[0, '#2a2a2c'], [0.85, '#121213'], [0.92, '#5a5a5e'], [1, '#0a0a0a']], x - s * 0.2, top + s * 1.25);
    g.fill();
  } else if (kind === 1) { // copper saucepan
    g.fillStyle = lgrad(g, x - s * 0.05, 0, x + s * 0.05, 0, [[0, '#3a3a3c'], [0.5, '#bfc2c8'], [1, '#3a3a3c']]);
    g.fillRect(x - s * 0.05, top, s * 0.1, s * 0.8);
    g.beginPath();
    g.ellipse(x, top + s * 1.25, s * 0.5, s * 0.5, 0, 0, TAU);
    g.fillStyle = rgrad(g, x, top + s * 1.25, 0, s * 0.5, [[0, cop[2]], [0.5, cop[1]], [0.9, cop[4]], [1, cop[0]]], x - s * 0.18, top + s * 1.05);
    g.fill();
  } else if (kind === 2) { // ladle
    g.fillStyle = '#b9bcc2';
    g.fillRect(x - s * 0.03, top, s * 0.06, s * 1.2);
    g.beginPath();
    g.arc(x, top + s * 1.35, s * 0.22, 0, Math.PI);
    g.fillStyle = lgrad(g, x - s * 0.22, 0, x + s * 0.22, 0, [[0, '#4a4c50'], [0.4, '#e6e8ec'], [1, '#3a3c40']]);
    g.fill();
  } else { // garlic / chilli braid
    g.strokeStyle = '#8a6a3a';
    g.lineWidth = s * 0.05;
    g.beginPath(); g.moveTo(x, top); g.lineTo(x, top + s * 1.4); g.stroke();
    for (let i = 0; i < 7; i++) {
      g.fillStyle = R.chance(0.5) ? '#b5160f' : '#d9261a';
      g.beginPath();
      g.ellipse(x + (i % 2 ? s * 0.1 : -s * 0.1), top + s * 0.2 + i * s * 0.18, s * 0.06, s * 0.17, i % 2 ? -0.5 : 0.5, 0, TAU);
      g.fill();
    }
  }
}

function crate(g, x, y, w, h, produce, R) {
  // body
  const d = h * 0.22; // visible top depth
  g.fillStyle = 'rgba(0,0,0,0.5)';
  g.beginPath();
  g.ellipse(x + w / 2, y + h, w * 0.6, h * 0.1, 0, 0, TAU);
  g.fill();
  // produce heap (behind front slats)
  const [c1, c2, rr] = produce;
  for (let i = 0; i < 26; i++) {
    const px = x + R.f(w * 0.08, w * 0.92), py = y + R.f(-h * 0.08, d * 1.3), r = w * rr * R.f(0.85, 1.15);
    g.beginPath();
    g.arc(px, py, r, 0, TAU);
    g.fillStyle = rgrad(g, px, py, 0, r, [[0, shade(c1, 0.35)], [0.5, c1], [1, c2]], px - r * 0.35, py - r * 0.35);
    g.fill();
    if (c1 === '#c7261b') { g.fillStyle = '#2e5a1c'; g.fillRect(px - r * 0.15, py - r * 0.95, r * 0.3, r * 0.2); }
  }
  // slats
  const sl = 3;
  for (let i = 0; i < sl; i++) {
    const sy = y + d + (i * (h - d)) / sl;
    const shh = ((h - d) / sl) * 0.8;
    g.fillStyle = lgrad(g, 0, sy, 0, sy + shh, [[0, '#b98d55'], [1, '#6e4a24']]);
    g.fillRect(x, sy, w, shh);
    g.fillStyle = 'rgba(40,20,5,0.35)';
    g.fillRect(x, sy + shh * 0.45, w, 1);
  }
  g.fillStyle = '#5a3a1a';
  g.fillRect(x, y + d * 0.6, w * 0.06, h - d * 0.6);
  g.fillRect(x + w * 0.94, y + d * 0.6, w * 0.06, h - d * 0.6);
  // stencil
  g.fillStyle = 'rgba(40,20,10,0.55)';
  g.font = `700 ${h * 0.14}px "Rye", Georgia, serif`;
  g.textAlign = 'center';
  g.fillText(R.pick(['NAPOLI', 'FRESH', 'SAL & SONS', 'FARM']), x + w / 2, y + d + (h - d) * 0.42);
}

export default {
  post: {
    dof: { rx: 0.44, ry: 0.38, radius: 6, darken: 0.2 },
    vignette: 0.92,
    vignetteColor: '#050302',
    grade: { wash: '#ffb347', washAlpha: 0.18, shadow: '#20402e', shadowAlpha: 0.22 },
    grain: 0.1,
  },

  build(g, k) {
    const { W, H, P, u, base } = k;
    const R = rand(k.rnd);
    const st = {};
    const tileTop = base - (base * (P ? 0.45 : 0.5));

    // upper wall: tired olive paint
    g.fillStyle = lgrad(g, 0, 0, 0, tileTop, [[0, '#1b1d14'], [1, '#3e4330']]);
    g.fillRect(0, 0, W, tileTop);
    g.globalCompositeOperation = 'multiply';
    g.globalAlpha = 0.7;
    g.drawImage(cloudCanvas(W / 4, tileTop / 4 + 1, k.rnd, { octaves: 5, base: 4, color: '#3a2a12' }), 0, 0, W, tileTop);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    // tiles
    subwayTiles(g, 0, tileTop, W, base, u * (P ? 1.15 : 1), R);
    g.fillStyle = lgrad(g, 0, tileTop - u * 0.8, 0, tileTop + u * 0.6, [[0, '#2a2d22'], [0.5, '#5a5f4a'], [1, '#1a1b14']]);
    g.fillRect(0, tileTop - u * 0.6, W, u * 1.2);
    // grime and drips on tiles
    g.globalCompositeOperation = 'multiply';
    g.globalAlpha = 0.8;
    g.drawImage(cloudCanvas(W / 4, (base - tileTop) / 4 + 1, k.rnd, { octaves: 5, base: 5, color: '#6a5530' }), 0, tileTop, W, base - tileTop);
    g.globalAlpha = 1;
    for (let i = 0; i < W / (u * 4); i++) {
      const x = R.f(0, W), l = R.f(3, 18) * u;
      g.fillStyle = lgrad(g, 0, tileTop, 0, tileTop + l, [[0, 'rgba(90,70,40,0.5)'], [1, 'rgba(90,70,40,0)']]);
      g.fillRect(x, tileTop, R.f(0.2, 0.6) * u, l);
    }
    g.globalCompositeOperation = 'source-over';
    // skirting
    g.fillStyle = '#16140f';
    g.fillRect(0, base - u * 1.2, W, u * 1.4);

    // pipes along the ceiling
    for (const [py, pw, col] of [[H * 0.03, u * 1.4, '#8a5a32'], [H * 0.055, u * 0.9, '#7c8086']]) {
      g.fillStyle = lgrad(g, 0, py - pw / 2, 0, py + pw / 2, [[0, shade(col, -0.6)], [0.35, shade(col, 0.4)], [1, shade(col, -0.7)]]);
      g.fillRect(0, py - pw / 2, W, pw);
      for (let x = R.f(0, 30 * u); x < W; x += 30 * u) {
        g.fillStyle = shade(col, -0.3);
        g.fillRect(x, py - pw * 0.7, pw * 0.9, pw * 1.4);
      }
    }

    // floor
    perspectiveFloor(g, floorTex(k.rnd), k, { sBottom: u * 0.075 });
    g.fillStyle = lgrad(g, 0, base, 0, H, [[0, 'rgba(10,8,4,0.85)'], [0.5, 'rgba(10,8,4,0.5)'], [1, 'rgba(10,8,4,0.55)']]);
    g.fillRect(0, base, W, H - base);

    // steel shelf on the left
    const shW = P ? W * 0.3 : W * 0.2;
    const shX = P ? -W * 0.12 : W * 0.005;
    const shTop = P ? H * 0.22 : H * 0.2;
    const posts = [shX + u * 0.5, shX + shW - u * 0.5];
    for (const px of posts) {
      g.fillStyle = lgrad(g, px - u * 0.5, 0, px + u * 0.5, 0, [[0, '#2a2c30'], [0.5, '#c4c8ce'], [1, '#2a2c30']]);
      g.fillRect(px - u * 0.5, shTop, u, base + u - shTop);
    }
    const levels = 4;
    for (let i = 0; i < levels; i++) {
      const y = shTop + u * 2 + (i * (base - shTop - u * 2)) / (levels - 0.4);
      // items standing on shelf
      let x = shX + u * 1.6;
      while (x < shX + shW - u * 3) {
        const t = R.i(0, 4);
        if (t === 0) { const w = u * 2.2; jar(g, x + w / 2, y, w, u * 3.2, R.pick(['#5d7a1e', '#a8321e', '#c58a1a', '#7a3a5a']), R); x += w + u * 0.5; }
        else if (t === 1) { const w = u * 2; can(g, x + w / 2, y, w, u * 2.6, R.pick(['#b51f1f', '#1f5fb5', '#d9a521', '#2f8a3a'])); x += w + u * 0.3; }
        else if (t === 2) { const w = u * 4; stockpot(g, x + w / 2, y, w, u * 3.4); x += w + u * 0.9; }
        else if (t === 3) { const w = u * 3.6; plates(g, x + w / 2, y - u * 0.3, w, R.i(5, 9)); x += w + u * 0.6; }
        else { const w = u * 1.4; g.save(); g.fillStyle = '#000'; g.restore(); x += w; }
      }
      g.fillStyle = lgrad(g, 0, y, 0, y + u * 0.9, [[0, '#e1e4e8'], [0.3, '#8a8e95'], [1, '#2a2c30']]);
      g.fillRect(shX, y, shW, u * 0.9);
      g.fillStyle = 'rgba(0,0,0,0.45)';
      g.fillRect(shX, y + u * 0.9, shW, u * 0.6);
    }

    // kitchen swing door on the right with porthole
    const dW = P ? W * 0.3 : W * 0.13;
    const dX = P ? W * 0.84 : W * 0.85;
    const dTop = P ? H * 0.26 : H * 0.17;
    const dH = base - dTop;
    g.fillStyle = '#0c0a07';
    g.fillRect(dX - u * 1.2, dTop - u * 1.2, dW + u * 2.4, dH + u * 1.2);
    g.fillStyle = lgrad(g, dX, 0, dX + dW, 0, [[0, '#4d3a24'], [0.5, '#6b5232'], [1, '#3a2a18']]);
    g.fillRect(dX, dTop, dW, dH);
    g.fillStyle = lgrad(g, 0, base - dH * 0.25, 0, base, [[0, '#9aa0a8'], [1, '#5a5e66']]);
    g.fillRect(dX, base - dH * 0.22, dW, dH * 0.22); // kick plate
    const pr = Math.min(dW * 0.3, dH * 0.13);
    const pxp = dX + dW / 2, pyp = dTop + dH * 0.28;
    st.port = { x: pxp, y: pyp, r: pr };
    g.beginPath();
    g.arc(pxp, pyp, pr * 1.18, 0, TAU);
    g.fillStyle = lgrad(g, pxp - pr, pyp - pr, pxp + pr, pyp + pr, [[0, '#e5e8ec'], [1, '#55585e']]);
    g.fill();
    g.beginPath();
    g.arc(pxp, pyp, pr, 0, TAU);
    g.fillStyle = rgrad(g, pxp, pyp, 0, pr, [[0, '#fff3c8'], [0.6, '#ffc76a'], [1, '#c77a2a']]);
    g.fill();
    // silhouette of a cook passing the porthole
    g.save();
    g.beginPath(); g.arc(pxp, pyp, pr, 0, TAU); g.clip();
    g.fillStyle = 'rgba(60,30,10,0.55)';
    g.beginPath(); g.arc(pxp + pr * 0.45, pyp - pr * 0.05, pr * 0.32, 0, TAU); g.fill();
    g.fillRect(pxp + pr * 0.05, pyp + pr * 0.25, pr * 0.8, pr);
    g.fillStyle = 'rgba(255,255,255,0.65)';
    g.fillRect(pxp + pr * 0.2, pyp - pr * 0.55, pr * 0.5, pr * 0.22); // chef hat
    g.restore();
    lightAdd(g, pxp, pyp, pr * 5, '#ffb050', 0.35);
    // light under the door
    lightAdd(g, dX + dW / 2, base + u * 0.4, dW * 1.2, '#ffb050', 0.45, 1, 0.12);
    // note pinned to the door
    g.save();
    g.translate(dX + dW * 0.5, dTop + dH * 0.55);
    g.rotate(-0.06);
    g.fillStyle = '#e8e0c4';
    g.fillRect(-dW * 0.22, -dW * 0.16, dW * 0.44, dW * 0.32);
    g.fillStyle = 'rgba(30,20,10,0.7)';
    for (let i = 0; i < 4; i++) g.fillRect(-dW * 0.17, -dW * 0.08 + i * dW * 0.06, dW * R.f(0.2, 0.34), Math.max(1, u * 0.2));
    g.fillStyle = '#b01a1a';
    g.beginPath(); g.arc(0, -dW * 0.13, u * 0.4, 0, TAU); g.fill();
    g.restore();
    st.steam = { x: dX + dW * 0.15, y: dTop, w: dW * 0.7 };

    // wall clock
    const ck = P ? { x: W * 0.84, y: H * 0.17, r: u * 4.5 } : { x: W * 0.235, y: H * 0.2, r: u * 3.8 };
    g.beginPath(); g.arc(ck.x, ck.y + u * 0.4, ck.r * 1.12, 0, TAU); g.fillStyle = 'rgba(0,0,0,0.5)'; g.fill();
    g.beginPath(); g.arc(ck.x, ck.y, ck.r * 1.1, 0, TAU); g.fillStyle = '#1a1a1a'; g.fill();
    g.beginPath(); g.arc(ck.x, ck.y, ck.r, 0, TAU); g.fillStyle = rgrad(g, ck.x, ck.y, 0, ck.r, [[0, '#f2ecd8'], [1, '#bfb595']]); g.fill();
    g.fillStyle = '#222';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      g.fillRect(ck.x + Math.cos(a) * ck.r * 0.82 - u * 0.15, ck.y + Math.sin(a) * ck.r * 0.82 - u * 0.15, u * 0.3, u * 0.3);
    }
    // hour + minute hands: always "a quarter past two in the morning"
    g.strokeStyle = '#111';
    g.lineCap = 'round';
    for (const [a, l, lw] of [[(2.25 / 12) * TAU, 0.5, 0.45], [(15 / 60) * TAU, 0.75, 0.3]]) {
      g.lineWidth = u * lw;
      g.beginPath(); g.moveTo(ck.x, ck.y); g.lineTo(ck.x + Math.sin(a) * ck.r * l, ck.y - Math.cos(a) * ck.r * l); g.stroke();
    }
    st.clock = ck;

    // pot rack with hanging pans
    const rackY = H * (P ? 0.085 : 0.075);
    const racks = P ? [[W * 0.02, W * 0.34], [W * 0.66, W * 0.98]] : [[W * 0.04, W * 0.33], [W * 0.67, W * 0.96]];
    const ps = P ? u * 3.4 : u * 3.4;
    for (const [a, b] of racks) {
      g.strokeStyle = '#4a4c50';
      g.lineWidth = u * 0.25;
      g.beginPath(); g.moveTo(a + u, 0); g.lineTo(a + u, rackY); g.moveTo(b - u, 0); g.lineTo(b - u, rackY); g.stroke();
      g.fillStyle = lgrad(g, 0, rackY - u * 0.5, 0, rackY + u * 0.5, [[0, '#2a2c30'], [0.4, '#d8dce2'], [1, '#2a2c30']]);
      g.fillRect(a, rackY - u * 0.45, b - a, u * 0.9);
      for (let x = a + ps * 0.8; x < b - ps * 0.5; x += ps * R.f(1.1, 1.5)) hangingPan(g, x, rackY, ps, R.i(0, 3), R);
    }

    // produce crates in the foreground corners
    const cw = P ? W * 0.36 : W * 0.15;
    const chh = cw * 0.55;
    crate(g, -cw * 0.15, H - chh * 0.95, cw, chh, ['#c7261b', '#5a0a05', 0.07], R);
    crate(g, -cw * 0.05 + (P ? 0 : cw * 0.75), H - chh * 1.75 + (P ? chh * 0.1 : chh * 0.85), cw * 0.8, chh * 0.8, ['#d8b86a', '#6a4a1a', 0.075], R);
    crate(g, W - cw * 0.85, H - chh * 0.95, cw, chh, ['#6c9a2a', '#1f3a0a', 0.12], R);
    // potato sack
    const sx = W - cw * 1.25, sy = H - chh * 1.05;
    if (!P) {
      g.beginPath();
      g.moveTo(sx, sy + chh);
      g.bezierCurveTo(sx - cw * 0.1, sy + chh * 0.2, sx + cw * 0.05, sy - chh * 0.2, sx + cw * 0.2, sy - chh * 0.1);
      g.bezierCurveTo(sx + cw * 0.3, sy - chh * 0.3, sx + cw * 0.45, sy, sx + cw * 0.42, sy + chh);
      g.fillStyle = lgrad(g, sx, 0, sx + cw * 0.45, 0, [[0, '#4a3a22'], [0.5, '#a08a5a'], [1, '#3a2a14']]);
      g.fill();
    }

    // lighting: one lamp over the table, the kitchen door, everything else deep shadow
    st.lamp = { len: H * (P ? 0.1 : 0.115), sw: u * (P ? 15 : 12) };
    darkness(g, k, '#0b0804', 0.82, [
      { x: W / 2, y: H * 0.32, r: W * (P ? 0.8 : 0.5), sy: P ? 0.9 : 0.75, a: 0.95 },
      { x: pxp, y: pyp + dH * 0.2, r: dW * 1.6, sy: 1.6, a: 0.7 },
      { x: W * 0.12, y: H * 0.5, r: W * 0.28, a: 0.45 },
      { x: W / 2, y: H, r: W * 0.6, sy: 0.4, a: 0.45 },
      { x: 0, y: H, r: W * (P ? 0.45 : 0.22), a: 0.55 },
      { x: W, y: H, r: W * (P ? 0.45 : 0.22), a: 0.55 },
    ]);
    lightAdd(g, W / 2, H * 0.2, W * 0.45, '#ffcf7a', 0.12, 1, 0.8);

    st.sp = { warm: glowSprite('#ffd590', 0.12), bulb: glowSprite('#fff4d6', 0.25), steam: makePuff(k.rnd) };
    st.puffs = Array.from({ length: 14 }, (_, i) => ({ ph: i / 14, dx: R.f(-1, 1), s: R.f(0.7, 1.3) }));
    return st;
  },

  animate(g, t, st, k, intensity) {
    const { W, H, u } = k;
    const L = st.lamp;
    const ang = Math.sin(t * 1.05) * (0.07 + intensity * 0.05) + Math.sin(t * 0.37) * 0.015;
    const lx = W / 2 + Math.sin(ang) * L.len, ly = Math.cos(ang) * L.len;
    // moving pool of light on the back wall/table area
    g.globalCompositeOperation = 'soft-light';
    glow(g, st.sp.warm, W / 2 + Math.sin(ang) * H * 0.9, H * 0.42, W * 0.42, 0.85, 0.7);
    // light cone
    g.globalCompositeOperation = 'lighter';
    g.save();
    g.translate(lx, ly);
    g.rotate(-ang);
    const coneH = H * 0.6, top = L.sw * 0.45, bot = W * 0.38;
    g.beginPath();
    g.moveTo(-top, L.sw * 0.25);
    g.lineTo(top, L.sw * 0.25);
    g.lineTo(bot, coneH);
    g.lineTo(-bot, coneH);
    g.closePath();
    g.globalAlpha = 1;
    g.fillStyle = lgrad(g, 0, 0, 0, coneH, [[0, 'rgba(255,214,150,0.22)'], [0.5, 'rgba(255,200,130,0.07)'], [1, 'rgba(255,200,130,0)']]);
    g.fill();
    g.restore();
    // cord
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.strokeStyle = '#0c0b0a';
    g.lineWidth = Math.max(1.5, u * 0.25);
    g.beginPath(); g.moveTo(W / 2, 0); g.lineTo(lx, ly); g.stroke();
    // shade
    g.save();
    g.translate(lx, ly);
    g.rotate(-ang);
    const s = L.sw;
    g.beginPath();
    g.moveTo(-s * 0.08, 0);
    g.lineTo(s * 0.08, 0);
    g.bezierCurveTo(s * 0.12, s * 0.12, s * 0.48, s * 0.16, s * 0.5, s * 0.3);
    g.lineTo(-s * 0.5, s * 0.3);
    g.bezierCurveTo(-s * 0.48, s * 0.16, -s * 0.12, s * 0.12, -s * 0.08, 0);
    g.fillStyle = lgrad(g, -s / 2, 0, s / 2, 0, [[0, '#0c1a10'], [0.35, '#3f6a48'], [0.5, '#5f8a66'], [1, '#08120b']]);
    g.fill();
    g.fillStyle = '#fdf3dc';
    g.beginPath();
    g.ellipse(0, s * 0.3, s * 0.5, s * 0.055, 0, 0, TAU);
    g.fill();
    g.restore();
    g.globalCompositeOperation = 'lighter';
    const fl = 0.92 + 0.08 * Math.sin(t * 31) * Math.sin(t * 7.3);
    glow(g, st.sp.bulb, lx + Math.sin(-ang) * s * -0.32, ly + s * 0.33, s * 0.55 * fl, 0.9);
    glow(g, st.sp.warm, lx, ly + s * 0.4, s * 1.8, 0.35 * fl);
    // steam seeping from the kitchen door
    g.globalCompositeOperation = 'screen';
    const sm = st.steam;
    for (const p of st.puffs) {
      const a = (t * 0.06 + p.ph) % 1;
      const x = sm.x + sm.w * (0.5 + p.dx * 0.45) + Math.sin(t * 0.5 + p.ph * 9) * u * 2 + a * u * 6 * p.dx;
      const y = sm.y - a * H * 0.14;
      const r = u * (2 + a * 6) * p.s;
      glow(g, st.sp.steam, x, y, r, Math.sin(a * Math.PI) * 0.1);
    }
    // ticking second hand
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    const ck = st.clock;
    const sa = (Math.floor(t) / 60) * TAU;
    g.strokeStyle = '#a01818';
    g.lineWidth = Math.max(1, u * 0.12);
    g.beginPath(); g.moveTo(ck.x, ck.y); g.lineTo(ck.x + Math.sin(sa) * ck.r * 0.85, ck.y - Math.cos(sa) * ck.r * 0.85); g.stroke();
  },
};

function makePuff(r) {
  const S = 128;
  const c = cloudCanvas(S, S, r, { octaves: 4, base: 3, color: '#e8e4dc' });
  const g = c.getContext('2d');
  g.globalCompositeOperation = 'destination-in';
  g.fillStyle = rgrad(g, S / 2, S / 2, 0, S / 2, [[0, 'rgba(0,0,0,1)'], [0.5, 'rgba(0,0,0,0.5)'], [1, 'rgba(0,0,0,0)']]);
  g.fillRect(0, 0, S, S);
  return c;
}
