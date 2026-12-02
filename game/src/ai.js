// Apex Lap GP — AI drivers. Each rival follows the racing line: it aims at a look-ahead point
// on the centerline (with a personal lateral offset so the field does not run in single file),
// brakes when the curvature ahead demands a lower corner speed, and rubber-bands gently toward
// the player's pace so the race stays close for all three laps without ever feeling scripted.

import { ROAD_HALF_WIDTH, pointAt } from './track.js';

const BASE_TOP_SPEED = 440;

export function makeAiDriver(car, laneOffset, aggression) {
  return { car, laneOffset, aggression, wobble: Math.random() * Math.PI * 2 };
}

// Corner speed the AI is willing to carry, from the sharpest curvature in the braking zone.
function targetSpeedAhead(circuit, fromIndex, lookSamples) {
  let sharpest = 0;
  const samples = circuit.samples;
  for (let k = 0; k < lookSamples; k += 4) {
    const s = samples[(fromIndex + k) % samples.length];
    if (s.curvature > sharpest) sharpest = s.curvature;
  }
  // curvature ~0.05 gentle, ~0.35 hairpin
  const cornerSpeed = BASE_TOP_SPEED * Math.max(0.42, 1 - sharpest * 1.25);
  return Math.min(BASE_TOP_SPEED, cornerSpeed);
}

export function driveAi(driver, circuit, playerProgress, dt, raceTimeMs) {
  const car = driver.car;
  const speed = Math.hypot(car.vx, car.vy);
  const lookSamples = 14 + Math.floor(speed * 0.09);

  // Gentle rubber-banding: rivals a long way behind the player find a few percent, rivals a
  // long way ahead give a few percent back. The band is small enough that driving well wins.
  const gap = playerProgress - car.progress; // >0 means AI is behind the player
  const rubber = Math.max(-0.06, Math.min(0.07, gap / 6000));
  const pace = car.skill * (1 + rubber);

  const target = targetSpeedAhead(circuit, car.sampleIndex, lookSamples + 26) * pace;
  if (speed > target + 6) {
    car.brake = Math.min(1, (speed - target) / 90);
    car.throttle = 0;
  } else {
    car.brake = 0;
    car.throttle = Math.min(1, 0.55 + (target - speed) / 160);
  }

  // Aim point: ahead on the line, shifted by this driver's lane and a slow wander.
  driver.wobble += dt * 0.35;
  const wander = Math.sin(driver.wobble) * 6;
  const aim = pointAt(circuit, car.sampleIndex + lookSamples, driver.laneOffset + wander);
  const desired = Math.atan2(aim.y - car.y, aim.x - car.x);
  let diff = desired - car.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  car.steer = Math.max(-1, Math.min(1, diff * 2.1));

  // Handbrake flick for the hairpin when carrying too much speed.
  car.handbrake = speed > target * 1.25 && Math.abs(diff) > 0.5;

  // If knocked off the road, aim back at the centerline and ease off.
  if (Math.abs(car.lateral) > ROAD_HALF_WIDTH) {
    car.throttle = Math.min(car.throttle, 0.7);
  }
  void raceTimeMs;
}

// The demo driver used for screenshots and the attract mode: the same racing-line brain with
// the player's car, at a fixed honest pace (no rubber-banding, it IS the reference).
export function driveDemoCar(car, circuit, dt) {
  const speed = Math.hypot(car.vx, car.vy);
  const lookSamples = 14 + Math.floor(speed * 0.09);
  const target = targetSpeedAhead(circuit, car.sampleIndex, lookSamples + 26);
  if (speed > target + 6) {
    car.brake = Math.min(1, (speed - target) / 90);
    car.throttle = 0;
  } else {
    car.brake = 0;
    car.throttle = Math.min(1, 0.55 + (target - speed) / 160);
  }
  const aim = pointAt(circuit, car.sampleIndex + lookSamples, 0);
  const desired = Math.atan2(aim.y - car.y, aim.x - car.x);
  let diff = desired - car.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  car.steer = Math.max(-1, Math.min(1, diff * 2.1));
  car.handbrake = speed > target * 1.25 && Math.abs(diff) > 0.5;
  void dt;
}
