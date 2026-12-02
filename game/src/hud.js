// hud.js — on-screen interface kept off the road: lap counter, position,
// speed readout + bar, lap times, minimap, start lights, results table.

import { speedKmh } from './car.js';

export function fmtTime(sec) {
  if (sec === null || sec === undefined) return '--:--.-';
  const m = Math.floor(sec / 60), s = sec - m * 60;
  return m + ':' + s.toFixed(1).padStart(4, '0');
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(10,16,22,0.72)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 8); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.stroke();
}

export function drawHud(ctx, race, track) {
  const W = 1280, H = 720;
  const p = race.player;
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';

  // Top-left: lap + position + times.
  panel(ctx, 14, 14, 252, 104);
  ctx.fillStyle = '#ffd75e'; ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText(`LAP ${Math.min(p.lap, race.totalLaps)}/${race.totalLaps}`, 28, 48);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText(`POS ${race.playerPosition}/6`, 170, 48);
  ctx.font = '14px system-ui, sans-serif'; ctx.fillStyle = '#cfd9e1';
  ctx.fillText(`Time  ${fmtTime(race.raceTime)}`, 28, 74);
  ctx.fillText(`Last  ${fmtTime(p.lastLap)}   Best  ${fmtTime(p.bestLap)}`, 28, 96);

  // Top-right: standings mini-list.
  panel(ctx, W - 196, 14, 182, 128);
  ctx.fillStyle = '#ffd75e'; ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillText('STANDINGS', W - 182, 36);
  ctx.font = '13px system-ui, sans-serif';
  race.standings.forEach((car, i) => {
    ctx.fillStyle = car.isPlayer ? '#ffd75e' : '#e8eef2';
    const lapTag = car.finished ? 'FIN' : 'L' + Math.min(car.lap, race.totalLaps);
    ctx.fillText(`${i + 1}. ${car.def.name}  ${lapTag}`, W - 182, 58 + i * 15);
  });

  // Bottom-right: speed readout + bar.
  const kmh = speedKmh(p);
  panel(ctx, W - 216, H - 108, 202, 94);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 38px system-ui, sans-serif';
  ctx.fillText(String(kmh), W - 200, H - 56);
  ctx.font = 'bold 15px system-ui, sans-serif'; ctx.fillStyle = '#cfd9e1';
  ctx.fillText('km/h', W - 200 + ctx.measureText(String(kmh)).width + 34, H - 56);
  ctx.fillStyle = '#2a3540'; ctx.fillRect(W - 200, H - 42, 170, 12);
  ctx.fillStyle = kmh > 120 ? '#e33b2e' : '#ffd75e';
  ctx.fillRect(W - 200, H - 42, Math.min(170, kmh / 155 * 170), 12);

  // Bottom-left: minimap with car dots.
  panel(ctx, 14, H - 196, 210, 182);
  drawMinimap(ctx, track, race, 24, H - 186, 190, 162);

  // Centre messages: countdown lights / lap flash / pause.
  if (race.phase === 'countdown') drawLights(ctx, race);
  if (race.message && race.messageTime > 0) {
    ctx.fillStyle = '#ffd75e'; ctx.font = 'bold 34px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(race.message, W / 2, 110); ctx.textAlign = 'left';
  }
  if (race.paused) {
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 40px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('PAUSED — P to resume', W / 2, H / 2); ctx.textAlign = 'left';
  }
  if (race.phase === 'finished') drawResults(ctx, race);
}

function drawMinimap(ctx, track, race, x, y, w, h) {
  const sx = w / 2600, sy = h / 1500, s = Math.min(sx, sy);
  ctx.strokeStyle = '#8fa3b3'; ctx.lineWidth = 5; ctx.beginPath();
  track.centre.forEach((c, i) => {
    const px = x + c.x * s, py = y + c.y * s;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.closePath(); ctx.stroke();
  // Start tick.
  const c0 = track.centre[0];
  ctx.fillStyle = '#fff'; ctx.fillRect(x + c0.x * s - 3, y + c0.y * s - 3, 6, 6);
  for (const car of race.cars) {
    ctx.fillStyle = car.def.color;
    ctx.beginPath(); ctx.arc(x + car.x * s, y + car.y * s, car.isPlayer ? 5 : 4, 0, Math.PI * 2); ctx.fill();
    if (car.isPlayer) { ctx.strokeStyle = '#ffd75e'; ctx.lineWidth = 2; ctx.stroke(); }
  }
}

function drawLights(ctx, race) {
  const W = 1280;
  panel(ctx, W / 2 - 110, 24, 220, 64);
  const lit = race.countStep; // 0..3 reds, then green handled by phase change
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i < lit ? '#e33b2e' : '#3a2320';
    ctx.beginPath(); ctx.arc(W / 2 - 55 + i * 55, 56, 19, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#fff'; ctx.font = 'bold 15px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('GET READY…', W / 2, 108); ctx.textAlign = 'left';
}

function drawResults(ctx, race) {
  const W = 1280, H = 720;
  ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 260, 150, 520, 330);
  ctx.fillStyle = '#ffd75e'; ctx.font = 'bold 34px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('FINISH — RESULTS', W / 2, 200);
  ctx.font = 'bold 18px system-ui, sans-serif';
  race.standings.forEach((car, i) => {
    ctx.fillStyle = car.isPlayer ? '#ffd75e' : '#fff';
    const time = car.finishTime !== null ? fmtTime(car.finishTime) : 'DNF';
    ctx.fillText(`${i + 1}.  ${car.def.name}   ${time}   best ${fmtTime(car.bestLap)}`, W / 2, 242 + i * 32);
  });
  ctx.fillStyle = '#cfd9e1'; ctx.font = '15px system-ui, sans-serif';
  ctx.fillText('Press R to race again', W / 2, 460);
  ctx.textAlign = 'left';
}
