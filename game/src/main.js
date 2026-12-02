// main.js — game state machine and fixed-step loop: countdown, racing,
// laps/positions, finish. Also the deterministic demo mode used for
// screenshots (?demo=1&shot=grid|race|battle|finish): the player car is
// driven by the same AI and the simulation is fast-forwarded with fixed
// steps before the first frame, so captures are real renders of this code.

import { buildTrack, nearestIndex, surfaceAt, gridSlot } from './track.js';
import { CAR_DEFS, makeCar, stepCar, collideCars } from './car.js';
import { aiInput } from './ai.js';
import { createInput, playerInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer } from './render.js';
import { drawHud } from './hud.js';

const canvas = document.getElementById('game');
const track = buildTrack();
const renderer = createRenderer(canvas);
const input = createInput(canvas);
const audio = createAudio();
const TOTAL_LAPS = 3;
const STEP = 1 / 60;

const params = new URLSearchParams(location.search);
const DEMO = params.get('demo') === '1';
const SHOT = params.get('shot') || 'race';

// Small deterministic PRNG so demo races repeat exactly.
let seed = 20261202;
function rnd() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }

function newRace() {
  seed = 20261202;
  // Player starts mid-grid (slot 4) so there is a field to chase.
  const slots = [1, 2, 3, 0, 5, 4];
  const cars = CAR_DEFS.map((def, i) => {
    const car = makeCar(def, gridSlot(track, slots[i]), i === 0);
    car.skill = 0.9 + rnd() * 0.12;
    return car;
  });
  const bySlot = [...cars].sort((a, b) => slots[cars.indexOf(a)] - slots[cars.indexOf(b)]);
  return {
    cars, player: cars[0],
    phase: 'countdown', countTime: 0, countStep: 0,
    raceTime: 0, totalLaps: TOTAL_LAPS,
    standings: bySlot, playerPosition: bySlot.indexOf(cars[0]) + 1,
    paused: false, message: '', messageTime: 0,
    finishOrder: [], demoWaitAll: false,
  };
}

let race = newRace();
const camera = { x: race.player.x, y: race.player.y, zoom: 1.05 };

function updateProgress(car) {
  const prev = car.idx;
  car.idx = nearestIndex(track, car.x, car.y, prev);
  const m = track.count;
  let delta = car.idx - prev;
  if (delta < -m / 2) delta += m;
  if (delta > m / 2) delta -= m;
  car.progress += delta * (track.length / m);
  car.totalProgress = (car.lap - 1) * track.length + car.progress;
  // Lap crossing: index wrapped past 0 while moving forward.
  if (prev > m - 40 && car.idx < 40 && delta > 0 && race.phase === 'racing') {
    if (car.lapTime > 5) { // ignore the grid roll-out
      car.lastLap = car.lapTime;
      if (car.bestLap === null || car.lapTime < car.bestLap) car.bestLap = car.lapTime;
      car.lapTime = 0;
      car.lap += 1;
      car.progress = car.idx * (track.length / m);
      if (car.isPlayer) {
        if (car.lap > TOTAL_LAPS) { /* finish handled below */ }
        else { race.message = car.lap === TOTAL_LAPS ? 'FINAL LAP!' : `LAP ${car.lap}`; race.messageTime = 2.2; audio.lapChime(); }
      }
      if (car.lap > TOTAL_LAPS && !car.finished) {
        car.finished = true; car.finishTime = race.raceTime;
        race.finishOrder.push(car);
        if (car.isPlayer) audio.finishJingle();
      }
    } else { car.lapTime = 0; }
  }
}

function computeStandings() {
  race.standings = [...race.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalProgress - a.totalProgress;
  });
  race.playerPosition = race.standings.indexOf(race.player) + 1;
}

function step(dt) {
  if (race.phase === 'countdown') {
    race.countTime += dt;
    const stepIdx = Math.min(3, Math.floor(race.countTime / 0.8));
    if (stepIdx > race.countStep) { race.countStep = stepIdx; if (!DEMO) audio.countBeep(); }
    if (race.countTime >= 3.2) {
      race.phase = 'racing'; race.message = 'GO!'; race.messageTime = 1.2;
      if (!DEMO) audio.goBeep();
    }
    return;
  }
  if (race.phase !== 'racing') return;
  race.raceTime += dt;
  if (race.messageTime > 0) race.messageTime -= dt;

  for (const car of race.cars) {
    if (car.finished) { stepCar(car, { throttle: 0, steer: 0, handbrake: false }, dt, 'road'); continue; }
    const inp = car.isPlayer && !DEMO ? playerInput(input, car, camera) : aiInput(car, track, race, dt);
    const surface = surfaceAt(track, car.idx, car.x, car.y);
    stepCar(car, inp, dt, surface);
    car.lapTime += dt;
    if (car.skid > 0.5) renderer.addSkid(car.x, car.y, car.angle);
    updateProgress(car);
  }
  for (let i = 0; i < race.cars.length; i++) {
    for (let j = i + 1; j < race.cars.length; j++) collideCars(race.cars[i], race.cars[j]);
  }
  computeStandings();
  const allDone = race.cars.every((c) => c.finished);
  if (race.player.finished && (!race.demoWaitAll || allDone)) race.phase = 'finished';
}

// --- Demo fast-forward: run fixed steps to reach the requested shot. ---
function fastForward(shot) {
  const targets = { grid: 1.6, race: 26, battle: 55, finish: 400 };
  const limit = targets[shot] ?? 26;
  if (shot === 'finish') race.demoWaitAll = true; // let the whole field finish for a full results table
  let t = 0;
  while (t < limit) {
    step(STEP); t += STEP;
    if (shot === 'finish' && race.phase === 'finished') break;
    if (shot === 'grid' && race.countTime >= 1.6) break;
  }
  if (shot === 'finish' && race.phase !== 'finished') {
    // Force a clean finish frame: mark remaining cars finished by progress.
    computeStandings();
    race.standings.forEach((car, i) => {
      if (!car.finished) { car.finished = true; car.finishTime = race.raceTime + i * 1.7; }
    });
    computeStandings();
    race.phase = 'finished';
  }
  // Park the camera on the player so the speed readout matches the car in frame.
  const focus = race.player;
  camera.x = focus.x; camera.y = focus.y;
  camera.zoom = shot === 'grid' ? 0.95 : 1.05;
}

if (DEMO) fastForward(SHOT);

function frame() {
  if (!DEMO) {
    if (input.pausePressed) { race.paused = !race.paused; input.pausePressed = false; }
    if (input.restartPressed) { race = newRace(); input.restartPressed = false; }
    if (input.mutePressed) { audio.setMuted(!audio.isMuted()); input.mutePressed = false; }
    if (input.anyKey) audio.unlock();
    if (!race.paused && race.phase !== 'finished') step(STEP);
    else if (race.phase === 'finished' && race.messageTime > 0) race.messageTime -= STEP;
  }
  // Camera follows the player with lookahead.
  const p = race.player;
  const look = 90;
  const tx = p.x + Math.cos(p.angle) * look, ty = p.y + Math.sin(p.angle) * look;
  if (DEMO) { /* camera already parked by fastForward */ }
  else { camera.x += (tx - camera.x) * 0.08; camera.y += (ty - camera.y) * 0.08; }

  const toScreen = renderer.drawTrack(track, camera);
  for (const car of race.cars) renderer.drawCar(car, toScreen, camera.zoom);
  drawHud(renderer.ctx, race, track);
  if (!DEMO) audio.engine(Math.abs(p.speed || 0) * 0.36, race.phase === 'racing' && !race.paused);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
