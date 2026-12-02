// Apex Lap GP — race director. Owns the state machine (menu → countdown → racing → finished,
// plus pause), places the field on the grid, steps physics and AI, detects lap crossings at
// the start/finish line, ranks the field by race progress, and renders world + HUD each frame.
// Demo mode (?demo=1) lets the AI drive the player car so screenshots show a real race.

import { buildCircuit, buildDecorations, nearestSample, pointAt, raceProgress } from './track.js';
import { makeCar, stepCar, resolveCarContact, stepParticles } from './car.js';
import { makeAiDriver, driveAi, driveDemoCar } from './ai.js';
import { makeInput } from './input.js';
import { makeCamera, followCamera, renderWorld } from './render.js';
import { drawHud, drawCountdown, drawFinishResults, drawPaused, formatLapTime } from './hud.js';

const TOTAL_LAPS = 3;
const COUNTDOWN_MS = 3200;

const canvas = document.getElementById('race-canvas');
const ctx = canvas.getContext('2d');
const menuEl = document.getElementById('menu');
const statusEl = document.getElementById('status');
const startButton = document.getElementById('start-button');

const params = new URLSearchParams(location.search);
const demoMode = params.get('demo') === '1';

const circuit = buildCircuit();
const decorations = buildDecorations(circuit);
const input = makeInput(canvas);
const camera = makeCamera(window.innerWidth, window.innerHeight);

const FIELD = [
  { name: 'You', color: '#e63946', trim: '#ffd23f', isPlayer: true },
  { name: 'Vex', color: '#4cc9f0', trim: '#ffffff', skill: 0.985 },
  { name: 'Marlo', color: '#7bd389', trim: '#123524', skill: 0.972 },
  { name: 'Ivy', color: '#f72585', trim: '#ffffff', skill: 0.96 },
  { name: 'Odo', color: '#ffb703', trim: '#5c3d00', skill: 0.95 },
  { name: 'Rune', color: '#9b5de5', trim: '#ffffff', skill: 0.94 },
];

let cars = [];
let drivers = [];
let player = null;
let particles = [];
let race = null;
let lastFrameMs = performance.now();
let muted = false;
let audio = null;

function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  camera.viewW = canvas.width;
  camera.viewH = canvas.height;
}
window.addEventListener('resize', resize);
resize();

// --- tiny WebAudio bleeps: countdown, lap, finish, engine hum -----------------
function ensureAudio() {
  if (audio || muted) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ac = new AC();
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'sawtooth';
    osc.frequency.value = 60;
    gain.gain.value = 0;
    osc.connect(gain).connect(ac.destination);
    osc.start();
    audio = { ac, osc, gain };
  } catch { audio = null; }
}

function beep(freq, ms) {
  if (!audio) return;
  const { ac } = audio;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.12, ac.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + ms / 1000);
  osc.connect(gain).connect(ac.destination);
  osc.start();
  osc.stop(ac.currentTime + ms / 1000);
}

function engineSound(speedFrac) {
  if (!audio) return;
  audio.osc.frequency.value = 55 + speedFrac * 160;
  audio.gain.gain.value = race && race.state === 'racing' ? 0.035 : 0;
}

// --- race setup ---------------------------------------------------------------

function placeOnGrid() {
  const start = circuit.startIndex;
  cars.forEach((car, i) => {
    const row = Math.floor(i / 2);
    const col = i % 2 === 0 ? -1 : 1;
    const slot = pointAt(circuit, start - 8 - row * 7, col * 17);
    car.x = slot.x;
    car.y = slot.y;
    car.angle = slot.angle;
    car.vx = car.vy = 0;
    car.steer = car.throttle = car.brake = 0;
    car.handbrake = false;
    car.sampleIndex = ((start - 8 - row * 7) % circuit.samples.length + circuit.samples.length) % circuit.samples.length;
    car.lateral = col * 17;
    car.lap = 1;
    car.lastLapMs = null;
    car.bestLapMs = null;
    car.finished = false;
    car.finishMs = null;
    car.progress = raceProgress(circuit, 1, car.sampleIndex) - circuit.totalLength;
    car.skidMarks = [];
    car.prevSampleIndex = car.sampleIndex;
  });
}

function newRace() {
  cars = FIELD.map((f) => makeCar(f));
  player = cars[0];
  drivers = cars.slice(1).map((car, i) => makeAiDriver(car, [-14, 10, -6, 16, 0][i], 0.5 + i * 0.1));
  particles = [];
  placeOnGrid();
  race = {
    state: 'countdown',
    countdownMs: COUNTDOWN_MS,
    raceMs: 0,
    totalLaps: TOTAL_LAPS,
    circuit,
    cars,
    results: [],
    playerPosition: cars.length,
    lastCountdownStep: -1,
  };
  camera.x = player.x;
  camera.y = player.y;
  camera.zoom = 1.12;
  menuEl.classList.add('hidden');
  statusEl.textContent = 'Race starting. Three laps, six cars.';
}

function startRace() {
  ensureAudio();
  newRace();
}

startButton.addEventListener('click', startRace);

// --- per-frame race logic -----------------------------------------------------

function updateCarProgress(car) {
  const near = nearestSample(circuit, car.x, car.y, car.sampleIndex);
  const prev = car.prevSampleIndex;
  const idx = near.index;
  const count = circuit.samples.length;
  // Crossing the start/finish line: index wraps from the last samples back to the first.
  // The grid sits just behind the line, so also demand a plausible lap time — the first
  // crossing a second after GO is the start, not the end of lap one.
  const plausibleLap = race.raceMs - car.lapStartMs > 12000;
  if (prev > count - 30 && idx < 30 && race.state === 'racing' && plausibleLap) {
    car.lap += 1;
    const lapMs = race.raceMs - car.lapStartMs;
    if (car.lap > 1) {
      car.lastLapMs = lapMs;
      if (car.bestLapMs === null || lapMs < car.bestLapMs) car.bestLapMs = lapMs;
    }
    car.lapStartMs = race.raceMs;
    if (car.isPlayer) {
      beep(880, 140);
      statusEl.textContent = car.lap > TOTAL_LAPS ? 'Finished!' : `Lap ${car.lap} of ${TOTAL_LAPS}. Last lap ${formatLapTime(car.lastLapMs)}.`;
    }
    if (car.lap > TOTAL_LAPS && !car.finished) {
      car.finished = true;
      car.finishMs = race.raceMs;
      race.results.push(car);
      if (car.isPlayer) beep(1320, 300);
    }
  }
  car.prevSampleIndex = idx;
  car.sampleIndex = idx;
  car.lateral = near.lateral;
  car.progress = raceProgress(circuit, Math.min(car.lap, TOTAL_LAPS + 1), idx) - circuit.totalLength;
}

function rankField() {
  const ranked = [...cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishMs - b.finishMs;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  race.playerPosition = ranked.indexOf(player) + 1;
  if (race.state === 'racing' && player.finished) {
    race.state = 'finished';
    // Anyone still running is classified by progress behind the finishers.
    for (const car of ranked) {
      if (!race.results.includes(car)) race.results.push(car);
    }
    statusEl.textContent = `You finished P${race.playerPosition}.`;
  }
}

function stepRace(dt) {
  if (race.state === 'countdown') {
    race.countdownMs -= dt * 1000;
    const step = race.countdownMs > 2000 ? 0 : race.countdownMs > 1000 ? 1 : race.countdownMs > 0 ? 2 : 3;
    if (step !== race.lastCountdownStep) {
      race.lastCountdownStep = step;
      beep(step === 3 ? 990 : 440, step === 3 ? 260 : 140);
    }
    if (race.countdownMs <= 0) {
      race.state = 'racing';
      race.raceMs = 0;
      for (const car of cars) car.lapStartMs = 0;
      statusEl.textContent = 'Go!';
    }
    return; // cars hold still on the grid
  }
  if (race.state !== 'racing' && race.state !== 'finished') return;

  race.raceMs += dt * 1000;

  if (demoMode) {
    driveDemoCar(player, circuit, dt);
  } else {
    const controls = input.poll(player, camera);
    player.steer = controls.steer;
    player.throttle = controls.throttle;
    player.brake = controls.brake;
    player.handbrake = controls.handbrake;
  }
  for (const driver of drivers) driveAi(driver, circuit, player.progress, dt, race.raceMs);

  for (const car of cars) {
    const near = nearestSample(circuit, car.x, car.y, car.sampleIndex);
    stepCar(car, dt, near);
  }
  resolveCarContact(cars);
  for (const car of cars) updateCarProgress(car);
  rankField();
  particles = stepParticles(particles, dt);
  engineSound(Math.hypot(player.vx, player.vy) / 460);
}

// Idle scene behind the menu: field parked on the grid so the first paint already shows a
// recognisable circuit, cars and the finish line.
function idleScene() {
  cars = FIELD.map((f) => makeCar(f));
  player = cars[0];
  drivers = [];
  placeOnGrid();
  race = {
    state: 'menu', countdownMs: 0, raceMs: 0, totalLaps: TOTAL_LAPS,
    circuit, cars, results: [], playerPosition: cars.length, lastCountdownStep: -1,
  };
  camera.x = player.x;
  camera.y = player.y;
}

function frame(nowMs) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (nowMs - lastFrameMs) / 1000);
  lastFrameMs = nowMs;

  const toggles = input.consumeToggles();
  if (toggles.mute) { muted = !muted; if (audio) audio.gain.gain.value = 0; }
  if (toggles.restart && race.state !== 'menu') startRace();
  if (toggles.pause && (race.state === 'racing' || race.state === 'paused')) {
    race.state = race.state === 'paused' ? 'racing' : 'paused';
  }

  if (race.state !== 'paused') stepRace(dt);
  followCamera(camera, player, dt);
  renderWorld(ctx, camera, circuit, decorations, cars, particles, player);
  drawHud(ctx, camera, race, player);
  if (race.state === 'countdown') drawCountdown(ctx, camera, race.countdownMs);
  if (race.state === 'finished') drawFinishResults(ctx, camera, race);
  if (race.state === 'paused') drawPaused(ctx, camera);
}

idleScene();
if (demoMode) {
  startRace();
  // Screenshot support: ?demo=1&t=45 fast-forwards the demo race by that many seconds of
  // fixed-step simulation before the first painted frame, so a headless capture lands
  // mid-race (or on the finish screen) instead of on the grid. Real play never sets t.
  const fastForwardSec = Number(params.get('t') || 0);
  if (fastForwardSec > 0) {
    const fixedDt = 1 / 60;
    const steps = Math.floor(fastForwardSec / fixedDt);
    for (let i = 0; i < steps; i++) stepRace(fixedDt);
    followCamera(camera, player, 1);
    camera.x = player.x + player.vx * 0.42;
    camera.y = player.y + player.vy * 0.42;
  }
}
requestAnimationFrame(frame);
