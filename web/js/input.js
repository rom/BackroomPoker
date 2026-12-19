// Keyboard and gamepad input. Keys are mapped to actions through the
// player's bindings (settings.js); the active screen receives actions.

import * as settings from './settings.js';
import { navigate, topModal } from './ui.js';

let handler = null; // (action, event) => boolean handled
let capture = null; // key capture for rebinding

/** Set the active screen's action handler. */
export function setHandler(fn) { handler = fn; }

/** Capture the next key press (for rebinding). Resolves with the code or null (Esc). */
export function captureKey() {
  return new Promise((resolve) => { capture = resolve; });
}

function dispatch(action, e) {
  const m = topModal();
  if (m) {
    // modals: navigation and escape only
    if (action === 'menu' && m.dismissable) { m.close(); return true; }
    if (['left', 'right', 'betUp', 'betDown'].includes(action)) {
      navigate({ left: 'left', right: 'right', betUp: 'up', betDown: 'down' }[action], m.el);
      return true;
    }
    if (action === 'confirm' && document.activeElement && m.el.contains(document.activeElement)) {
      if (e && e.code === 'Space' && document.activeElement.tagName === 'INPUT') return false;
      document.activeElement.click();
      return true;
    }
    return false;
  }
  return handler ? handler(action, e) === true : false;
}

window.addEventListener('keydown', (e) => {
  if (capture) {
    e.preventDefault();
    const c = capture;
    capture = null;
    c(e.code === 'Escape' ? null : e.code);
    return;
  }
  const t = e.target;
  const typing = t && (t.tagName === 'INPUT' && !['range', 'checkbox', 'radio', 'button'].includes(t.type) || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT');
  if (typing && e.code !== 'Escape' && e.code !== 'Enter') return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const actions = settings.keyMap().get(e.code) || [];
  for (const a of actions) {
    if (dispatch(a, e)) {
      e.preventDefault();
      return;
    }
  }
}, true);

// --- gamepad -----------------------------------------------------------------

const PAD = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, select: 8, start: 9, up: 12, down: 13, left: 14, right: 15 };
const PAD_ACTIONS = {
  a: 'confirm', b: 'menu', x: 'fold', y: 'call', lb: 'betDown', rb: 'betUp', lt: 'allin', rt: 'raise',
  start: 'menu', select: 'help', up: 'betUp', down: 'betDown', left: 'left', right: 'right',
};
const prev = {};
const repeatAt = {};
let padOn = false;

function pollPads(t) {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const p of pads) {
    if (!p || !p.connected) continue;
    padOn = true;
    const axes = p.axes || [];
    const stick = {
      left: axes[0] < -0.55, right: axes[0] > 0.55, up: axes[1] < -0.55, down: axes[1] > 0.55,
    };
    for (const [name, idx] of Object.entries(PAD)) {
      const b = p.buttons[idx];
      const down = !!(b && (b.pressed || b.value > 0.6)) || !!stick[name];
      const key = p.index + ':' + name;
      if (down && !prev[key]) {
        dispatch(PAD_ACTIONS[name], null);
        repeatAt[key] = t + 380;
      } else if (down && ['up', 'down', 'left', 'right', 'lb', 'rb'].includes(name) && t > repeatAt[key]) {
        dispatch(PAD_ACTIONS[name], null);
        repeatAt[key] = t + 110;
      }
      prev[key] = down;
    }
  }
  requestAnimationFrame(pollPads);
}

window.addEventListener('gamepadconnected', () => { if (!padOn) { padOn = true; } });
requestAnimationFrame(pollPads);

/** Programmatically fire an action (on-screen buttons). */
export function fire(action) { return dispatch(action, null); }
