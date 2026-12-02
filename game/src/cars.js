// APEX RUSH — cars. One step function drives every car, player or AI: the
// player answers to the keyboard, the AI answers to the racing line. Lap
// progress is measured in metres of road travelled, unwrapped across the
// start line, so position on track is always a single honest number.

import {
  CAR_HALF_LENGTH,
  CAR_HALF_WIDTH,
  DRIVERS,
  OFFROAD_DRAG,
  OFFROAD_MARGIN,
  OFFROAD_TOP_SPEED,
  PLAYER_ACCEL,
  PLAYER_BRAKE,
  PLAYER_REVERSE_SPEED,
  PLAYER_TOP_SPEED,
  ROAD_HALF,
  STEER_RATE,
  TOTAL_LAPS,
} from './config.js';
import { maxCurveAhead, nearestSample, pointAt, sampleDistance } from './track.js';

/** A fresh car on the grid, staggered behind the start line. */
export function makeCar(driverIndex, track, gridSlot) {
  const driver = DRIVERS[driverIndex];
  const back = 46 + gridSlot * 42;
  const start = track.samples[0];
  const behind = track.samples[(track.samples.length - Math.round(back / (track.length / track.samples.length))) % track.samples.length];
  const lane = (gridSlot % 2 === 0 ? -1 : 1) * 24;
  const nx = Math.cos(behind.angle + Math.PI / 2);
  const ny = Math.sin(behind.angle + Math.PI / 2);
  return {
    driverIndex,
    name: driver.name,
    color: driver.color,
    dark: driver.dark,
    x: behind.x + nx * lane,
    y: behind.y + ny * lane,
    angle: behind.angle,
    speed: 0,
    steer: 0,
    drift: 0,
    sample: 0,
    side: lane,
    offroad: false,
    lap: 1,
    progress: -back,
    lapStartProgress: -back,
    lapTimes: [],
    lapStartTime: 0,
    finished: false,
    finishTime: 0,
    position: gridSlot + 1,
    scraping: false,
    smokeTimer: 0,
    topSpeed: driver.topSpeed,
    accel: driver.accel,
    grip: driver.grip,
    lane: driver.lane,
    skill: driver.skill,
    wobble: 0,
  };
}

/** Wrap an angle into (-PI, PI]. */
export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a <= -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Steer one car for a frame. `drive` is { throttle 0..1, brake 0..1,
 * steer -1..1 } for the player; the AI builds its own from the road ahead.
 */
export function stepCar(car, drive, dt, track, time) {
  const wasOffroad = car.offroad;
  // Steering bites harder at speed, but a parked car cannot turn.
  const speedFactor = Math.min(1, Math.abs(car.speed) / 220);
  const steerRate = STEER_RATE * car.grip * speedFactor * (car.speed < 0 ? -1 : 1);
  car.angle += drive.steer * steerRate * dt;
  car.steer = drive.steer;

  // Throttle, brakes, reverse and drag.
  if (drive.throttle > 0) car.speed += car.accel * drive.throttle * dt;
  if (drive.brake > 0) {
    if (car.speed > 40) car.speed -= PLAYER_BRAKE * drive.brake * dt;
    else car.speed -= car.accel * 0.6 * drive.brake * dt; // reverse
  }
  if (drive.throttle <= 0 && drive.brake <= 0) {
    car.speed -= Math.sign(car.speed) * Math.min(Math.abs(car.speed), 140 * dt);
  }

  // Where the car sits on the road decides its speed limit.
  const near = nearestSample(track, car.x, car.y, car.sample);
  car.sample = near.index;
  car.side = near.side;
  car.offroad = Math.abs(near.side) > ROAD_HALF - OFFROAD_MARGIN;
  const limit = car.offroad ? OFFROAD_TOP_SPEED : car.topSpeed;
  if (car.speed > limit) {
    car.speed -= (car.offroad ? OFFROAD_DRAG : 60) * dt;
    if (car.speed < limit) car.speed = limit;
  }
  if (car.speed < -PLAYER_REVERSE_SPEED) car.speed = -PLAYER_REVERSE_SPEED;

  // Drifting: hard steering at speed slides the tail out and costs grip.
  const hardTurn = Math.abs(drive.steer) > 0.72 && Math.abs(car.speed) > 330;
  car.drift = hardTurn ? Math.min(1, car.drift + dt * 4) : Math.max(0, car.drift - dt * 5);
  if (car.drift > 0.35) car.speed -= 26 * car.drift * dt;

  // Move along the heading, with a sideways slide while drifting.
  const slide = car.drift * 0.55 * drive.steer;
  const moveAngle = car.angle + slide * 0.28;
  car.x += Math.cos(moveAngle) * car.speed * dt;
  car.y += Math.sin(moveAngle) * car.speed * dt;

  // The wall: the road edge pushes the car back in and scrubs speed.
  const after = nearestSample(track, car.x, car.y, car.sample);
  car.sample = after.index;
  car.side = after.side;
  const edge = ROAD_HALF - CAR_HALF_WIDTH - 2;
  car.scraping = false;
  if (Math.abs(after.side) > edge) {
    const s = track.samples[after.index];
    const nx = Math.cos(s.angle + Math.PI / 2);
    const ny = Math.sin(s.angle + Math.PI / 2);
    const push = Math.abs(after.side) - edge;
    const sign = after.side > 0 ? -1 : 1;
    car.x += nx * push * sign;
    car.y += ny * push * sign;
    if (Math.abs(car.speed) > 120) {
      car.speed *= 0.94;
      car.scraping = true;
    }
  }
  if (car.offroad && !wasOffroad) car.speed *= 0.96;

  // Progress along the loop, unwrapped so laps count forward only.
  const here = sampleDistance(track, car.sample);
  const prev = ((car.progress % track.length) + track.length) % track.length;
  let delta = here - prev;
  if (delta < -track.length / 2) delta += track.length;
  if (delta > track.length / 2) delta -= track.length;
  // Ignore wild jumps (a teleport would fake a lap).
  if (Math.abs(delta) < 400) car.progress += delta;

  // Lap timing: crossing the line counts only after the halfway checkpoint.
  const half = track.length / 2;
  const crossed = Math.floor(car.progress / track.length);
  if (crossed >= car.lap && car.progress - car.lapStartProgress > half) {
    const lapTime = time - car.lapStartTime;
    car.lapTimes.push(lapTime);
    car.lapStartTime = time;
    car.lapStartProgress = car.progress;
    car.lap = crossed + 1;
    if (car.lap > TOTAL_LAPS && !car.finished) {
      car.finished = true;
      car.finishTime = time;
    }
  }
  return car;
}

/**
 * The AI driver: aim at a point up the road on its own racing line, brake
 * for the corner ahead, and ease off when a rival is right in front of it.
 * Rubber-banding keeps the field close: a car far behind gets a little
 * extra top speed, a runaway leader loses a little.
 */
export function aiDrive(car, cars, track, playerProgress) {
  const lookAhead = 150 + Math.abs(car.speed) * 0.42;
  const step = track.length / track.samples.length;
  const aheadIndex = car.sample + Math.round(lookAhead / step);
  const target = pointAt(track, aheadIndex, car.lane + car.wobble);
  const want = Math.atan2(target.y - car.y, target.x - car.x);
  let steer = wrapAngle(want - car.angle) * 2.2;
  steer = Math.max(-1, Math.min(1, steer));

  // Brake early for corners: the sharper the bend, the slower the entry.
  const curve = maxCurveAhead(track, car.sample, 260 + Math.abs(car.speed) * 0.5);
  const cornerSpeed = 620 - Math.min(1, curve * 2.4) * 260;
  let throttle = 1;
  let brake = 0;
  const targetSpeed = cornerSpeed * car.skill;
  if (car.speed > targetSpeed) {
    throttle = 0;
    brake = Math.min(1, (car.speed - targetSpeed) / 120);
  }
  // Rubber-band: stay within shouting distance of the player.
  const gap = playerProgress - car.progress;
  const band = Math.max(-26, Math.min(26, gap * 0.02));
  const effTop = car.topSpeed + band;
  if (car.speed > effTop) throttle = 0;

  // Do not ram the car ahead: lift off when close behind.
  for (const other of cars) {
    if (other === car) continue;
    const dx = other.x - car.x;
    const dy = other.y - car.y;
    const d = Math.hypot(dx, dy);
    if (d < 70 && d > 1) {
      const ahead = Math.cos(car.angle) * dx + Math.sin(car.angle) * dy;
      if (ahead > 0) {
        throttle = Math.min(throttle, 0.25);
        steer += (dx * -Math.sin(car.angle) + dy * Math.cos(car.angle) > 0 ? -0.35 : 0.35);
      }
    }
  }
  return { throttle, brake, steer: Math.max(-1, Math.min(1, steer)) };
}

/** Push overlapping cars apart so they cannot drive through each other. */
export function separateCars(cars) {
  for (let i = 0; i < cars.length; i += 1) {
    for (let j = i + 1; j < cars.length; j += 1) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = CAR_HALF_LENGTH * 1.6;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const ux = dx / d;
        const uy = dy / d;
        a.x -= ux * push;
        a.y -= uy * push;
        b.x += ux * push;
        b.y += uy * push;
        const avg = (a.speed + b.speed) / 2;
        a.speed = avg * 0.98;
        b.speed = avg * 0.98;
      }
    }
  }
}

/** Rank cars by race progress; finished cars keep their finish order. */
export function rankCars(cars) {
  const ordered = cars.slice().sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  ordered.forEach((car, i) => {
    car.position = i + 1;
  });
  return ordered;
}

/** Top speed the HUD shows for a car, in km/h. */
export function speedKmh(car) {
  return Math.round(Math.abs(car.speed) * 0.4);
}

export { PLAYER_TOP_SPEED };
