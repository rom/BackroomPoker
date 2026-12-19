# BackroomPoker – design and architecture

This document covers how the game is built: what runs where, how a hand is
played over HTTP, how the computer players think, and how the browser client
draws, animates and plays sound. For installation and configuration see
[USAGE.md](USAGE.md); for the hardening see [SECURITY.md](SECURITY.md).

## 1. Goals

- A classic, good-looking card game in the browser, in the spirit of the
  poker games that shipped with PCs in the 90s and 2000s: a felt table seen
  from above, characters around it, cards that slide and flip, chips that fly.
- One self-contained, static Go binary that serves everything. No database,
  no CDN, no npm, no external assets: all graphics and audio are generated.
- Fair and cheat-resistant: the server deals and decides; the browser never
  sees a card it should not see.
- Runs as well on a phone as on a 4K TV with a gamepad, standalone or inside
  the [arcade launcher](https://github.com/rom/arcadelauncher).
- Hardened for running on an internet-facing Linux host.

## 2. Overview

```
 Browser (ES modules, no framework)               Go server (one binary)
 ┌───────────────────────────────────┐   JSON    ┌─────────────────────────────┐
 │ main.js   screens, menus, flow    │  ──────▶  │ server   HTTP API, headers, │
 │ table.js  table, seats, animation │  ◀──────  │          rate limits, TLS   │
 │ cards.js  SVG card faces & backs  │  state +  │ poker    rules engine, AI   │
 │ avatars.js SVG characters         │  events   │ store    scores, profiles   │
 │ chips.js  SVG chips               │           │ config   flags/env/JSON     │
 │ venues/   canvas backdrops        │           │ sandbox  Landlock, seccomp, │
 │ audio.js  WebAudio music and SFX  │           │          caps, user switch  │
 │ input.js  keys, gamepads          │           │ web      embedded client    │
 │ settings.js localStorage          │           └─────────────────────────────┘
 └───────────────────────────────────┘                     │
                                                 data/scores.json, profiles.json
```

| Path | What it is |
|------|------------|
| `cmd/backroompoker` | `main`: configuration, listeners, sandbox, graceful shutdown, signals |
| `internal/config` | the configuration struct; flags, `BACKROOMPOKER_*` variables and the JSON file are all derived from its tags |
| `internal/poker` | cards, deck, hand evaluator, variants and betting rules, game state machine, AI, views |
| `internal/server` | HTTP routes, security headers, rate limiter, live game table, TLS reloader, HTTP→HTTPS redirect |
| `internal/store` | top lists and player profiles (XP), atomic JSON files |
| `internal/sandbox` | Landlock, seccomp, capabilities, `no_new_privs`, privilege drop |
| `web/` | the browser client, embedded with `go:embed` |
| `deploy/` | systemd units, SELinux module, AppArmor profile, arcade catalog entry |
| `scripts/` | install/uninstall and TLS certificate helpers |

## 3. The server is the dealer

Each game lives in server memory as a `poker.Game`. The browser holds only an
opaque game id (in `sessionStorage`, so a reload resumes the game).

1. `POST /api/games` creates a game from the setup screen's choices.
2. `POST /api/games/{id}/next` deals the next hand. The engine runs every
   computer player's turn until it is the human's turn or the hand is over.
3. `POST /api/games/{id}/act` (`fold`, `check`, `call`, `bet`, `raise`,
   `allin` with an amount) and `POST /api/games/{id}/draw` (card indexes to
   exchange) apply the human's move and again run the table forward.
4. `POST /api/games/{id}/quit` cashes out or leaves; `GET /api/games/{id}`
   returns the state for a resumed page.

Every reply is `{state, events, player}`:

- **`events`** is the ordered list of what happened since the last call:
  `handStart`, `post` (blinds, antes, bring-in), `deal`, `action`, `street`,
  `board`, `drawStart`, `draw`, `collect`, `return` (uncalled bet),
  `reveal`, `showdown`, `win`, `bust`, `xp`, `levelUp`, `say` (table talk),
  `seatChange`, `handEnd`, `gameOver`.
- **`state`** is the authoritative view *after* the events: seats, stacks,
  bets, the board, the pot, and a `prompt` (what the human may do, with
  minimum/maximum raise, pot size and step) or a `drawPrompt`.

The client replays the events with animations, then reconciles its DOM with
the final state. If anything got out of step (a dropped animation, a
background tab) the reconciliation fixes it. Hidden cards are sent as `XX`;
an opponent's cards are only sent when they are shown down or revealed in an
all-in.

The engine is deterministic given its deck. Decks are shuffled with ChaCha8
seeded from `crypto/rand`. The human's moves are validated against the same
`legalFor` rules the AI uses, so an edited request cannot bet more than the
stack, raise less than the minimum, act out of turn or draw too many cards.

Games are capped in number (`-max-games`, `-max-games-per-ip`) and dropped
after `-game-ttl` of inactivity.

## 4. Poker rules

### Variants (`internal/poker/rules.go`)

| Variant | Cards | Usual betting | Notes |
|---------|-------|---------------|-------|
| Texas Hold'em | 2 hole + 5 board | no limit | |
| Omaha | 4 hole + 5 board | pot limit | exactly 2 hole and 3 board cards |
| Short Deck Hold'em | 2 hole + 5 board, 36 cards | no limit | 2–5 removed; flush beats full house; A‑6‑7‑8‑9 is the low straight |
| Five Card Draw | 5 hole, one draw | fixed limit | up to 3 cards, 4 if you keep an ace |
| Seven Card Stud | 2 down, 4 up, 1 down | fixed limit | antes and bring-in; low up card brings it in; high board acts first on later streets |

Every variant can be played no limit, pot limit or fixed limit.

**Modes:**

- **Tournament:** everyone starts with the same stack; blinds rise every
  `-hands-per-level` hands (rounded to nice chip values); the last player
  standing wins.
- **Cash game:** fixed blinds; busted computer players are replaced by new
  characters, and you can cash out at any time from the menu.

The engine handles all the small print:

- the heads-up button posts the small blind;
- short all-ins do not reopen the betting;
- uncalled bets are returned;
- side pots are built for every all-in level and split, with odd chips
  going to the first seat after the button;
- the board runs out with all hands face up once no more betting is possible.

### Hand evaluation (`eval.go`)

Seven-card evaluation picks the best of the 21 five-card combinations (the 60
legal combinations in Omaha). A hand value is one integer: the category in
the top bits, then up to five rank nibbles, so hands compare with `<`.
Short deck swaps the flush and full-house categories and adds the A‑6‑7‑8‑9
wheel. `BestFive` returns the cards that make the hand, so the client can
light them up.

`go test ./internal/poker` checks the evaluator ordering, short deck, Omaha,
side pots and AI equity, and plays thousands of random games for every
variant, structure and mode while asserting that no chip is ever created or
lost.

## 5. The computer players (`ai.go`)

Each opponent is a **character** (16 of them, from *Grandma Rose* to
*Cowboy Jake*) with three traits:

- **tightness:** which hands they play;
- **aggression:** bet and raise versus check and call;
- **bluffiness:** how often they bet with nothing.

The **difficulty** scales how well they use those traits:

| Difficulty | Monte Carlo samples | Noise | Reads you | Bluffs | Blunders | XP × |
|------------|--------------------:|------:|----------:|-------:|---------:|-----:|
| Super Easy | 40 | 0.30 | – | – | 22 % | 0.5 |
| Easy | 80 | 0.20 | – | 15 % | 10 % | 0.75 |
| Normal | 160 | 0.12 | 20 % | 40 % | 4 % | 1 |
| Hard | 300 | 0.07 | 50 % | 60 % | 1.5 % | 1.5 |
| Super Hard | 500 | 0.04 | 75 % | 80 % | 0.5 % | 2 |
| Insane | 800 | 0.015 | 100 % | 100 % | 0 | 3 |

On each decision an AI player works through these steps:

1. **Equity:** estimates its winning chance by Monte Carlo: deal the unseen
   cards at random many times and count wins against the live opponents.
   Stronger players weight opponents' ranges: someone who raised is less
   likely to hold rubbish, and samples that contradict the betting are
   rejected.
2. **Pre-flop:** uses a Chen-style starting-hand score adjusted by position.
3. **Weighing:** compares equity with pot odds, adds character and difficulty
   noise, and decides:
   - value-bet or raise with strong hands;
   - call when the price is right;
   - semi-bluff draws;
   - bluff according to bluffiness, board texture and how many players are
     left.
4. **Short stacks:** switches to push-or-fold.
5. **Reading the human:** on the higher difficulties the AI tracks how often
   you bet and bluff, and calls you down lighter if you bluff a lot.
6. **Blunders:** on the easy levels the AI sometimes makes a plain mistake,
   which keeps the table beatable for beginners.

In draw poker it keeps pairs, trips, four-flushes and open-ended straight
draws; in stud it reads the up cards on the table.

Characters also talk (`say` events): now and then they comment when they
sit down, bet, raise, call or go all in, take down a pot uncontested, or win
at showdown.

## 6. XP, levels and the top 10

You earn **XP** for:

- winning a hand: 10 + 1 per big blind won (at most 50), +5 at showdown;
- knocking out a player: 30;
- each blind level survived in a tournament: 20 × (level − 1);
- the final placing: winning the tournament 300 + 50 per opponent, 2nd
  100 + 25 per opponent, 3rd 50;
- cash games: 2 per big blind of profit when you cash out.

Every amount is multiplied by the difficulty factor (× 0.5 … × 3). The XP of a
game is also its **score** for the top lists.

When a game ends, the client submits it once (`POST /api/scores`); the server
uses its own score, never the client's. The server keeps a top list per
difficulty (`-max-scores`, default 100) and returns the top `-top-n`
(default 10) per difficulty or overall. Your **profile** (by player name)
accumulates XP over all games. Level *L* needs 50 · *L* · (*L* − 1) XP. Every
three levels earn a new title, from *Fish* to *Poker God*.

Both files are rewritten atomically (temp file, `fsync`, rename) and are
size-limited when read back.

## 7. The browser client

Vanilla ES modules, no build step. The client respects a strict CSP: no
inline scripts, no `style=` attributes (dynamic values are CSS custom
properties set through the CSSOM), and no `eval`.

### Graphics

- **Cards** (`cards.js`) are SVG, generated in the browser and cached as blob
  URLs.
  - Six front designs: Classic, Four Colour, Jumbo Index, Art Deco, Minimal,
    Vintage.
  - Ten back designs, including one in the venue's colours, and an uploaded
    image of your own (scaled to 250×350 and stored locally).
  - Court cards have drawn kings, queens and jacks; pips follow the classic
    layouts; indices are vector outlines, so they render identically on
    every system.
- **Characters** (`avatars.js`) are SVG portraits built from parts: faces,
  hair, hats, glasses, moustaches and clothes, chosen per character.
- **Chips** (`chips.js`) are SVG in the classic denomination colours.
  Amounts are broken down into denominations and stacked.
- **Venues** (`venues.js`, `venues/*.js`) are painted on a full-screen
  canvas:

  | Venue | Painted scene |
  |-------|---------------|
  | Las Vegas Strip | slot machines with chasing lights, a neon sign |
  | Backroom behind the Kitchen | a swinging lamp, a steaming kitchen door, a ticking clock |
  | The Wine Cellar | barrels, candles, a moonlight shaft |
  | Wild West Saloon | batwing doors, dusty sunbeams |
  | Mississippi Riverboat | portholes with the river passing |
  | Monte Carlo Salon | chandeliers, a sea view |
  | 1920s Speakeasy | a jazz band in silhouette, drifting smoke |
  | High-Roller Penthouse | a living skyline, a passing plane, an infinity pool |

  A static layer is painted once per size; only the animated parts are
  redrawn each frame. Internal resolution is capped, so 4K screens upscale
  and phones stay cool. Animation pauses in background tabs and with
  `prefers-reduced-motion`. Tension raises the scene's **intensity**:
  quicker flicker and a red glow.
- **The table** is plain DOM over the canvas: an elliptical felt in the
  venue's colours, seats placed on an ellipse, cards and chips positioned with
  `transform` (GPU-composited). The layout switches between landscape and
  portrait geometry and scales with one CSS unit (`--u`), from 320 px phones
  to 3840 px TVs.

### Animation

`Table.play(events)` runs the event list as a timeline:

- cards fly from the shoe and flip in 3D;
- bets slide to the pot and the pot slides to the winner;
- the winning five cards light up while the others dim;
- action badges and speech bubbles pop up;
- the XP bar fills, and a level-up gets a banner.

The animation speed setting scales every duration. Pressing Shift (or the
confirm key) hurries the animation that is playing.

### Audio (`audio.js`)

Everything is synthesised with WebAudio at run time: there are no audio
files.

- **Music.** Each venue has its own piece, composed by rules: chord changes
  with voice leading, walking or style-specific bass, drums, and generated
  melodies.

  | Track | Style |
  |-------|-------|
  | Lobby (menus) | bossa nova |
  | Las Vegas | lounge swing |
  | Kitchen | gypsy jazz |
  | Cellar | slow minor blues |
  | Saloon | honky-tonk ragtime |
  | Riverboat | Dixieland |
  | Monte Carlo | waltz |
  | Speakeasy | Charleston |
  | Penthouse | deep house |

  When a hand gets tense (an all-in, a big pot), the music adds layers,
  speeds up a little and opens its filter.
- **Sound effects:** 21 of them, including card deal and flip, a riffle
  shuffle, chip clacks scaled to the bet size, a knuckle knock for a check,
  an all-in swell, and fanfares for a win, a level-up and a bust.
- **Mixing:** music and effects go through compressors and a limiter, and
  fanfares briefly lower ("duck") the music.

### Input

`input.js` maps key codes to actions through the user's bindings, which can
be rebound in Settings → Controls. Each action has two keys.

Gamepads are read with the Gamepad API:

| Gamepad | Action |
|---------|--------|
| A | confirm |
| B | menu |
| X | fold |
| Y | check or call |
| RT | raise |
| LT | all in |
| LB / RB | bet size |
| D-pad / stick | move the focus |

The same focus navigation works for every screen (spatial navigation), so the
game is fully playable without a mouse.

### Languages (i18n)

All text is translated in the browser. The server sends language-neutral
data, and the client words it in the player's language.

**What the server sends:**

| Text | Field |
|------|-------|
| hands | `[category, rank1, rank2]` codes (`HandValue.Code`) |
| streets | an index (`index`, `streetIndex`) |
| table talk | the kind of remark (`quip`) and a random number (`n`) |
| XP reasons | a `key` with parameters |
| pot names | `potIndex` and `potCount` |
| game results and Top 10 entries | `outcome`, `place` and `profit` |

Every event still carries the English text as well, for API users and as a
fallback.

**Benefits of this split:**

- A player can switch language in the middle of a hand.
- One server serves players in different languages.
- Stored Top 10 entries show in whatever language the reader uses.

**The client side:**

- The dictionaries are `web/js/i18n/en.js` and `web/js/i18n/sv.js`; the
  lookup is `t(key, params)` in `web/js/i18n.js`.
- A key missing in Swedish falls back to English.
- Opening the game with `?i18ncheck` lists the missing keys in the browser
  console.
- Numbers follow the language (1,500 in English, 1 500 in Swedish).
- Character names are names and stay as they are; their bios are
  translated.

**Adding a language:** add a dictionary file, add the language to `LANGS` in
`i18n.js`, and allow its code in the server's `language` option.

### Settings

Settings are kept in `localStorage`:

- key bindings;
- theme (the UI colours: Gold, Velvet, Neon, Royal, Emerald, Paper, High
  Contrast);
- felt colour (the venue's or a fixed one);
- card fronts and backs;
- animation speed and reduced motion;
- music and effects volume;
- hand-strength hints;
- automatic dealing;
- the four-colour deck.

## 8. Arcade launcher integration

The [arcade launcher](https://github.com/rom/arcadelauncher) starts the game
as a child process with `-listen {address} -port {port} -data-dir {data}` and
proxies it on its own origin.

- **Health and scores:** it checks `GET /healthz` and reads
  `GET /api/scores?difficulty=all` for its high score wall.
- **Framing:** the game is shown in an iframe. The launcher's gateway rewrites
  `frame-ancestors` to its own origin, so the default `-frame-ancestors 'self'`
  needs no change.
- **Exit:** the client detects that it is framed (`arcade.js`) and shows
  *Back to the arcade* instead of *Exit*. That button posts
  `{source: 'arcade-bridge', type: 'exit'}` to the parent. Holding Esc, the
  launcher's own exit gesture, also works, because the game never swallows a
  long Esc press.
- **Game over:** a finished game is detected by the launcher through the
  `POST /api/scores` (the catalog's `submitPath`).
- **Gamepads:** `nativeGamepad: true` tells the launcher the game reads
  gamepads itself; the catalog's `keys` map is the fallback for virtual
  buttons.

The catalog entry and the cover image are in `deploy/arcade/`.
