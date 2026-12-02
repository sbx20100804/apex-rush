// APEX RUSH — the game itself: state machine, world, loop.
// Screens: title -> countdown -> race -> finished, with paused on top of
// race. The title runs an attract race behind it. ?shot=<name>&seed=<n>
// stages a screenshot scene instead of waiting for a human: the autopilot
// drives, the simulation steps on a fixed clock, and the frame is drawn
// once, so the same seed always renders the same picture.

import { COUNTDOWN_SECONDS, DRIVERS, TOTAL_LAPS, VIEW_H, VIEW_W } from './config.js';
import { buildTrack } from './track.js';
import { aiDrive, makeCar, rankCars, separateCars, speedKmh, stepCar } from './cars.js';
import { attachInput, consume, makeInput, playerDrive } from './input.js';
import { bakeTrackLayer, buildScenery, drawFrame } from './render.js';
import { beep, ensureSound, finishFanfare, lapChime, makeSound, setMuted, updateEngine } from './sound.js';
import { mulberry32 } from './random.js';
import { stageShot, stepWorldOnce } from './shots.js';

const BEST_KEY = 'apex-rush-best-total';
const SHOT_DT = 1 / 60;

/** Read the saved best total race time, or null if there is none. */
export function loadBestTotal() {
  try {
    const raw = window.localStorage.getItem(BEST_KEY);
    const n = raw == null ? null : Number(raw);
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

/** Save a new best total race time. */
export function saveBestTotal(seconds) {
  try {
    window.localStorage.setItem(BEST_KEY, String(seconds));
  } catch {
    // Private mode or no storage: the best time just does not persist.
  }
}

/** A fresh world: track, grid, camera, particles, sound. */
export function makeWorld(seed) {
  const track = buildTrack();
  const scenery = buildScenery(track, seed);
  const cars = DRIVERS.map((_, i) => makeCar(i, track, i));
  const player = cars[0];
  return {
    track,
    scenery,
    trackLayer: null,
    cars,
    camera: { x: player.x, y: player.y },
    zoom: 1.0,
    particles: [],
    skids: [],
    screen: 'title',
    time: 0,
    raceStart: 0,
    countdownElapsed: 0,
    banner: null,
    bannerLife: 0,
    bannerColor: '#37d67a',
    bestLap: null,
    bestTotal: loadBestTotal(),
    newBest: false,
    finishAt: 0,
    muted: false,
    sound: makeSound(),
    input: makeInput(),
    rng: mulberry32(seed),
    seed,
  };
}

/** Put every car back on the grid and reset the race clock. */
export function resetRace(world) {
  const fresh = makeWorld(world.seed);
  fresh.trackLayer = world.trackLayer;
  fresh.bestTotal = world.bestTotal;
  fresh.muted = world.muted;
  fresh.sound = world.sound;
  fresh.input = world.input;
  Object.assign(world, fresh);
  world.screen = 'countdown';
  world.countdownElapsed = 0;
  world.raceStart = 0;
  world.time = 0;
}

/** The countdown: lights, beeps, then GO and the race clock starts. */
function stepCountdown(world, dt) {
  const before = Math.floor(world.countdownElapsed);
  world.countdownElapsed += dt;
  const now = Math.floor(world.countdownElapsed);
  if (now !== before && now < COUNTDOWN_SECONDS) beep(world.sound, 440, 0.15);
  // Hold the cars on the line; let them rev.
  updateEngine(world.sound, 0, false, false);
  if (world.countdownElapsed >= COUNTDOWN_SECONDS) {
    world.screen = 'race';
    world.raceStart = world.time;
    world.banner = 'GO!';
    world.bannerLife = 1.2;
    world.bannerColor = '#37d67a';
    beep(world.sound, 880, 0.4);
    for (const car of world.cars) {
      car.lapStartTime = world.time;
      car.lapStartProgress = car.progress;
    }
  }
}

/** One frame of the live game: input, state, physics, sound. */
export function stepGame(world, dt) {
  const input = world.input;
  if (consume(input, 'mute')) {
    world.muted = !world.muted;
    setMuted(world.sound, world.muted);
  }
  if (world.screen === 'title') {
    // Attract mode: the AI field races behind the title.
    for (let i = 1; i < world.cars.length; i += 1) {
      const ai = world.cars[i];
      stepCar(ai, aiDrive(ai, world.cars, world.track, 0), dt, world.track, world.time);
    }
    separateCars(world.cars);
    rankCars(world.cars);
    const leader = world.cars.slice(1).sort((a, b) => b.progress - a.progress)[0];
    world.camera.x = leader.x;
    world.camera.y = leader.y;
    world.zoom = 0.94;
    world.time += dt;
    if (consume(input, 'enter') || input.clicked) {
      input.clicked = false;
      ensureSound(world.sound);
      resetRace(world);
    }
    return;
  }
  if (world.screen === 'paused') {
    if (consume(input, 'pause') || consume(input, 'enter')) world.screen = 'race';
    if (consume(input, 'restart')) resetRace(world);
    return;
  }
  if (consume(input, 'pause') && world.screen === 'race') {
    world.screen = 'paused';
    return;
  }
  if (consume(input, 'restart')) {
    resetRace(world);
    return;
  }
  if (world.screen === 'countdown') {
    stepCountdown(world, dt);
    world.time += dt;
    return;
  }
  if (world.screen === 'finished') {
    // Confetti keeps falling; R races again.
    world.time += dt;
    stepWorldOnce(world, 0, 1);
    if (consume(input, 'restart') || consume(input, 'enter')) resetRace(world);
    return;
  }
  // Racing.
  const player = world.cars[0];
  const beforeLap = player.lap;
  stepWorldOnce(world, dt, 1);
  if (player.lap > beforeLap && player.lap <= TOTAL_LAPS) lapChime(world.sound);
  if (player.finished && world.screen === 'finished') {
    finishFanfare(world.sound);
    const total = player.finishTime - world.raceStart;
    if (world.bestTotal == null || total < world.bestTotal) {
      world.bestTotal = total;
      world.newBest = true;
      saveBestTotal(total);
    }
    // Confetti over the results panel, around the player's car.
    for (let i = 0; i < 90; i += 1) {
      world.particles.push({
        kind: 'confetti',
        x: player.x - 560 + world.rng() * 1120,
        y: player.y - 320 + world.rng() * 560,
        vx: (world.rng() - 0.5) * 60,
        vy: 30 + world.rng() * 60,
        rot: world.rng() * Math.PI,
        color: ['#ff5a2a', '#ffd23e', '#37d67a', '#2f9bff', '#b678ff'][i % 5],
        life: 1,
      });
    }
  }
  updateEngine(world.sound, speedKmh(player), player.drift > 0.35, true);
}

/** Boot the game: canvas, world, shot mode or the live loop. */
export function boot() {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const params = new URLSearchParams(window.location.search);
  const shotName = params.get('shot');
  const seed = Number(params.get('seed') || '7') || 7;
  const world = makeWorld(seed);
  world.trackLayer = bakeTrackLayer(world.track, world.scenery);
  attachInput(world.input, window);
  if (shotName) {
    // Staged screenshot: simulate on a fixed clock, draw once, stop. The
    // page exposes the staged scene so the screenshot tool can wait for it.
    const staged = stageShot(shotName, world, seed);
    world.screen = staged.screen;
    world.bestTotal = staged.best;
    world.bestLap = staged.bestLap;
    drawFrame(ctx, world);
    window.__apexShotReady = true;
    window.__apexShot = staged;
    return world;
  }
  // Live game: requestAnimationFrame with a clamped delta.
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    stepGame(world, dt);
    drawFrame(ctx, world);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  return world;
}

boot();
