// APEX RUSH — rendering. Everything is drawn on one canvas: the grass and
// the road, the cars, the smoke and sparks, the HUD and the screens. The
// camera follows the player with a little look-ahead and pulls back slightly
// at speed, so speed is visible in the frame. Nothing here reads the clock:
// every animated value comes from world.time, so a staged screenshot is
// byte-for-byte repeatable.

import { VIEW_H, VIEW_W, ROAD_HALF, TOTAL_LAPS, WORLD_H, WORLD_W } from './config.js';
import { mulberry32, range } from './random.js';
import { speedKmh } from './cars.js';

const CAR_HALF_LEN = 17;
const CAR_HALF_WID = 9;

/** Format seconds as M:SS.mmm. */
export function formatTime(seconds) {
  if (seconds == null || !Number.isFinite(seconds)) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  const whole = Math.floor(s);
  const ms = Math.floor((s - whole) * 1000);
  return `${m}:${String(whole).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

/** Ordinal for a race position: 1 -> 1st. */
export function ordinal(n) {
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return `${n}th`;
}

/** Seeded trackside scenery: trees, tyre stacks and grandstands. */
export function buildScenery(track, seed) {
  const rng = mulberry32(seed);
  const trees = [];
  const tyres = [];
  for (let i = 0; i < 260; i += 1) {
    const x = range(rng, 40, WORLD_W - 40);
    const y = range(rng, 40, WORLD_H - 40);
    // Keep trees off the road.
    let clear = true;
    for (let s = 0; s < track.samples.length; s += 24) {
      const p = track.samples[s];
      if (Math.hypot(p.x - x, p.y - y) < ROAD_HALF + 46) {
        clear = false;
        break;
      }
    }
    if (clear) trees.push({ x, y, r: range(rng, 14, 26), shade: range(rng, 0, 1) });
  }
  // Tyre stacks guard the hairpin (samples near the west end).
  for (const idx of [70, 76, 82, 88, 400, 406]) {
    const s = track.samples[idx % track.samples.length];
    const nx = Math.cos(s.angle + Math.PI / 2);
    const ny = Math.sin(s.angle + Math.PI / 2);
    tyres.push({ x: s.x + nx * (ROAD_HALF + 26), y: s.y + ny * (ROAD_HALF + 26) });
    tyres.push({ x: s.x - nx * (ROAD_HALF + 26), y: s.y - ny * (ROAD_HALF + 26) });
  }
  return { trees, tyres };
}

/** A grass tile with seeded speckles, drawn once and tiled. */
function makeGrassTile() {
  const tile = document.createElement('canvas');
  tile.width = 256;
  tile.height = 256;
  const g = tile.getContext('2d');
  g.fillStyle = '#2e7d32';
  g.fillRect(0, 0, 256, 256);
  const rng = mulberry32(20261202);
  for (let i = 0; i < 420; i += 1) {
    g.fillStyle = rng() < 0.5 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.05)';
    g.fillRect(rng() * 256, rng() * 256, 3, 3);
  }
  for (let i = 0; i < 26; i += 1) {
    g.fillStyle = 'rgba(255,255,255,0.04)';
    g.fillRect(rng() * 256, rng() * 256, 14, 2);
  }
  return tile;
}

/** The whole track, baked once into an offscreen canvas at world size. */
export function bakeTrackLayer(track, scenery) {
  const layer = document.createElement('canvas');
  layer.width = WORLD_W;
  layer.height = WORLD_H;
  const g = layer.getContext('2d');
  const grass = makeGrassTile();
  const pattern = g.createPattern(grass, 'repeat');
  g.fillStyle = pattern;
  g.fillRect(0, 0, WORLD_W, WORLD_H);

  const path = () => {
    g.beginPath();
    g.moveTo(track.samples[0].x, track.samples[0].y);
    for (let i = 1; i < track.samples.length; i += 1) g.lineTo(track.samples[i].x, track.samples[i].y);
    g.closePath();
  };

  // Road body, drawn as a thick stroke of the centreline.
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.lineWidth = ROAD_HALF * 2;
  g.strokeStyle = '#3d4149';
  path();
  g.stroke();
  g.lineWidth = ROAD_HALF * 2 - 14;
  g.strokeStyle = '#43484f';
  path();
  g.stroke();
  // Kerbs: red and white dashes along both road edges, each drawn on its
  // own offset copy of the centreline so the dashes sit on the kerb. They
  // go on after the road body, or the asphalt would paint over them.
  const kerbPath = (side) => {
    g.beginPath();
    for (let i = 0; i < track.samples.length; i += 1) {
      const s = track.samples[i];
      const nx = Math.cos(s.angle + Math.PI / 2) * side * (ROAD_HALF - 4);
      const ny = Math.sin(s.angle + Math.PI / 2) * side * (ROAD_HALF - 4);
      if (i === 0) g.moveTo(s.x + nx, s.y + ny);
      else g.lineTo(s.x + nx, s.y + ny);
    }
    g.closePath();
  };
  for (const side of [-1, 1]) {
    g.lineWidth = 9;
    g.setLineDash([26, 26]);
    g.lineDashOffset = side > 0 ? 0 : 26;
    g.strokeStyle = '#d23b2e';
    kerbPath(side);
    g.stroke();
    g.lineDashOffset = side > 0 ? 26 : 0;
    g.strokeStyle = '#f2f2f2';
    kerbPath(side);
    g.stroke();
    g.setLineDash([]);
  }
  // Centre dashes.
  g.lineWidth = 4;
  g.setLineDash([30, 34]);
  g.strokeStyle = 'rgba(240,240,240,0.55)';
  path();
  g.stroke();
  g.setLineDash([]);

  // Start line: a chequered strip across the road at sample 0.
  const s0 = track.samples[0];
  const nx = Math.cos(s0.angle + Math.PI / 2);
  const ny = Math.sin(s0.angle + Math.PI / 2);
  const cell = 9;
  for (let i = -Math.floor(ROAD_HALF / cell); i < Math.floor(ROAD_HALF / cell); i += 1) {
    for (let j = 0; j < 2; j += 1) {
      const cx = s0.x + nx * (i * cell + cell / 2) + Math.cos(s0.angle) * (j * cell - cell);
      const cy = s0.y + ny * (i * cell + cell / 2) + Math.sin(s0.angle) * (j * cell - cell);
      g.fillStyle = (i + j) % 2 === 0 ? '#f5f5f5' : '#161616';
      g.save();
      g.translate(cx, cy);
      g.rotate(s0.angle);
      g.fillRect(-cell / 2, -cell / 2, cell, cell);
      g.restore();
    }
  }
  // Corner chevrons on the sharpest bends: red arrows on the grass outside.
  for (let i = 0; i < track.samples.length; i += 1) {
    const s = track.samples[i];
    if (Math.abs(s.curve) < 0.24) continue;
    if (i % 6 !== 0) continue;
    const dir = s.curve > 0 ? 1 : -1;
    const ox = Math.cos(s.angle + Math.PI / 2) * (ROAD_HALF + 34) * dir;
    const oy = Math.sin(s.angle + Math.PI / 2) * (ROAD_HALF + 34) * dir;
    g.save();
    g.translate(s.x + ox, s.y + oy);
    g.rotate(s.angle);
    g.fillStyle = '#e8b10c';
    g.beginPath();
    g.moveTo(12, 0);
    g.lineTo(-8, -10);
    g.lineTo(-8, 10);
    g.closePath();
    g.fill();
    g.restore();
  }
  // Trees and tyre stacks.
  for (const t of scenery.trees) {
    g.fillStyle = t.shade < 0.5 ? '#1f5c26' : '#2a8a35';
    g.beginPath();
    g.arc(t.x, t.y, t.r, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.12)';
    g.beginPath();
    g.arc(t.x - t.r * 0.3, t.y - t.r * 0.3, t.r * 0.45, 0, Math.PI * 2);
    g.fill();
  }
  for (const t of scenery.tyres) {
    g.fillStyle = '#191919';
    g.beginPath();
    g.arc(t.x, t.y, 12, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#2c2c2c';
    g.beginPath();
    g.arc(t.x, t.y, 6, 0, Math.PI * 2);
    g.fill();
  }
  // Grandstand blocks beside the start straight.
  g.fillStyle = '#5d6d7e';
  g.fillRect(330, 1470, 260, 44);
  g.fillStyle = '#7f8c9b';
  for (let i = 0; i < 8; i += 1) g.fillRect(340 + i * 32, 1478, 22, 10);
  g.fillStyle = '#e8b10c';
  g.font = 'bold 20px sans-serif';
  g.fillText('APEX RUSH', 352, 1532);
  return layer;
}

/** Draw one car: body, cabin, stripes, number, player marker. */
function drawCar(g, car, isPlayer, time) {
  g.save();
  g.translate(car.x, car.y);
  const slip = car.drift * 0.22 * Math.sign(car.steer || 1);
  g.rotate(car.angle + slip);
  // Shadow.
  g.fillStyle = 'rgba(0,0,0,0.35)';
  g.beginPath();
  g.roundRect(-CAR_HALF_LEN + 2, -CAR_HALF_WID + 3, CAR_HALF_LEN * 2, CAR_HALF_WID * 2, 7);
  g.fill();
  // Body.
  g.fillStyle = car.color;
  g.beginPath();
  g.roundRect(-CAR_HALF_LEN, -CAR_HALF_WID, CAR_HALF_LEN * 2, CAR_HALF_WID * 2, 7);
  g.fill();
  g.fillStyle = car.dark;
  g.fillRect(-CAR_HALF_LEN + 2, -CAR_HALF_WID, 5, CAR_HALF_WID * 2);
  // Cabin and windscreen.
  g.fillStyle = '#101418';
  g.beginPath();
  g.roundRect(-4, -CAR_HALF_WID + 2, 12, CAR_HALF_WID * 2 - 4, 4);
  g.fill();
  g.fillStyle = 'rgba(140,200,255,0.85)';
  g.fillRect(4, -CAR_HALF_WID + 3, 3, CAR_HALF_WID * 2 - 6);
  // Racing stripe and number.
  g.fillStyle = 'rgba(255,255,255,0.9)';
  g.fillRect(-CAR_HALF_LEN + 6, -2, CAR_HALF_LEN * 2 - 12, 4);
  g.fillStyle = '#ffffff';
  g.font = 'bold 11px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(String(car.driverIndex + 1), -CAR_HALF_LEN + 11, 0);
  // Headlights.
  g.fillStyle = '#fff6b0';
  g.fillRect(CAR_HALF_LEN - 2, -CAR_HALF_WID + 2, 2, 4);
  g.fillRect(CAR_HALF_LEN - 2, CAR_HALF_WID - 6, 2, 4);
  g.restore();
  // Player marker: a floating chevron above the car.
  if (isPlayer) {
    const bob = Math.sin(time * 5) * 3;
    g.save();
    g.translate(car.x, car.y - 34 + bob);
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.moveTo(0, 8);
    g.lineTo(-9, -4);
    g.lineTo(9, -4);
    g.closePath();
    g.fill();
    g.restore();
  }
}

/** Skid marks left by drifting cars. */
function drawSkids(g, skids) {
  g.save();
  g.lineCap = 'round';
  for (const s of skids) {
    g.strokeStyle = `rgba(20,20,20,${0.35 * s.life})`;
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(s.x1, s.y1);
    g.lineTo(s.x2, s.y2);
    g.stroke();
  }
  g.restore();
}

/** Smoke puffs and sparks. */
function drawParticles(g, particles) {
  for (const p of particles) {
    if (p.kind === 'smoke') {
      g.fillStyle = `rgba(220,220,220,${0.4 * p.life})`;
      g.beginPath();
      g.arc(p.x, p.y, p.size * (1.6 - p.life * 0.6), 0, Math.PI * 2);
      g.fill();
    } else if (p.kind === 'spark') {
      g.strokeStyle = `rgba(255,${Math.floor(140 + 100 * p.life)},40,${p.life})`;
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(p.x, p.y);
      g.lineTo(p.x - p.vx * 0.05, p.y - p.vy * 0.05);
      g.stroke();
    } else if (p.kind === 'confetti') {
      g.fillStyle = p.color;
      g.save();
      g.translate(p.x, p.y);
      g.rotate(p.rot);
      g.fillRect(-3, -2, 6, 4);
      g.restore();
    }
  }
}

/** Speed streaks at the screen edges when the player is flat out. */
function drawSpeedLines(g, speed01, rngSeed) {
  if (speed01 < 0.55) return;
  const rng = mulberry32(rngSeed);
  g.save();
  g.strokeStyle = `rgba(255,255,255,${0.25 * (speed01 - 0.5)})`;
  g.lineWidth = 2;
  for (let i = 0; i < 14; i += 1) {
    const edge = rng();
    const y = rng() * VIEW_H;
    const x = edge < 0.5 ? rng() * 130 : VIEW_W - rng() * 130;
    const len = 30 + rng() * 70 * speed01;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (edge < 0.5 ? -len : len), y);
    g.stroke();
  }
  g.restore();
}

/** The race HUD: lap, time, best, position, speed, minimap. */
function drawHud(g, world) {
  const player = world.cars[0];
  const bestLap = player.lapTimes.length ? Math.min(...player.lapTimes) : world.bestLap;
  g.save();
  // Top bar.
  g.fillStyle = 'rgba(10,14,20,0.72)';
  g.fillRect(0, 0, VIEW_W, 64);
  g.fillStyle = '#ffffff';
  g.textBaseline = 'alphabetic';
  g.textAlign = 'left';
  g.font = 'bold 26px sans-serif';
  g.fillText(`LAP ${Math.min(player.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, 20, 42);
  g.font = 'bold 22px sans-serif';
  g.textAlign = 'center';
  g.fillText(formatTime(world.time - world.raceStart), VIEW_W / 2, 40);
  g.font = '16px sans-serif';
  g.fillStyle = '#c8d2dc';
  g.fillText(`BEST ${formatTime(bestLap)}`, VIEW_W / 2 + 250, 38);
  // Position badge, top right.
  const posColor = player.position === 1 ? '#e8b10c' : player.position <= 3 ? '#dfe6ee' : '#9fb0c0';
  g.fillStyle = posColor;
  g.font = 'bold 34px sans-serif';
  g.textAlign = 'right';
  g.fillText(ordinal(player.position), VIEW_W - 20, 44);
  g.font = '15px sans-serif';
  g.fillStyle = '#c8d2dc';
  g.fillText(`OF ${world.cars.length}`, VIEW_W - 20, 60 - 2);
  // Speed, bottom right.
  const kmh = speedKmh(player);
  g.textAlign = 'right';
  g.fillStyle = 'rgba(10,14,20,0.72)';
  g.fillRect(VIEW_W - 220, VIEW_H - 96, 200, 76);
  g.fillStyle = '#ffffff';
  g.font = 'bold 44px sans-serif';
  g.fillText(String(kmh), VIEW_W - 66, VIEW_H - 38);
  g.font = '16px sans-serif';
  g.fillStyle = '#c8d2dc';
  g.fillText('km/h', VIEW_W - 28, VIEW_H - 38);
  // Speed bar.
  g.fillStyle = 'rgba(255,255,255,0.18)';
  g.fillRect(VIEW_W - 200, VIEW_H - 26, 180, 8);
  g.fillStyle = kmh > 200 ? '#ff5a2a' : '#37d67a';
  g.fillRect(VIEW_W - 200, VIEW_H - 26, 180 * Math.min(1, kmh / 250), 8);
  // Off-road warning.
  if (player.offroad) {
    g.textAlign = 'center';
    g.fillStyle = '#ffb02e';
    g.font = 'bold 20px sans-serif';
    g.fillText('OFF TRACK — SLOW!', VIEW_W / 2, VIEW_H - 116);
  }
  // Minimap, bottom left.
  drawMinimap(g, world);
  g.restore();
}

/** Track outline with a dot per car, bottom left. */
function drawMinimap(g, world) {
  const w = 210;
  const h = 142;
  const x0 = 16;
  const y0 = VIEW_H - h - 16;
  g.fillStyle = 'rgba(10,14,20,0.72)';
  g.fillRect(x0, y0, w, h);
  const sx = w / 2600;
  const sy = h / 1760;
  const scale = Math.min(sx, sy) * 0.94;
  const ox = x0 + (w - 2600 * scale) / 2;
  const oy = y0 + (h - 1760 * scale) / 2;
  g.save();
  g.beginPath();
  g.moveTo(ox + world.track.samples[0].x * scale, oy + world.track.samples[0].y * scale);
  for (let i = 1; i < world.track.samples.length; i += 1) {
    g.lineTo(ox + world.track.samples[i].x * scale, oy + world.track.samples[i].y * scale);
  }
  g.closePath();
  g.strokeStyle = '#8b95a1';
  g.lineWidth = 5;
  g.stroke();
  g.strokeStyle = '#f2f2f2';
  g.lineWidth = 1.5;
  g.stroke();
  for (const car of world.cars) {
    g.fillStyle = car.driverIndex === 0 ? '#ffffff' : car.color;
    g.beginPath();
    g.arc(ox + car.x * scale, oy + car.y * scale, car.driverIndex === 0 ? 5 : 3.5, 0, Math.PI * 2);
    g.fill();
    if (car.driverIndex === 0) {
      g.strokeStyle = '#ff5a2a';
      g.lineWidth = 2;
      g.stroke();
    }
  }
  g.restore();
}

/** Countdown lights in the middle of the screen. */
function drawCountdown(g, world) {
  if (world.screen !== 'countdown') return;
  const lit = Math.min(3, Math.floor(world.countdownElapsed / 1) + 1);
  const cx = VIEW_W / 2;
  const cy = 220;
  g.save();
  g.textAlign = 'center';
  for (let i = 0; i < 3; i += 1) {
    g.fillStyle = i < lit ? '#ff3b30' : 'rgba(255,255,255,0.25)';
    g.beginPath();
    g.arc(cx - 90 + i * 90, cy, 34, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.5)';
    g.lineWidth = 3;
    g.stroke();
  }
  g.fillStyle = '#ffffff';
  g.font = 'bold 30px sans-serif';
  g.fillText('GET READY', cx, cy + 92);
  g.restore();
}

/** "GO!" flash and lap messages. */
function drawBanner(g, world) {
  if (!world.banner) return;
  g.save();
  g.textAlign = 'center';
  g.globalAlpha = Math.min(1, world.bannerLife * 2);
  g.fillStyle = world.bannerColor || '#37d67a';
  g.font = 'bold 64px sans-serif';
  g.fillText(world.banner, VIEW_W / 2, 300);
  g.restore();
}

/** Title screen over the live attract race. */
function drawTitle(g, world) {
  g.fillStyle = 'rgba(8,12,18,0.55)';
  g.fillRect(0, 0, VIEW_W, VIEW_H);
  g.save();
  g.textAlign = 'center';
  g.fillStyle = '#ff5a2a';
  g.font = 'bold 96px sans-serif';
  g.fillText('APEX RUSH', VIEW_W / 2, 210);
  g.fillStyle = '#ffffff';
  g.font = 'bold 26px sans-serif';
  g.fillText('3 LAPS  •  6 DRIVERS  •  ONE CHAMPION', VIEW_W / 2, 258);
  g.font = '20px sans-serif';
  g.fillStyle = '#dfe6ee';
  g.fillText('Arrow keys or WASD to drive  •  Up = throttle, Down = brake / reverse', VIEW_W / 2, 330);
  g.fillText('R restart  •  P pause  •  M mute  •  brake early, the hairpin bites', VIEW_W / 2, 362);
  if (world.bestTotal != null) {
    g.fillStyle = '#e8b10c';
    g.font = 'bold 22px sans-serif';
    g.fillText(`BEST RACE  ${formatTime(world.bestTotal)}`, VIEW_W / 2, 412);
  }
  const pulse = 0.65 + 0.35 * Math.sin(world.time * 4);
  g.globalAlpha = pulse;
  g.fillStyle = '#ffffff';
  g.font = 'bold 30px sans-serif';
  g.fillText('CLICK OR PRESS ENTER TO RACE', VIEW_W / 2, 480);
  g.restore();
}

/** Pause overlay. */
function drawPaused(g, world) {
  g.fillStyle = 'rgba(8,12,18,0.6)';
  g.fillRect(0, 0, VIEW_W, VIEW_H);
  g.save();
  g.textAlign = 'center';
  g.fillStyle = '#ffffff';
  g.font = 'bold 56px sans-serif';
  g.fillText('PAUSED', VIEW_W / 2, 330);
  g.font = '22px sans-serif';
  g.fillStyle = '#dfe6ee';
  g.fillText('P to resume  •  R to restart', VIEW_W / 2, 380);
  g.restore();
}

/** Results panel after the finish. */
function drawResults(g, world) {
  const player = world.cars[0];
  g.fillStyle = 'rgba(8,12,18,0.62)';
  g.fillRect(0, 0, VIEW_W, VIEW_H);
  const w = 620;
  const h = 430;
  const x = (VIEW_W - w) / 2;
  const y = (VIEW_H - h) / 2;
  g.save();
  g.fillStyle = '#10161f';
  g.beginPath();
  g.roundRect(x, y, w, h, 16);
  g.fill();
  g.strokeStyle = player.position === 1 ? '#e8b10c' : '#3a4552';
  g.lineWidth = 3;
  g.stroke();
  g.textAlign = 'center';
  g.fillStyle = player.position === 1 ? '#e8b10c' : '#ffffff';
  g.font = 'bold 52px sans-serif';
  g.fillText(player.position === 1 ? 'YOU WIN!' : `FINISHED ${ordinal(player.position)}`, VIEW_W / 2, y + 78);
  g.fillStyle = '#ffffff';
  g.font = 'bold 30px sans-serif';
  g.fillText(`TOTAL  ${formatTime(player.finishTime - world.raceStart)}`, VIEW_W / 2, y + 140);
  g.font = '20px sans-serif';
  g.fillStyle = '#dfe6ee';
  player.lapTimes.forEach((t, i) => {
    g.fillText(`LAP ${i + 1}   ${formatTime(t)}`, VIEW_W / 2, y + 186 + i * 32);
  });
  const best = player.lapTimes.length ? Math.min(...player.lapTimes) : null;
  g.fillStyle = '#e8b10c';
  g.font = 'bold 20px sans-serif';
  g.fillText(`BEST LAP  ${formatTime(best)}`, VIEW_W / 2, y + 186 + player.lapTimes.length * 32 + 12);
  if (world.newBest) {
    g.fillStyle = '#37d67a';
    g.font = 'bold 24px sans-serif';
    g.fillText('NEW BEST RACE!', VIEW_W / 2, y + 186 + player.lapTimes.length * 32 + 48);
  }
  const pulse = 0.65 + 0.35 * Math.sin(world.time * 4);
  g.globalAlpha = pulse;
  g.fillStyle = '#ffffff';
  g.font = 'bold 22px sans-serif';
  g.fillText('PRESS R TO RACE AGAIN', VIEW_W / 2, y + h - 30);
  g.restore();
}

/** One full frame: world in the camera, then HUD and screens on top. */
export function drawFrame(ctx, world) {
  const cam = world.camera;
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  ctx.save();
  // Camera: translate so the player sits near the centre, with a zoom that
  // eases out as speed rises.
  const zoom = world.zoom;
  ctx.translate(VIEW_W / 2, VIEW_H / 2);
  ctx.scale(zoom, zoom);
  ctx.translate(-cam.x, -cam.y);
  ctx.drawImage(world.trackLayer, 0, 0);
  drawSkids(ctx, world.skids);
  // Cars furthest back first, so nearer cars overlap correctly.
  const ordered = world.cars.slice().sort((a, b) => a.y - b.y);
  for (const car of ordered) drawCar(ctx, car, car.driverIndex === 0, world.time);
  drawParticles(ctx, world.particles);
  ctx.restore();
  // Screen-space effects and HUD.
  drawSpeedLines(ctx, Math.min(1, Math.abs(world.cars[0].speed) / 620), Math.floor(world.time * 60));
  if (world.screen === 'race' || world.screen === 'countdown' || world.screen === 'finished') drawHud(ctx, world);
  drawCountdown(ctx, world);
  drawBanner(ctx, world);
  if (world.screen === 'title') drawTitle(ctx, world);
  if (world.screen === 'paused') drawPaused(ctx, world);
  if (world.screen === 'finished') drawResults(ctx, world);
  if (world.muted) {
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('MUTED (M)', VIEW_W - 16, VIEW_H - 116);
    ctx.restore();
  }
}
