# Coin Slot Arcade

*English · [中文](README.zh-CN.md)*

**A browser arcade of twelve original games: seven short 3D showpieces and five quick cabinet games.** Nothing to install and no account: open the lobby, walk down a neon arcade hall, and pick a machine. Every model, texture, level and sound is generated in code, so the whole arcade is a folder of plain HTML and JavaScript.

| | | |
|:-:|:-:|:-:|
| ![Last Relay](games/last-relay/poster.webp) **Last Relay**<br>first-person shooter | | |
| ![Windrift](games/windrift/poster.webp) **风驰 Windrift**<br>coast road racing | ![Cargo Deck](games/cargo-deck/poster.webp) **Cargo Deck**<br>team shooter | ![Twin Gate](games/twin-gate/poster.webp) **双门 Twin Gate**<br>portal puzzles |
| ![Folded Steps](games/folded-steps/poster.webp) **折阶 Folded Steps**<br>impossible architecture | ![Pelican Pedal](games/pelican-pedal/poster.webp) **Pelican Pedal**<br>harbour delivery ride | ![Cloudspire](games/cloudspire/poster.webp) **Cloudspire**<br>runner above the clouds |

## Play in 30 seconds

**Online:** **https://mira190.github.io/coin-slot/**. Nothing to install; each game also has its own address, e.g. `…/coin-slot/games/windrift/`.

**Locally:**

The games are ES modules, so they need to be served over HTTP; opening the file directly won't work. Any static server does:

```bash
python3 -m http.server 8000      # or: npx serve .
```

Then open **http://localhost:8000**. Each game also runs on its own at `games/<id>/`, so you can bookmark or share one directly.

To put it online, upload the folder as-is to any static host (GitHub Pages, Cloudflare Pages, Netlify, S3). There's no build step.

**What you need:** a recent desktop Chrome, Edge, Firefox or Safari with WebGL 2. Every game has touch controls and a phone layout, but the 3D games are heavy: they lower their own quality when frames get slow, and a desktop with a graphics card shows them best. An internet connection is used for exactly two things: three.js from the jsDelivr CDN and fonts from Google Fonts.

## The games

### Main stage: 3D

| Game | What it is | Try this |
|---|---|---|
| **Last Relay** | Hold one rain-soaked loading yard through four waves of robot dogs, winged drones that dive in a swarm, and a slow tracked breaker with a shield across its front. Two to four minutes. | Get behind the breaker: the radiator on its back takes five times the damage. |
| **风驰 Windrift** | Three laps of a short coast road in the last sun after a shower, against four rivals. A cliff straight, a rock gallery, olive groves, a hairpin and a village arch. | Hold the drift through a bend until the bar is full, then let go for the long boost. |
| **Cargo Deck** | Four against four on the deck of a container ship at sea. A crane moves one container during the match, closing one lane and opening another. | Call the crane from a yellow control box while someone stands under the load. |
| **双门 Twin Gate** | A first-person puzzle in a flooded tide-power hall. A projector opens two linked gates on copper sheets, and you have five rooms to get the sluice open. About ten minutes. | Fall into one gate and fly out of the other at the same speed. |
| **折阶 Folded Steps** | Five architectural models on a collector's table. Their roads do not meet, except from where you stand. | Turn the brass crank until two far-apart ledges line up on screen, then walk across. |
| **Pelican Pedal** | A pelican on a vintage bicycle, three laps of a wet timber pier, thirty fish to deliver. | A full pouch pays double and makes the bicycle top-heavy. |
| **Cloudspire** | Carry a bronze bell along a ruined causeway above the clouds while the Hollow runs beside you. About a minute to the tower, then as far as you can. | Small bells push the Hollow back. |

### Mini cabinets

| Game | Genre | Controls |
|---|---|---|
| **Neon Circuit** | Night-traffic racer | ← → steer, ↓ brake, Space nitro |
| **Coil** | Snake | Arrow keys (up to two turns queue) |
| **Stackfall** | Falling-block puzzle | ← → move, ↑ rotate, ↓ soft drop, Space hard drop |
| **Brickstorm** | Brick breaker | Mouse or ← → to steer, Space to launch |
| **Lantern Drift** | One-tap flyer | Space, ↑ or tap to lift |

All five cabinets support swipe and tap on phones, **P** to pause, and remember your high score.

<details>
<summary><b>Full controls for the 3D games</b></summary>

**Last Relay**: **WASD** move · mouse look · left click fire · right click aim · **Shift** sprint · **R** reload · **Space** jump · **C** crouch · **E** pulse.

**风驰 Windrift**: **WASD** or arrows drive · hold **Shift** or **Space** to drift · **C** camera · **R** back on track. Gamepads work too.

**Cargo Deck**: **WASD** move · mouse look · left click fire · right click aim · **1 2 3** or wheel weapons · **Shift** sprint · **C** crouch · **Space** jump · **R** reload · **E** crane control box.

**双门 Twin Gate**: **WASD** move · mouse look · left click / **Q** jade gate · right click red gate · **Space** jump · **E** lift, set down · **R** back to dry ground.

**折阶 Folded Steps**: click or tap a stone to walk · drag the crank, or **Q/E** · **Z** undo · **R** restart · **H** hint.

**Pelican Pedal**: **A D / ← →** steer · **Space** flap, hold to glide · **W S** pedal harder, brake · **B** bell · **R** restart.

**Cloudspire**: ← → change lane · ↑ / **Space** jump · ↓ slide · swipe on touch screens.

In all of these **Esc** pauses and **M** turns the sound off.

</details>

## How it's put together

```
index.html             the lobby: a live 3D arcade hall that lists every game
arcade/                shared pieces: the game catalog, lobby, cabinet engine, styles
games/<id>/            one folder per game, each playable on its own
  index.html + src/      3D games: native ES modules, three.js via an import map
  game.js + src/         cabinet games: a module that runs inside the shared cabinet
  card.js                the 3D game's lobby card (title, card art, high score)
  poster.webp            lobby artwork
```

- **No build step, no dependencies to install.** Everything is hand-written JavaScript. The 3D games use [three.js](https://threejs.org) r186, loaded from a CDN.
- **Generated, not downloaded.** Terrain, buildings, characters, textures and every sound effect and music loop are produced at runtime, with no image or audio assets. The posters are real screenshots, used only by the lobby.
- **Private by default.** There's no analytics, no accounts and no server. High scores and settings stay in your browser's local storage.
- **Adding a game** takes a folder and one line: put the game in `games/<id>/` and add `{ id: '<id>' }` to `arcade/registry.js`. A 3D game provides `index.html` and a `card.js`; a cabinet game provides a `game.js` for the shared cabinet.

## About the games

Every title, character, level, map, model, texture and sound here was created for this project. The games draw on familiar genres (road racing, team shooters, portal and impossible-geometry puzzles, endless runners and classic arcade formats) but use no names, artwork, levels or other material from any existing game.

## License

[MIT](LICENSE) © 2026 Mira Wu. You're free to play, study, modify and reuse the code, including in your own projects, as long as the license notice comes along. three.js (used from its CDN) is MIT-licensed by its authors; the fonts are served by Google Fonts under their own open licenses.
