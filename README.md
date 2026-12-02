# apex-rush

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/sbx20100804/apex-rush/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/sbx20100804/apex-rush/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

APEX RUSH is an original top-down 2D circuit racer. Six drivers, three laps,
one champion. Brake early for the hairpin, ride the kerbs, and keep the field
close all the way to the chequered flag.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. No build step, no
network: the whole game is static files under `game/`.

## How to play

- **Arrow keys / WASD** — drive (Up = throttle, Down = brake / reverse)
- **R** — restart the race
- **P** — pause
- **M** — mute

## The race

- A closed circuit with a long straight, a tight hairpin, a kinked top
  straight and a sweeping final corner — a track you can recognise from one
  screenshot.
- Six drivers with their own colours, top speeds and racing lines; the AI
  brakes for corners, lifts off behind slower cars, and rubber-bands to keep
  the field close.
- 3 laps, lap times, best lap, total time, live position, and a best race
  time saved in your browser.
- Off the road the car slows down; scraping the wall scrubs speed and throws
  sparks; hard cornering drifts the tail out and leaves skid marks.
- Countdown lights, synthesized engine and skid sounds (WebAudio, no audio
  files), speed lines at full throttle, and a minimap with every car on it.

## Files

- `game/index.html` — the page; `game/src/` holds the game, one job per file
- `main.ts` — the hand-in program (copies `game/` + `screenshots/` and writes `dossier.json`)
- `serve.ts` — a tiny static server for local play
- `shots.json` — the four staged screenshot scenes

---

<sub>Entered on [make.fun](https://make.fun/?ref=4gnyc7k2&utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
