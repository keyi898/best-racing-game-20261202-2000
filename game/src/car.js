// Apex Lap GP — car physics and drawing. An arcade bicycle-ish model: velocity is split into
// forward and lateral parts each step; grip bleeds off the lateral part, the handbrake cuts
// grip so the rear steps out into a visible drift, grass drags hard, and clipping a kerb at
// speed throws sparks and scrubs speed — braking early for corners is simply faster.

import { ROAD_HALF_WIDTH } from './track.js';

export const CAR_LENGTH = 34;
export const CAR_WIDTH = 17;

export function makeCar({ name, color, trim, isPlayer = false, skill = 1 }) {
  return {
    name,
    color,
    trim,
    isPlayer,
    skill, // AI pace multiplier, unused for the player
    x: 0, y: 0, angle: 0,
    vx: 0, vy: 0,
    steer: 0, throttle: 0, brake: 0, handbrake: false,
    sampleIndex: 0, lateral: 0, onRoad: true,
    lap: 1, lapStartMs: 0, lastLapMs: null, bestLapMs: null,
    finished: false, finishMs: null, progress: 0,
    driftAmount: 0, scrape: 0, // 0..1 feel readouts for render/HUD
    skidMarks: [],
  };
}

const ENGINE_FORCE = 330; // px/s^2
const BRAKE_FORCE = 460;
const REVERSE_FORCE = 150;
const MAX_SPEED = 460; // px/s on asphalt, about 205 km/h on the HUD scale
const GRASS_MAX_SPEED = 150;
const GRIP = 7.5; // lateral velocity decay per second
const DRIFT_GRIP = 1.6;
const TURN_RATE = 2.9; // rad/s at full lock

export function speedKmh(car) {
  // Arcade scale: full speed on asphalt reads about 250 km/h.
  return Math.round(Math.hypot(car.vx, car.vy) * 0.55);
}

export function stepCar(car, dt, surface) {
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  const rx = -fy;
  const ry = fx;
  let forwardSpeed = car.vx * fx + car.vy * fy;
  let lateralSpeed = car.vx * rx + car.vy * ry;

  const onRoad = Math.abs(surface.lateral) <= ROAD_HALF_WIDTH;
  car.onRoad = onRoad;
  const topSpeed = onRoad ? MAX_SPEED : GRASS_MAX_SPEED;

  // Steering only bites while rolling; less lock at high speed keeps the car stable.
  const speedFactor = Math.min(1, Math.abs(forwardSpeed) / 90);
  const lockScale = 1 - Math.min(0.45, Math.abs(forwardSpeed) / MAX_SPEED * 0.45);
  car.angle += car.steer * TURN_RATE * lockScale * speedFactor * dt * (forwardSpeed < 0 ? -1 : 1);

  // Engine, brake and reverse along the (new) heading.
  if (car.throttle > 0) forwardSpeed += ENGINE_FORCE * car.throttle * dt;
  if (car.brake > 0) {
    if (forwardSpeed > 12) forwardSpeed -= BRAKE_FORCE * car.brake * dt;
    else forwardSpeed -= REVERSE_FORCE * car.brake * dt;
  }
  if (car.handbrake) forwardSpeed -= forwardSpeed * 1.4 * dt;

  // Drag toward the surface top speed; grass also pulls speed down hard.
  forwardSpeed -= forwardSpeed * (onRoad ? 0.32 : 1.5) * dt;
  forwardSpeed = Math.max(-110, Math.min(topSpeed, forwardSpeed));

  // Grip: kill lateral slide, unless drifting.
  const grip = car.handbrake ? DRIFT_GRIP : GRIP;
  lateralSpeed -= lateralSpeed * Math.min(1, grip * dt);
  car.driftAmount = Math.min(1, Math.abs(lateralSpeed) / 130);

  // Kerb scrape: past the road edge at speed, sparks fly and speed bleeds.
  const pastEdge = Math.abs(surface.lateral) - ROAD_HALF_WIDTH;
  car.scrape = pastEdge > 0 && pastEdge < 26 && Math.abs(forwardSpeed) > 160 ? 1 : Math.max(0, car.scrape - dt * 3);
  if (car.scrape > 0) forwardSpeed -= forwardSpeed * 0.55 * dt;

  const nfx = Math.cos(car.angle);
  const nfy = Math.sin(car.angle);
  car.vx = nfx * forwardSpeed + (-nfy) * lateralSpeed;
  car.vy = nfy * forwardSpeed + nfx * lateralSpeed;
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // Skid marks while drifting or locking up under braking.
  if ((car.driftAmount > 0.35 || (car.brake > 0 && forwardSpeed > 220)) && onRoad) {
    car.skidMarks.push({ x: car.x - nfx * 12, y: car.y - nfy * 12, a: 0.5 });
    if (car.skidMarks.length > 240) car.skidMarks.shift();
  }
  for (const mark of car.skidMarks) mark.a -= dt * 0.05;
  car.skidMarks = car.skidMarks.filter((m) => m.a > 0.02);
}

// Car-to-car contact: simple circle push-apart so the field can run side by side without
// passing through each other; the slower car loses a little speed, like a real nudge.
export function resolveCarContact(cars) {
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const minDist = CAR_WIDTH + 6;
      if (dist > 0.01 && dist < minDist) {
        const push = (minDist - dist) / 2;
        const ux = dx / dist;
        const uy = dy / dist;
        a.x -= ux * push; a.y -= uy * push;
        b.x += ux * push; b.y += uy * push;
        const rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
        if (rel < 0) {
          a.vx += ux * rel * 0.4; a.vy += uy * rel * 0.4;
          b.vx -= ux * rel * 0.4; b.vy -= uy * rel * 0.4;
        }
      }
    }
  }
}

export function drawCar(ctx, car, particles) {
  // Skid marks under the car.
  ctx.fillStyle = 'rgba(20,20,20,1)';
  for (const mark of car.skidMarks) {
    ctx.globalAlpha = Math.max(0, mark.a);
    ctx.fillRect(mark.x - 3, mark.y - 3, 6, 6);
  }
  ctx.globalAlpha = 1;

  // Scrape sparks.
  if (car.scrape > 0) {
    for (let i = 0; i < 3; i++) {
      particles.push({
        x: car.x + (Math.random() - 0.5) * 16,
        y: car.y + (Math.random() - 0.5) * 16,
        vx: -car.vx * 0.25 + (Math.random() - 0.5) * 120,
        vy: -car.vy * 0.25 + (Math.random() - 0.5) * 120,
        life: 0.35, color: '#ffd23f',
      });
    }
  }
  // Drift smoke.
  if (car.driftAmount > 0.4) {
    particles.push({
      x: car.x - Math.cos(car.angle) * 14,
      y: car.y - Math.sin(car.angle) * 14,
      vx: (Math.random() - 0.5) * 30, vy: (Math.random() - 0.5) * 30,
      life: 0.6, color: 'rgba(220,220,220,0.7)', grow: true,
    });
  }

  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  // Shadow, body, cockpit, nose stripe, wheels, rear wing.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.fillRect(-CAR_LENGTH / 2 + 3, -CAR_WIDTH / 2 + 3, CAR_LENGTH, CAR_WIDTH);
  ctx.fillStyle = car.color;
  roundRect(ctx, -CAR_LENGTH / 2, -CAR_WIDTH / 2, CAR_LENGTH, CAR_WIDTH, 5);
  ctx.fill();
  ctx.fillStyle = car.trim;
  ctx.fillRect(4, -CAR_WIDTH / 2 + 2, 9, CAR_WIDTH - 4); // nose band
  ctx.fillRect(-CAR_LENGTH / 2 - 2, -CAR_WIDTH / 2 - 2, 6, CAR_WIDTH + 4); // rear wing
  ctx.fillStyle = '#18222e';
  roundRect(ctx, -6, -CAR_WIDTH / 2 + 3, 13, CAR_WIDTH - 6, 4);
  ctx.fill(); // canopy
  ctx.fillStyle = '#0d0d0d';
  for (const [wx, wy] of [[11, -CAR_WIDTH / 2 - 1], [11, CAR_WIDTH / 2 - 3], [-13, -CAR_WIDTH / 2 - 1], [-13, CAR_WIDTH / 2 - 3]]) {
    ctx.fillRect(wx, wy, 8, 4);
  }
  if (car.isPlayer) {
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath();
    ctx.moveTo(0, -CAR_WIDTH / 2 - 12);
    ctx.lineTo(-6, -CAR_WIDTH / 2 - 20);
    ctx.lineTo(6, -CAR_WIDTH / 2 - 20);
    ctx.closePath();
    ctx.fill(); // player marker arrow
  }
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function stepParticles(particles, dt) {
  for (const p of particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  return particles.filter((p) => p.life > 0);
}

export function drawParticles(ctx, particles) {
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 2));
    ctx.fillStyle = p.color;
    const size = p.grow ? 6 + (0.6 - p.life) * 16 : 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, size / 2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}
