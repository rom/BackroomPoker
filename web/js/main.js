// BackroomPoker: application shell and screens.

import { h, $, $$, toast, modal, navigate, segmented, slider, toggle, chips, escapeHTML } from './ui.js';
import { api } from './api.js';
import * as settings from './settings.js';
import * as input from './input.js';
import { framed, exitGame, canExit } from './arcade.js';
import { VENUES, getVenue, createVenueScene } from './venues.js';
import { AudioEngine } from './audio.js';
import { FRONTS, BACKS, cardURL, backURL } from './cards.js';
import { avatarURL } from './avatars.js';
import { Table, levelOf, levelXP, titleOf } from './table.js';

const app = document.getElementById('app');
const GAME_KEY = 'backroompoker.game';

let info = null;
let audio = null;
let scene = null;
let player = null; // profile info from the server
let screen = null; // { name, el, destroy?, handle? }

// ------------------------------------------------------------------ boot

async function boot() {
  applyLook();
  settings.onChange((s, patch) => {
    applyLook();
    if (audio && ('music' in patch || 'muted' in patch)) audio.setMusicVolume(s.muted ? 0 : s.music);
    if (audio && ('sfx' in patch || 'muted' in patch)) audio.setSfxVolume(s.muted ? 0 : s.sfx);
    if (scene && ('reduceMotion' in patch || 'bgQuality' in patch)) setScene(currentVenue, true);
  });
  try { audio = new AudioEngine(); } catch { audio = null; }
  if (audio) {
    const s = settings.get();
    audio.setMusicVolume(s.muted ? 0 : s.music);
    audio.setSfxVolume(s.muted ? 0 : s.sfx);
    const unlock = () => { audio.unlock(); window.removeEventListener('pointerdown', unlock, true); window.removeEventListener('keydown', unlock, true); };
    window.addEventListener('pointerdown', unlock, true);
    window.addEventListener('keydown', unlock, true);
  }
  try {
    info = await api.info();
  } catch (e) {
    app.replaceChildren(h('div', { class: 'boot' }, h('div', { class: 'boot-logo' }, 'Backroom', h('span', {}, 'Poker')), h('div', { class: 'boot-sub' }, e.message)));
    return;
  }
  document.title = info.title || 'BackroomPoker';
  const s = settings.get();
  if (s.name) refreshProfile(s.name);
  setScene((s.lastGame && s.lastGame.venue) || info.defaults.venue);
  input.setHandler((a, e) => (screen && screen.handle ? screen.handle(a, e) : false));
  // global keys
  window.addEventListener('keydown', (e) => {
    const acts = settings.keyMap().get(e.code) || [];
    if (acts.includes('fullscreen') && !e.target.closest('input')) { toggleFullscreen(); }
    if (acts.includes('music') && !e.target.closest('input') && audio) {
      settings.set({ muted: !settings.get().muted });
      toast(settings.get().muted ? 'Sound off' : 'Sound on');
    }
  });
  // resume a game after a reload
  const saved = sessionStorage.getItem(GAME_KEY);
  if (saved) {
    try {
      const r = await api.game(saved);
      if (r.state.phase !== 'gameOver') { player = r.player; startTable(r); return; }
    } catch { sessionStorage.removeItem(GAME_KEY); }
  }
  showTitle();
}

let currentVenue = null;
function setScene(id, force = false) {
  const v = getVenue(id);
  if (!force && currentVenue === v.id && scene) return;
  currentVenue = v.id;
  const s = settings.get();
  const canvas = document.getElementById('bg');
  document.documentElement.style.setProperty('--venue-accent', v.accent);
  if (scene && !force) { scene.setVenue(v.id); return; }
  if (scene) scene.destroy();
  try {
    scene = createVenueScene(canvas, v.id, { reduceMotion: s.reduceMotion, quality: s.bgQuality });
    scene.start();
  } catch { scene = null; }
}

function applyLook() {
  const s = settings.get();
  const root = document.documentElement;
  root.dataset.theme = s.theme;
  root.classList.toggle('reduce-motion', !!s.reduceMotion);
  root.classList.toggle('large-text', !!s.largeText);
  root.classList.toggle('framed', framed);
}

function music(track) {
  if (!audio) return;
  const s = settings.get();
  if (s.musicTrack === 'off') { audio.stopMusic(); return; }
  audio.playMusic(s.musicTrack !== 'venue' && track !== 'menu' ? s.musicTrack : track);
}

async function refreshProfile(name) {
  try { player = await api.profile(name); } catch { /* offline */ }
  const el = $('.profile-chip');
  if (el) el.replaceWith(profileChip());
}

function toggleFullscreen() {
  const d = document;
  if (d.fullscreenElement) d.exitFullscreen && d.exitFullscreen();
  else d.documentElement.requestFullscreen && d.documentElement.requestFullscreen().catch(() => {});
}

function show(name, el, extra = {}) {
  if (screen && screen.destroy) screen.destroy();
  screen = { name, el, ...extra };
  el.classList.add('screen', `screen-${name}`);
  app.replaceChildren(el);
  requestAnimationFrame(() => {
    el.classList.add('in');
    if (!extra.noFocus) {
      const f = el.querySelector('[autofocus]') || el.querySelector('.btn-primary') || el.querySelector('button');
      if (f) f.focus({ preventScroll: true });
    }
  });
}

/** Default handler for menu screens: spatial navigation and back. */
function menuHandler(back) {
  return (a) => {
    if (['left', 'right', 'betUp', 'betDown'].includes(a)) {
      navigate({ left: 'left', right: 'right', betUp: 'up', betDown: 'down' }[a], screen.el);
      if (audio) audio.sfx('hover');
      return true;
    }
    if (a === 'confirm') {
      const el = document.activeElement;
      if (el && screen.el.contains(el) && el.tagName !== 'INPUT') { el.click(); return true; }
      return false;
    }
    if (a === 'menu' && back) { back(); return true; }
    if (a === 'help') { showHelp(); return true; }
    return false;
  };
}

function click() { if (audio) audio.sfx('click'); }

// ------------------------------------------------------------------ title

function profileChip() {
  const s = settings.get();
  if (!player || !s.name) return h('div', { class: 'profile-chip empty' });
  const lvl = levelOf(player.xp);
  const lo = levelXP(lvl), hi = levelXP(lvl + 1);
  const fill = h('div', { class: 'xp-fill' });
  fill.style.width = Math.max(2, ((player.xp - lo) / (hi - lo)) * 100) + '%';
  return h('div', { class: 'profile-chip' },
    h('img', { src: avatarURL({ seed: 'player' }), alt: '' }),
    h('div', {},
      h('b', {}, player.name),
      h('small', {}, `${titleOf(lvl)} · Level ${lvl} · ${chips(player.xp)} XP`),
      h('div', { class: 'xp-bar' }, fill)));
}

function showTitle() {
  music('menu');
  const s = settings.get();
  const last = s.lastGame;
  const buttons = [
    h('button', { class: 'btn btn-primary btn-xl', autofocus: true, onClick: () => { click(); showSetup(); } }, 'New game'),
    last ? h('button', { class: 'btn btn-xl', onClick: () => { click(); startGame(last); } }, 'Quick rematch',
      h('small', {}, `${variantName(last.variant)} · ${getVenue(last.venue).short || getVenue(last.venue).name} · ${diffName(last.difficulty)}`)) : null,
    h('button', { class: 'btn', onClick: () => { click(); showScores(); } }, 'Top 10'),
    h('button', { class: 'btn', onClick: () => { click(); showSettings(); } }, 'Settings'),
    h('button', { class: 'btn', onClick: () => { click(); showHelp(); } }, 'How to play'),
    canExit(info.exitUrl) ? h('button', { class: 'btn btn-ghost', onClick: () => exitGame(info.exitUrl) }, framed ? 'Back to the arcade' : 'Exit') : null,
  ];
  const fan = h('div', { class: 'title-fan', 'aria-hidden': 'true' },
    ['As', 'Kh', 'Qd', 'Jc', 'Ts'].map((c, i) => {
      const img = h('img', { src: cardURL(c, s.front), alt: '' });
      img.style.setProperty('--i', i);
      return img;
    }));
  const el = h('div', { class: 'title' },
    h('div', { class: 'title-top' }, profileChip()),
    h('div', { class: 'title-hero' },
      fan,
      h('h1', { class: 'logo' }, h('span', { class: 'logo-a' }, 'Backroom'), h('span', { class: 'logo-b' }, 'Poker')),
      h('p', { class: 'tagline' }, 'Deal yourself in. Somewhere smoky, somewhere glittering.')),
    h('nav', { class: 'title-menu' }, buttons),
    h('footer', { class: 'title-foot' }, `v${info.version} · Esc back · arrows move · Enter select`));
  show('title', el, { handle: menuHandler(null) });
}

function variantName(id) { const v = info.variants.find((x) => x.id === id); return v ? v.short : id; }
function diffName(id) { const d = info.difficulties.find((x) => x.id === id); return d ? d.name : id; }

// ------------------------------------------------------------------ setup

function showSetup() {
  const s = settings.get();
  const d = info.defaults;
  const cfg = {
    name: s.name || '',
    venue: (s.lastGame && s.lastGame.venue) || d.venue,
    variant: (s.lastGame && s.lastGame.variant) || d.variant,
    structure: (s.lastGame && s.lastGame.structure) || d.structure || '',
    mode: (s.lastGame && s.lastGame.mode) || d.mode,
    difficulty: (s.lastGame && s.lastGame.difficulty) || d.difficulty,
    opponents: (s.lastGame && s.lastGame.opponents) || d.opponents,
    startingStack: (s.lastGame && s.lastGame.startingStack) || d.startingStack,
    bigBlind: (s.lastGame && s.lastGame.bigBlind) || d.bigBlind,
    smallBlind: (s.lastGame && s.lastGame.smallBlind) || d.smallBlind,
    ante: (s.lastGame && s.lastGame.ante) || d.ante,
    handsPerLevel: (s.lastGame && s.lastGame.handsPerLevel) || d.handsPerLevel,
  };
  setScene(cfg.venue);
  music(cfg.venue);

  const nameInput = h('input', { class: 'input', id: 'name', maxlength: '16', value: cfg.name, placeholder: 'Your name', autocomplete: 'nickname', spellcheck: 'false',
    onInput: (e) => { cfg.name = e.target.value; } });

  const venueDesc = h('p', { class: 'venue-desc' });
  const venueGrid = h('div', { class: 'venue-grid', role: 'radiogroup', 'aria-label': 'Venue' });
  const renderVenues = () => {
    venueGrid.replaceChildren(...VENUES.map((v) => {
      const b = h('button', { class: `venue-tile ${v.id === cfg.venue ? 'on' : ''}`, role: 'radio', 'aria-checked': v.id === cfg.venue ? 'true' : 'false',
        vars: { '--felt': v.felt, '--rail': v.rail, '--accent': v.accent },
        onClick: () => { cfg.venue = v.id; setScene(v.id); music(v.id); click(); renderVenues(); } },
      h('span', { class: 'venue-swatch' }), h('b', {}, v.name), h('small', {}, v.short || ''));
      b.style.fontFamily = '';
      return b;
    }));
    const v = getVenue(cfg.venue);
    venueDesc.textContent = v.description;
  };
  renderVenues();

  const variantDesc = h('p', { class: 'hint' });
  const structSeg = h('div');
  const renderVariant = () => {
    const v = info.variants.find((x) => x.id === cfg.variant);
    variantDesc.textContent = v.description;
    if (!cfg.structure) cfg.structure = v.defaultStructure;
    structSeg.replaceChildren(segmented(info.structures.map((x) => ({ value: x.id, label: x.name, hint: x.description })), cfg.structure, (val) => { cfg.structure = val; click(); }));
  };
  const variantSeg = segmented(info.variants.map((v) => ({ value: v.id, label: v.short, hint: v.description })), cfg.variant, (val) => {
    cfg.variant = val; cfg.structure = info.variants.find((x) => x.id === val).defaultStructure; click(); renderVariant();
  });
  renderVariant();

  const modeDesc = h('p', { class: 'hint' });
  const renderMode = () => { modeDesc.textContent = info.modes.find((m) => m.id === cfg.mode).description; };
  const modeSeg = segmented(info.modes.map((m) => ({ value: m.id, label: m.name })), cfg.mode, (val) => { cfg.mode = val; click(); renderMode(); renderAdvanced(); });
  renderMode();

  const oppRow = h('div', { class: 'opp-row' });
  const renderOpp = () => {
    oppRow.replaceChildren(...[1, 2, 3, 4, 5].map((n) => h('button', { class: `opp-btn ${n === cfg.opponents ? 'on' : ''}`, 'aria-label': `${n} opponents`,
      onClick: () => { cfg.opponents = n; click(); renderOpp(); } },
    h('span', { class: 'opp-faces' }, info.characters.slice(0, n).map((c, i) => { const im = h('img', { src: avatarURL({ seed: ['lou', 'rouge', 'tony', 'ice', 'jake'][i] }), alt: '' }); im.style.setProperty('--i', i); return im; })),
    h('b', {}, String(n)))));
  };
  renderOpp();

  const diffSeg = segmented(info.difficulties.map((x) => ({ value: x.id, label: x.name, sub: `×${x.mult} XP` })), cfg.difficulty, (val) => { cfg.difficulty = val; click(); }, 'seg-diff');

  const adv = h('div', { class: 'adv-grid' });
  const num = (label, key, min, max, step = 1) => h('label', { class: 'field' }, h('span', {}, label),
    h('input', { class: 'input', type: 'number', min, max, step, value: cfg[key], onInput: (e) => { cfg[key] = Number(e.target.value); } }));
  const renderAdvanced = () => {
    adv.replaceChildren(
      num('Starting chips', 'startingStack', 100, 10000000, 50),
      num('Small blind', 'smallBlind', 1, 100000),
      num('Big blind', 'bigBlind', 2, 200000),
      num('Ante', 'ante', 0, 100000),
      cfg.mode === 'tournament' ? num('Hands per blind level', 'handsPerLevel', 1, 100) : null);
  };
  renderAdvanced();

  const go = async () => {
    // no typing needed (gamepads, TVs): an empty name plays as "Player"
    const name = (cfg.name || '').trim() || 'Player';
    click();
    const game = { ...cfg, name };
    settings.set({ name, lastGame: game });
    startGame(game);
  };

  const el = h('div', { class: 'panel-screen setup' },
    h('header', { class: 'screen-head' },
      h('button', { class: 'btn btn-ghost back', onClick: () => showTitle() }, '‹ Back'),
      h('h2', {}, 'New game')),
    h('div', { class: 'setup-grid' },
      h('section', { class: 'card-panel span-2' }, h('h3', {}, 'Where are we playing?'), venueGrid, venueDesc),
      h('section', { class: 'card-panel' }, h('h3', {}, 'Your name'), nameInput,
        h('h3', {}, 'Opponents'), oppRow),
      h('section', { class: 'card-panel' }, h('h3', {}, 'Game'), variantSeg, variantDesc, h('h3', {}, 'Betting'), structSeg),
      h('section', { class: 'card-panel' }, h('h3', {}, 'Mode'), modeSeg, modeDesc),
      h('section', { class: 'card-panel' }, h('h3', {}, 'Difficulty'), diffSeg,
        h('p', { class: 'hint' }, 'Tougher opponents calculate better, read you and bluff smarter — and every hand you win is worth more XP.')),
      h('details', { class: 'card-panel span-2 adv' }, h('summary', {}, 'Stakes and blinds'), adv)),
    h('footer', { class: 'screen-foot' },
      h('button', { class: 'btn btn-primary btn-xl', onClick: go }, 'Deal me in')));
  show('setup', el, { handle: menuHandler(showTitle) });
  if (!cfg.name) setTimeout(() => nameInput.focus(), 60);
}

// ------------------------------------------------------------------ game

async function startGame(game) {
  try {
    const r = await api.create({
      variant: game.variant, structure: game.structure || '', mode: game.mode, difficulty: game.difficulty, venue: game.venue,
      opponents: game.opponents, name: game.name || settings.get().name, startingStack: game.startingStack, smallBlind: game.smallBlind,
      bigBlind: game.bigBlind, ante: game.ante || 0, handsPerLevel: game.handsPerLevel,
    });
    player = r.player;
    startTable(r, true);
  } catch (e) {
    toast(e.message, 'error', 4000);
  }
}

function startTable(r, fresh = false) {
  let state = r.state;
  sessionStorage.setItem(GAME_KEY, state.id);
  const v = getVenue(state.config.venue);
  setScene(v.id);
  music(v.id);
  if (audio) audio.setIntensity(0);
  const el = h('div', { class: 'table-screen' });
  let pending = false;
  let menuOpen = null;
  let over = false;

  const run = async (fn) => {
    if (pending || table.busy) return;
    pending = true;
    try {
      const res = await fn();
      if (res.player) player = res.player;
      await table.play(res.events, res.state, null);
      state = res.state;
      table.player = res.player ? { ...res.player, xp: Math.max(res.player.xp, table.player.xp) } : table.player;
      table.renderXP(false);
      if (state.phase === 'gameOver' && !over) { over = true; gameOver(state); }
    } catch (e) {
      if (e.status === 404) { toast('This game has expired.', 'error'); sessionStorage.removeItem(GAME_KEY); showTitle(); return; }
      toast(e.message, 'error');
      try { const g = await api.game(state.id); table.sync(g.state); state = g.state; } catch { /* ignore */ }
    } finally {
      pending = false;
    }
  };

  const confirmAllIn = (amount) => new Promise((resolve) => {
    if (!settings.get().confirmAllIn) { resolve(true); return; }
    modal({ title: 'All in?', body: h('p', {}, `Push all ${chips(amount)} of your chips into the middle?`), dismissable: true,
      onClose: () => resolve(false),
      actions: [
        { label: 'Not yet', onClick: (close) => { resolve(false); close(); } },
        { label: 'All in!', primary: true, onClick: (close) => { resolve(true); close(); } }] });
  });

  const table = new Table(el, {
    audio,
    onAction: async (kind, amount) => {
      if (kind === 'allin' && !(await confirmAllIn(state.prompt ? state.prompt.stack : 0))) return;
      run(() => api.act(state.id, kind, amount || 0));
    },
    onNext: () => run(() => api.next(state.id)),
    onDraw: (discards) => run(() => api.draw(state.id, discards)),
    onMenu: () => openMenu(),
    onHelp: () => showHelp(true),
  });
  table.setVenue(v);

  const openMenu = () => {
    if (menuOpen) { menuOpen.close(); return; }
    const cash = state.config.mode === 'cash';
    const body = h('div', { class: 'pause' },
      h('p', { class: 'hint' }, `${v.name} · ${state.variant.name} · ${state.difficulty.name}`),
      h('div', { class: 'pause-stats' },
        stat('Hand', state.hand), stat('Chips', chips(state.seats[0].stack)), stat('Hands won', state.handsWon), stat('XP this game', chips(state.xp))));
    menuOpen = modal({
      title: 'Paused', body, className: 'modal-pause',
      onClose: () => { menuOpen = null; },
      actions: [
        { label: 'Resume', primary: true },
        { label: 'Settings', onClick: (close) => { close(); showSettings(true); } },
        { label: 'Hand rankings', onClick: (close) => { close(); showHelp(true); } },
        { label: cash ? 'Cash out' : 'Leave the tournament', className: 'btn-danger', onClick: (close) => { close(); leave(); } },
        canExit(info.exitUrl) ? { label: framed ? 'Back to the arcade' : 'Exit', className: 'btn-ghost', onClick: async (close) => {
          close();
          try { if (state.phase !== 'gameOver') { const r2 = await api.quit(state.id); if (r2.state.result && !r2.state.submitted) await api.submit(state.id, settings.get().name, r2.state.result.score); } } catch { /* ignore */ }
          sessionStorage.removeItem(GAME_KEY);
          exitGame(info.exitUrl);
        } } : null,
      ].filter(Boolean),
    });
  };

  const leave = () => {
    const cash = state.config.mode === 'cash';
    modal({
      title: cash ? 'Cash out?' : 'Leave the tournament?',
      body: h('p', {}, cash ? `You leave the table with ${chips(state.seats[0].stack)} chips.` : 'You give up your seat. Your XP so far is kept, but there is no prize for leaving.'),
      actions: [{ label: 'Stay' }, { label: cash ? 'Cash out' : 'Leave', primary: true, onClick: (close) => { close(); run(() => api.quit(state.id)); } }],
    });
  };

  const gameOver = async (st) => {
    sessionStorage.removeItem(GAME_KEY);
    const r = st.result;
    const won = r.outcome === 'won' || (r.outcome === 'cashout' && r.profit > 0);
    if (audio) audio.sfx(won ? 'bigwin' : 'lose');
    const rankLine = h('p', { class: 'rank-line' }, 'Submitting your score…');
    const body = h('div', { class: 'gameover' },
      h('div', { class: `go-medal ${won ? 'gold' : ''}` }, r.outcome === 'won' ? '🏆' : r.outcome === 'cashout' ? '💰' : '♠'),
      h('h3', {}, r.title),
      h('div', { class: 'go-score' }, h('small', {}, 'Score'), h('b', {}, chips(r.score))),
      h('div', { class: 'pause-stats' },
        stat('Hands played', r.hands), stat('Hands won', r.handsWon), stat('Biggest pot', chips(r.biggestPot)),
        stat(r.outcome === 'cashout' ? 'Profit' : 'Final chips', chips(r.outcome === 'cashout' ? r.profit : r.finalStack)),
        r.bestHand ? stat('Best hand', r.bestHand) : null, stat('XP earned', chips(r.xp))),
      rankLine);
    modal({
      title: r.outcome === 'won' ? 'Champion!' : 'Game over', body, dismissable: false, className: 'modal-gameover',
      actions: [
        { label: 'Play again', primary: true, onClick: (close) => { close(); startGame(settings.get().lastGame || state.config); } },
        { label: 'Top 10', onClick: (close) => { close(); showScores(st.config.difficulty); } },
        { label: 'Main menu', onClick: (close) => { close(); showTitle(); } },
        canExit(info.exitUrl) ? { label: framed ? 'Back to the arcade' : 'Exit', className: 'btn-ghost', onClick: () => exitGame(info.exitUrl) } : null,
      ].filter(Boolean),
    });
    if (!st.submitted) {
      try {
        const sub = await api.submit(st.id, st.config.name, r.score);
        player = sub.player;
        rankLine.textContent = sub.rank > 0
          ? `#${sub.rank} on the ${diffName(st.config.difficulty)} top list${sub.overallRank ? ` · #${sub.overallRank} overall` : ''}!`
          : 'Not in the top list this time.';
        if (sub.rank > 0 && sub.rank <= 10) { rankLine.classList.add('good'); if (audio) audio.sfx('levelup'); }
      } catch (e) { rankLine.textContent = e.message; }
    } else rankLine.textContent = '';
  };

  show('table', el, {
    noFocus: true,
    destroy: () => table.destroy(),
    handle: (a) => {
      if (a === 'menu') { openMenu(); return true; }
      if (a === 'help') { showHelp(true); return true; }
      return table.handle(a);
    },
  });
  table.player = { ...(player || { xp: 0 }) };
  table.mount(state, table.player);
  if (fresh || state.phase === 'idle') {
    // deal the first hand right away
    setTimeout(() => run(() => api.next(state.id)), 500);
  }
  // returning to the table after settings re-shows it
  screen.reopen = () => startTable({ state, player }, false);
}

function stat(label, value) {
  return h('div', { class: 'stat' }, h('small', {}, label), h('b', {}, String(value)));
}

// ------------------------------------------------------------------ scores

async function showScores(diff = 'all') {
  const list = h('div', { class: 'scores-list' }, h('p', { class: 'hint' }, 'Loading…'));
  const load = async (d) => {
    diff = d;
    try {
      const r = await api.scores(d, info.topN);
      if (!r.entries.length) { list.replaceChildren(h('p', { class: 'empty-note' }, 'No scores yet. Be the first legend of the backroom!')); return; }
      list.replaceChildren(h('ol', { class: 'scores' }, r.entries.map((e, i) => h('li', { class: `score-row ${i < 3 ? 'top' + (i + 1) : ''} ${settings.get().name && e.name.toLowerCase() === settings.get().name.toLowerCase() ? 'me' : ''}` },
        h('span', { class: 'sr-rank' }, i < 3 ? ['🥇', '🥈', '🥉'][i] : String(i + 1)),
        h('span', { class: 'sr-name' }, e.name, h('small', {}, `${titleOf(e.level || 1)} · L${e.level || 1}`)),
        h('span', { class: 'sr-detail' }, `${variantName(e.variant)} · ${diffName(e.difficulty)} · ${getVenue(e.venue).name}`, h('small', {}, `${e.result} · ${e.hands} hands · ${new Date(e.date).toLocaleDateString()}`)),
        h('span', { class: 'sr-score' }, chips(e.score))))));
    } catch (e) { list.replaceChildren(h('p', { class: 'empty-note' }, e.message)); }
  };
  const tabs = segmented([{ value: 'all', label: 'All' }, ...info.difficulties.map((d) => ({ value: d.id, label: d.name }))], diff, (d) => { click(); load(d); }, 'seg-tabs');
  const el = h('div', { class: 'panel-screen scores-screen' },
    h('header', { class: 'screen-head' },
      h('button', { class: 'btn btn-ghost back', onClick: () => showTitle() }, '‹ Back'),
      h('h2', {}, 'Top 10')),
    h('div', { class: 'card-panel wide' }, tabs, list));
  show('scores', el, { handle: menuHandler(showTitle) });
  load(diff);
}

// ------------------------------------------------------------------ settings

function showSettings(fromGame = false) {
  const back = () => {
    if (fromGame && prevTable) { const t = prevTable; prevTable = null; t(); } else showTitle();
  };
  let prevTable = fromGame && screen && screen.reopen ? screen.reopen : null;
  const tabsEl = h('div', { class: 'settings-body' });
  const tabs = [
    ['controls', 'Controls'], ['cards', 'Cards'], ['look', 'Look'], ['sound', 'Sound'], ['play', 'Gameplay'],
  ];
  let tab = 'controls';
  const render = () => {
    const fn = { controls: settingsControls, cards: settingsCards, look: settingsLook, sound: settingsSound, play: settingsPlay }[tab];
    tabsEl.replaceChildren(fn(render));
  };
  const seg = segmented(tabs.map(([v, l]) => ({ value: v, label: l })), tab, (v) => { tab = v; click(); render(); }, 'seg-tabs');
  const el = h('div', { class: 'panel-screen settings-screen' },
    h('header', { class: 'screen-head' },
      h('button', { class: 'btn btn-ghost back', onClick: back }, fromGame ? '‹ Back to the table' : '‹ Back'),
      h('h2', {}, 'Settings')),
    h('div', { class: 'card-panel wide' }, seg, tabsEl));
  // keep the running game alive while settings are shown
  if (fromGame && screen) { screen.destroy = null; }
  show('settings', el, { handle: menuHandler(back) });
  render();
}

function settingsControls(rerender) {
  const s = settings.get();
  const groups = {};
  for (const a of settings.ACTIONS) (groups[a.group] = groups[a.group] || []).push(a);
  const rebind = async (a, slot, btnEl) => {
    btnEl.textContent = 'Press a key…';
    btnEl.classList.add('listening');
    const code = await input.captureKey();
    const keys = { ...settings.get().keys };
    const list = [...(keys[a.id] || [])];
    if (code) {
      // a key belongs to one action per group
      for (const other of settings.ACTIONS) {
        if (other.id !== a.id && other.group === a.group || (other.group !== 'Draw poker' && a.group !== 'Draw poker' && other.id !== a.id)) {
          keys[other.id] = (keys[other.id] || []).filter((k) => k !== code);
        }
      }
      list[slot] = code;
    } else list.splice(slot, 1);
    keys[a.id] = list.filter(Boolean);
    settings.set({ keys });
    rerender();
  };
  return h('div', { class: 'controls' },
    Object.entries(groups).map(([g, acts]) => h('div', { class: 'ctrl-group' }, h('h4', {}, g),
      acts.map((a) => h('div', { class: 'ctrl-row' }, h('span', {}, a.label),
        [0, 1].map((slot) => {
          const b = h('button', { class: 'key-btn', onClick: () => rebind(a, slot, b) }, settings.keyName((s.keys[a.id] || [])[slot]) || '—');
          return b;
        }))))),
    h('div', { class: 'ctrl-foot' },
      h('p', { class: 'hint' }, 'Click a key slot and press the new key (Esc clears it). Gamepads work too: D-pad/stick move and size bets, A confirms, B is back, X folds, Y checks/calls, RT raises, LT goes all in, Start opens the menu.'),
      h('button', { class: 'btn', onClick: () => { settings.resetKeys(); rerender(); toast('Controls reset'); } }, 'Reset to defaults')));
}

function settingsCards(rerender) {
  const s = settings.get();
  const sample = ['As', 'Kh', 'Qc', 'Jd', 'Ts', '7h'];
  const fronts = h('div', { class: 'design-grid' }, FRONTS.map((f) => h('button', { class: `design ${s.front === f.id ? 'on' : ''}`, onClick: () => { settings.set({ front: f.id }); click(); rerender(); } },
    h('div', { class: 'design-cards' }, sample.slice(0, 4).map((c) => h('img', { src: cardURL(c, f.id), alt: '' }))), h('span', {}, f.name))));
  const accent = getVenue(currentVenue).accent;
  const backs = h('div', { class: 'design-grid backs' }, BACKS.filter((b) => b.id !== 'custom' || s.customBack).map((b) => h('button', { class: `design back ${s.back === b.id ? 'on' : ''}`, onClick: () => { settings.set({ back: b.id }); click(); rerender(); } },
    h('img', { src: backURL(b.id, { accent, customDataURL: s.customBack }), alt: '' }), h('span', {}, b.name))));
  const file = h('input', { type: 'file', accept: 'image/*', class: 'visually-hidden', onChange: (e) => loadCustomBack(e.target.files[0], rerender) });
  return h('div', { class: 'cards-settings' },
    h('h4', {}, 'Card faces'), fronts,
    h('h4', {}, 'Card backs'), backs,
    h('div', { class: 'row' },
      h('button', { class: 'btn', onClick: () => file.click() }, 'Upload your own back…'), file,
      s.customBack ? h('button', { class: 'btn btn-ghost', onClick: () => { settings.set({ customBack: '', back: s.back === 'custom' ? 'crimson' : s.back }); rerender(); } }, 'Remove custom back') : null),
    h('p', { class: 'hint' }, 'Your picture is scaled to card size and kept only in this browser.'));
}

function loadCustomBack(fileObj, rerender) {
  if (!fileObj) return;
  if (fileObj.size > 8 * 1024 * 1024) { toast('That picture is too large (max 8 MB)', 'error'); return; }
  const img = new Image();
  const url = URL.createObjectURL(fileObj);
  img.onload = () => {
    const c = document.createElement('canvas');
    c.width = 250; c.height = 350;
    const x = c.getContext('2d');
    x.fillStyle = '#fff';
    x.beginPath(); x.roundRect(0, 0, 250, 350, 18); x.fill();
    x.save();
    x.beginPath(); x.roundRect(12, 12, 226, 326, 10); x.clip();
    const sc = Math.max(226 / img.width, 326 / img.height);
    x.drawImage(img, 125 - (img.width * sc) / 2, 175 - (img.height * sc) / 2, img.width * sc, img.height * sc);
    x.restore();
    URL.revokeObjectURL(url);
    try {
      settings.set({ customBack: c.toDataURL('image/jpeg', 0.85), back: 'custom' });
      toast('Custom card back saved', 'good');
    } catch { toast('Could not store the picture', 'error'); }
    rerender();
  };
  img.onerror = () => { URL.revokeObjectURL(url); toast('That file is not a picture', 'error'); };
  img.src = url;
}

function settingsLook(rerender) {
  const s = settings.get();
  const themes = h('div', { class: 'theme-grid' }, settings.THEMES.map((t) => h('button', { class: `theme-tile ${s.theme === t.id ? 'on' : ''}`, 'data-preview': t.id, onClick: () => { settings.set({ theme: t.id }); click(); rerender(); } },
    h('span', { class: 'theme-sw' }, h('i', {}), h('i', {}), h('i', {})), h('b', {}, t.name), h('small', {}, t.desc))));
  const felts = h('div', { class: 'felt-row' }, settings.FELTS.map((f) => {
    const b = h('button', { class: `felt-sw ${s.felt === f.id ? 'on' : ''}`, title: f.name, 'aria-label': f.name, onClick: () => { settings.set({ felt: f.id }); click(); rerender(); } }, f.id === 'venue' ? 'Auto' : f.id === 'custom' ? '…' : '');
    if (f.felt) b.style.background = `radial-gradient(circle at 40% 35%, ${f.felt}, ${f.dark})`;
    if (f.id === 'custom') b.style.background = s.feltCustom;
    return b;
  }), s.felt === 'custom' ? h('input', { type: 'color', value: s.feltCustom, onInput: (e) => settings.set({ feltCustom: e.target.value }) }) : null);
  return h('div', { class: 'look-settings' },
    h('h4', {}, 'Theme'), themes,
    h('h4', {}, 'Table felt'), felts,
    h('h4', {}, 'Animation'),
    segmented(settings.SPEEDS.map((x) => ({ value: x.id, label: x.label })), s.speed, (v) => settings.set({ speed: v })),
    h('div', { class: 'toggles' },
      toggle('Reduce motion', s.reduceMotion, (v) => settings.set({ reduceMotion: v }), 'Still backgrounds, quicker transitions'),
      toggle('Large text', s.largeText, (v) => settings.set({ largeText: v })),
      toggle('High quality backgrounds', s.bgQuality === 'high', (v) => settings.set({ bgQuality: v ? 'high' : 'low' }), 'Turn off on slow devices')));
}

function settingsSound() {
  const s = settings.get();
  const tracks = audio ? audio.musicTracks : [];
  return h('div', { class: 'sound-settings' },
    toggle('Sound on', !s.muted, (v) => settings.set({ muted: !v }), 'Key M toggles sound'),
    slider({ label: 'Music', value: s.music, onInput: (v) => settings.set({ music: v }) }),
    slider({ label: 'Effects', value: s.sfx, onInput: (v) => { settings.set({ sfx: v }); if (audio) audio.sfx('chips', { amount: 0.4 }); } }),
    h('h4', {}, 'Music'),
    h('select', { class: 'input', onChange: (e) => { settings.set({ musicTrack: e.target.value }); music(e.target.value === 'venue' ? (currentVenue || 'menu') : e.target.value); } },
      h('option', { value: 'venue' }, 'Each venue plays its own music'),
      tracks.map((t) => h('option', { value: t.id }, `Always: ${t.name}`)),
      h('option', { value: 'off' }, 'No music')),
    h('p', { class: 'hint' }, 'All music and sound effects are synthesized live in your browser.'));
}

function settingsPlay() {
  const s = settings.get();
  return h('div', { class: 'play-settings' },
    h('h4', {}, 'Next hand'),
    segmented([{ value: 0, label: 'When I press Deal' }, { value: 2, label: 'Auto after 2 s' }, { value: 4, label: 'Auto after 4 s' }], s.autoDeal, (v) => settings.set({ autoDeal: v })),
    h('div', { class: 'toggles' },
      toggle('Show my hand strength', s.handHint, (v) => settings.set({ handHint: v })),
      toggle('Confirm before going all in', s.confirmAllIn, (v) => settings.set({ confirmAllIn: v })),
      toggle('Opponents take time to think', s.thinking, (v) => settings.set({ thinking: v })),
      toggle('Table talk', s.quips, (v) => settings.set({ quips: v }), 'Opponents comment on the action')),
    h('h4', {}, 'Player'),
    h('label', { class: 'field' }, h('span', {}, 'Name'), h('input', { class: 'input', maxlength: 16, value: s.name, onChange: (e) => { settings.set({ name: e.target.value.trim() }); refreshProfile(e.target.value.trim()); } })));
}

// ------------------------------------------------------------------ help

function showHelp(overlay = false) {
  const hands = [
    ['Royal Flush', 'As Ks Qs Js Ts', 'A, K, Q, J, 10 of one suit.'],
    ['Straight Flush', '9h 8h 7h 6h 5h', 'Five in a row, one suit.'],
    ['Four of a Kind', 'Qc Qd Qh Qs 7d', 'Four cards of one rank.'],
    ['Full House', 'Kd Kh Ks 4c 4d', 'Three of a kind plus a pair.'],
    ['Flush', 'Ad Jd 8d 6d 2d', 'Five of one suit. (Beats a full house in Short Deck.)'],
    ['Straight', 'Tc 9d 8h 7s 6c', 'Five in a row. A-2-3-4-5 is the lowest (A-6-7-8-9 in Short Deck).'],
    ['Three of a Kind', '7c 7d 7s Kh 2d', 'Three cards of one rank.'],
    ['Two Pair', 'Jc Jh 4s 4d Ac', 'Two different pairs.'],
    ['Pair', 'Th Tc 9s 5d 3c', 'Two cards of one rank.'],
    ['High Card', 'Ah Jd 8c 5s 3h', 'Nothing else: the highest card plays.'],
  ];
  const front = settings.get().front;
  const rank = h('ol', { class: 'ranks' }, hands.map(([n, cs, d]) => h('li', {},
    h('div', { class: 'rank-cards' }, cs.split(' ').map((c) => h('img', { src: cardURL(c, front), alt: c }))),
    h('div', {}, h('b', {}, n), h('small', {}, d)))));
  const variants = h('div', { class: 'variant-help' }, info.variants.map((v) => h('div', {}, h('b', {}, v.name), h('p', {}, v.description))));
  const keys = settings.get().keys;
  const k = (a) => settings.keyName((keys[a] || [])[0]);
  const howto = h('div', { class: 'howto' },
    h('p', {}, `Fold `, h('kbd', {}, k('fold')), ` · Check/Call `, h('kbd', {}, k('call')), ` · Bet/Raise `, h('kbd', {}, k('raise')), ` · All in `, h('kbd', {}, k('allin')),
      ` · Bet size `, h('kbd', {}, k('betUp')), h('kbd', {}, k('betDown')), ` · Pot `, h('kbd', {}, k('betPot')), ` · Menu `, h('kbd', {}, k('menu'))),
    h('p', {}, 'Win hands and survive blind levels to earn XP — harder opponents give more. Your final score goes on the Top 10 list.'));
  const body = h('div', { class: 'help' }, h('h4', {}, 'Hand rankings (best first)'), rank, h('h4', {}, 'Games'), variants, h('h4', {}, 'Playing'), howto);
  if (overlay) {
    modal({ title: 'How to play', body, className: 'modal-help', actions: [{ label: 'Got it', primary: true }] });
    return;
  }
  const el = h('div', { class: 'panel-screen help-screen' },
    h('header', { class: 'screen-head' },
      h('button', { class: 'btn btn-ghost back', onClick: () => showTitle() }, '‹ Back'),
      h('h2', {}, 'How to play')),
    h('div', { class: 'card-panel wide' }, body));
  show('help', el, { handle: menuHandler(showTitle) });
}

boot();
