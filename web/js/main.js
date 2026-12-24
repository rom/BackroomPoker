// BackroomPoker: application shell and screens.

import { h, $, $$, toast, modal, topModal, navigate, segmented, slider, toggle, chips, escapeHTML } from './ui.js';
import { api } from './api.js';
import * as settings from './settings.js';
import * as input from './input.js';
import { framed, exitGame, canExit } from './arcade.js';
import { VENUES, getVenue, createVenueScene } from './venues.js';
import { AudioEngine } from './audio.js';
import { FRONTS, BACKS, cardURL, backURL } from './cards.js';
import { avatarURL } from './avatars.js';
import { Table, levelOf, levelXP, titleOf } from './table.js';
import { flagURL } from './flags.js';
import { t, lang, setLang, setOperatorDefault, onLangChange, LANGS, itemText, difficultyName, resultTitle, handName, num, locale } from './i18n.js';

const app = document.getElementById('app');
const GAME_KEY = 'backroompoker.game';

let info = null;
let audio = null;
let scene = null;
let player = null; // profile info from the server
let screen = null; // { name, el, destroy?, handle? }

// ------------------------------------------------------------------ boot

async function boot() {
  setLang(settings.get().lang);
  const bootSub = $('#boot .boot-sub');
  if (bootSub) bootSub.textContent = t('app.loading');
  mountFlags();
  applyLook();
  settings.onChange((s, patch) => {
    if ('lang' in patch) setLang(s.lang, true);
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
    setOperatorDefault(info.language);
  } catch (e) {
    app.replaceChildren(h('div', { class: 'boot' }, h('div', { class: 'boot-logo' }, 'Backroom', h('span', {}, 'Poker')), h('div', { class: 'boot-sub' }, e.message)));
    return;
  }
  document.title = info.title || 'BackroomPoker';
  const s = settings.get();
  if (s.name) refreshProfile(s.name);
  setScene((s.lastGame && s.lastGame.venue) || info.defaults.venue);
  input.setHandler((a, e) => (screen && screen.handle ? screen.handle(a, e) : false));
  // a new language re-renders the screen in place (a game in progress is kept)
  onLangChange(() => {
    const m = topModal();
    if (screen && screen.relang) screen.relang();
    if (m && m.relang) { m.close(); m.relang(); }
  });
  // global keys
  window.addEventListener('keydown', (e) => {
    const acts = settings.keyMap().get(e.code) || [];
    if (acts.includes('fullscreen') && !e.target.closest('input')) { toggleFullscreen(); }
    if (acts.includes('music') && !e.target.closest('input') && audio) {
      settings.set({ muted: !settings.get().muted });
      toast(t(settings.get().muted ? 'toast.soundOff' : 'toast.soundOn'));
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
      h('small', {}, t('profile.line', { title: titleOf(lvl), level: lvl, xp: chips(player.xp) })),
      h('div', { class: 'xp-bar' }, fill)));
}

/** The language switch: flags in the top right corner, on top of every screen. */
function mountFlags() {
  const box = h('div', { class: 'lang-flags', role: 'radiogroup', 'aria-label': 'Language · Språk' },
    LANGS.map((l) => h('button', {
      class: 'lang-flag', type: 'button', role: 'radio', 'aria-label': l.name, title: l.name, lang: l.id,
      onClick: () => { click(); settings.set({ lang: l.id }); },
    }, h('img', { src: flagURL(l.id), alt: '' }))));
  // the game must not see these presses, nor lose the focus to them
  for (const type of ['pointerdown', 'mousedown', 'keydown', 'keyup']) {
    box.addEventListener(type, (e) => { e.stopPropagation(); if (type === 'mousedown') e.preventDefault(); });
  }
  const mark = () => { for (const b of box.children) b.setAttribute('aria-checked', String(b.lang === lang())); };
  onLangChange(mark);
  mark();
  document.body.append(box);
}

/** The language row of Settings: automatic, or a flag with the language's name. */
function langSetting() {
  const s = settings.get();
  return segmented([{ value: 'auto', label: t('look.langAuto') },
    ...LANGS.map((l) => ({ value: l.id, label: [h('img', { class: 'seg-flag', src: flagURL(l.id), alt: '' }), l.name] }))],
  s.lang || 'auto', (v) => { click(); settings.set({ lang: v }); }, 'seg-lang');
}

function showTitle() {
  music('menu');
  const s = settings.get();
  const last = s.lastGame;
  const buttons = [
    h('button', { class: 'btn btn-primary btn-xl', autofocus: true, onClick: () => { click(); showSetup(); } }, t('title.newGame')),
    last ? h('button', { class: 'btn btn-xl', onClick: () => { click(); startGame(last); } }, t('title.rematch'),
      h('small', {}, `${variantName(last.variant)} · ${getVenue(last.venue).short || getVenue(last.venue).name} · ${diffName(last.difficulty)}`)) : null,
    h('button', { class: 'btn', onClick: () => { click(); showScores(); } }, t('title.top10')),
    h('button', { class: 'btn', onClick: () => { click(); showSettings(); } }, t('title.settings')),
    h('button', { class: 'btn', onClick: () => { click(); showHelp(); } }, t('title.howTo')),
    canExit(info.exitUrl) ? h('button', { class: 'btn btn-ghost', onClick: () => exitGame(info.exitUrl) }, exitLabel()) : null,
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
      h('p', { class: 'tagline' }, t('title.tagline'))),
    h('nav', { class: 'title-menu' }, buttons),
    h('footer', { class: 'title-foot' }, t('title.foot', { version: info.version })));
  show('title', el, { handle: menuHandler(null), relang: showTitle });
}

function exitLabel() { return framed ? t('common.backToArcade') : t('common.exit'); }

/** Server items (variants, structures, modes) in the player's language, falling back to the server's text. */
function variantName(id, field = 'short') {
  const v = info.variants.find((x) => x.id === id);
  return itemText('variant', id, field, v ? v[field] : id);
}
function variantDesc(v) { return itemText('variant', v.id, 'desc', v.description); }
function diffName(id) { return difficultyName(info.difficulties.find((x) => x.id === id) || id); }

// ------------------------------------------------------------------ setup

function showSetup(prev = null) {
  const s = settings.get();
  const d = info.defaults;
  const cfg = prev || {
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

  const nameInput = h('input', { class: 'input', id: 'name', maxlength: '16', value: cfg.name, placeholder: t('setup.namePlaceholder'), autocomplete: 'nickname', spellcheck: 'false',
    onInput: (e) => { cfg.name = e.target.value; } });

  const venueDesc = h('p', { class: 'venue-desc' });
  const venueGrid = h('div', { class: 'venue-grid', role: 'radiogroup', 'aria-label': t('setup.venue') });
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

  const variantHint = h('p', { class: 'hint' });
  const structSeg = h('div');
  const renderVariant = () => {
    const v = info.variants.find((x) => x.id === cfg.variant);
    variantHint.textContent = variantDesc(v);
    if (!cfg.structure) cfg.structure = v.defaultStructure;
    structSeg.replaceChildren(segmented(info.structures.map((x) => ({ value: x.id, label: itemText('structure', x.id, 'name', x.name), hint: itemText('structure', x.id, 'desc', x.description) })), cfg.structure, (val) => { cfg.structure = val; click(); }));
  };
  const variantSeg = segmented(info.variants.map((v) => ({ value: v.id, label: variantName(v.id), hint: variantDesc(v) })), cfg.variant, (val) => {
    cfg.variant = val; cfg.structure = info.variants.find((x) => x.id === val).defaultStructure; click(); renderVariant();
  });
  renderVariant();

  const modeDesc = h('p', { class: 'hint' });
  const renderMode = () => { const m = info.modes.find((x) => x.id === cfg.mode); modeDesc.textContent = itemText('mode', m.id, 'desc', m.description); };
  const modeSeg = segmented(info.modes.map((m) => ({ value: m.id, label: itemText('mode', m.id, 'name', m.name) })), cfg.mode, (val) => { cfg.mode = val; click(); renderMode(); renderAdvanced(); });
  renderMode();

  const oppRow = h('div', { class: 'opp-row' });
  const renderOpp = () => {
    oppRow.replaceChildren(...[1, 2, 3, 4, 5].map((n) => h('button', { class: `opp-btn ${n === cfg.opponents ? 'on' : ''}`, 'aria-label': t('setup.opponentsN', { n }),
      onClick: () => { cfg.opponents = n; click(); renderOpp(); } },
    h('span', { class: 'opp-faces' }, info.characters.slice(0, n).map((c, i) => { const im = h('img', { src: avatarURL({ seed: ['lou', 'rouge', 'tony', 'ice', 'jake'][i] }), alt: '' }); im.style.setProperty('--i', i); return im; })),
    h('b', {}, String(n)))));
  };
  renderOpp();

  const diffSeg = segmented(info.difficulties.map((x) => ({ value: x.id, label: difficultyName(x), sub: t('setup.xpMult', { mult: num(x.mult) }) })), cfg.difficulty, (val) => { cfg.difficulty = val; click(); }, 'seg-diff');

  const adv = h('div', { class: 'adv-grid' });
  const field = (label, key, min, max, step = 1) => h('label', { class: 'field' }, h('span', {}, label),
    h('input', { class: 'input', type: 'number', min, max, step, value: cfg[key], onInput: (e) => { cfg[key] = Number(e.target.value); } }));
  const renderAdvanced = () => {
    adv.replaceChildren(
      field(t('setup.startingStack'), 'startingStack', 100, 10000000, 50),
      field(t('setup.smallBlind'), 'smallBlind', 1, 100000),
      field(t('setup.bigBlind'), 'bigBlind', 2, 200000),
      field(t('setup.ante'), 'ante', 0, 100000),
      cfg.mode === 'tournament' ? field(t('setup.handsPerLevel'), 'handsPerLevel', 1, 100) : null);
  };
  renderAdvanced();

  const go = async () => {
    // no typing needed (gamepads, TVs): an empty name plays as "Player"
    const name = (cfg.name || '').trim() || t('common.player');
    click();
    const game = { ...cfg, name };
    settings.set({ name, lastGame: game });
    startGame(game);
  };

  const el = h('div', { class: 'panel-screen setup' },
    h('header', { class: 'screen-head' },
      h('button', { class: 'btn btn-ghost back', onClick: () => showTitle() }, t('common.back')),
      h('h2', {}, t('setup.title'))),
    h('div', { class: 'setup-grid' },
      h('section', { class: 'card-panel span-2' }, h('h3', {}, t('setup.where')), venueGrid, venueDesc),
      h('section', { class: 'card-panel' }, h('h3', {}, t('setup.name')), nameInput,
        h('h3', {}, t('setup.opponents')), oppRow),
      h('section', { class: 'card-panel' }, h('h3', {}, t('setup.game')), variantSeg, variantHint, h('h3', {}, t('setup.betting')), structSeg),
      h('section', { class: 'card-panel' }, h('h3', {}, t('setup.mode')), modeSeg, modeDesc),
      h('section', { class: 'card-panel' }, h('h3', {}, t('setup.difficulty')), diffSeg,
        h('p', { class: 'hint' }, t('setup.diffHint'))),
      h('details', { class: 'card-panel span-2 adv' }, h('summary', {}, t('setup.stakes')), adv)),
    h('footer', { class: 'screen-foot' },
      h('button', { class: 'btn btn-primary btn-xl', onClick: go }, t('setup.go'))));
  show('setup', el, { handle: menuHandler(showTitle), relang: () => showSetup(cfg) });
  if (!cfg.name && !prev) setTimeout(() => nameInput.focus(), 60);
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
      if (e.status === 404) { toast(t('toast.expired'), 'error'); sessionStorage.removeItem(GAME_KEY); showTitle(); return; }
      toast(e.message, 'error');
      try { const g = await api.game(state.id); table.sync(g.state); state = g.state; } catch { /* ignore */ }
    } finally {
      pending = false;
    }
  };

  const confirmAllIn = (amount) => new Promise((resolve) => {
    if (!settings.get().confirmAllIn) { resolve(true); return; }
    modal({ title: t('allin.title'), body: h('p', {}, t('allin.body', { amount: chips(amount) })), dismissable: true,
      onClose: () => resolve(false),
      actions: [
        { label: t('allin.no'), onClick: (close) => { resolve(false); close(); } },
        { label: t('allin.yes'), primary: true, onClick: (close) => { resolve(true); close(); } }] });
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
      h('p', { class: 'hint' }, `${v.name} · ${itemText('variant', state.variant.id, 'name', state.variant.name)} · ${difficultyName(state.difficulty)}`),
      h('div', { class: 'pause-stats' },
        stat(t('pause.hand'), state.hand), stat(t('pause.chips'), chips(state.seats[0].stack)), stat(t('pause.handsWon'), state.handsWon), stat(t('pause.xp'), chips(state.xp))));
    menuOpen = modal({
      title: t('pause.title'), body, className: 'modal-pause', relang: openMenu,
      onClose: () => { menuOpen = null; },
      actions: [
        { label: t('pause.resume'), primary: true },
        { label: t('pause.settings'), onClick: (close) => { close(); showSettings(true); } },
        { label: t('pause.rankings'), onClick: (close) => { close(); showHelp(true); } },
        { label: cash ? t('pause.cashOut') : t('pause.leave'), className: 'btn-danger', onClick: (close) => { close(); leave(); } },
        canExit(info.exitUrl) ? { label: exitLabel(), className: 'btn-ghost', onClick: async (close) => {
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
      title: cash ? t('leave.cashTitle') : t('leave.tourTitle'), relang: leave,
      body: h('p', {}, cash ? t('leave.cashBody', { amount: chips(state.seats[0].stack) }) : t('leave.tourBody')),
      actions: [{ label: t('leave.stay') }, { label: cash ? t('leave.cashOut') : t('leave.leave'), primary: true, onClick: (close) => { close(); run(() => api.quit(state.id)); } }],
    });
  };

  let submission = null;
  const gameOver = async (st, again = false) => {
    sessionStorage.removeItem(GAME_KEY);
    const r = st.result;
    const won = r.outcome === 'won' || (r.outcome === 'cashout' && r.profit > 0);
    if (audio && !again) audio.sfx(won ? 'bigwin' : 'lose');
    const rankLine = h('p', { class: 'rank-line' }, t('over.submitting'));
    const best = handName(r.bestHandCode, r.bestHand);
    const body = h('div', { class: 'gameover' },
      h('div', { class: `go-medal ${won ? 'gold' : ''}` }, r.outcome === 'won' ? '🏆' : r.outcome === 'cashout' ? '💰' : '♠'),
      h('h3', {}, resultTitle(r, st.config.mode)),
      h('div', { class: 'go-score' }, h('small', {}, t('over.score')), h('b', {}, chips(r.score))),
      h('div', { class: 'pause-stats' },
        stat(t('over.handsPlayed'), r.hands), stat(t('over.handsWon'), r.handsWon), stat(t('over.biggestPot'), chips(r.biggestPot)),
        stat(r.outcome === 'cashout' ? t('over.profit') : t('over.finalChips'), chips(r.outcome === 'cashout' ? r.profit : r.finalStack)),
        best ? stat(t('over.bestHand'), best) : null, stat(t('over.xp'), chips(r.xp))),
      rankLine);
    modal({
      title: r.outcome === 'won' ? t('over.champion') : t('over.title'), body, dismissable: false, className: 'modal-gameover', relang: () => gameOver(st, true),
      actions: [
        { label: t('over.again'), primary: true, onClick: (close) => { close(); startGame(settings.get().lastGame || state.config); } },
        { label: t('over.top10'), onClick: (close) => { close(); showScores(st.config.difficulty); } },
        { label: t('over.menu'), onClick: (close) => { close(); showTitle(); } },
        canExit(info.exitUrl) ? { label: exitLabel(), className: 'btn-ghost', onClick: () => exitGame(info.exitUrl) } : null,
      ].filter(Boolean),
    });
    if (!st.submitted) {
      try {
        submission = submission || api.submit(st.id, st.config.name, r.score); // once, also when the language changes
        const sub = await submission;
        player = sub.player;
        rankLine.textContent = sub.rank > 0
          ? t('over.rank', { rank: sub.rank, difficulty: diffName(st.config.difficulty) }) + (sub.overallRank ? t('over.rankOverall', { rank: sub.overallRank }) : '') + t('over.rankEnd')
          : t('over.notRanked');
        if (sub.rank > 0 && sub.rank <= 10) { rankLine.classList.add('good'); if (audio && !again) audio.sfx('levelup'); }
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
    relang: () => table.relabel(),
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
  const list = h('div', { class: 'scores-list' }, h('p', { class: 'hint' }, t('common.loading')));
  const load = async (d) => {
    diff = d;
    try {
      const r = await api.scores(d, info.topN);
      if (!r.entries.length) { list.replaceChildren(h('p', { class: 'empty-note' }, t('scores.empty'))); return; }
      list.replaceChildren(h('ol', { class: 'scores' }, r.entries.map((e, i) => h('li', { class: `score-row ${i < 3 ? 'top' + (i + 1) : ''} ${settings.get().name && e.name.toLowerCase() === settings.get().name.toLowerCase() ? 'me' : ''}` },
        h('span', { class: 'sr-rank' }, i < 3 ? ['🥇', '🥈', '🥉'][i] : String(i + 1)),
        h('span', { class: 'sr-name' }, e.name, h('small', {}, t('scores.level', { title: titleOf(e.level || 1), level: e.level || 1 }))),
        h('span', { class: 'sr-detail' }, `${variantName(e.variant)} · ${diffName(e.difficulty)} · ${getVenue(e.venue).name}`,
          h('small', {}, `${resultTitle(e, e.mode, e.result)} · ${t('scores.hands', { n: e.hands })} · ${new Date(e.date).toLocaleDateString(locale())}`)),
        h('span', { class: 'sr-score' }, chips(e.score))))));
    } catch (e) { list.replaceChildren(h('p', { class: 'empty-note' }, e.message)); }
  };
  const tabs = segmented([{ value: 'all', label: t('scores.all') }, ...info.difficulties.map((d) => ({ value: d.id, label: difficultyName(d) }))], diff, (d) => { click(); load(d); }, 'seg-tabs');
  const el = h('div', { class: 'panel-screen scores-screen' },
    h('header', { class: 'screen-head' },
      h('button', { class: 'btn btn-ghost back', onClick: () => showTitle() }, t('common.back')),
      h('h2', {}, t('scores.title'))),
    h('div', { class: 'card-panel wide' }, tabs, list));
  show('scores', el, { handle: menuHandler(showTitle), relang: () => showScores(diff) });
  load(diff);
}

// ------------------------------------------------------------------ settings

function showSettings(fromGame = false, startTab = 'controls', reopen = null) {
  const back = () => {
    if (fromGame && prevTable) { const fn = prevTable; prevTable = null; fn(); } else showTitle();
  };
  let prevTable = reopen || (fromGame && screen && screen.reopen ? screen.reopen : null);
  const tabsEl = h('div', { class: 'settings-body' });
  const tabs = ['controls', 'cards', 'look', 'sound', 'play'];
  let tab = startTab;
  const render = () => {
    const fn = { controls: settingsControls, cards: settingsCards, look: settingsLook, sound: settingsSound, play: settingsPlay }[tab];
    tabsEl.replaceChildren(fn(render));
  };
  const seg = segmented(tabs.map((v) => ({ value: v, label: t(`settings.tab.${v}`) })), tab, (v) => { tab = v; click(); render(); }, 'seg-tabs');
  const el = h('div', { class: 'panel-screen settings-screen' },
    h('header', { class: 'screen-head' },
      h('button', { class: 'btn btn-ghost back', onClick: back }, fromGame ? t('common.backToTable') : t('common.back')),
      h('h2', {}, t('settings.title'))),
    h('div', { class: 'card-panel wide' },
      h('div', { class: 'settings-lang' }, h('h4', {}, t('look.language')), langSetting()),
      seg, tabsEl));
  // keep the running game alive while settings are shown
  if (fromGame && screen) { screen.destroy = null; }
  show('settings', el, { handle: menuHandler(back), relang: () => showSettings(fromGame, tab, prevTable) });
  render();
}

function settingsControls(rerender) {
  const s = settings.get();
  const groups = {};
  for (const a of settings.ACTIONS) (groups[a.group] = groups[a.group] || []).push(a);
  const rebind = async (a, slot, btnEl) => {
    btnEl.textContent = t('keys.press');
    btnEl.classList.add('listening');
    const code = await input.captureKey();
    const keys = { ...settings.get().keys };
    const list = [...(keys[a.id] || [])];
    if (code) {
      // a key belongs to one action per group
      for (const other of settings.ACTIONS) {
        if (other.id !== a.id && other.group === a.group || (other.group !== 'draw' && a.group !== 'draw' && other.id !== a.id)) {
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
    Object.entries(groups).map(([g, acts]) => h('div', { class: 'ctrl-group' }, h('h4', {}, t(`keys.group.${g}`)),
      acts.map((a) => h('div', { class: 'ctrl-row' }, h('span', {}, t(`keys.action.${a.id}`)),
        [0, 1].map((slot) => {
          const b = h('button', { class: 'key-btn', onClick: () => rebind(a, slot, b) }, settings.keyName((s.keys[a.id] || [])[slot]) || '—');
          return b;
        }))))),
    h('div', { class: 'ctrl-foot' },
      h('p', { class: 'hint' }, t('keys.hint')),
      h('button', { class: 'btn', onClick: () => { settings.resetKeys(); rerender(); toast(t('keys.resetDone')); } }, t('keys.reset'))));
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
    h('h4', {}, t('cards.faces')), fronts,
    h('h4', {}, t('cards.backs')), backs,
    h('div', { class: 'row' },
      h('button', { class: 'btn', onClick: () => file.click() }, t('cards.upload')), file,
      s.customBack ? h('button', { class: 'btn btn-ghost', onClick: () => { settings.set({ customBack: '', back: s.back === 'custom' ? 'crimson' : s.back }); rerender(); } }, t('cards.remove')) : null),
    h('p', { class: 'hint' }, t('cards.hint')));
}

function loadCustomBack(fileObj, rerender) {
  if (!fileObj) return;
  if (fileObj.size > 8 * 1024 * 1024) { toast(t('cards.tooLarge'), 'error'); return; }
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
      toast(t('cards.saved'), 'good');
    } catch { toast(t('cards.storeFailed'), 'error'); }
    rerender();
  };
  img.onerror = () => { URL.revokeObjectURL(url); toast(t('cards.notPicture'), 'error'); };
  img.src = url;
}

function settingsLook(rerender) {
  const s = settings.get();
  const themes = h('div', { class: 'theme-grid' }, settings.THEMES.map((th) => h('button', { class: `theme-tile ${s.theme === th.id ? 'on' : ''}`, 'data-preview': th.id, onClick: () => { settings.set({ theme: th.id }); click(); rerender(); } },
    h('span', { class: 'theme-sw' }, h('i', {}), h('i', {}), h('i', {})), h('b', {}, t(`theme.${th.id}.name`)), h('small', {}, t(`theme.${th.id}.desc`)))));
  const felts = h('div', { class: 'felt-row' }, settings.FELTS.map((f) => {
    const name = t(`felt.${f.id}`);
    const b = h('button', { class: `felt-sw ${s.felt === f.id ? 'on' : ''}`, title: name, 'aria-label': name, onClick: () => { settings.set({ felt: f.id }); click(); rerender(); } }, f.id === 'venue' ? t('look.feltAuto') : f.id === 'custom' ? '…' : '');
    if (f.felt) b.style.background = `radial-gradient(circle at 40% 35%, ${f.felt}, ${f.dark})`;
    if (f.id === 'custom') b.style.background = s.feltCustom;
    return b;
  }), s.felt === 'custom' ? h('input', { type: 'color', value: s.feltCustom, onInput: (e) => settings.set({ feltCustom: e.target.value }) }) : null);
  return h('div', { class: 'look-settings' },
    h('h4', {}, t('look.theme')), themes,
    h('h4', {}, t('look.felt')), felts,
    h('h4', {}, t('look.animation')),
    segmented(settings.SPEEDS.map((x) => ({ value: x.id, label: t(`speed.${x.id}`) })), s.speed, (v) => settings.set({ speed: v })),
    h('div', { class: 'toggles' },
      toggle(t('look.reduceMotion'), s.reduceMotion, (v) => settings.set({ reduceMotion: v }), t('look.reduceMotionHint')),
      toggle(t('look.largeText'), s.largeText, (v) => settings.set({ largeText: v })),
      toggle(t('look.hq'), s.bgQuality === 'high', (v) => settings.set({ bgQuality: v ? 'high' : 'low' }), t('look.hqHint'))));
}

function settingsSound() {
  const s = settings.get();
  const tracks = audio ? audio.musicTracks : [];
  return h('div', { class: 'sound-settings' },
    toggle(t('sound.on'), !s.muted, (v) => settings.set({ muted: !v }), t('sound.onHint')),
    slider({ label: t('sound.music'), value: s.music, onInput: (v) => settings.set({ music: v }) }),
    slider({ label: t('sound.effects'), value: s.sfx, onInput: (v) => { settings.set({ sfx: v }); if (audio) audio.sfx('chips', { amount: 0.4 }); } }),
    h('h4', {}, t('sound.music')),
    h('select', { class: 'input', onChange: (e) => { settings.set({ musicTrack: e.target.value }); music(e.target.value === 'venue' ? (currentVenue || 'menu') : e.target.value); } },
      h('option', { value: 'venue' }, t('sound.venue')),
      tracks.map((tr) => h('option', { value: tr.id }, t('sound.always', { track: tr.name }))),
      h('option', { value: 'off' }, t('sound.off'))),
    h('p', { class: 'hint' }, t('sound.hint')));
}

function settingsPlay() {
  const s = settings.get();
  return h('div', { class: 'play-settings' },
    h('h4', {}, t('play.next')),
    segmented([{ value: 0, label: t('play.press') }, { value: 2, label: t('play.auto2') }, { value: 4, label: t('play.auto4') }], s.autoDeal, (v) => settings.set({ autoDeal: v })),
    h('div', { class: 'toggles' },
      toggle(t('play.handHint'), s.handHint, (v) => settings.set({ handHint: v })),
      toggle(t('play.confirmAllIn'), s.confirmAllIn, (v) => settings.set({ confirmAllIn: v })),
      toggle(t('play.thinking'), s.thinking, (v) => settings.set({ thinking: v })),
      toggle(t('play.quips'), s.quips, (v) => settings.set({ quips: v }), t('play.quipsHint'))),
    h('h4', {}, t('play.player')),
    h('label', { class: 'field' }, h('span', {}, t('play.name')), h('input', { class: 'input', maxlength: 16, value: s.name, onChange: (e) => { settings.set({ name: e.target.value.trim() }); refreshProfile(e.target.value.trim()); } })));
}

// ------------------------------------------------------------------ help

function showHelp(overlay = false) {
  const hands = [
    ['royal', 'As Ks Qs Js Ts'], ['8', '9h 8h 7h 6h 5h'], ['7', 'Qc Qd Qh Qs 7d'], ['6', 'Kd Kh Ks 4c 4d'],
    ['5', 'Ad Jd 8d 6d 2d'], ['4', 'Tc 9d 8h 7s 6c'], ['3', '7c 7d 7s Kh 2d'], ['2', 'Jc Jh 4s 4d Ac'],
    ['1', 'Th Tc 9s 5d 3c'], ['0', 'Ah Jd 8c 5s 3h'],
  ].map(([k, cs]) => [t(`handCat.${k}`), cs, t(`handHelp.${k}`)]);
  const front = settings.get().front;
  const rank = h('ol', { class: 'ranks' }, hands.map(([n, cs, d]) => h('li', {},
    h('div', { class: 'rank-cards' }, cs.split(' ').map((c) => h('img', { src: cardURL(c, front), alt: c }))),
    h('div', {}, h('b', {}, n), h('small', {}, d)))));
  const variants = h('div', { class: 'variant-help' }, info.variants.map((v) => h('div', {}, h('b', {}, variantName(v.id, 'name')), h('p', {}, variantDesc(v)))));
  const keys = settings.get().keys;
  const k = (a) => settings.keyName((keys[a] || [])[0]);
  const howto = h('div', { class: 'howto' },
    h('p', {}, `${t('help.fold')} `, h('kbd', {}, k('fold')), ` · ${t('help.call')} `, h('kbd', {}, k('call')), ` · ${t('help.raise')} `, h('kbd', {}, k('raise')), ` · ${t('help.allin')} `, h('kbd', {}, k('allin')),
      ` · ${t('help.size')} `, h('kbd', {}, k('betUp')), h('kbd', {}, k('betDown')), ` · ${t('help.pot')} `, h('kbd', {}, k('betPot')), ` · ${t('help.menu')} `, h('kbd', {}, k('menu'))),
    h('p', {}, t('help.xp')));
  const body = h('div', { class: 'help' }, h('h4', {}, t('help.rankings')), rank, h('h4', {}, t('help.games')), variants, h('h4', {}, t('help.playing')), howto);
  if (overlay) {
    modal({ title: t('help.title'), body, className: 'modal-help', relang: () => showHelp(true), actions: [{ label: t('help.gotIt'), primary: true }] });
    return;
  }
  const el = h('div', { class: 'panel-screen help-screen' },
    h('header', { class: 'screen-head' },
      h('button', { class: 'btn btn-ghost back', onClick: () => showTitle() }, t('common.back')),
      h('h2', {}, t('help.title'))),
    h('div', { class: 'card-panel wide' }, body));
  show('help', el, { handle: menuHandler(showTitle), relang: () => showHelp() });
}

boot();
