# Backroom Poker

**Deal yourself in, somewhere smoky, somewhere glittering.**

A classic poker game for the browser, served by a single hardened Go binary.
You sit down with one to five computer players: card sharps, cowboys,
grandmothers and high rollers, each with their own style. Choose where you
play, from a Las Vegas casino to the backroom behind a restaurant kitchen.

![Title screen](docs/images/title.jpg)

## Features

- **Five games:** Texas Hold'em, Omaha, Short Deck Hold'em, Five Card Draw
  and Seven Card Stud. Each can be played no limit, pot limit or fixed limit,
  as a tournament with rising blinds or as a cash game.
- **Eight venues**, each with a painted, animated backdrop, its own felt and
  its own music:

  | Venue | Music |
  |-------|-------|
  | Las Vegas Strip | lounge swing |
  | Backroom behind the Kitchen | gypsy jazz |
  | The Wine Cellar | blues |
  | Wild West Saloon | honky-tonk |
  | Mississippi Riverboat | Dixieland |
  | Monte Carlo Salon | a waltz |
  | 1920s Speakeasy | Charleston |
  | High-Roller Penthouse | deep house |
- **Six difficulties:** Super Easy, Easy, Normal, Hard, Super Hard and Insane.
  The computer players simulate hundreds of deals per decision, read your betting and
  bluff better as the level rises, and every hand you win is worth more XP.
- **XP and levels:** you earn XP for every hand you win, every player you
  knock out, every blind level you survive and every tournament you place in.
  Your level and title (*Fish* to *Poker God*) follow you between games.
  There is a **Top 10** for every difficulty.
- **Your own deck:** 6 card face designs (classic, four-colour, jumbo index,
  art deco and more), 10 card backs, or upload a picture of your own.
- **English and Swedish:** switch at any time with the flags in the top
  right corner or in Settings, or let the game follow the browser's language.
- **Settings:** rebind every key, pick UI themes and felt colours, set the
  animation speed, reduced motion, volumes, hand hints and automatic dealing.
- **Everything generated:** cards, characters, chips, venues, music and sound
  effects are all generated in the browser. There are no image or audio
  files, no CDN and no tracking.
- **Plays anywhere:**
  - touch on phones and tablets;
  - mouse and keyboard on the desktop;
  - a gamepad from the sofa on a 4K TV.
- **Arcade-ready:** a drop-in game for the
  [arcade launcher](https://github.com/rom/arcadelauncher), and it also runs
  on its own.
- **Hardened:**
  - Landlock, seccomp, dropped capabilities and `no_new_privs`;
  - a locked-down systemd unit, plus SELinux and AppArmor policies;
  - strict CSP and rate limits;
  - TLS with scripts for self-signed and Let's Encrypt certificates.

## Screenshots

| | |
|---|---|
| ![Hold'em in Las Vegas](docs/images/holdem-vegas.jpg) | ![Omaha in Monte Carlo](docs/images/omaha-montecarlo.jpg) |
| Texas Hold'em on the Las Vegas Strip | Pot-limit Omaha in the Monte Carlo salon |
| ![Draw poker in the saloon](docs/images/draw-saloon.jpg) | ![Seven card stud in the speakeasy](docs/images/stud-speakeasy.jpg) |
| Five Card Draw in the Wild West saloon | Seven Card Stud in a 1920s speakeasy |
| ![Short deck in the kitchen](docs/images/shortdeck-kitchen.jpg) | ![Hold'em in the penthouse](docs/images/holdem-penthouse.jpg) |
| Short Deck in the backroom behind the kitchen | The high-roller penthouse |
| ![Hold'em in the wine cellar](docs/images/holdem-cellar.jpg) | ![Hold'em on the riverboat](docs/images/holdem-riverboat.jpg) |
| The wine cellar | The Mississippi riverboat |
| ![New game](docs/images/setup.jpg) | ![Card designs](docs/images/settings-cards.jpg) |
| Choosing a venue, game and difficulty | Card faces and backs |
| ![Key bindings](docs/images/settings-controls.jpg) | ![Top 10](docs/images/top10.jpg) |
| Rebinding the controls | The top 10 |

On a phone:

<p>
  <img src="docs/images/phone-title.jpg" width="260" alt="Title screen on a phone">
  <img src="docs/images/phone-table.jpg" width="260" alt="The table on a phone">
</p>

## Quick start

You need Go 1.24 or newer.

```bash
make build
```

```bash
./bin/backroompoker
```

Then open <http://localhost:8090/>. To pick another port:

```bash
./bin/backroompoker -port 9000
```

Every option can be set on the command line, through `BACKROOMPOKER_*`
environment variables or in a JSON file (`-config`). See them all with:

```bash
./bin/backroompoker -h
```

To install it as a hardened systemd service:

```bash
sudo scripts/install.sh
```

## Documentation

- [docs/USAGE.md](docs/USAGE.md): installation, configuration reference,
  TLS, the arcade launcher, controls and the HTTP API.
- [docs/DESIGN.md](docs/DESIGN.md): design and architecture: the
  server-side engine, AI, XP, graphics, animation and audio.
- [docs/SECURITY.md](docs/SECURITY.md): threat model and the hardening
  (Landlock, seccomp, capabilities, systemd, SELinux, AppArmor), with how to
  verify each layer.

## Layout

```
cmd/backroompoker/   main program
internal/poker/      rules engine, hand evaluator, AI
internal/server/     HTTP API, security headers, TLS
internal/store/      top lists and XP profiles
internal/config/     flags, environment, JSON configuration
internal/sandbox/    Landlock, seccomp, capabilities
web/                 browser client (embedded in the binary)
deploy/              systemd, SELinux, AppArmor, arcade catalog entry
scripts/             install, uninstall, TLS certificates
docs/                documentation and screenshots
```

## License

GPL-3.0; see [LICENSE](LICENSE). The bundled fonts (Playfair Display,
Inter, Rye, Cinzel) are under the SIL Open Font License; their licence texts
are in `web/fonts/`.
