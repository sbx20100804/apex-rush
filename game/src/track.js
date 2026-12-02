// APEX RUSH — the circuit. The control points in config.js are baked into a
// closed Catmull-Rom spline, sampled into a dense polyline. Every car asks
// the track three questions: where am I on it (nearest sample), which way
// does the road point here, and how sharp is the corner ahead. Lap counting
// is progress along the samples, with a halfway checkpoint so cutting the
// start line backwards can never steal a lap.

import { TRACK_POINTS, TRACK_SAMPLES, ROAD_HALF } from './config.js';

/** One baked sample of the racing line. */
function makeSample(x, y) {
  return { x, y, angle: 0, dist: 0, curve: 0 };
}

/** Catmull-Rom point between p1 and p2, with p0 and p3 as neighbours. */
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x:
      0.5 *
      (2 * p1.x +
        (-p0.x + p2.x) * t +
        (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
        (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y:
      0.5 *
      (2 * p1.y +
        (-p0.y + p2.y) * t +
        (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
        (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

/** Bake the closed spline into TRACK_SAMPLES evenly spaced points. */
export function buildTrack() {
  const pts = TRACK_POINTS;
  const n = pts.length;
  const samples = [];
  const perSeg = TRACK_SAMPLES / n;
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let j = 0; j < perSeg; j += 1) {
      const p = catmullRom(p0, p1, p2, p3, j / perSeg);
      samples.push(makeSample(p.x, p.y));
    }
  }
  // Heading and cumulative distance along the loop.
  let total = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const a = samples[i];
    const b = samples[(i + 1) % samples.length];
    a.angle = Math.atan2(b.y - a.y, b.x - a.x);
    if (i > 0) total += Math.hypot(b.x - a.x, b.y - a.y);
    a.dist = total;
  }
  const length = total + Math.hypot(
    samples[0].x - samples[samples.length - 1].x,
    samples[0].y - samples[samples.length - 1].y,
  );
  // Corner sharpness at each sample: the turn rate over a short window,
  // used by the AI to brake early and by the HUD to warn of hairpins.
  const window = 14;
  for (let i = 0; i < samples.length; i += 1) {
    const before = samples[(i - window + samples.length) % samples.length];
    const after = samples[(i + window) % samples.length];
    let turn = after.angle - before.angle;
    while (turn > Math.PI) turn -= Math.PI * 2;
    while (turn < -Math.PI) turn += Math.PI * 2;
    samples[i].curve = turn;
  }
  return { samples, length, halfWidth: ROAD_HALF };
}

/**
 * Find the nearest sample to (x, y), searching a window around a hint index
 * first and falling back to a full scan. Returns { index, dist } where dist
 * is the sideways distance from the centreline (negative = left of travel).
 */
export function nearestSample(track, x, y, hint) {
  const samples = track.samples;
  const count = samples.length;
  const probe = (i) => {
    const s = samples[((i % count) + count) % count];
    const dx = x - s.x;
    const dy = y - s.y;
    return { i: ((i % count) + count) % count, d2: dx * dx + dy * dy };
  };
  let best = probe(hint);
  // Local walk: the closest sample is almost always near the last one.
  for (let step = 1; step <= 48; step += 1) {
    let improved = false;
    for (const cand of [probe(best.i + step), probe(best.i - step)]) {
      if (cand.d2 < best.d2) {
        best = cand;
        improved = true;
      }
    }
    if (!improved && step > 8) break;
  }
  // If the local walk landed far away, the car may have teleported: rescan.
  if (best.d2 > 220 * 220) {
    for (let i = 0; i < count; i += 1) {
      const cand = probe(i);
      if (cand.d2 < best.d2) best = cand;
    }
  }
  const s = samples[best.i];
  const nx = Math.cos(s.angle + Math.PI / 2);
  const ny = Math.sin(s.angle + Math.PI / 2);
  const side = (x - s.x) * nx + (y - s.y) * ny;
  return { index: best.i, side, dist: Math.sqrt(best.d2) };
}

/** Distance along the loop for a sample index, in world pixels. */
export function sampleDistance(track, index) {
  return track.samples[((index % track.samples.length) + track.samples.length) % track.samples.length].dist;
}

/**
 * The sharpest corner in the next `ahead` pixels of road from a sample:
 * the AI brakes for this, and the renderer uses it for corner warnings.
 */
export function maxCurveAhead(track, index, ahead) {
  const samples = track.samples;
  const count = samples.length;
  let worst = 0;
  const steps = Math.max(1, Math.round(ahead / (track.length / count)));
  for (let k = 0; k < steps; k += 1) {
    const c = Math.abs(samples[(index + k) % count].curve);
    if (c > worst) worst = c;
  }
  return worst;
}

/** Point on the centreline, moved sideways by `offset` pixels. */
export function pointAt(track, index, offset) {
  const s = track.samples[((index % track.samples.length) + track.samples.length) % track.samples.length];
  const nx = Math.cos(s.angle + Math.PI / 2);
  const ny = Math.sin(s.angle + Math.PI / 2);
  return { x: s.x + nx * offset, y: s.y + ny * offset, angle: s.angle };
}
