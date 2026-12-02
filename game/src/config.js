// APEX RUSH — configuration: canvas, track shape, drivers, physics tuning.
// Every number here is original to this game; nothing is copied from another
// racing title. The track is a closed loop drawn from control points, so the
// racing line, the corners and the straights all come from TRACK_POINTS.

export const VIEW_W = 1280;
export const VIEW_H = 720;

// World size in pixels. The camera follows the player around this map.
export const WORLD_W = 2600;
export const WORLD_H = 1760;

// Half-width of the road surface, in world pixels.
export const ROAD_HALF = 58;

// Control points of the circuit, in world coordinates. The loop runs
// clockwise: a long bottom straight, a tight hairpin at the west end, a
// fast kinked straight along the top, a downhill esses section, and a
// final sweeping right-hander back onto the straight.
export const TRACK_POINTS = [
  { x: 430, y: 1390 },
  { x: 330, y: 1050 },
  { x: 350, y: 700 },
  { x: 470, y: 430 },
  { x: 780, y: 300 },
  { x: 1150, y: 250 },
  { x: 1520, y: 300 },
  { x: 1880, y: 250 },
  { x: 2210, y: 400 },
  { x: 2360, y: 720 },
  { x: 2300, y: 1050 },
  { x: 2380, y: 1330 },
  { x: 2150, y: 1520 },
  { x: 1780, y: 1470 },
  { x: 1560, y: 1580 },
  { x: 1220, y: 1500 },
  { x: 900, y: 1580 },
  { x: 620, y: 1520 },
];

// How many samples the spline is baked into (more = smoother racing line).
export const TRACK_SAMPLES = 720;

// The race: laps to win, and how many cars share the grid.
export const TOTAL_LAPS = 3;
export const DRIVER_COUNT = 6;

// Physics, in world pixels and seconds. Top speed reads about 248 km/h on
// the HUD (speed px/s * 0.4).
export const PLAYER_TOP_SPEED = 620;
export const PLAYER_ACCEL = 460;
export const PLAYER_BRAKE = 780;
export const PLAYER_REVERSE_SPEED = 180;
export const OFFROAD_TOP_SPEED = 250;
export const OFFROAD_DRAG = 260;
export const STEER_RATE = 2.35;
export const CAR_HALF_LENGTH = 17;
export const CAR_HALF_WIDTH = 9;

// A car is this far off the racing line before it counts as off the road.
export const OFFROAD_MARGIN = 6;

// Countdown timing.
export const COUNTDOWN_SECONDS = 3;

// The six drivers. The player is index 0 (VEX, orange). Each AI driver has
// its own colour, top speed, acceleration, cornering bravery and racing
// line offset, so the cars play differently and the field stays close.
export const DRIVERS = [
  { name: 'VEX',    color: '#ff5a2a', dark: '#c22e08', topSpeed: 620, accel: 460, grip: 1.0,  lane: 0,    skill: 1.0 },
  { name: 'NOVA',   color: '#2f9bff', dark: '#0d5cb8', topSpeed: 612, accel: 452, grip: 0.99, lane: -22,  skill: 0.97 },
  { name: 'JUNO',   color: '#37d67a', dark: '#0f8f46', topSpeed: 606, accel: 470, grip: 1.02, lane: 24,   skill: 0.96 },
  { name: 'ORION',  color: '#b678ff', dark: '#6d2fd1', topSpeed: 618, accel: 440, grip: 0.97, lane: -12,  skill: 0.98 },
  { name: 'PIPER',  color: '#ffd23e', dark: '#c79a00', topSpeed: 600, accel: 480, grip: 1.03, lane: 14,   skill: 0.94 },
  { name: 'MIRA',   color: '#ff5fa2', dark: '#c2185b', topSpeed: 609, accel: 458, grip: 1.0,  lane: 30,   skill: 0.95 },
];

// Points the HUD shows for the countdown lights.
export const LIGHT_COLORS = ['#ff3b30', '#ff3b30', '#ff3b30'];
