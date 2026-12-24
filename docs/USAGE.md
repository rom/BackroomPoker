# BackroomPoker – installation and usage

- [1. Quick start](#1-quick-start)
- [2. Building](#2-building)
- [3. Configuration](#3-configuration)
- [4. Installing as a hardened service](#4-installing-as-a-hardened-service)
- [5. TLS certificates](#5-tls-certificates)
- [6. Running inside the arcade launcher](#6-running-inside-the-arcade-launcher)
- [7. Behind a reverse proxy](#7-behind-a-reverse-proxy)
- [8. Playing](#8-playing)
- [9. HTTP API](#9-http-api)
- [10. Troubleshooting](#10-troubleshooting)

## 1. Quick start

You need Go 1.24 or newer.

```bash
make build
```

```bash
./bin/backroompoker
```

Open <http://localhost:8090/>. Scores and profiles are written to `./data`.

To use another port:

```bash
./bin/backroompoker -port 9000
```

## 2. Building

| Command | What it does |
|---------|--------------|
| `make build` | static binary `bin/backroompoker` (`CGO_ENABLED=0`, `-trimpath`, version from `git describe`) |
| `make test` | all Go tests |
| `make vet` | `go vet` |
| `make run` | build and run on `127.0.0.1:8090` with `./data` |
| `make dev` | as `run`, but serves the client from `web/` on disk so edits need only a browser reload |
| `make release` | static Linux binaries for amd64 and arm64 in `dist/` |
| `make install` | build and run `scripts/install.sh` with sudo |
| `make selinux` | compile the SELinux module |

The binary embeds the complete web client and has no runtime dependencies. It
runs on any Linux. The sandbox is Linux-only; on other systems it reports
itself as unavailable and the game runs normally.

## 3. Configuration

Every setting can be given in four ways. Later sources override earlier ones:

1. built-in defaults;
2. a JSON file passed with `-config FILE`;
3. environment variables `BACKROOMPOKER_<NAME>`;
4. command-line flags.

Useful helpers:

```bash
./bin/backroompoker -print-config            # effective configuration as JSON
```

```bash
./bin/backroompoker -config my.json -check-config   # validate and exit
```

```bash
./bin/backroompoker -version
```

The JSON file uses the camelCase names below. It may contain `//` comment
lines, and unknown keys are rejected so typos do not go unnoticed.
`configs/backroompoker.json` is a complete example.

### Network and files

| JSON | Flag | Default | Meaning |
|------|------|---------|---------|
| `listen` | `-listen` | `0.0.0.0` | address to listen on (`127.0.0.1` local only, `::` all IPv4 and IPv6) |
| `port` | `-port` | `8090` | TCP port |
| `dataDir` | `-data-dir` | `data` | directory for `scores.json` and `profiles.json` |
| `staticDir` | `-static-dir` | (embedded) | serve the client from a directory (development) |
| `tlsCert`, `tlsKey` | `-tls-cert`, `-tls-key` | | PEM certificate (full chain) and key; both enable HTTPS |
| `httpRedirectPort` | `-http-redirect-port` | `0` | with TLS: plain HTTP port that redirects to HTTPS and answers ACME challenges |
| `acmeWebroot` | `-acme-webroot` | | directory served at `/.well-known/acme-challenge/` on the redirect port |
| `trustedProxies` | `-trusted-proxies` | | CIDRs whose `X-Forwarded-For` is believed (for rate limits) |
| `frameAncestors` | `-frame-ancestors` | `'self'` | origins allowed to frame the game |
| `exitUrl` | `-exit-url` | | target of an *Exit* button when not inside the arcade (empty = no button) |
| `title` | `-title` | `BackroomPoker` | browser tab title |
| `language` | `-language` | `auto` | language for browsers that prefer neither English nor Swedish: `auto` (English), `en` or `sv`; each player can still change it |
| `logLevel` | `-log-level` | `info` | `debug`, `info`, `warn`, `error` |
| `logFormat` | `-log-format` | `text` | `text` or `json` |

### Limits

| JSON | Flag | Default | Meaning |
|------|------|---------|---------|
| `maxGames` | `-max-games` | `500` | games kept in memory |
| `maxGamesPerIp` | `-max-games-per-ip` | `8` | live games per client address (the oldest is dropped) |
| `gameTtl` | `-game-ttl` | `2h` | idle games are dropped after this long |
| `rateLimit` | `-rate-limit` | `20` | API requests per second per client address (burst 4×) |
| `maxScores` | `-max-scores` | `100` | score entries kept per difficulty |
| `topN` | `-top-n` | `10` | entries shown in a top list |
| `maxProfiles` | `-max-profiles` | `5000` | player profiles (XP) kept |

### Game defaults

These preselect the setup screen; players can change them.

| JSON | Flag | Default | Values |
|------|------|---------|--------|
| `defaultVenue` | `-default-venue` | `kitchen` | `vegas`, `kitchen`, `cellar`, `saloon`, `riverboat`, `montecarlo`, `speakeasy`, `penthouse` |
| `defaultVariant` | `-default-variant` | `holdem` | `holdem`, `omaha`, `shortdeck`, `draw`, `stud` |
| `defaultStructure` | `-default-structure` | (variant's usual) | `nolimit`, `potlimit`, `fixed` |
| `defaultMode` | `-default-mode` | `tournament` | `tournament`, `cash` |
| `defaultDifficulty` | `-default-difficulty` | `normal` | `superEasy`, `easy`, `normal`, `hard`, `superHard`, `insane` |
| `defaultOpponents` | `-default-opponents` | `4` | 1–5 computer players |
| `startingStack` | `-starting-stack` | `1500` | chips |
| `smallBlind`, `bigBlind` | `-small-blind`, `-big-blind` | `10`, `20` | in fixed limit the small bet equals the big blind and the big bet is twice it |
| `ante` | `-ante` | `0` | per-player ante (stud always uses at least a fifth of the big blind) |
| `handsPerLevel` | `-hands-per-level` | `8` | tournament hands between blind increases |

### Sandbox

| JSON | Flag | Default | Meaning |
|------|------|---------|---------|
| `sandbox` | `-sandbox` | `true` | master switch |
| `sandboxStrict` | `-sandbox-strict` | `false` | refuse to start if any mechanism cannot be applied |
| `landlock` | `-landlock` | `true` | file system and network restrictions |
| `seccomp` | `-seccomp` | `true` | system call filter |
| `dropCaps` | `-drop-caps` | `true` | drop all capabilities after binding |
| `noNewPrivs` | `-no-new-privs` | `true` | `PR_SET_NO_NEW_PRIVS` |
| `user`, `group` | `-user`, `-group` | | when started as root: switch to this account after binding |

Durations accept Go syntax (`90s`, `30m`, `2h`). Environment variables use
upper snake case, for example `BACKROOMPOKER_PORT=9000` or
`BACKROOMPOKER_DEFAULT_DIFFICULTY=hard`.

Example configuration:

```jsonc
{
  // a public server with TLS on the standard ports
  "listen": "::",
  "port": 443,
  "httpRedirectPort": 80,
  "tlsCert": "/etc/backroompoker/tls/cert.pem",
  "tlsKey": "/etc/backroompoker/tls/key.pem",
  "acmeWebroot": "/var/lib/backroompoker/acme",
  "dataDir": "/var/lib/backroompoker",
  "defaultVenue": "vegas",
  "defaultDifficulty": "hard"
}
```

**Signals:**

- `SIGHUP` reloads the TLS certificate and key.
- `SIGINT` and `SIGTERM` shut down gracefully: open requests finish, and the
  scores are already on disk.

## 4. Installing as a hardened service

On a systemd-based Linux:

```bash
make build
```

```bash
sudo scripts/install.sh
```

The installer:

- creates the system user `backroompoker`;
- installs `/usr/local/bin/backroompoker`;
- creates `/etc/backroompoker/config.json` from `configs/backroompoker.json`;
- sets up `/var/lib/backroompoker` for the data;
- installs and starts `backroompoker.service`;
- loads the SELinux module or the AppArmor profile, whichever the system uses.

Running it again upgrades the installation and keeps your configuration and
data. `--dry-run` shows what it would do, and `--help` lists the options.

```bash
systemctl status backroompoker
```

```bash
journalctl -u backroompoker -f
```

The first log lines report the sandbox, for example
`sandbox: user=unchanged no_new_privs=on caps=dropped landlock=abi6 seccomp=on`.

To change the port, edit `/etc/backroompoker/config.json` and restart the
service. For ports below 1024 the unit already grants
`CAP_NET_BIND_SERVICE` only for binding; the capability is dropped right
after. If SELinux is enforcing, label the new port as well:

```bash
sudo deploy/selinux/build.sh -p 9000
```

Remove the service (add `--purge` to delete the configuration and scores too):

```bash
sudo scripts/uninstall.sh
```

[SECURITY.md](SECURITY.md) explains every hardening measure and how to verify
it, for example with `systemd-analyze security backroompoker`.

## 5. TLS certificates

### Self-signed (LAN, testing)

```bash
sudo scripts/gen-selfsigned.sh -n poker.lan,192.168.1.20
```

This writes `/etc/backroompoker/tls/cert.pem` and `key.pem` (as a normal user
`./tls/`). Point `tlsCert` and `tlsKey` at them and restart. Browsers warn
until you accept the certificate or import `cert.pem` into the trust store.

### Let's Encrypt

The server must be reachable from the internet on port 80 for the http-01
challenge.

1. Start once with a self-signed certificate (as above), with
   `"port": 443, "httpRedirectPort": 80, "acmeWebroot": "/var/lib/backroompoker/acme"`.
2. Request the real certificate:

   ```bash
   sudo scripts/letsencrypt.sh -d poker.example.com -m you@example.com
   ```

The script uses the running server's webroot, installs the certificate and
reloads the server. It also installs a certbot deploy hook, so renewals are
copied and reloaded automatically. `backroompoker-certs-reload.path` reloads
the server whenever the certificate files change, and the server watches
their modification time as well.

Use `--staging` while testing. If you cannot use the webroot,
`--standalone` lets certbot bind port 80 itself, but the server must not be
using that port at the time.

## 6. Running inside the arcade launcher

BackroomPoker is ready for the
[arcade launcher](https://github.com/rom/arcadelauncher):

1. Build and copy the binary into the launcher's games directory, or let the
   launcher build it from the `source` section of the catalog entry.
2. Add the entry from `deploy/arcade/catalog-entry.json` to the `games` list of
   the launcher's `arcade.json`.
3. Copy `deploy/arcade/backroompoker.jpg` to the launcher's
   `web/img/covers/`.

The launcher then:

- starts the game on a loopback port and passes
  `-listen {address} -port {port} -data-dir {data}`;
- checks `/healthz`;
- shows the top scores from `/api/scores?difficulty=all`;
- frames the game in its own origin.

Inside the launcher:

- The title and pause menus show **Back to the arcade**.
- Holding **Esc** (or the launcher's gamepad exit combination) returns to the
  launcher at any time.
- A finished game is posted to `/api/scores`, which the launcher uses to
  notice the game over.
- Gamepads are read by the game itself (`nativeGamepad: true`).

Started on its own (no launcher), the same binary behaves as a normal web
game. Set `-exit-url` if you want an *Exit* button that leads somewhere.

## 7. Behind a reverse proxy

The client uses only relative URLs, so it works under any path prefix, for
example nginx with `location /poker/ { proxy_pass http://127.0.0.1:8090/; }`.
Set `-trusted-proxies 127.0.0.1/32,::1/128` so the rate limiter sees the real
client addresses from `X-Forwarded-For`. If another site frames the game, add
its origin to `-frame-ancestors`.

## 8. Playing

1. **New game.** Pick a venue, your name, how many computer players (1–5), the
   game, the betting structure, tournament or cash game, and the difficulty.
   *Stakes and blinds* sets the starting chips, blinds, ante and blind
   levels.
2. On your turn the action bar offers **Fold**, **Check/Call**,
   **Bet/Raise** and **All in**. In no limit and pot limit games a slider and
   the ½ pot, ¾ pot, Pot and Max buttons set the amount.
3. In **Five Card Draw**, tap the cards you want to exchange (or press 1–5),
   then press **Exchange** (or **Stand pat**).
4. In **Seven Card Stud**, your face-down cards are marked *Hidden*: the other
   players cannot see them.
5. Between hands press **Deal next hand**, or turn on automatic dealing in
   Settings → Gameplay.
6. The **menu** (Esc or P) has Resume, Settings, Hand rankings, Cash out or
   Leave, and Exit.
7. A tournament ends when you bust or win. A cash game ends when you cash out
   or go broke. Your score is the XP you earned, multiplied by the
   difficulty. The top lists are under **Top 10**.

### Default controls

| Action | Keys | Gamepad |
|--------|------|---------|
| Fold | F | X |
| Check / call | C | Y |
| Bet / raise | R | RT |
| All in | A | LT |
| Bet more / less | ↑ / ↓ (or = / −) | RB / LB |
| Pot-sized bet | T | |
| Move focus | ← / → | D-pad / stick |
| Confirm, deal next hand | Space / Enter | A |
| Draw: toggle card 1–5, exchange | 1–5, D | |
| Menu | Esc / P | B, Start |
| Help | H | Select |
| Music on/off | M | |
| Full screen | G | |
| Hurry the animation | Shift | |

Every key can be rebound in **Settings → Controls**: click a binding, press
the new key, Esc to clear.

The other Settings tabs:

- **Cards:** card faces, card backs, your own back image.
- **Look:** theme colours, felt colour, animation speed, reduced motion.
- **Sound:** music and effects volume.
- **Gameplay:** hand hints, automatic dealing, confirming all-ins.

Settings are stored in your browser.

### Language

The game speaks **English** and **Swedish** (svenska).

To switch, click a **flag** in the top right corner (on a phone it is hidden while
you play: open the menu), or use
**Settings → Language**, the row at the top of Settings, which also offers
*Automatic*. Which language is used:

1. A `?lang=sv` or `?lang=en` in the address applies until you pick a
   language yourself.
2. Otherwise your choice of flag or Settings → Language applies.
3. The default for that setting, *Automatic*, uses the
   browser's language: Swedish for `sv`, English for `en`.
4. For any other browser language, the server's `-language` option decides,
   and English if that is `auto`.

Switching takes effect at once, also in the middle of a game. Top 10
entries are shown in the reader's language, whatever language they were
played in.

## 9. HTTP API

JSON over HTTP; POST bodies must be `application/json` and come from the same
origin. All responses carry strict security headers.

| Method and path | Purpose |
|-----------------|---------|
| `GET /healthz` | liveness (`ok`) |
| `GET /api/info` | version, default language, venues, variants, structures, modes, difficulties, defaults |
| `GET /api/scores?difficulty=all\|<id>` | `{entries:[{name, score, date, difficulty, variant, venue, result, outcome, place, profit, hands, level}]}` |
| `POST /api/scores` | `{game, name}`: submit a finished game once; returns its rank |
| `GET /api/profile?name=` | XP, level and title of a player |
| `POST /api/games` | create a game: `{variant, structure, mode, difficulty, venue, opponents, name, startingStack, smallBlind, bigBlind, ante, handsPerLevel}` |
| `GET /api/games/{id}` | the current state |
| `POST /api/games/{id}/next` | deal the next hand |
| `POST /api/games/{id}/act` | `{action: fold\|check\|call\|bet\|raise\|allin, amount}` |
| `POST /api/games/{id}/draw` | `{discard: [indexes]}` |
| `POST /api/games/{id}/quit` | cash out / leave; returns the result |

Game replies are `{state, events, player}`. [DESIGN.md](DESIGN.md#3-the-server-is-the-dealer)
describes them.

## 10. Troubleshooting

| Symptom | Cause and fix |
|---------|---------------|
| `bind: permission denied` on port 80/443 | run through the systemd unit (it grants `CAP_NET_BIND_SERVICE`), or use a port ≥ 1024 |
| the log says `landlock=off` | kernel older than 5.13 or Landlock not enabled (`lsm=` boot parameter); the game still runs |
| `-sandbox-strict` refuses to start | one mechanism is unavailable; the log names it |
| no sound | browsers allow audio only after the first click or key press; check the M key and the volume in Settings |
| `429 Too Many Requests` | many players behind one address: raise `-rate-limit`, or set `-trusted-proxies` for your proxy |
| scores not saved | the data directory must be writable by the service user; see the log |
| the game is blank inside another site's frame | add that site's origin to `-frame-ancestors` |
