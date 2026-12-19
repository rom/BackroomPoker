// BackroomPoker – venue metadata and animated, procedurally painted backdrops.
//
// Contract (imported by the UI):
//   VENUES, getVenue(id), createVenueScene(canvas, venueId, opts)
//
// The scene paints a full-window room behind the CSS poker table. Static
// layers (room, furniture, lighting, depth-of-field, grading, grain) are
// pre-rendered once per size/venue into an offscreen canvas; each frame only
// blits that layer and draws the animated lights on top.

import { t } from './i18n.js';
import { makeCanvas, rng, rgba, vignette, grade, grain, depthOfField, ellipseGlow } from './venues/kit.js';
import vegas from './venues/vegas.js';
import kitchen from './venues/kitchen.js';
import cellar from './venues/cellar.js';
import saloon from './venues/saloon.js';
import riverboat from './venues/riverboat.js';
import montecarlo from './venues/montecarlo.js';
import speakeasy from './venues/speakeasy.js';
import penthouse from './venues/penthouse.js';

const SERIF = '"Playfair Display", Georgia, serif';
const CAPS = '"Cinzel", "Playfair Display", Georgia, serif';
const WEST = '"Rye", "Playfair Display", Georgia, serif';
const SANS = '"Inter", system-ui, sans-serif';

/**
 * Venue metadata. Display texts (name, short, description) are looked up in
 * the i18n dictionaries by id. Colours drive the CSS table (felt, rail)
 * and UI accents.
 */
export const VENUES = [
  {
    id: 'vegas',
    get name() { return t('venue.vegas.name'); },
    get short() { return t('venue.vegas.short'); },
    get description() { return t('venue.vegas.desc'); },
    felt: '#9e1b2f', feltDark: '#560a18', rail: '#1e1214', railDark: '#090405', accent: '#f6c445',
    font: SERIF, music: 'vegas',
  },
  {
    id: 'kitchen',
    get name() { return t('venue.kitchen.name'); },
    get short() { return t('venue.kitchen.short'); },
    get description() { return t('venue.kitchen.desc'); },
    felt: '#44704a', feltDark: '#1e3a25', rail: '#5c3b24', railDark: '#2c1b0f', accent: '#e8b85c',
    font: SERIF, music: 'kitchen',
  },
  {
    id: 'cellar',
    get name() { return t('venue.cellar.name'); },
    get short() { return t('venue.cellar.short'); },
    get description() { return t('venue.cellar.desc'); },
    felt: '#6b1528', feltDark: '#320710', rail: '#3d2617', railDark: '#190d07', accent: '#dcaa4c',
    font: CAPS, music: 'cellar',
  },
  {
    id: 'saloon',
    get name() { return t('venue.saloon.name'); },
    get short() { return t('venue.saloon.short'); },
    get description() { return t('venue.saloon.desc'); },
    felt: '#2f6a3a', feltDark: '#14381c', rail: '#5e3518', railDark: '#2a160a', accent: '#eab04c',
    font: WEST, music: 'saloon',
  },
  {
    id: 'riverboat',
    get name() { return t('venue.riverboat.name'); },
    get short() { return t('venue.riverboat.short'); },
    get description() { return t('venue.riverboat.desc'); },
    felt: '#0e6a4e', feltDark: '#053626', rail: '#5f1f13', railDark: '#2a0b05', accent: '#d8ac52',
    font: SERIF, music: 'riverboat',
  },
  {
    id: 'montecarlo',
    get name() { return t('venue.montecarlo.name'); },
    get short() { return t('venue.montecarlo.short'); },
    get description() { return t('venue.montecarlo.desc'); },
    felt: '#1e408f', feltDark: '#0b1d4a', rail: '#8c6a2c', railDark: '#3f2c0f', accent: '#f2d27e',
    font: CAPS, music: 'montecarlo',
  },
  {
    id: 'speakeasy',
    get name() { return t('venue.speakeasy.name'); },
    get short() { return t('venue.speakeasy.short'); },
    get description() { return t('venue.speakeasy.desc'); },
    felt: '#0f4b50', feltDark: '#05222a', rail: '#141414', railDark: '#050505', accent: '#dcb45c',
    font: CAPS, music: 'speakeasy',
  },
  {
    id: 'penthouse',
    get name() { return t('venue.penthouse.name'); },
    get short() { return t('venue.penthouse.short'); },
    get description() { return t('venue.penthouse.desc'); },
    felt: '#3a2c57', feltDark: '#18122a', rail: '#a3acb7', railDark: '#3b4049', accent: '#8fe3ff',
    font: SANS, music: 'penthouse',
  },
];

const SCENES = { vegas, kitchen, cellar, saloon, riverboat, montecarlo, speakeasy, penthouse };

/** Venue metadata by id, falling back to the first venue. */
export function getVenue(id) {
  return VENUES.find((v) => v.id === id) || VENUES[0];
}

const MAX_PIXELS = { high: 3.7e6, low: 1.25e6 };

/**
 * Create an animated venue backdrop in `canvas`.
 * @param {HTMLCanvasElement} canvas
 * @param {string} venueId
 * @param {{reduceMotion?: boolean, quality?: 'high'|'low'}} opts
 */
export function createVenueScene(canvas, venueId, opts = {}) {
  const o = { reduceMotion: false, quality: 'high', ...opts };
  const ctx = canvas.getContext('2d', { alpha: false });
  let venue = getVenue(venueId);
  let layer = null; // static pre-rendered canvas
  let state = null; // venue animation state
  let k = null; // layout of the current build
  let intensity = 0;
  let running = false;
  let raf = 0;
  let lastNow = 0;
  let time = 0;
  let resizeTimer = 0;
  let destroyed = false;
  let tension = null;
  let frameSkip = false;

  function measure() {
    const r = canvas.getBoundingClientRect();
    const cw = r.width || window.innerWidth || 1;
    const ch = r.height || window.innerHeight || 1;
    let scale = Math.min(window.devicePixelRatio || 1, 2);
    const max = MAX_PIXELS[o.quality] || MAX_PIXELS.high;
    if (cw * ch * scale * scale > max) scale = Math.sqrt(max / (cw * ch));
    return { W: Math.max(2, Math.round(cw * scale)), H: Math.max(2, Math.round(ch * scale)), scale };
  }

  function build() {
    const { W, H, scale } = measure();
    if (canvas.width !== W) canvas.width = W;
    if (canvas.height !== H) canvas.height = H;
    const P = H > W * 1.05; // portrait
    const u = P ? W / 100 : Math.min(W / 160, H / 90);
    const mod = SCENES[venue.id];
    k = {
      W, H, P, u, scale, cx: W / 2,
      base: H * (P ? 0.5 : 0.6), // wall meets floor
      hz: H * (P ? 0.36 : 0.4), // vanishing line
      seed: 1 + VENUES.indexOf(venue) * 977,
    };
    k.rnd = rng(k.seed);
    layer = makeCanvas(W, H);
    const g = layer.getContext('2d');
    g.imageSmoothingQuality = 'high';
    state = mod.build(g, k) || {};
    const post = { dof: {}, vignette: 0.8, vignetteColor: '#000000', grade: null, grain: 0.07, pool: null, ...(mod.post || {}) };
    if (post.dof) depthOfField(g, k, post.dof);
    if (post.pool) {
      // gentle pool of light on and around the table position
      g.save();
      g.globalCompositeOperation = 'lighter';
      ellipseGlow(g, W / 2, H * 0.53, W * 0.5, H * 0.42, [[0, rgba(post.pool, 0.1)], [0.6, rgba(post.pool, 0.05)], [1, rgba(post.pool, 0)]]);
      g.restore();
    }
    if (post.grade) grade(g, k, post.grade);
    vignette(g, k, post.vignette, post.vignetteColor);
    grain(g, W, H, post.grain);
    tension = makeTension();
    draw(time);
  }

  function makeTension() {
    // small offscreen red vignette, scaled up when intensity > 0
    const c = makeCanvas(160, 90);
    const g = c.getContext('2d');
    const R = 92;
    g.translate(80, 45);
    g.scale(1, 0.62);
    const gr = g.createRadialGradient(0, 0, R * 0.45, 0, 0, R);
    gr.addColorStop(0, 'rgba(120,0,10,0)');
    gr.addColorStop(1, 'rgba(150,10,20,0.9)');
    g.fillStyle = gr;
    g.fillRect(-R, -R / 0.62, R * 2, R * 2 / 0.62);
    return c;
  }

  function draw(t) {
    if (!layer) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(layer, 0, 0);
    const mod = SCENES[venue.id];
    if (mod.animate) {
      ctx.save();
      mod.animate(ctx, t * (1 + intensity * 0.35), state, k, intensity);
      ctx.restore();
    }
    if (intensity > 0.01) {
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = intensity * (0.42 + (o.reduceMotion ? 0 : 0.14 * Math.sin(t * (2 + intensity * 3))));
      ctx.drawImage(tension, 0, 0, k.W, k.H);
      ctx.restore();
    }
  }

  function frame(now) {
    raf = 0;
    if (!running) return;
    const dt = Math.min(0.1, (now - (lastNow || now)) / 1000);
    lastNow = now;
    time += dt;
    // low quality: 30 fps
    frameSkip = o.quality === 'low' ? !frameSkip : false;
    if (!frameSkip) draw(time);
    raf = requestAnimationFrame(frame);
  }

  function loop() {
    if (!running || raf || document.hidden || o.reduceMotion) return;
    lastNow = 0;
    raf = requestAnimationFrame(frame);
  }

  function halt() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

  function onVisibility() {
    if (document.hidden) halt();
    else loop();
  }

  function onResize() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (!destroyed) build();
    }, 120);
  }

  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onResize);
  document.addEventListener('visibilitychange', onVisibility);
  build();
  // repaint once web fonts are available (neon signs, plaques)
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => !destroyed && build()).catch(() => {});
  }

  return {
    /** Start animating (with reduceMotion a single static frame is kept). */
    start() {
      running = true;
      draw(time);
      loop();
    },
    stop() {
      running = false;
      halt();
    },
    /** Re-measure the canvas and rebuild static layers. */
    resize() {
      clearTimeout(resizeTimer);
      build();
    },
    setVenue(id) {
      const v = getVenue(id);
      if (v === venue && layer) return;
      venue = v;
      build();
    },
    /** 0..1 tension: faster flicker and a pulsing red vignette. */
    setIntensity(x) {
      intensity = Math.max(0, Math.min(1, +x || 0));
      if (!running || o.reduceMotion) draw(time);
    },
    destroy() {
      destroyed = true;
      running = false;
      halt();
      clearTimeout(resizeTimer);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
      layer = null;
      state = null;
    },
  };
}

