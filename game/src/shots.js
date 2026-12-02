// APEX RUSH — staged screenshots. The game reads ?shot=<name>&seed=<n> and
// plays itself forward with an autopilot, so every screenshot is a real
// render of the real simulation, not a posed mock-up. The autopilot drives
// the player car the same way a good human would: full throttle on the
// straights, brake before the corner, aim at the apex. Fixed timesteps and
// a fixed seed make each scene byte-for-byte repeatable.

import { TOTAL_LAPS } from './config.js';
import { aiDrive, stepCar, separateCars, rankCars } from './cars.js';
import { playerDrive } from './input.js';

export const SHOT_SECONDS = 1 / 60;

/** The autopilot: like aiDrive, but tuned to win — it drives the player. */
export function autopilot(car, cars, track, skill) {
  const drive = aiDrive(car, cars, track, car.progress);
  // A skilled autopilot brakes later and carries more speed through turns.
  if (skill >= 1) {
    drive.brake = Math.max(0, drive.brake - 0.25);
    drive.throttle = 1;
  }
  return drive;
}

/**
 * One fixed step of the race: every car moves, particles age, the camera
 * follows. `skill` 0 = cautious autopilot, 1 = flat out.
 */
export function stepWorldOnce(world, dt, skill) {
  const player = world.cars[0];
  const drive = world.screen === 'race' || world.screen === 'countdown'
    ? autopilot(player, world.cars, world.track, skill)
    : playerDrive(world.input);
  const beforeLap = player.lap;
  stepCar(player, drive, dt, world.track, world.time);
  for (let i = 1; i < world.cars.length; i += 1) {
    const ai = world.cars[i];
    const aiD = ai.finished ? { throttle: 0, brake: 1, steer: 0 } : aiDrive(ai, world.cars, world.track, player.progress);
    stepCar(ai, aiD, dt, world.track, world.time);
  }
  separateCars(world.cars);
  rankCars(world.cars);
  if (player.lap > beforeLap && player.lap <= TOTAL_LAPS) {
    world.banner = player.lap === TOTAL_LAPS ? 'FINAL LAP!' : `LAP ${player.lap}`;
    world.bannerLife = 1.6;
    world.bannerColor = '#37d67a';
  }
  if (player.finished && world.screen !== 'finished') {
    world.screen = 'finished';
    world.finishAt = world.time;
  }
  world.time += dt;
  updateParticles(world, dt);
  updateCamera(world, dt);
}

/** Smoke from drifting tyres, sparks from wall scrapes, confetti at the win. */
export function updateParticles(world, dt) {
  for (const car of world.cars) {
    if (car.drift > 0.35 && Math.abs(car.speed) > 200) {
      car.smokeTimer -= dt;
      if (car.smokeTimer <= 0) {
        car.smokeTimer = 0.05;
        const back = { x: car.x - Math.cos(car.angle) * 16, y: car.y - Math.sin(car.angle) * 16 };
        world.particles.push({ kind: 'smoke', x: back.x, y: back.y, size: 9, life: 1 });
        const prev = car.prevPos || back;
        world.skids.push({ x1: prev.x, y1: prev.y, x2: back.x, y2: back.y, life: 1 });
        if (world.skids.length > 420) world.skids.shift();
      }
    }
    car.prevPos = { x: car.x - Math.cos(car.angle) * 16, y: car.y - Math.sin(car.angle) * 16 };
    if (car.scraping && Math.abs(car.speed) > 120) {
      for (let i = 0; i < 2; i += 1) {
        // Deterministic sparks: the world's seeded generator, never Math.random,
        // so a staged screenshot renders byte-for-byte the same every take.
        world.particles.push({
          kind: 'spark',
          x: car.x + (world.rng() - 0.5) * 20,
          y: car.y + (world.rng() - 0.5) * 20,
          vx: (world.rng() - 0.5) * 300,
          vy: (world.rng() - 0.5) * 300,
          life: 1,
        });
      }
    }
  }
  for (const p of world.particles) {
    p.life -= dt * (p.kind === 'smoke' ? 0.9 : 2.2);
    if (p.kind === 'spark' || p.kind === 'confetti') {
      p.x += (p.vx || 0) * dt;
      p.y += (p.vy || 0) * dt;
      if (p.kind === 'confetti') p.y += 60 * dt;
    }
  }
  world.particles = world.particles.filter((p) => p.life > 0);
  for (const s of world.skids) s.life -= dt / 7;
  world.skids = world.skids.filter((s) => s.life > 0);
  if (world.bannerLife > 0) world.bannerLife -= dt;
  if (world.bannerLife <= 0) world.banner = null;
}

/** Chase camera: look ahead along the player's motion, ease the zoom out. */
export function updateCamera(world, dt) {
  const player = world.cars[0];
  const look = 90;
  const tx = player.x + Math.cos(player.angle) * look * Math.min(1, Math.abs(player.speed) / 400);
  const ty = player.y + Math.sin(player.angle) * look * Math.min(1, Math.abs(player.speed) / 400);
  const k = Math.min(1, dt * 5);
  world.camera.x += (tx - world.camera.x) * k;
  world.camera.y += (ty - world.camera.y) * k;
  const targetZoom = 1.06 - Math.min(0.16, Math.abs(player.speed) / 620 * 0.16);
  world.zoom += (targetZoom - world.zoom) * Math.min(1, dt * 2);
}

/**
 * Stage one screenshot scene and return { screen, best } for the HUD.
 * - title: attract mode — the AI field races while the title sits on top.
 * - race: lap 2, mid-pack, the player fighting for position.
 * - duel: lap 3, nose to tail with the leader near the finish.
 * - finish: the results panel after the player takes the chequered flag.
 * Any other name is the title.
 */
export function stageShot(name, world, seed) {
  // The duel runs at a cautious pace so the player stays inside the pack;
  // the finish runs flat out so the player takes the flag.
  const skill = name === 'finish' ? 1 : name === 'duel' ? 0.72 : 0.9;
  if (name !== 'race' && name !== 'duel' && name !== 'finish') {
    // Attract mode: hide the player car off the grid and let the AI race.
    world.screen = 'title';
    world.cars[0].x = -500;
    world.cars[0].y = -500;
    world.cars[0].progress = -100000;
    for (let i = 0; i < 14 / SHOT_SECONDS; i += 1) {
      for (let j = 1; j < world.cars.length; j += 1) {
        const ai = world.cars[j];
        stepCar(ai, aiDrive(ai, world.cars, world.track, 0), SHOT_SECONDS, world.track, world.time);
      }
      separateCars(world.cars);
      rankCars(world.cars);
      world.time += SHOT_SECONDS;
      updateParticles(world, SHOT_SECONDS);
      // Camera rides with the leader during attract mode.
      const leader = world.cars.slice(1).sort((a, b) => b.progress - a.progress)[0];
      world.camera.x = leader.x;
      world.camera.y = leader.y;
      world.zoom = 0.94;
    }
    return { screen: 'title', best: 62.483, bestLap: 19.842 };
  }
  world.screen = 'race';
  world.raceStart = 0;
  const targetLap = name === 'finish' ? TOTAL_LAPS : name === 'duel' ? 3 : 2;
  const limit = name === 'finish' ? 400 : 240;
  let enteredAt = null;
  for (let i = 0; i < limit / SHOT_SECONDS; i += 1) {
    stepWorldOnce(world, SHOT_SECONDS, skill);
    if (world.cars[0].finished) break;
    if (name !== 'finish' && world.cars[0].lap >= targetLap) {
      if (enteredAt === null) enteredAt = world.time;
      const intoLap = world.time - enteredAt;
      const player = world.cars[0];
      let nearest = Infinity;
      for (let j = 1; j < world.cars.length; j += 1) {
        const d = Math.hypot(world.cars[j].x - player.x, world.cars[j].y - player.y);
        if (d < nearest) nearest = d;
      }
      // Race: catch the player flat out on a straight with a rival in
      // frame, speed lines showing.
      if (name === 'race') {
        if ((intoLap >= 2 && Math.abs(player.speed) > 380 && nearest < 520) || intoLap >= 12) break;
      } else if (name === 'duel') {
        // Duel: catch the player nose to tail with the nearest rival.
        if ((intoLap >= 3 && nearest < 280) || intoLap >= 10) break;
      }
    }
  }
  if (name === 'finish' && world.cars[0].finished) {
    // Fresh confetti around the player's car (world coordinates, near the
    // camera), right before the shot, so it is still in the air.
    const px = world.cars[0].x;
    const py = world.cars[0].y;
    for (let i = 0; i < 90; i += 1) {
      const n = (seed * 31 + i * 47) % 997;
      const colors = ['#ff5a2a', '#ffd23e', '#37d67a', '#2f9bff', '#b678ff'];
      world.particles.push({
        kind: 'confetti',
        x: px - 560 + ((n * 131) % 1120),
        y: py - 320 + ((n * 71) % 560),
        vx: (n % 40) - 20,
        vy: 20 + (n % 40),
        rot: n,
        color: colors[n % colors.length],
        life: 1,
      });
    }
  }
  const playerTotal = world.cars[0].finished ? world.cars[0].finishTime - world.raceStart : null;
  return {
    screen: world.screen,
    best: playerTotal != null ? playerTotal : 62.483,
    bestLap: 19.842,
  };
}
