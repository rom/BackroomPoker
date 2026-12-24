// Translations. t(key, params) looks a key up in the current language,
// falling back to English and then to the key itself. Dictionaries are
// plain objects with dotted keys (i18n/en.js, i18n/sv.js); "{name}" is a
// placeholder, and t('x', {n}) picks 'x.one' or 'x.other' when they exist.

import en from './i18n/en.js';
import sv from './i18n/sv.js';

const DICTS = { en, sv };

export const LANGS = [{ id: 'en', name: 'English' }, { id: 'sv', name: 'Svenska' }];

const params = new URLSearchParams(location.search);
const urlLang = DICTS[params.get('lang')] ? params.get('lang') : null;
const check = params.has('i18ncheck');

let cur = 'en';
let pref = 'auto'; // the player's setting: auto | en | sv
let operator = 'auto'; // the server's default (/api/info language), for browsers with neither
let urlWins = !!urlLang; // ?lang= holds until the player picks a language
const listeners = new Set();

/** The current language code ('en' or 'sv'). */
export function lang() { return cur; }

/** BCP 47 locale of the current language (for dates and numbers). */
export function locale() { return cur === 'sv' ? 'sv-SE' : 'en-US'; }

function resolve() {
  if (urlWins) return urlLang;
  if (DICTS[pref]) return pref;
  for (const l of navigator.languages || [navigator.language || '']) {
    if (/^sv\b/i.test(l)) return 'sv';
    if (/^en\b/i.test(l)) return 'en';
  }
  return DICTS[operator] ? operator : 'en';
}

function apply() {
  const next = resolve();
  const changed = next !== cur;
  cur = next;
  const root = document.documentElement;
  root.lang = cur;
  // texts painted by CSS (content:) read these custom properties
  root.style.setProperty('--t-swap', JSON.stringify(t('card.swap')));
  root.style.setProperty('--t-hidden', JSON.stringify(t('card.hidden')));
  if (changed) for (const fn of listeners) fn(cur);
}

/**
 * Set the player's preference ('auto', 'en' or 'sv'). An explicit choice
 * made in the game beats a ?lang= URL parameter; the initial call does not.
 */
export function setLang(code, fromPlayer = false) {
  pref = code || 'auto';
  if (fromPlayer) urlWins = false;
  apply();
}

/** The operator's default language from /api/info ('auto', 'en' or 'sv'). */
export function setOperatorDefault(code) {
  operator = code || 'auto';
  apply();
}

/** Call fn(lang) whenever the language changes. Returns an unsubscribe function. */
export function onLangChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

const plurals = {};
function pluralOf(n) {
  try {
    plurals[cur] = plurals[cur] || new Intl.PluralRules(locale());
    return plurals[cur].select(n);
  } catch { return n === 1 ? 'one' : 'other'; }
}

function lookup(key) {
  const d = DICTS[cur];
  if (key in d) return d[key];
  if (key in en) return en[key];
  return undefined;
}

/** True when the key exists (in any language). */
export function has(key) { return lookup(key) !== undefined; }

/** Translate a key. params fill {placeholders}; a numeric n picks a plural form. */
export function t(key, p) {
  let s;
  if (p && typeof p.n === 'number') s = lookup(`${key}.${pluralOf(p.n)}`) ?? lookup(`${key}.other`);
  if (s === undefined) s = lookup(key);
  if (s === undefined) {
    if (check) console.warn('i18n: unknown key', key);
    return key;
  }
  if (Array.isArray(s)) s = s[0];
  return p ? String(s).replace(/\{(\w+)\}/g, (m, name) => (name in p ? String(p[name]) : m)) : String(s);
}

/** Look a key up, or return fallback (e.g. text from the server) when it is missing. */
export function tOr(key, fallback, p) {
  return has(key) ? t(key, p) : (fallback ?? key);
}

/** One line of a list-valued key: list[n % list.length]. */
export function pick(key, n = 0) {
  const s = lookup(key);
  if (!Array.isArray(s) || !s.length) return s === undefined ? '' : String(s);
  return s[Math.abs(Math.floor(n)) % s.length];
}

/** Ordinal: 3 -> "3rd" / "3:e". */
export function ordinal(n) {
  if (cur === 'sv') {
    const v = n % 100;
    return n + ((v % 10 === 1 || v % 10 === 2) && v !== 11 && v !== 12 ? ':a' : ':e');
  }
  const s = ['th', 'st', 'nd', 'rd'], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

/** A decimal number in the current locale (0.5 -> "0,5" in Swedish). */
export function num(x, digits = 2) {
  try { return Number(x).toLocaleString(locale(), { maximumFractionDigits: digits }); } catch { return String(x); }
}

/** A whole number with thousands separators: "1,500" (en), "1 500" (sv, narrow no-break space). */
export function int(n) {
  n = Math.round(Number(n) || 0);
  const sv = cur === 'sv';
  const s = String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, sv ? '\u202F' : ',');
  return (n < 0 ? (sv ? '\u2212' : '-') : '') + s;
}

/** Join names: "A & B" / "A och B". */
export function joinNames(list) {
  if (list.length < 2) return list.join('');
  return list.slice(0, -1).join(', ') + t('list.and') + list[list.length - 1];
}

// ------------------------------------------------------------ poker words

/**
 * Describe a hand from its language-neutral code [cat, r1, r2]
 * (see HandValue.Code on the server). mid: the text goes inside a sentence.
 * Returns fallback (or '') when there is no usable code.
 */
export function handName(code, fallback = '', mid = false) {
  if (!Array.isArray(code) || code.length < 2) return fallback || '';
  const [cat, r1, r2] = code;
  let s;
  if (!r1 && !cat) s = t('hand.none');
  else if (cat === 8 && r1 === 14) s = t('hand.royal');
  else {
    const rk = (k, r) => (r >= 2 && r <= 14 ? t(`${k}.${r}`) : '');
    const p = { r: rk('rank', r1), rs: rk('ranks', r1), rs2: rk('ranks', r2), high: rk('rankHigh', r1) };
    s = t(`hand.${cat}`, p);
  }
  if (mid && t('hand.midLower') === '1' && !(cat === 8 && r1 === 14)) s = s.charAt(0).toLowerCase() + s.slice(1);
  return s;
}

const STREET_EN = {
  'Pre-flop': 0, Flop: 1, Turn: 2, River: 3, 'Before the draw': 0, 'After the draw': 1,
  'Third street': 0, 'Fourth street': 1, 'Fifth street': 2, 'Sixth street': 3, 'Seventh street': 4,
};

/** Name of a street by variant kind and index; falls back to the English name. */
export function streetName(kind, index, fallback = '') {
  let i = typeof index === 'number' ? index : STREET_EN[fallback];
  if (typeof i !== 'number') return fallback;
  return tOr(`street.${kind || 'board'}.${i}`, fallback);
}

/**
 * Text of an item the server describes by id (variant, structure, mode,
 * venue): kind.id.field, falling back to the server's own text.
 */
export function itemText(kind, id, field, fallback) {
  return tOr(`${kind}.${id}.${field}`, fallback);
}

/** Display name of a difficulty ({id, name} or an id). */
export function difficultyName(d) {
  const id = typeof d === 'string' ? d : d && d.id;
  return tOr(`difficulty.${id}`, (d && d.name) || id);
}

/**
 * Headline of a game result ({outcome, place, profit, title}) for a game in
 * mode ('tournament' | 'cash'). Falls back to the stored English title.
 */
export function resultTitle(r, mode, fallback) {
  const fb = fallback || (r && r.title) || '';
  if (!r || !r.outcome) return fb;
  switch (r.outcome) {
    case 'won': return t('result.won');
    case 'busted':
      return mode !== 'cash' && r.place > 0 ? t('result.bustedPlace', { place: ordinal(r.place) }) : t('result.busted');
    case 'cashout': return r.profit > 0 ? t('result.cashoutProfit', { profit: int(r.profit) }) : t('result.cashout');
    case 'quit': return t('result.quit');
    default: return fb;
  }
}

// ------------------------------------------------------------ dev check

if (check) {
  const missing = Object.keys(en).filter((k) => !(k in sv));
  const extra = Object.keys(sv).filter((k) => !(k in en));
  console.info(`i18n check: ${missing.length} keys missing from sv${missing.length ? ':' : '.'}`, missing.length ? missing : '');
  if (extra.length) console.info('i18n check: keys in sv but not in en:', extra);
}

apply();
