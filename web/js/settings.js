// Player settings, stored in localStorage: key bindings, look, cards,
// sound and gameplay options.

const KEY = 'backroompoker.settings.v1';

/** Bindable actions and their default keys (KeyboardEvent.code). */
export const ACTIONS = [
  { id: 'fold', label: 'Fold', group: 'Table', keys: ['KeyF'] },
  { id: 'call', label: 'Check / Call', group: 'Table', keys: ['KeyC'] },
  { id: 'raise', label: 'Bet / Raise', group: 'Table', keys: ['KeyR'] },
  { id: 'allin', label: 'All in', group: 'Table', keys: ['KeyA'] },
  { id: 'betUp', label: 'Increase bet', group: 'Table', keys: ['ArrowUp', 'Equal'] },
  { id: 'betDown', label: 'Decrease bet', group: 'Table', keys: ['ArrowDown', 'Minus'] },
  { id: 'betPot', label: 'Bet the pot', group: 'Table', keys: ['KeyT'] },
  { id: 'left', label: 'Previous button', group: 'Navigation', keys: ['ArrowLeft'] },
  { id: 'right', label: 'Next button', group: 'Navigation', keys: ['ArrowRight'] },
  { id: 'confirm', label: 'Confirm / deal next hand', group: 'Navigation', keys: ['Space', 'Enter'] },
  { id: 'menu', label: 'Pause menu / back', group: 'Navigation', keys: ['Escape', 'KeyP'] },
  { id: 'draw1', label: 'Draw: toggle card 1', group: 'Draw poker', keys: ['Digit1'] },
  { id: 'draw2', label: 'Draw: toggle card 2', group: 'Draw poker', keys: ['Digit2'] },
  { id: 'draw3', label: 'Draw: toggle card 3', group: 'Draw poker', keys: ['Digit3'] },
  { id: 'draw4', label: 'Draw: toggle card 4', group: 'Draw poker', keys: ['Digit4'] },
  { id: 'draw5', label: 'Draw: toggle card 5', group: 'Draw poker', keys: ['Digit5'] },
  { id: 'drawGo', label: 'Draw: exchange cards', group: 'Draw poker', keys: ['KeyD'] },
  { id: 'help', label: 'Hand rankings', group: 'Other', keys: ['KeyH'] },
  { id: 'music', label: 'Music on/off', group: 'Other', keys: ['KeyM'] },
  { id: 'fullscreen', label: 'Full screen', group: 'Other', keys: ['KeyG'] },
  { id: 'speed', label: 'Hurry animations', group: 'Other', keys: ['ShiftLeft'] },
];

export const THEMES = [
  { id: 'gold', name: 'Gilded Noir', desc: 'Black lacquer and gold leaf' },
  { id: 'velvet', name: 'Red Velvet', desc: 'Deep crimson and brass' },
  { id: 'neon', name: 'Neon Nights', desc: 'Vegas after midnight' },
  { id: 'royal', name: 'Royal Blue', desc: 'Navy and silver' },
  { id: 'emerald', name: 'Emerald Club', desc: 'Green leather and cream' },
  { id: 'paper', name: 'Ivory', desc: 'Light, calm and classic' },
  { id: 'contrast', name: 'High Contrast', desc: 'Maximum legibility' },
];

export const FELTS = [
  { id: 'venue', name: 'Venue default' },
  { id: 'green', name: 'Casino green', felt: '#1f6b3e', dark: '#0c3a20' },
  { id: 'blue', name: 'Midnight blue', felt: '#1d4f86', dark: '#0b2445' },
  { id: 'red', name: 'Burgundy', felt: '#8a2230', dark: '#420c15' },
  { id: 'purple', name: 'Royal purple', felt: '#5b2a86', dark: '#2a0f45' },
  { id: 'teal', name: 'Teal', felt: '#146a6a', dark: '#063434' },
  { id: 'black', name: 'Black', felt: '#2a2a2e', dark: '#0d0d10' },
  { id: 'custom', name: 'Custom colour' },
];

export const SPEEDS = [
  { id: 'slow', label: 'Relaxed', mult: 1.5 },
  { id: 'normal', label: 'Normal', mult: 1 },
  { id: 'fast', label: 'Fast', mult: 0.55 },
  { id: 'turbo', label: 'Turbo', mult: 0.25 },
];

export function defaults() {
  const keys = {};
  for (const a of ACTIONS) keys[a.id] = [...a.keys];
  return {
    name: '',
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
  const named = { Space: 'Space', Enter: 'Enter', Escape: 'Esc', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
    ShiftLeft: 'L-Shift', ShiftRight: 'R-Shift', ControlLeft: 'L-Ctrl', ControlRight: 'R-Ctrl', AltLeft: 'L-Alt', AltRight: 'R-Alt',
    Backspace: 'Backspace', Tab: 'Tab', Equal: '=', Minus: '-', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'",
    Comma: ',', Period: '.', Slash: '/', Backslash: '\\', Backquote: '`' };
  if (named[code]) return named[code];
  let m = /^Key([A-Z])$/.exec(code); if (m) return m[1];
  m = /^Digit(\d)$/.exec(code); if (m) return m[1];
  m = /^Numpad(.+)$/.exec(code); if (m) return 'Num ' + m[1];
  return code;
}

export function speedMult() {
  const s = SPEEDS.find((x) => x.id === state.speed) || SPEEDS[1];
  return state.reduceMotion ? Math.min(s.mult, 0.6) : s.mult;
}
