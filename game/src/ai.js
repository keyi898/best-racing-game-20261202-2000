// ai.js — AI drivers: chase the racing line, brake for curvature, gentle
// rubber-banding so the field stays close without feeling rigged.

import { racePoint, brakingCurve } from './track.js';

function wrapAngle(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }

// Returns an input object in the same shape the player produces.
export function aiInput(car, track, race, dt) {
  const speed = Math.abs(car.speed || 0);
  const lookahead = Math.round(10 + speed * 0.055);
  const target = racePoint(track, car.idx, lookahead);
  const want = Math.atan2(target.y - car.y, target.x - car.x);
  const diff = wrapAngle(want - car.angle);
  const steer = Math.max(-1, Math.min(1, diff * 2.2));

  // Target speed from upcoming curvature: tight bend = slow down early.
  const curve = brakingCurve(track, car.idx, Math.round(30 + speed * 0.09));
  let targetSpeed = 430 * (1 - Math.min(0.62, curve * 2.6)) * car.skill;

  // Gentle rubber-banding relative to the player (only while racing).
  if (race && race.player && !car.isPlayer && race.phase === 'racing') {
    const gap = car.totalProgress - race.player.totalProgress; // px along track
    if (gap > 700) targetSpeed *= 0.94;
    else if (gap < -700) targetSpeed *= 1.05;
  }
  if (car.offRoad) targetSpeed = Math.min(targetSpeed, 200);

  let throttle = 0;
  if (speed < targetSpeed - 8) throttle = 1;
  else if (speed > targetSpeed + 25) throttle = -1;

  // Handbrake only for the tightest hairpin when carrying too much speed.
  const handbrake = curve > 0.32 && speed > 250 && Math.abs(diff) > 0.5;
  return { throttle, steer, handbrake };
}
