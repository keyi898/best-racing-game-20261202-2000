// Apex Lap GP — rendering: a follow camera that looks ahead of the car, zooms out slightly
// with speed (so speed reads in the frame), draws the circuit, the field, particles and a
// subtle speed streak vignette. All art is canvas shapes drawn fresh each frame — no images,
// no fonts, nothing fetched.

import { drawCircuit } from './track.js';
import { drawCar, drawParticles } from './car.js';

export function makeCamera(viewW, viewH) {
  return { x: 0, y: 0, zoom: 1, viewW, viewH };
}

export function followCamera(camera, car, dt) {
  const speed = Math.hypot(car.vx, car.vy);
  const lookX = car.x + car.vx * 0.42;
  const lookY = car.y + car.vy * 0.42;
  const ease = Math.min(1, dt * 4.2);
  camera.x += (lookX - camera.x) * ease;
  camera.y += (lookY - camera.y) * ease;
  const targetZoom = 1.12 - Math.min(0.34, speed / 460 * 0.34);
  camera.zoom += (targetZoom - camera.zoom) * Math.min(1, dt * 2.5);
}

export function renderWorld(ctx, camera, circuit, decorations, cars, particles, playerCar) {
  const { viewW, viewH } = camera;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#2e5d2b';
  ctx.fillRect(0, 0, viewW, viewH);

  ctx.translate(viewW / 2, viewH / 2);
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-camera.x, -camera.y);

  drawCircuit(ctx, circuit, decorations);

  // Rivals first, player last so the yellow marker is never hidden.
  for (const car of cars) {
    if (car !== playerCar) drawCar(ctx, car, particles);
  }
  drawCar(ctx, playerCar, particles);
  drawParticles(ctx, particles);

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  drawSpeedStreaks(ctx, camera, playerCar);
}

// Short radial streaks at the screen edge once the car is really moving: speed you can see.
function drawSpeedStreaks(ctx, camera, car) {
  const speed = Math.hypot(car.vx, car.vy);
  if (speed < 300) return;
  const strength = Math.min(1, (speed - 300) / 160);
  const { viewW, viewH } = camera;
  ctx.strokeStyle = `rgba(255,255,255,${0.10 * strength})`;
  ctx.lineWidth = 2;
  const cx = viewW / 2;
  const cy = viewH / 2;
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + speed * 0.002;
    const r0 = Math.min(viewW, viewH) * 0.42;
    const r1 = r0 + 26 + strength * 40;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.stroke();
  }
}
