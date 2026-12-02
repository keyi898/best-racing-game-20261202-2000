// Apex Lap GP — heads-up display: lap counter, race position, speed readout (big digital
// km/h plus a rev-style bar), lap times, a live minimap of the whole circuit with every car
// on it, the start-light countdown, and the finish results table. Drawn on the same canvas
// after the world, kept at the screen edges so the interface stays off the road.

import { speedKmh } from './car.js';

export function formatLapTime(ms) {
  if (ms === null || ms === undefined) return '--:--.-';
  const totalSec = ms / 1000;
  const min = Math.floor(totalSec / 60);
  const sec = totalSec - min * 60;
  return `${min}:${sec.toFixed(1).padStart(4, '0')}`;
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(10,14,20,0.72)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

export function drawHud(ctx, view, race, player) {
  const { viewW, viewH } = view;
  ctx.textBaseline = 'alphabetic';

  // Top-left: lap counter + position.
  panel(ctx, 16, 16, 196, 86);
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 30px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(`LAP ${Math.min(player.lap, race.totalLaps)}/${race.totalLaps}`, 30, 54);
  ctx.fillStyle = '#f2f4f6';
  ctx.font = 'bold 20px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(`P${race.playerPosition} of ${race.cars.length}`, 30, 84);

  // Top-right: lap times.
  panel(ctx, viewW - 212, 16, 196, 86);
  ctx.fillStyle = '#9fb0c3';
  ctx.font = '13px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('LAST LAP', viewW - 196, 40);
  ctx.fillText('BEST LAP', viewW - 196, 72);
  ctx.fillStyle = '#f2f4f6';
  ctx.font = 'bold 17px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(formatLapTime(player.lastLapMs), viewW - 110, 40);
  ctx.fillText(formatLapTime(player.bestLapMs), viewW - 110, 72);

  // Bottom-right: speed readout.
  const kmh = speedKmh(player);
  panel(ctx, viewW - 226, viewH - 122, 210, 106);
  ctx.fillStyle = '#f2f4f6';
  ctx.font = 'bold 54px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(String(kmh), viewW - 96, viewH - 58);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#9fb0c3';
  ctx.font = 'bold 16px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('km/h', viewW - 88, viewH - 58);
  // Speed bar, green to red.
  const frac = Math.min(1, kmh / 255);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(viewW - 210, viewH - 44, 178, 12);
  ctx.fillStyle = frac > 0.8 ? '#e63946' : frac > 0.55 ? '#ffb703' : '#7bd389';
  ctx.fillRect(viewW - 210, viewH - 44, 178 * frac, 12);
  if (player.driftAmount > 0.35) {
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 14px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('DRIFT!', viewW - 210, viewH - 96);
  }
  if (!player.onRoad && kmh > 20) {
    ctx.fillStyle = '#ffb703';
    ctx.font = 'bold 14px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('OFF ROAD', viewW - 128, viewH - 96);
  }

  drawMinimap(ctx, view, race);
}

// Minimap: the whole circuit outline with every car as a dot, player ringed in yellow.
function drawMinimap(ctx, view, race) {
  const { viewH } = view;
  const boxW = 210;
  const boxH = 150;
  const x0 = 16;
  const y0 = viewH - boxH - 16;
  panel(ctx, x0, y0, boxW, boxH);

  const samples = race.circuit.samples;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const s of samples) {
    minX = Math.min(minX, s.x); maxX = Math.max(maxX, s.x);
    minY = Math.min(minY, s.y); maxY = Math.max(maxY, s.y);
  }
  const scale = Math.min((boxW - 24) / (maxX - minX), (boxH - 24) / (maxY - minY));
  const px = (wx) => x0 + 12 + (wx - minX) * scale;
  const py = (wy) => y0 + 12 + (wy - minY) * scale;

  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  for (let i = 0; i <= samples.length; i += 3) {
    const s = samples[i % samples.length];
    if (i === 0) ctx.moveTo(px(s.x), py(s.y)); else ctx.lineTo(px(s.x), py(s.y));
  }
  ctx.closePath();
  ctx.stroke();

  for (const car of race.cars) {
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.arc(px(car.x), py(car.y), car.isPlayer ? 5 : 4, 0, Math.PI * 2);
    ctx.fill();
    if (car.isPlayer) {
      ctx.strokeStyle = '#ffd23f';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px(car.x), py(car.y), 8, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

// Start lights: three reds then green, big and centre-screen so the start feels like a start.
export function drawCountdown(ctx, view, countdownMs) {
  const { viewW, viewH } = view;
  const step = countdownMs > 2000 ? 0 : countdownMs > 1000 ? 1 : countdownMs > 0 ? 2 : 3;
  const cx = viewW / 2;
  const cy = viewH * 0.28;
  panel(ctx, cx - 120, cy - 44, 240, 88);
  for (let i = 0; i < 3; i++) {
    const lit = step < 3 ? i <= step : true;
    ctx.fillStyle = step === 3 ? '#37d67a' : lit ? '#e63946' : 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.arc(cx - 56 + i * 56, cy, 20, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#f2f4f6';
  ctx.font = 'bold 26px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(step === 3 ? 'GO!' : String(3 - step), cx, cy + 78);
  ctx.textAlign = 'left';
}

export function drawFinishResults(ctx, view, race) {
  const { viewW, viewH } = view;
  const w = 460;
  const h = 96 + race.results.length * 34;
  const x0 = (viewW - w) / 2;
  const y0 = (viewH - h) / 2;
  panel(ctx, x0, y0, w, h);
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 30px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  const won = race.results[0] && race.results[0].isPlayer;
  ctx.fillText(won ? 'YOU WIN!' : 'FINISH', viewW / 2, y0 + 46);
  ctx.textAlign = 'left';
  ctx.font = 'bold 17px "Segoe UI", system-ui, sans-serif';
  race.results.forEach((car, i) => {
    const y = y0 + 86 + i * 34;
    ctx.fillStyle = car.color;
    ctx.fillRect(x0 + 28, y - 13, 16, 16);
    ctx.fillStyle = car.isPlayer ? '#ffd23f' : '#f2f4f6';
    ctx.fillText(`P${i + 1}  ${car.name}`, x0 + 56, y);
    ctx.fillStyle = '#9fb0c3';
    const winner = race.results[0];
    // A finisher's progress carries one extra lap over a car still running; take it back out
    // before turning the remaining distance into an estimated time gap.
    const behindPx = winner.progress - car.progress - (car.finished ? 0 : race.circuit.totalLength);
    const gap = i === 0
      ? formatLapTime(car.finishMs)
      : car.finishMs !== null
        ? `+${((car.finishMs - winner.finishMs) / 1000).toFixed(1)}s`
        : `+${Math.max(0.1, behindPx / 280).toFixed(1)}s`;
    ctx.fillText(gap, x0 + w - 130, y);
  });
  ctx.fillStyle = '#9fb0c3';
  ctx.font = '14px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Press R or click Start race to run it again', viewW / 2, y0 + h - 16);
  ctx.textAlign = 'left';
}

export function drawPaused(ctx, view) {
  ctx.fillStyle = 'rgba(10,14,20,0.55)';
  ctx.fillRect(0, 0, view.viewW, view.viewH);
  ctx.fillStyle = '#f2f4f6';
  ctx.font = 'bold 40px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PAUSED', view.viewW / 2, view.viewH / 2);
  ctx.font = '16px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('Press P to resume', view.viewW / 2, view.viewH / 2 + 34);
  ctx.textAlign = 'left';
}
