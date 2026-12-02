// car.js — arcade car physics: throttle, brake, steering, drift, surfaces.
// Cars are point masses with a heading; velocity is split into forward and
// lateral parts so the handbrake can break lateral grip for readable drifts.

export const CAR_DEFS = [
  { name: 'YOU', color: '#e33b2e', dark: '#8f1d15', shape: 'wedge' },
  { name: 'MIO', color: '#2e7fe3', dark: '#174a8f', shape: 'hatch' },
  { name: 'KEN', color: '#f2b21b', dark: '#9a6f08', shape: 'coupe' },
  { name: 'ANA', color: '#3fbf5a', dark: '#1f7a34', shape: 'van' },
  { name: 'ROB', color: '#b06fe0', dark: '#6a3d99', shape: 'wedge' },
  { name: 'ZOE', color: '#f2f2f2', dark: '#8a8a8a', shape: 'hatch' },
];

export function makeCar(def, slotPos, isPlayer) {
  return {
    def, isPlayer,
    x: slotPos.x, y: slotPos.y, angle: slotPos.angle,
    vx: 0, vy: 0, steer: 0,
    idx: slotPos.idx, lap: 1, progress: 0, totalProgress: 0,
    lapTime: 0, lastLap: null, bestLap: null,
    finished: false, finishTime: null,
    skid: 0, spark: 0, offRoad: false,
    skill: 0.92 + Math.random() * 0.1,
  };
}

const MAX_SPEED = 430;      // px/s on road
const ACCEL = 300;
const BRAKE = 460;
const REVERSE_MAX = 90;

// input: {throttle:-1..1, steer:-1..1, handbrake:boolean}
export function stepCar(car, input, dt, surface) {
  const fx = Math.cos(car.angle), fy = Math.sin(car.angle);
  let fwd = car.vx * fx + car.vy * fy;
  let lat = -car.vx * fy + car.vy * fx;

  const onGrass = surface === 'grass';
  const onKerb = surface === 'kerb';
  car.offRoad = onGrass;
  const grip = input.handbrake ? 1.6 : 7.5;
  const maxSpeed = onGrass ? MAX_SPEED * 0.42 : MAX_SPEED;
  const accel = onGrass ? ACCEL * 0.45 : ACCEL;

  if (input.throttle > 0) fwd += accel * input.throttle * dt;
  else if (input.throttle < 0) {
    if (fwd > 12) fwd -= BRAKE * dt; else fwd -= ACCEL * 0.55 * dt;
  }
  // Drag and rolling resistance.
  fwd -= fwd * (onGrass ? 1.1 : 0.22) * dt;
  if (input.handbrake) fwd -= fwd * 0.9 * dt;
  fwd = Math.max(-REVERSE_MAX, Math.min(maxSpeed, fwd));
  if (Math.abs(fwd) < 1.5 && input.throttle === 0) fwd = 0;

  // Steering authority grows with speed, then eases off at top speed.
  const speedAbs = Math.abs(fwd);
  const authority = Math.min(1, speedAbs / 90) * (1 - Math.min(0.35, speedAbs / MAX_SPEED * 0.35));
  const turnRate = 2.9 * authority * (input.handbrake ? 1.35 : 1);
  car.angle += input.steer * turnRate * dt * (fwd < 0 ? -1 : 1);
  car.steer = input.steer;

  // Lateral velocity decays with grip; low grip = drift.
  lat -= lat * Math.min(1, grip * dt);
  if (onKerb) car.spark = 1; else car.spark = Math.max(0, car.spark - dt * 4);
  car.skid = Math.abs(lat) > 55 && speedAbs > 120 ? 1 : Math.max(0, car.skid - dt * 3);

  const nfx = Math.cos(car.angle), nfy = Math.sin(car.angle);
  car.vx = nfx * fwd - nfy * lat;
  car.vy = nfy * fwd + nfx * lat;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = fwd;
  car.latSpeed = lat;
  return car;
}

export function speedKmh(car) {
  return Math.round(Math.abs(car.speed || 0) * 0.36);
}

// Soft circle collision between two cars: push apart and trade a little speed.
export function collideCars(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const d2 = dx * dx + dy * dy, min = 30;
  if (d2 >= min * min || d2 === 0) return;
  const d = Math.sqrt(d2), push = (min - d) / 2;
  const ux = dx / d, uy = dy / d;
  a.x -= ux * push; a.y -= uy * push;
  b.x += ux * push; b.y += uy * push;
  const damp = 0.92;
  a.vx *= damp; a.vy *= damp; b.vx *= damp; b.vy *= damp;
}
