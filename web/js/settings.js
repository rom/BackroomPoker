// Player settings, stored in localStorage: key bindings, look, cards,
// sound and gameplay options. Display names live in the i18n
// dictionaries (keys.action.<id>, keys.group.<group>, theme.<id>.name ...).

import { t } from './i18n.js';

const KEY = 'backroompoker.settings.v1';

/** Bindable actions and their default keys (KeyboardEvent.code). */
export const ACTIONS = [
  { id: 'fold', group: 'table', keys: ['KeyF'] },
  { id: 'call', group: 'table', keys: ['KeyC'] },
  { id: 'raise', group: 'table', keys: ['KeyR'] },
  { id: 'allin', group: 'table', keys: ['KeyA'] },
  { id: 'betUp', group: 'table', keys: ['ArrowUp', 'Equal'] },
  { id: 'betDown', group: 'table', keys: ['ArrowDown', 'Minus'] },
  { id: 'betPot', group: 'table', keys: ['KeyT'] },
  { id: 'left', group: 'nav', keys: ['ArrowLeft'] },
  { id: 'right', group: 'nav', keys: ['ArrowRight'] },
  { id: 'confirm', group: 'nav', keys: ['Space', 'Enter'] },
  { id: 'menu', group: 'nav', keys: ['Escape', 'KeyP'] },
  { id: 'draw1', group: 'draw', keys: ['Digit1'] },
  { id: 'draw2', group: 'draw', keys: ['Digit2'] },
  { id: 'draw3', group: 'draw', keys: ['Digit3'] },
  { id: 'draw4', group: 'draw', keys: ['Digit4'] },
  { id: 'draw5', group: 'draw', keys: ['Digit5'] },
  { id: 'drawGo', group: 'draw', keys: ['KeyD'] },
  { id: 'help', group: 'other', keys: ['KeyH'] },
  { id: 'music', group: 'other', keys: ['KeyM'] },
  { id: 'fullscreen', group: 'other', keys: ['KeyG'] },
  { id: 'speed', group: 'other', keys: ['ShiftLeft'] },
];

export const THEMES = [
  { id: 'gold' },
  { id: 'velvet' },
  { id: 'neon' },
  { id: 'royal' },
  { id: 'emerald' },
  { id: 'paper' },
  { id: 'contrast' },
];

export const FELTS = [
  { id: 'venue' },
  { id: 'green', felt: '#1f6b3e', dark: '#0c3a20' },
  { id: 'blue', felt: '#1d4f86', dark: '#0b2445' },
  { id: 'red', felt: '#8a2230', dark: '#420c15' },
  { id: 'purple', felt: '#5b2a86', dark: '#2a0f45' },
  { id: 'teal', felt: '#146a6a', dark: '#063434' },
  { id: 'black', felt: '#2a2a2e', dark: '#0d0d10' },
  { id: 'custom' },
];

export const SPEEDS = [
  { id: 'slow', mult: 1.5 },
  { id: 'normal', mult: 1 },
  { id: 'fast', mult: 0.55 },
  { id: 'turbo', mult: 0.25 },
];

export function defaults() {
  const keys = {};
  for (const a of ACTIONS) keys[a.id] = [...a.keys];
  return {
    name: '',
    lang: 'auto', // auto | en | sv
    keys,
    theme: 'gold',
    felt: 'venue',
    feltCustom: '#1f6b3e',
    front: 'classic',
    back: 'crimson',
    customBack: '',
    speed: 'normal',
    reduceMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
    bgQuality: 'high',
    largeText: false,
    music: 0.55,
    sfx: 0.8,
    muted: false,
    musicTrack: 'venue',
    autoDeal: 0, // seconds, 0 = press to deal
    confirmAllIn: true,
    handHint: true,
    quips: true,
    thinking: true,
    lastGame: null,
  };
}

let state = load();
const listeners = new Set();

function load() {
  const d = defaults();
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (raw && typeof raw === 'object') {
      const s = { ...d, ...raw, keys: { ...d.keys, ...(raw.keys || {}) } };
      for (const a of ACTIONS) if (!Array.isArray(s.keys[a.id])) s.keys[a.id] = [...a.keys];
      return s;
    }
  } catch { /* corrupted: start fresh */ }
  return d;
}

export function get() { return state; }

export function set(patch) {
  state = { ...state, ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* quota or private mode */ }
  for (const fn of listeners) fn(state, patch);
}

export function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

export function resetKeys() {
  set({ keys: defaults().keys });
}

/** Map of KeyboardEvent.code -> [action ids]. */
export function keyMap() {
  const m = new Map();
  for (const [id, codes] of Object.entries(state.keys)) {
    for (const c of codes) {
      if (!m.has(c)) m.set(c, []);
      m.get(c).push(id);
    }
  }
  return m;
}

/** Human readable name of a key code. */
export function keyName(code) {
  if (!code) return '—';
  const named = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
    Equal: '=', Minus: '-', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'",
    Comma: ',', Period: '.', Slash: '/', Backslash: '\\', Backquote: '`' };
  const words = ['Space', 'Enter', 'Escape', 'ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight', 'Backspace', 'Tab'];
  if (words.includes(code)) return t('key.' + code);
  if (named[code]) return named[code];
  let m = /^Key([A-Z])$/.exec(code); if (m) return m[1];
  m = /^Digit(\d)$/.exec(code); if (m) return m[1];
  m = /^Numpad(.+)$/.exec(code); if (m) return t('key.numpad', { key: m[1] });
  return code;
}

export function speedMult() {
  const s = SPEEDS.find((x) => x.id === state.speed) || SPEEDS[1];
  return state.reduceMotion ? Math.min(s.mult, 0.6) : s.mult;
}
