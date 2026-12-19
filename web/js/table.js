// The poker table: layout, rendering and animation of game events.
//
// Positions are declarative: every card, chip pile and marker has a slot,
// layout() computes the pixel position of every slot for the current
// screen size, and CSS transitions animate elements between slots. Events
// from the server are replayed one after another by play(); sync() then
// makes the DOM match the authoritative state exactly.

import { h, $, $$, sleep, chips, countTo } from './ui.js';
import { cardURL, backURL } from './cards.js';
import { avatarURL } from './avatars.js';
import { chipPile } from './chips.js';
import * as settings from './settings.js';
import { t, tOr, pick, ordinal, handName, streetName, joinNames, itemText, difficultyName, resultTitle } from './i18n.js';

const TITLES = 11; // level.title.0 (Fish) .. level.title.10 (Poker God)
export const levelXP = (l) => 50 * l * (l - 1);
export const levelOf = (xp) => { let l = 1; while (levelXP(l + 1) <= xp && l < 999) l++; return l; };
export const titleOf = (l) => t(`level.title.${Math.max(0, Math.min(TITLES - 1, Math.floor((l - 1) / 3)))}`);

// playing styles as the server words them -> i18n keys
const STYLE_KEY = { 'Tight-aggressive': 'tag', Rock: 'rock', 'Loose-aggressive': 'lag', 'Calling station': 'station' };

export class Table {
  /**
   * @param {HTMLElement} root  container (the table screen)
   * @param {object} o  { audio, venue, onAction(kind, amount), onNext(), onDraw(discards), onMenu(), onHelp() }
   */
  constructor(root, o) {
    this.root = root;
    this.o = o;
    this.audio = o.audio;
    this.state = null;
    this.player = null;
    this.cards = new Map(); // key -> {el, code, owner, idx}
    this.bets = new Map(); // seat -> el
    this.seatEls = [];
    this.busy = false;
    this.hurry = false;
    this.selected = new Set(); // draw: card indexes to exchange
    this.focusIdx = 1;
    this.raiseTo = 0;
    this.geo = null;
    this.live = new Set(); // elements whose text is re-worded on a language change
    this.build();
    this.ro = new ResizeObserver(() => this.layout(true));
    this.ro.observe(this.stage);
    this.unsub = settings.onChange((s, patch) => {
      if ('front' in patch || 'back' in patch || 'customBack' in patch) this.refreshArt();
      if ('felt' in patch || 'feltCustom' in patch) this.applyFelt();
      if ('handHint' in patch) this.renderBar();
    });
  }

  destroy() {
    this.ro.disconnect();
    this.unsub();
    clearTimeout(this.autoTimer);
    clearInterval(this.autoTick);
  }

  // ---------------------------------------------------------------- building

  build() {
    this.hud = h('header', { class: 'hud' },
      h('div', { class: 'hud-left' },
        h('div', { class: 'hud-venue' }),
        h('div', { class: 'hud-game' })),
      h('div', { class: 'hud-mid' },
        h('div', { class: 'hud-blinds' }),
        h('div', { class: 'hud-level' })),
      h('div', { class: 'hud-right' },
        h('div', { class: 'xp' },
          h('div', { class: 'xp-badge' }, h('span', { class: 'xp-lvl' }, '1')),
          h('div', { class: 'xp-body' },
            h('div', { class: 'xp-title' }),
            h('div', { class: 'xp-bar' }, h('div', { class: 'xp-fill' })),
            h('div', { class: 'xp-num' }))),
        h('button', { class: 'icon-btn hud-help', onClick: () => this.o.onHelp() }, '?'),
        h('button', { class: 'icon-btn hud-menu', onClick: () => this.o.onMenu() },
          h('span', { class: 'burger' }))));
    this.felt = h('div', { class: 'felt-wrap' },
      h('div', { class: 'rail' }),
      h('div', { class: 'felt' },
        h('div', { class: 'felt-line' }),
        h('div', { class: 'felt-logo' }, h('span', {}, 'Backroom'), h('b', {}, 'Poker')),
        h('div', { class: 'felt-sub' })));
    this.layer = h('div', { class: 'layer' });
    this.shoe = h('div', { class: 'shoe' }, h('img', { alt: '' }), h('img', { alt: '' }), h('img', { alt: '' }));
    this.button = h('div', { class: 'dealer-btn' }, 'D');
    this.pot = h('div', { class: 'pot' }, h('div', { class: 'pot-pile' }), h('div', { class: 'pot-amt' }));
    this.streetLabel = h('div', { class: 'street-label' });
    this.banner = h('div', { class: 'banner' });
    this.layer.append(this.shoe, this.pot, this.streetLabel, this.button);
    this.stage = h('div', { class: 'stage', onClick: () => { if (this.busy) this.hurry = true; } }, this.felt, this.layer, this.banner);
    this.bar = h('footer', { class: 'actionbar' });
    this.root.append(this.hud, this.stage, this.bar);
    this.refreshArt();
    this.labelChrome();
  }

  /** Titles and labels of the fixed parts of the table. */
  labelChrome() {
    $('.xp', this.hud).title = t('hud.experience');
    const help = $('.hud-help', this.hud);
    help.title = t('hud.help');
    help.setAttribute('aria-label', t('hud.helpLabel'));
    const menu = $('.hud-menu', this.hud);
    menu.title = t('hud.menu');
    menu.setAttribute('aria-label', t('hud.menuLabel'));
    this.button.title = t('hud.dealer');
  }

  /**
   * Re-word everything after the language changed: HUD, seats, labels that
   * were set by events, and the action bar. The game itself is untouched.
   */
  relabel() {
    if (!this.state) return;
    this.labelChrome();
    if (this.venue) this.setVenue(this.venue);
    this.state.seats.forEach((s, i) => { if (this.seatEls[i]) this.fillSeat(this.seatEls[i], s); });
    for (const el of this.live) {
      if (!el.isConnected) { this.live.delete(el); continue; }
      el.textContent = el.i18n();
    }
    this.pot.dataset.amount = '';
    this.setPot(this.state.pot);
    for (const [i, el] of this.bets) { el.dataset.amount = ''; this.setBet(i, this.state.seats[i].bet, true); }
    this.renderHud();
    this.renderXP(false);
    if (!this.busy) this.renderBar();
  }

  /** Set an element's text from fn() and re-run fn when the language changes. */
  tx(el, fn) {
    el.i18n = fn;
    el.textContent = fn();
    if (fn() === '') this.live.delete(el); else this.live.add(el);
  }

  setVenue(v) {
    this.venue = v;
    $('.hud-venue', this.hud).textContent = itemText('venue', v.id, 'name', v.name);
    this.applyFelt();
  }

  applyFelt() {
    const s = settings.get();
    const v = this.venue || {};
    let felt = v.felt || '#1f6b3e', dark = v.feltDark || '#0c3a20';
    const f = settings.FELTS.find((x) => x.id === s.felt);
    if (f && f.felt) { felt = f.felt; dark = f.dark; }
    if (s.felt === 'custom') { felt = s.feltCustom; dark = shade(s.feltCustom, -0.55); }
    this.stage.style.setProperty('--felt', felt);
    this.stage.style.setProperty('--felt-dark', dark);
    this.stage.style.setProperty('--rail', v.rail || '#4a2a16');
    this.stage.style.setProperty('--rail-dark', v.railDark || '#1e0f06');
    this.stage.style.setProperty('--venue-accent', v.accent || '#c9a24a');
  }

  refreshArt() {
    const s = settings.get();
    const back = backURL(s.back, { accent: (this.venue && this.venue.accent) || '#c9a24a', customDataURL: s.customBack });
    this.backSrc = back;
    for (const img of $$('img', this.shoe)) img.src = back;
    for (const c of this.cards.values()) {
      $('.card-back', c.el).src = back;
      if (c.code && c.code !== 'XX') $('.card-face', c.el).src = cardURL(c.code, s.front);
    }
  }

  // ---------------------------------------------------------------- geometry

  layout(instant = false) {
    const W = this.stage.clientWidth, H = this.stage.clientHeight;
    if (!W || !H) return;
    const portrait = H > W * 1.05;
    const n = this.state ? this.state.seats.length : 6;
    let tw, th, cx, cy;
    if (portrait) {
      tw = W * 0.84;
      th = Math.min(H * 0.66, tw * 1.55);
      cx = W / 2; cy = H * 0.43;
    } else {
      tw = Math.min(W * 0.72, H * 1.62);
      th = Math.min(H * 0.64, tw * 0.52);
      cx = W / 2; cy = H * 0.45;
    }
    const kind = this.state ? this.state.variant.kind : 'board';
    let bcw = portrait ? Math.min(tw * 0.15, th * 0.11) : Math.min(tw * 0.085, th * 0.2);
    const humanCount = this.state ? Math.max(2, this.state.variant.holeCards) : 2;
    let hcw = bcw * (portrait ? 1.45 : 1.3);
    const humanSpread = humanCount > 4 ? 0.56 : 0.66;
    // the human's hand must fit the width
    const maxHand = Math.min(W * 0.92, portrait ? W : tw * 0.8);
    if (hcw * (1 + humanSpread * (humanCount - 1)) > maxHand) hcw = maxHand / (1 + humanSpread * (humanCount - 1));
    const aiw = bcw * (portrait ? 0.62 : 0.7) * (kind === 'stud' ? 0.9 : 1);
    const unit = Math.max(9, Math.min(W, H * 1.4) / 62);
    this.geo = { W, H, portrait, tw, th, cx, cy, rx: tw / 2, ry: th / 2, bcw, hcw, aiw, humanSpread, unit, n };
    this.stage.style.setProperty('--u', unit + 'px');
    this.stage.style.setProperty('--bcw', bcw + 'px');
    Object.assign(this.felt.style, { left: (cx - tw / 2) + 'px', top: (cy - th / 2) + 'px', width: tw + 'px', height: th + 'px' });
    if (instant) this.stage.classList.add('no-anim');
    this.placeAll();
    if (instant) requestAnimationFrame(() => requestAnimationFrame(() => this.stage.classList.remove('no-anim')));
  }

  /** Angle (radians, screen coordinates) of a seat around the table. */
  seatAngle(i) {
    const n = this.geo.n;
    const deg = 90 + (i * 360) / n;
    return (deg * Math.PI) / 180;
  }

  seatPos(i) {
    const g = this.geo;
    if (i === 0) {
      const y = g.H - g.hcw * 0.7 - g.unit * 0.6;
      const handW = g.hcw * (1 + g.humanSpread * (Math.max(2, this.state ? this.state.seats[0].cards.length || this.state.variant.holeCards : 2) - 1));
      let x = g.cx - handW / 2 - g.unit * 7.5;
      if (g.portrait || x < g.unit * 6) x = Math.max(g.unit * 6.2, g.cx - g.tw * 0.36);
      const py = g.portrait ? y - g.hcw * 1.05 : y;
      return { x, y: py, cardsX: g.cx, cardsY: y };
    }
    const a = this.seatAngle(i);
    let x = g.cx + Math.cos(a) * g.rx * 1.04;
    let y = g.cy + Math.sin(a) * g.ry * 1.07;
    const m = g.unit * 5.5;
    x = Math.max(m, Math.min(g.W - m, x));
    y = Math.max(g.unit * 4.2, Math.min(g.H - g.unit * 4, y));
    // cards sit between the seat and the centre
    const cx = g.cx + Math.cos(a) * g.rx * 0.7;
    const cy = g.cy + Math.sin(a) * g.ry * 0.68;
    return { x, y, cardsX: cx, cardsY: cy };
  }

  betPos(i) {
    const g = this.geo;
    if (i === 0) return { x: g.cx - g.rx * (g.portrait ? 0.3 : 0.22), y: g.cy + g.ry * (g.portrait ? 0.5 : 0.6) };
    const a = this.seatAngle(i);
    return { x: g.cx + Math.cos(a) * g.rx * 0.5, y: g.cy + Math.sin(a) * g.ry * 0.42 };
  }

  buttonPos(i) {
    const g = this.geo;
    const a = this.seatAngle(i) + (i === 0 ? -0.5 : 0.32);
    return { x: g.cx + Math.cos(a) * g.rx * 0.62, y: g.cy + Math.sin(a) * g.ry * 0.62 };
  }

  potPos() {
    const g = this.geo;
    // with an even seat count a player sits at the top centre and their
    // cards come down there, so the pot goes below the board instead
    if (g.n % 2 === 0) return { x: g.cx, y: g.cy + g.bcw * 1.75 };
    return { x: g.cx, y: g.cy - g.bcw * 1.05 };
  }

  shoePos() {
    // the dealer's deck sits in the gap between seats closest to the top
    const g = this.geo;
    const n = g.n;
    let best = 0, bestD = Infinity;
    for (let k = 0; k < n; k++) {
      const deg = 90 + (k + 0.5) * 360 / n;
      const d = Math.abs(((deg - 270) % 360 + 540) % 360 - 180);
      if (d < bestD) { bestD = d; best = deg; }
    }
    const a = best * Math.PI / 180;
    // keep clear of the pot, which sits at the top centre
    const shift = Math.abs(Math.cos(a)) < 0.35 ? g.rx * 0.3 : 0;
    const y = Math.sin(a) < -0.3 ? g.cy - g.ry * 0.6 : g.cy + Math.sin(a) * g.ry * 0.58;
    return { x: g.cx + Math.cos(a) * g.rx * 0.6 + shift, y };
  }

  boardPos(i) {
    const g = this.geo;
    const gap = g.bcw * 1.1;
    return { x: g.cx + (i - 2) * gap, y: g.cy + g.bcw * 0.15, r: 0, w: g.bcw };
  }

  /** Position of the k-th card of seat i (out of count). */
  cardPos(i, k, count, up) {
    const g = this.geo;
    const p = this.seatPos(i);
    if (i === 0) {
      const sp = g.hcw * g.humanSpread;
      const off = (k - (count - 1) / 2);
      let lift = this.selected.has(k) ? -g.hcw * 0.32 : 0;
      // stud: your face-down cards stand a little higher than the open ones
      if (this.state && this.state.variant.kind === 'stud' && this.state.seats[0].up && this.state.seats[0].up[k] === false) lift -= g.hcw * 0.14;
      return { x: p.cardsX + off * sp, y: p.cardsY + Math.abs(off) * g.hcw * 0.04 + lift, r: off * (count > 4 ? 2.5 : 4), w: g.hcw };
    }
    const kind = this.state.variant.kind;
    const w = g.aiw;
    const sp = kind === 'stud' ? w * 0.42 : (count > 2 ? w * 0.3 : w * 0.38);
    const off = (k - (count - 1) / 2);
    const tilt = kind === 'stud' ? 0 : off * 6;
    return { x: p.cardsX + off * sp, y: p.cardsY + (kind === 'stud' && !up ? -w * 0.12 : 0), r: tilt, w };
  }

  placeAll() {
    if (!this.state) return;
    const s = this.state;
    s.seats.forEach((seat, i) => {
      const el = this.seatEls[i];
      if (!el) return;
      const p = this.seatPos(i);
      place(el, p.x, p.y);
      el.classList.toggle('seat-top', p.y < this.geo.cy - this.geo.ry * 0.5);
      el.classList.toggle('seat-left', p.x < this.geo.cx - this.geo.rx * 0.5);
      el.classList.toggle('seat-right', p.x > this.geo.cx + this.geo.rx * 0.5);
    });
    for (const c of this.cards.values()) this.placeCard(c);
    for (const [i, el] of this.bets) { const p = this.betPos(i); place(el, p.x, p.y); }
    const pp = this.potPos(); place(this.pot, pp.x, pp.y);
    const sp = this.shoePos(); place(this.shoe, sp.x, sp.y);
    this.shoe.style.setProperty('--w', this.geo.aiw * 0.95 + 'px');
    const sl = this.boardPos(0); place(this.streetLabel, this.geo.cx, sl.y + this.geo.bcw * 0.95);
    if (s.dealer >= 0 && s.dealer < s.seats.length) { const b = this.buttonPos(s.dealer); place(this.button, b.x, b.y); }
    for (const b of $$('.bubble', this.layer)) this.placeBubble(b);
  }

  placeCard(c) {
    let p;
    if (c.owner === 'board') p = this.boardPos(c.idx);
    else if (c.owner === 'shoe') p = { ...this.shoePos(), r: 8, w: this.geo.aiw * 0.8 };
    else if (c.owner === 'muck') p = { ...this.potPos(), r: (c.idx * 37) % 40 - 20, w: this.geo.aiw * 0.8 };
    else {
      const seat = this.state.seats[c.owner];
      const count = Math.max(seat.cards.length, this.countCards(c.owner));
      p = this.cardPos(c.owner, c.idx, count, c.up);
      if (c.owner === 0) c.el.classList.toggle('down', this.state.variant.kind === 'stud' && !!seat.up && seat.up[c.idx] === false);
    }
    c.el.style.setProperty('--w', p.w + 'px');
    c.el.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -50%) rotate(${p.r || 0}deg)`;
  }

  countCards(owner) {
    let n = 0;
    for (const c of this.cards.values()) if (c.owner === owner) n++;
    return n;
  }

  // ---------------------------------------------------------------- render

  /** Full (non-animated) render from a state snapshot. */
  mount(state, player) {
    this.state = state;
    this.player = player;
    this.layer.querySelectorAll('.seat, .card, .bet, .bubble, .hand-label, .fly').forEach((e) => e.remove());
    this.cards.clear();
    this.bets.clear();
    this.seatEls = state.seats.map((s, i) => this.makeSeat(s, i));
    this.layer.append(...this.seatEls);
    this.layout(true);
    this.renderHud();
    this.renderXP(false);
    this.sync(state, true);
  }

  makeSeat(s, i) {
    const el = h('div', { class: `seat ${s.human ? 'seat-human' : ''}`, 'data-seat': i },
      h('div', { class: 'seat-avatar' }, h('img', { alt: '', draggable: 'false' }), h('div', { class: 'seat-ring' })),
      h('div', { class: 'seat-plate' },
        h('div', { class: 'seat-name' }),
        h('div', { class: 'seat-stack' })),
      h('div', { class: 'seat-action' }),
      h('div', { class: 'seat-ribbon' }));
    this.fillSeat(el, s);
    return el;
  }

  fillSeat(el, s) {
    $('.seat-avatar img', el).src = avatarURL({ seed: s.human ? 'player' : s.char });
    $('.seat-name', el).textContent = s.name;
    const style = s.style ? tOr(`style.${STYLE_KEY[s.style]}`, s.style) : '';
    const bio = s.char ? tOr(`bio.${s.char}`, s.bio) : s.bio;
    el.title = s.human ? t('common.you') : `${s.name}${style ? ' — ' + style : ''}${bio ? '\n' + bio : ''}`;
    const st = $('.seat-stack', el);
    st.dataset.value = String(s.stack);
    st.textContent = chips(s.stack);
  }

  renderHud() {
    const s = this.state;
    const v = s.variant;
    const struct = itemText('structure', s.config.structure, 'name', '');
    $('.hud-game', this.hud).textContent = t('hud.game', { struct, variant: itemText('variant', v.id, 'short', v.short), difficulty: difficultyName(s.difficulty) });
    const ante = s.ante ? t('hud.ante', { ante: chips(s.ante) }) : '';
    $('.hud-blinds', this.hud).textContent = v.kind === 'stud'
      ? t('hud.limits', { small: chips(s.bb), big: chips(s.bb * 2) }) + ante
      : t('hud.blinds', { small: chips(s.sb), big: chips(s.bb) }) + ante;
    const lvl = s.config.mode === 'tournament'
      ? t('hud.level', { level: s.level, hand: s.hand }) + (s.nextLevelIn ? t('hud.levelUp', { n: s.nextLevelIn }) : '')
      : t('hud.cash', { hand: s.hand });
    $('.hud-level', this.hud).textContent = lvl;
    $('.felt-sub', this.felt).textContent = t('hud.felt', { struct, variant: itemText('variant', v.id, 'name', v.name) });
  }

  renderXP(animate = true) {
    const p = this.player;
    if (!p) return;
    const lvl = levelOf(p.xp);
    const lo = levelXP(lvl), hi = levelXP(lvl + 1);
    $('.xp-lvl', this.hud).textContent = lvl;
    $('.xp-title', this.hud).textContent = t('hud.xpTitle', { title: titleOf(lvl), level: lvl });
    const fill = $('.xp-fill', this.hud);
    fill.style.width = Math.max(2, Math.min(100, ((p.xp - lo) / (hi - lo)) * 100)) + '%';
    const num = $('.xp-num', this.hud);
    const fmt = (v) => t('hud.xpNum', { xp: chips(v), next: chips(hi) });
    if (animate) countTo(num, p.xp, 700, fmt);
    else { num.dataset.value = p.xp; num.textContent = fmt(p.xp); }
  }

  makeCard(code, owner, idx) {
    const s = settings.get();
    const el = h('div', { class: 'card' },
      h('div', { class: 'card-inner' },
        h('img', { class: 'card-back', src: this.backSrc, alt: '', draggable: 'false' }),
        h('img', { class: 'card-face', alt: code === 'XX' ? '' : code, draggable: 'false' })));
    if (code && code !== 'XX') $('.card-face', el).src = cardURL(code, s.front);
    const c = { el, code, owner, idx, up: false };
    if (owner === 0) {
      el.classList.add('mine');
      el.addEventListener('click', () => this.toggleDraw(idx));
    }
    return c;
  }

  setCardCode(c, code) {
    c.code = code;
    if (code && code !== 'XX') {
      const img = $('.card-face', c.el);
      img.src = cardURL(code, settings.get().front);
      img.alt = code;
    }
  }

  flip(c, up) {
    c.el.classList.toggle('up', !!up);
  }

  /** Make the DOM match the state (used after animations and on load). */
  sync(state, instant = false) {
    const prevN = this.state ? this.state.seats.length : 0;
    this.state = state;
    if (state.seats.length !== prevN || this.seatEls.length !== state.seats.length) { this.mount(state, this.player); return; }
    state.seats.forEach((s, i) => {
      const el = this.seatEls[i];
      if ($('.seat-name', el).textContent !== s.name) this.fillSeat(el, s);
      const st = $('.seat-stack', el);
      if (Number(st.dataset.value) !== s.stack) countTo(st, s.stack, instant ? 0 : 400);
      el.classList.toggle('folded', s.folded);
      el.classList.toggle('out', s.out);
      el.classList.toggle('allin', s.allIn && !s.folded);
      const rib = $('.seat-ribbon', el);
      if (s.out) { if (!rib.textContent) this.tx(rib, () => t('table.busted')); } else this.tx(rib, () => (s.allIn && !s.folded ? t('table.allIn') : ''));
      if (!s.last) this.setActionText(i, '');
      // cards
      const want = state.phase === 'idle' || (s.folded && !s.human) || s.out ? [] : s.cards;
      for (let k = 0; k < Math.max(want.length, 7); k++) {
        const key = `s${i}-${k}`;
        const have = this.cards.get(key);
        const code = want[k];
        if (!code) { if (have) { have.el.remove(); this.cards.delete(key); } continue; }
        const up = code !== 'XX';
        if (!have) {
          const c = this.makeCard(code, i, k);
          c.up = s.up[k] || false;
          this.cards.set(key, c);
          this.layer.append(c.el);
          this.placeCard(c);
          this.flip(c, up);
        } else {
          if (have.code !== code) this.setCardCode(have, code);
          have.up = s.up[k] || false;
          this.flip(have, up);
        }
      }
      for (const c of this.cards.values()) if (c.owner === i) c.el.classList.toggle('folded', s.folded);
      // bets
      this.setBet(i, s.bet, instant);
    });
    // board
    for (let k = 0; k < 5; k++) {
      const key = `b${k}`;
      const code = state.board[k];
      const have = this.cards.get(key);
      if (!code) { if (have) { have.el.remove(); this.cards.delete(key); } continue; }
      if (!have) {
        const c = this.makeCard(code, 'board', k);
        this.cards.set(key, c);
        this.layer.append(c.el);
        this.placeCard(c);
        this.flip(c, true);
      } else if (have.code !== code) { this.setCardCode(have, code); this.flip(have, true); }
    }
    this.setPot(state.pot);
    this.button.classList.toggle('hidden', state.phase === 'idle');
    this.placeAll();
    this.renderHud();
    if (state.phase !== 'showdown' && state.phase !== 'handOver') {
      $$('.hand-label', this.layer).forEach((e) => e.remove());
      for (const c of this.cards.values()) c.el.classList.remove('best', 'dim');
    }
    this.renderBar();
  }

  setBet(i, amount, instant = false) {
    let el = this.bets.get(i);
    if (!amount) {
      if (el) { el.remove(); this.bets.delete(i); }
      return;
    }
    if (!el) {
      el = h('div', { class: 'bet' }, h('div', { class: 'bet-pile' }), h('div', { class: 'bet-amt' }));
      this.bets.set(i, el);
      this.layer.append(el);
      const p = instant ? this.betPos(i) : this.seatPos(i);
      place(el, p.x, p.y);
      if (!instant) {
        el.getBoundingClientRect();
        const b = this.betPos(i);
        place(el, b.x, b.y);
      }
    }
    if (Number(el.dataset.amount) !== amount) {
      el.dataset.amount = amount;
      $('.bet-pile', el).replaceChildren(chipPile(amount, { columns: 2, max: 16 }));
      $('.bet-amt', el).textContent = chips(amount, true);
    }
  }

  setPot(amount) {
    this.pot.classList.toggle('hidden', !amount);
    if (Number(this.pot.dataset.amount) !== amount) {
      this.pot.dataset.amount = amount;
      $('.pot-pile', this.pot).replaceChildren(chipPile(amount, { columns: 4, max: 40 }));
      $('.pot-amt', this.pot).textContent = amount ? t('table.pot', { amount: chips(amount) }) : '';
    }
  }

  /** Set a seat's action badge; text is a string or a function (re-worded on a language change). */
  setActionText(i, text, kind = '') {
    const el = this.seatEls[i] && $('.seat-action', this.seatEls[i]);
    if (!el) return;
    this.tx(el, typeof text === 'function' ? text : () => text);
    el.className = `seat-action ${el.textContent ? 'show' : ''} act-${kind}`;
  }

  /** Set the street label in the middle of the table. */
  setStreet(fn) {
    this.tx(this.streetLabel, fn);
  }

  // ---------------------------------------------------------------- animation

  t(ms) {
    return ms * settings.speedMult() * (this.hurry ? 0.25 : 1);
  }

  /** Replay the events of one server reply. */
  async play(events, finalState, player) {
    this.busy = true;
    this.hurry = false;
    this.stage.style.setProperty('--speed', settings.speedMult());
    this.renderBar(true);
    try {
      for (const ev of events) {
        const fn = this['ev_' + ev.t];
        if (fn) await fn.call(this, ev);
      }
    } finally {
      this.busy = false;
      this.hurry = false;
    }
    if (player) this.player = { ...this.player, ...player };
    this.renderXP();
    this.sync(finalState);
  }

  sfx(name, opts) { if (this.audio) this.audio.sfx(name, opts); }

  panOf(i) {
    if (!this.geo) return 0;
    return Math.max(-0.8, Math.min(0.8, (this.seatPos(i).x - this.geo.cx) / this.geo.rx));
  }

  async showBanner(html, cls = '', ms = 1400) {
    this.banner.innerHTML = html;
    this.banner.className = `banner show ${cls}`;
    await sleep(this.t(ms));
    this.banner.classList.remove('show');
  }

  async ev_seatChange(e) {
    const s = this.state.seats[e.seat];
    Object.assign(s, { name: e.name, char: e.char, bio: e.bio, style: e.style, stack: e.stack, out: false, folded: false });
    const el = this.seatEls[e.seat];
    el.classList.add('swap');
    await sleep(this.t(250));
    this.fillSeat(el, s);
    el.classList.remove('out', 'swap');
    $('.seat-ribbon', el).textContent = '';
  }

  async ev_levelUp(e) {
    this.state.sb = e.sb; this.state.bb = e.bb; this.state.ante = e.ante; this.state.level = e.level;
    this.renderHud();
    this.sfx('levelup');
    if (this.audio) this.audio.setIntensity(Math.min(1, (e.level - 1) / 8));
    await this.showBanner(`<small>${esc(t('banner.blindsUp'))}</small>${esc(t('banner.level', { level: e.level }))}<em>${chips(e.sb)} / ${chips(e.bb)}${e.ante ? esc(t('banner.ante', { ante: chips(e.ante) })) : ''}</em>`, 'banner-level', 1500);
  }

  async ev_handStart(e) {
    // sweep the old cards back to the dealer
    const old = [...this.cards.values()];
    if (old.length) {
      this.sfx('shuffle');
      for (const c of old) { c.owner = 'shoe'; c.el.classList.remove('up', 'best', 'dim', 'folded', 'selected'); this.placeCard(c); c.el.classList.add('gone'); }
      await sleep(this.t(380));
      for (const c of old) c.el.remove();
      this.cards.clear();
    }
    $$('.hand-label, .bubble', this.layer).forEach((x) => x.remove());
    for (const el of this.bets.values()) el.remove();
    this.bets.clear();
    this.selected.clear();
    this.lastStatus = '';
    Object.assign(this.state, { hand: e.hand, level: e.level, sb: e.sb, bb: e.bb, ante: e.ante, dealer: e.dealer, board: [], pot: 0, phase: 'betting', nextLevelIn: e.nextLevelIn });
    e.seats.forEach((x) => {
      const s = this.state.seats[x.seat];
      Object.assign(s, { stack: x.stack, out: x.out, folded: false, allIn: false, bet: 0, cards: [], up: [], last: '' });
      const el = this.seatEls[x.seat];
      el.classList.remove('folded', 'allin', 'winner', 'thinking');
      el.classList.toggle('out', x.out);
      if (!x.out) this.tx($('.seat-ribbon', el), () => '');
      else if (!$('.seat-ribbon', el).textContent) this.tx($('.seat-ribbon', el), () => t('table.busted'));
      this.setActionText(x.seat, '');
    });
    this.setPot(0);
    this.setStreet(() => '');
    this.renderHud();
    this.button.classList.remove('hidden');
    const b = this.buttonPos(e.dealer);
    this.sfx('button');
    place(this.button, b.x, b.y);
    await sleep(this.t(300));
  }

  async ev_post(e) {
    const s = this.state.seats[e.seat];
    s.stack = e.stack;
    s.bet = e.bet;
    const st = $('.seat-stack', this.seatEls[e.seat]);
    countTo(st, e.stack, this.t(300));
    if (e.kind === 'ante') {
      this.flyChips(e.seat, e.amount, this.potPos());
    } else {
      this.setBet(e.seat, e.bet);
      this.setActionText(e.seat, () => tOr(`post.${e.kind}`, ''), 'post');
    }
    this.sfx('chip', { pan: this.panOf(e.seat) });
    await sleep(this.t(e.kind === 'ante' ? 90 : 220));
  }

  async ev_deal(e) {
    const per = this.t(95);
    for (const d of e.cards) {
      const s = this.state.seats[d.seat];
      const k = s.cards.length;
      s.cards.push(d.card);
      s.up.push(d.up);
      const c = this.makeCard(d.card, d.seat, k);
      c.up = d.up;
      c.owner = 'shoe';
      this.cards.set(`s${d.seat}-${k}`, c);
      this.layer.append(c.el);
      this.placeCard(c);
      c.el.getBoundingClientRect();
      c.owner = d.seat;
      // re-place all of this seat's cards (spacing depends on the count)
      for (const o of this.cards.values()) if (o.owner === d.seat) this.placeCard(o);
      this.sfx('deal', { pan: this.panOf(d.seat) });
      if (d.card !== 'XX') {
        const cc = c;
        setTimeout(() => { this.flip(cc, true); if (d.seat === 0) this.sfx('flip'); }, this.t(260));
      }
      await sleep(per);
    }
    await sleep(this.t(320));
  }

  async ev_street(e) {
    this.state.street = e.street;
    this.state.streetIndex = e.index;
    const kind = this.state.variant.kind;
    this.setStreet(() => streetName(kind, e.index, e.street));
    this.streetLabel.classList.remove('pop');
    this.streetLabel.getBoundingClientRect();
    this.streetLabel.classList.add('pop');
    for (const s of this.state.seats) if (!s.folded) s.last = '';
    this.state.seats.forEach((s, i) => { if (!s.folded && !s.allIn) this.setActionText(i, ''); });
  }

  async ev_action(e) {
    const i = e.seat;
    const s = this.state.seats[i];
    const el = this.seatEls[i];
    if (!s.human && settings.get().thinking) {
      el.classList.add('thinking');
      this.renderStatus(t('table.thinking', { name: s.name }), '', true);
      await sleep(this.t(380 + Math.random() * 520 + (e.action === 'raise' || e.action === 'allin' ? 250 : 0)));
      el.classList.remove('thinking');
    }
    s.stack = e.stack; s.bet = e.bet;
    const text = () => {
      if (e.action === 'call' && e.allIn) return t('act.allinN', { amount: chips(e.added, true) });
      if (e.action === 'bet' || e.action === 'raise') return t(`act.${e.action}N`, { amount: chips(e.bet, true) });
      if (e.action === 'call') return t('act.callN', { amount: chips(e.added, true) });
      if (e.action === 'allin') return t('act.allinN', { amount: chips(e.bet, true) });
      return tOr(`act.${e.action}`, e.action);
    };
    s.last = text();
    this.setActionText(i, text, e.action);
    countTo($('.seat-stack', el), e.stack, this.t(300));
    switch (e.action) {
      case 'fold': {
        s.folded = true;
        el.classList.add('folded');
        this.sfx('fold', { pan: this.panOf(i) });
        for (const c of this.cards.values()) {
          if (c.owner === i) {
            if (i === 0) { c.el.classList.add('folded'); continue; }
            c.owner = 'muck';
            c.el.classList.remove('up');
            this.placeCard(c);
            c.el.classList.add('gone');
          }
        }
        break;
      }
      case 'check':
        this.sfx('check', { pan: this.panOf(i) });
        break;
      default:
        this.setBet(i, e.bet);
        this.sfx(e.action === 'allin' || e.allIn ? 'allin' : e.action === 'call' ? 'call' : 'raise', { pan: this.panOf(i), amount: Math.min(1, e.added / (this.state.bb * 20)) });
        if (e.allIn) { s.allIn = true; el.classList.add('allin'); this.tx($('.seat-ribbon', el), () => t('table.allIn')); }
    }
    await sleep(this.t(s.human ? 200 : 340));
  }

  async ev_say(e) {
    if (!settings.get().quips) return;
    const el = this.seatEls[e.seat];
    if (!el) return;
    const line = e.quip && typeof e.n === 'number' ? pick(`quip.${e.quip}`, e.n) : '';
    const b = h('div', { class: 'bubble' }, line || e.text);
    b.dataset.seat = e.seat;
    this.layer.append(b);
    this.placeBubble(b);
    requestAnimationFrame(() => b.classList.add('in'));
    setTimeout(() => { b.classList.remove('in'); setTimeout(() => b.remove(), 400); }, 2600);
  }

  placeBubble(b) {
    const p = this.seatPos(Number(b.dataset.seat));
    const above = p.y > this.geo.unit * 9;
    place(b, p.x, above ? p.y - this.geo.unit * 5.2 : p.y + this.geo.unit * 5.2);
  }

  async ev_collect(e) {
    const pp = this.potPos();
    let moved = false;
    for (const [i, el] of this.bets) {
      moved = true;
      el.classList.add('to-pot');
      place(el, pp.x, pp.y);
      this.state.seats[i].bet = 0;
    }
    if (moved) {
      this.sfx('chips', { amount: 0.6 });
      await sleep(this.t(380));
      for (const el of this.bets.values()) el.remove();
      this.bets.clear();
    }
    this.state.pot = e.pot;
    this.setPot(e.pot);
    this.state.seats.forEach((s, i) => { if (!s.folded && !s.allIn && s.last !== '') { /* keep label until next street */ } });
    if (moved) await sleep(this.t(120));
  }

  async ev_return(e) {
    const s = this.state.seats[e.seat];
    s.stack = e.stack;
    s.bet = Math.max(0, s.bet - e.amount);
    this.setBet(e.seat, s.bet);
    this.flyChips(this.betPos(e.seat), e.amount, e.seat);
    countTo($('.seat-stack', this.seatEls[e.seat]), e.stack, this.t(300));
    await sleep(this.t(250));
  }

  async ev_board(e) {
    const start = this.state.board.length;
    const kind = this.state.variant.kind;
    this.state.streetIndex = e.index;
    this.setStreet(() => streetName(kind, e.index, e.street));
    for (let k = 0; k < e.cards.length; k++) {
      const idx = start + k;
      this.state.board.push(e.cards[k]);
      const c = this.makeCard(e.cards[k], 'shoe', idx);
      this.cards.set(`b${idx}`, c);
      this.layer.append(c.el);
      this.placeCard(c);
      c.el.getBoundingClientRect();
      c.owner = 'board';
      this.placeCard(c);
      this.sfx('deal');
      await sleep(this.t(150));
    }
    await sleep(this.t(200));
    for (let k = 0; k < e.cards.length; k++) {
      this.flip(this.cards.get(`b${start + k}`), true);
      this.sfx('flip');
      await sleep(this.t(e.cards.length > 1 ? 120 : 60));
    }
    await sleep(this.t(450));
  }

  async ev_drawStart() {
    this.setStreet(() => t('street.theDraw'));
    await sleep(this.t(200));
  }

  async ev_draw(e) {
    const i = e.seat;
    const s = this.state.seats[i];
    const n = e.discard.length;
    this.setActionText(i, () => (n ? t('act.draws', { n }) : t('act.standsPat')), 'draw');
    if (!s.human) {
      this.seatEls[i].classList.add('thinking');
      await sleep(this.t(450));
      this.seatEls[i].classList.remove('thinking');
    }
    this.selected.clear();
    for (const k of e.discard) {
      const c = this.cards.get(`s${i}-${k}`);
      if (c) { c.owner = 'muck'; c.el.classList.remove('up', 'selected'); this.placeCard(c); c.el.classList.add('gone'); this.cards.delete(`s${i}-${k}`); setTimeout(() => c.el.remove(), 600); }
    }
    if (e.discard.length) this.sfx('fold', { pan: this.panOf(i) });
    await sleep(this.t(300));
    e.discard.forEach((k, j) => {
      const code = e.cards[j];
      s.cards[k] = code;
      const c = this.makeCard(code, 'shoe', k);
      this.cards.set(`s${i}-${k}`, c);
      this.layer.append(c.el);
      this.placeCard(c);
      c.el.getBoundingClientRect();
      c.owner = i;
      this.placeCard(c);
      if (code !== 'XX') setTimeout(() => this.flip(c, true), this.t(260));
    });
    for (let j = 0; j < e.discard.length; j++) { this.sfx('deal', { pan: this.panOf(i) }); await sleep(this.t(110)); }
    await sleep(this.t(300));
  }

  async revealSeat(i, cards) {
    const s = this.state.seats[i];
    s.cards = cards;
    cards.forEach((code, k) => {
      const c = this.cards.get(`s${i}-${k}`);
      if (!c) return;
      if (c.code !== code) this.setCardCode(c, code);
      this.flip(c, true);
    });
    this.sfx('flip', { pan: this.panOf(i) });
  }

  async ev_reveal(e) {
    this.setStreet(() => t('street.allIn'));
    this.sfx('allin');
    for (const x of e.hands) { await this.revealSeat(x.seat, x.cards); await sleep(this.t(260)); }
    await sleep(this.t(500));
  }

  async ev_showdown(e) {
    this.setStreet(() => t('street.showdown'));
    this.state.phase = 'showdown';
    for (const x of e.hands) {
      await this.revealSeat(x.seat, x.cards);
      this.handLabel(x.seat, () => handName(x.hand, x.desc));
      await sleep(this.t(520));
    }
  }

  /** Label a seat's hand; text is a function, re-worded on a language change. */
  handLabel(i, text, win = false) {
    let el = $(`.hand-label[data-seat="${i}"]`, this.layer);
    if (!el) {
      el = h('div', { class: 'hand-label' });
      el.dataset.seat = i;
      this.layer.append(el);
    }
    this.tx(el, text);
    el.classList.toggle('win', win);
    const p = this.seatPos(i);
    const g = this.geo;
    const w = i === 0 ? g.hcw : g.aiw;
    // your own label sits above your cards, clear of the action bar
    if (i === 0) place(el, p.cardsX, p.cardsY - w * 0.82 - g.unit * 0.4);
    else place(el, p.cardsX, p.cardsY + w * 0.78 + g.unit * 0.4);
  }

  async ev_win(e) {
    const human = e.winners.some((w) => w.seat === 0);
    const desc = () => handName(e.hand, e.desc);
    // highlight the winning cards
    if (e.best && e.best.length) {
      for (const c of this.cards.values()) {
        const inPlay = c.owner === 'board' || e.winners.some((w) => w.seat === c.owner);
        if (!inPlay) continue;
        const isBest = e.best.includes(c.code);
        c.el.classList.toggle('best', isBest);
        c.el.classList.toggle('dim', !isBest);
      }
    }
    for (const w of e.winners) {
      this.seatEls[w.seat].classList.add('winner');
      if (e.desc || e.hand) this.handLabel(w.seat, desc, true);
    }
    const msg = () => {
      const names = e.winners.map((w) => (this.state.seats[w.seat].human ? t('common.you') : this.state.seats[w.seat].name));
      const hand = e.showdown && (e.desc || e.hand) ? t('win.with', { hand: handName(e.hand, e.desc, true) }) : '';
      const p = { pot: potPhrase(e), amount: chips(e.amount), hand, name: names[0], names: joinNames(names) };
      return t(names.length > 1 ? 'win.split' : human ? 'win.you' : 'win.one', p);
    };
    this.renderStatus(msg, human ? 'good' : '');
    if (human) this.sfx(e.amount >= this.state.bb * 25 ? 'bigwin' : 'win');
    else if (this.state.seats[0].folded === false && e.showdown) this.sfx('lose');
    await sleep(this.t(e.showdown ? 650 : 250));
    // chips fly from the pot to the winners
    const pp = this.potPos();
    this.state.pot = Math.max(0, this.state.pot - e.amount);
    this.setPot(this.state.pot);
    for (const w of e.winners) {
      this.flyChips(pp, w.amount, w.seat);
      const s = this.state.seats[w.seat];
      s.stack += w.amount;
      countTo($('.seat-stack', this.seatEls[w.seat]), s.stack, this.t(700));
    }
    this.sfx('chips', { amount: Math.min(1, e.amount / (this.state.bb * 30)) });
    await sleep(this.t(e.showdown ? 1500 : 900));
    for (const w of e.winners) this.seatEls[w.seat].classList.remove('winner');
  }

  /** Animate a chip pile from a seat/point to a seat/point, then remove it. */
  flyChips(from, amount, to) {
    const pf = typeof from === 'number' ? this.seatPos(from) : from;
    const pt = typeof to === 'number' ? this.seatPos(to) : to;
    const el = h('div', { class: 'fly' }, chipPile(amount, { columns: 3, max: 18 }));
    this.layer.append(el);
    place(el, pf.x, pf.y);
    el.getBoundingClientRect();
    el.style.transitionDuration = this.t(600) + 'ms';
    place(el, pt.x, pt.y);
    setTimeout(() => { el.classList.add('gone'); setTimeout(() => el.remove(), 300); }, this.t(620));
  }

  async ev_bust(e) {
    const s = this.state.seats[e.seat];
    const el = this.seatEls[e.seat];
    s.out = this.state.config.mode === 'tournament' || s.human;
    el.classList.add('out');
    const tour = this.state.config.mode === 'tournament' && e.place > 0;
    this.tx($('.seat-ribbon', el), () => (tour ? t('table.bustedPlace', { place: ordinal(e.place) }) : t('table.busted')));
    this.sfx('bust', { pan: this.panOf(e.seat) });
    if (!s.human) this.renderStatus(() => (tour ? t('table.outPlace', { name: s.name, place: ordinal(e.place) }) : t('table.out', { name: s.name })));
    await sleep(this.t(700));
  }

  async ev_xp(e) {
    const before = levelOf(this.player.xp);
    this.player.xp += e.amount;
    this.state.xp = e.total;
    const after = levelOf(this.player.xp);
    const reason = e.key ? tOr(`xp.${e.key}`, e.reason, { level: e.level, name: e.name }) : e.reason;
    const pop = h('div', { class: 'xp-pop' }, t('xp.gain', { n: chips(e.amount) }), h('small', {}, reason));
    $('.xp', this.hud).append(pop);
    setTimeout(() => pop.remove(), 2200);
    this.sfx('xp');
    this.renderXP();
    if (after > before) {
      this.sfx('levelup');
      await this.showBanner(`<small>${esc(t('banner.levelUp'))}</small>${esc(t('banner.level', { level: after }))}<em>${esc(titleOf(after))}</em>`, 'banner-xp', 1800);
    } else {
      await sleep(this.t(250));
    }
  }

  async ev_handEnd(e) {
    e.stacks.forEach((v, i) => { this.state.seats[i].stack = v; });
    this.state.phase = 'handOver';
  }

  async ev_gameOver() {
    this.state.phase = 'gameOver';
  }

  // ---------------------------------------------------------------- action bar

  /** Show a status line in the bar; text is a string or a function. transient: not kept for the next bar. */
  renderStatus(text, cls = '', transient = false) {
    const fn = typeof text === 'function' ? text : () => text;
    if (!transient) { this.lastStatus = fn; this.lastStatusCls = cls; }
    const st = $('.bar-status', this.bar);
    if (!st) return;
    st.textContent = fn();
    st.className = `bar-status ${cls}`;
  }

  /** Rebuild the bottom bar for the current state. */
  renderBar(waiting = false) {
    const s = this.state;
    clearTimeout(this.autoTimer);
    clearInterval(this.autoTick);
    if (!s) return;
    const handText = handName(s.handCode, s.handDesc);
    const hint = !waiting && !this.busy && settings.get().handHint && handText && !s.seats[0].folded && !s.seats[0].out
      ? h('div', { class: 'hand-hint' }, h('small', {}, t('table.yourHand')), handText) : null;
    const items = [];
    this.focusables = [];
    if (waiting || this.busy) {
      this.bar.className = 'actionbar waiting';
      this.bar.replaceChildren(h('div', { class: 'bar-status' }, ''), hint || '');
      return;
    }
    if (s.phase === 'gameOver') {
      this.bar.className = 'actionbar';
      this.bar.replaceChildren(h('div', { class: 'bar-status' }, s.result ? resultTitle(s.result, s.config.mode) : t('table.gameOver')));
      return;
    }
    if (s.prompt) {
      const p = s.prompt;
      this.bar.className = 'actionbar my-turn';
      if (!this.raiseTo || this.raiseTo < p.minTo || this.raiseTo > p.maxTo || this.lastPromptHand !== s.hand + ':' + s.street + ':' + p.minTo) {
        this.raiseTo = p.minTo;
        this.lastPromptHand = s.hand + ':' + s.street + ':' + p.minTo;
      }
      const fold = btn(t('btn.fold'), 'fold', 'act-fold', () => this.o.onAction('fold'));
      const call = p.canCheck
        ? btn(t('btn.check'), 'call', 'act-check', () => this.o.onAction('check'))
        : btn(t(p.toCall >= p.stack ? 'btn.allin' : 'btn.call', { amount: chips(p.toCall) }), 'call', 'act-call', () => this.o.onAction('call'));
      items.push(fold, call);
      const allInTo = p.bet + p.stack;
      let raise = null, allin = null, ctrl = null;
      if (p.canRaise) {
        raise = btn(t(p.isBet ? 'btn.bet' : 'btn.raise', { amount: chips(this.raiseTo) }), 'raise', 'act-raise', () => this.o.onAction(this.raiseTo >= allInTo ? 'allin' : (p.isBet ? 'bet' : 'raise'), this.raiseTo));
        this.raiseBtn = raise;
        items.push(raise);
        if (!p.fixed && p.maxTo >= allInTo && allInTo > p.minTo) {
          allin = btn(t('btn.allin', { amount: chips(allInTo) }), 'allin', 'act-allin', () => this.o.onAction('allin'));
          items.push(allin);
        }
        if (!p.fixed && p.maxTo > p.minTo) ctrl = this.betControl(p);
      }
      this.focusables = items;
      this.focusIdx = Math.min(this.focusIdx, items.length - 1);
      if (this.focusIdx < 1) this.focusIdx = 1;
      this.bar.replaceChildren(
        h('div', { class: 'bar-row' }, hint, ctrl),
        h('div', { class: 'bar-buttons' }, items));
      this.highlightFocus();
      this.sfx('tick');
      return;
    }
    if (s.draw) {
      this.bar.className = 'actionbar my-turn';
      const n = this.selected.size;
      const go = btn(n ? t('btn.exchange', { n }) : t('btn.standPat'), 'drawGo', 'act-raise', () => this.o.onDraw([...this.selected].sort()));
      this.focusables = [go];
      this.focusIdx = 0;
      const keepsAce = this.state.seats[0].cards.some((c, k) => !this.selected.has(k) && c[0] === 'A');
      const max = keepsAce ? s.draw.maxAce : s.draw.max;
      this.bar.replaceChildren(
        h('div', { class: 'bar-row' }, hint, h('div', { class: 'draw-help' }, t('draw.help', { max: s.draw.max, maxAce: s.draw.maxAce }))),
        h('div', { class: 'bar-buttons' }, go));
      if (n > max) go.disabled = true;
      this.highlightFocus();
      return;
    }
    if (s.phase === 'handOver' || s.phase === 'idle') {
      this.bar.className = 'actionbar';
      const auto = settings.get().autoDeal;
      const next = btn(s.phase === 'idle' ? t('btn.dealFirst') : t('btn.dealNext'), 'confirm', 'act-raise', () => this.o.onNext());
      this.focusables = [next];
      this.focusIdx = 0;
      const status = h('div', { class: 'bar-status' }, '');
      this.bar.replaceChildren(h('div', { class: 'bar-row' }, hint, status), h('div', { class: 'bar-buttons' }, next));
      if (this.lastStatus) { status.textContent = this.lastStatus(); status.className = `bar-status ${this.lastStatusCls || ''}`; }
      this.highlightFocus();
      if (auto > 0 && s.phase === 'handOver') {
        let left = auto;
        const lbl = () => { next.firstChild.textContent = t('btn.dealNextIn', { n: left }); };
        lbl();
        this.autoTick = setInterval(() => { left--; if (left > 0) lbl(); }, 1000);
        this.autoTimer = setTimeout(() => { clearInterval(this.autoTick); this.o.onNext(); }, auto * 1000);
      }
      return;
    }
    this.bar.className = 'actionbar waiting';
    this.bar.replaceChildren(h('div', { class: 'bar-status' }, ''), hint || '');
  }

  betControl(p) {
    const step = Math.max(1, p.step);
    const allInTo = p.bet + p.stack;
    const max = Math.min(p.maxTo, allInTo);
    const range = h('input', { type: 'range', min: p.minTo, max, step, value: this.raiseTo, 'aria-label': t('bet.size'),
      onInput: (e) => this.setRaise(Number(e.target.value), p) });
    this.raiseRange = range;
    const preset = (label, v) => h('button', { class: 'chip-btn', onClick: () => this.setRaise(v, p) }, label);
    const potAfter = p.pot + p.toCall;
    const cur = p.bet + p.toCall;
    const frac = (f) => Math.round((cur + potAfter * f) / step) * step;
    return h('div', { class: 'betctl' },
      h('button', { class: 'chip-btn round', 'aria-label': t('bet.less'), onClick: () => this.setRaise(this.raiseTo - this.betStep(p), p) }, '−'),
      range,
      h('button', { class: 'chip-btn round', 'aria-label': t('bet.more'), onClick: () => this.setRaise(this.raiseTo + this.betStep(p), p) }, '+'),
      h('div', { class: 'presets' },
        preset(t('bet.half'), frac(0.5)), preset(t('bet.threeQuarters'), frac(0.75)), preset(t('bet.pot'), p.potTo), preset(t('bet.max'), max)));
  }

  betStep(p) {
    const bb = this.state.bb;
    const v = this.raiseTo;
    return v >= bb * 50 ? bb * 5 : v >= bb * 10 ? bb : Math.max(1, p.step);
  }

  setRaise(v, p = this.state && this.state.prompt) {
    if (!p) return;
    const allInTo = p.bet + p.stack;
    const max = Math.min(p.maxTo, allInTo);
    this.raiseTo = Math.max(p.minTo, Math.min(max, Math.round(v)));
    if (this.raiseRange) this.raiseRange.value = this.raiseTo;
    if (this.raiseBtn) {
      this.raiseBtn.firstChild.textContent = this.raiseTo >= allInTo
        ? t('btn.allin', { amount: chips(allInTo) })
        : t(p.isBet ? 'btn.bet' : 'btn.raise', { amount: chips(this.raiseTo) });
    }
    this.sfx('chip', { amount: 0.1 });
  }

  highlightFocus() {
    (this.focusables || []).forEach((b, i) => b.classList.toggle('kbd', i === this.focusIdx));
  }

  toggleDraw(k) {
    if (!this.state || !this.state.draw || this.busy) return;
    if (this.selected.has(k)) this.selected.delete(k); else this.selected.add(k);
    const c = this.cards.get(`s0-${k}`);
    if (c) { c.el.classList.toggle('selected', this.selected.has(k)); this.placeCard(c); }
    this.sfx('click');
    this.renderBar();
  }

  /** Keyboard / gamepad actions while the table is shown. */
  handle(action) {
    const s = this.state;
    if (!s) return false;
    if (this.busy) {
      if (action === 'confirm' || action === 'speed') { this.hurry = true; return true; }
      return false;
    }
    const p = s.prompt;
    const press = (name) => { const b = (this.focusables || []).find((x) => x.dataset.action === name); if (b && !b.disabled) { b.classList.add('pressed'); b.click(); return true; } return false; };
    switch (action) {
      case 'fold': return p ? press('fold') : false;
      case 'call': return p ? press('call') : false;
      case 'raise': return p ? press('raise') : false;
      case 'allin': return p ? (press('allin') || press('raise')) : false;
      case 'betUp': if (p && p.canRaise) { this.setRaise(this.raiseTo + this.betStep(p), p); return true; } return false;
      case 'betDown': if (p && p.canRaise) { this.setRaise(this.raiseTo - this.betStep(p), p); return true; } return false;
      case 'betPot': if (p && p.canRaise) { this.setRaise(p.potTo, p); return true; } return false;
      case 'left': case 'right': {
        const n = (this.focusables || []).length;
        if (!n) return false;
        this.focusIdx = (this.focusIdx + (action === 'left' ? n - 1 : 1)) % n;
        this.highlightFocus();
        this.sfx('hover');
        return true;
      }
      case 'confirm': {
        const b = (this.focusables || [])[this.focusIdx];
        if (b && !b.disabled) { b.click(); return true; }
        return false;
      }
      case 'drawGo': return s.draw ? press('drawGo') : false;
      default: {
        const m = /^draw([1-7])$/.exec(action);
        if (m && s.draw) { this.toggleDraw(Number(m[1]) - 1); return true; }
      }
    }
    return false;
  }
}

function btn(label, action, cls, onClick) {
  const keys = (settings.get().keys[action] || []).slice(0, 1).map(settings.keyName);
  const b = h('button', { class: `btn act ${cls}`, onClick }, label, keys.length ? h('kbd', {}, keys[0]) : null);
  b.dataset.action = action;
  return b;
}

function place(el, x, y) {
  el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
}

/** The pot part of a win message: '' / ' the main pot' / ' side pot 2'. */
function potPhrase(e) {
  const count = e.potCount, idx = e.potIndex;
  if (typeof count === 'number') {
    if (count <= 1) return t('win.singlePot');
    return idx > 0 ? t('win.sidePot', { n: idx }) : t('win.mainPot');
  }
  // older servers: the English pot name
  const m = /^Side pot (\d+)$/.exec(e.potName || '');
  if (m) return t('win.sidePot', { n: Number(m[1]) });
  return e.potName === 'Main pot' ? t('win.mainPot') : t('win.singlePot');
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** Darken (amt<0) or lighten a hex colour. */
export function shade(hex, amt) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const f = (c) => Math.max(0, Math.min(255, Math.round(amt < 0 ? c * (1 + amt) : c + (255 - c) * amt)));
  const r = f(n >> 16), g = f((n >> 8) & 255), b = f(n & 255);
  return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
}
