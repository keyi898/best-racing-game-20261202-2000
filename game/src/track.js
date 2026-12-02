// track.js — the Lantern Loop circuit: spline geometry, surface tests, start grid.
// World units are pixels. The loop is a closed Catmull-Rom spline through control
// points; it is sampled once into a centreline with tangents, normals, curvature
// and a racing-line offset. Everything else (physics, AI, render) reads from here.

// Start line (index 0) sits on the long bottom straight so the grid lines
// up cleanly; the hairpin is at the top-centre, S-curves on the right.
const CONTROL = [
  [900, 1250], [1600, 1250], [2150, 1100], [2350, 800],
  [2100, 520], [1700, 600], [1500, 350], [1150, 300], [900, 480],
  [620, 420], [420, 650], [480, 950], [300, 1150],
];

export const TRACK_WIDTH = 150; // full asphalt width
export const WORLD_W = 2600;
export const WORLD_H = 1500;

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack() {
  const pts = [];
  const n = CONTROL.length;
  const per = 60;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n], p1 = CONTROL[i], p2 = CONTROL[(i + 1) % n], p3 = CONTROL[(i + 2) % n];
    for (let j = 0; j < per; j++) pts.push(catmull(p0, p1, p2, p3, j / per));
  }
  const m = pts.length;
  const centre = pts.map(([x, y], i) => {
    const [nx, ny] = pts[(i + 1) % m], [px, py] = pts[(i - 1 + m) % m];
    let tx = nx - px, ty = ny - py;
    const len = Math.hypot(tx, ty) || 1; tx /= len; ty /= len;
    return { x, y, tx, ty, nx: -ty, ny: tx, s: 0, curve: 0, raceOff: 0 };
  });
  let total = 0;
  for (let i = 0; i < m; i++) {
    const a = centre[i], b = centre[(i + 1) % m];
    a.s = total; total += Math.hypot(b.x - a.x, b.y - a.y);
  }
  // Curvature: heading change over a window, smoothed.
  const raw = centre.map((c, i) => {
    const a = centre[(i - 8 + m) % m], b = centre[(i + 8) % m];
    const d = Math.atan2(b.ty, b.tx) - Math.atan2(a.ty, a.tx);
    return Math.atan2(Math.sin(d), Math.cos(d));
  });
  for (let i = 0; i < m; i++) {
    let sum = 0;
    for (let k = -6; k <= 6; k++) sum += raw[(i + k + m) % m];
    centre[i].curve = sum / 13;
  }
  // Racing line: swing toward the inside before a bend, back out after.
  for (let i = 0; i < m; i++) {
    const ahead = centre[(i + 26) % m].curve;
    centre[i].raceOff = Math.max(-42, Math.min(42, -ahead * 260));
  }
  // Smooth the racing line so AI steering stays calm.
  for (let pass = 0; pass < 3; pass++) {
    const copy = centre.map((c) => c.raceOff);
    for (let i = 0; i < m; i++) {
      centre[i].raceOff = (copy[(i - 4 + m) % m] + copy[i] * 2 + copy[(i + 4) % m]) / 4;
    }
  }
  return { centre, length: total, count: m, width: TRACK_WIDTH };
}

// Nearest centreline sample to (x,y), searching around a hint index first.
export function nearestIndex(track, x, y, hint) {
  const m = track.count;
  let best = hint ?? 0, bestD = Infinity;
  const tryIdx = (i) => {
    const c = track.centre[i];
    const d = (c.x - x) * (c.x - x) + (c.y - y) * (c.y - y);
    if (d < bestD) { bestD = d; best = i; }
  };
  if (hint !== undefined && hint !== null) {
    for (let k = -30; k <= 30; k++) tryIdx((hint + k + m) % m);
    if (bestD < 400 * 400) return best;
  }
  bestD = Infinity;
  for (let i = 0; i < m; i += 4) tryIdx(i);
  const coarse = best;
  for (let k = -6; k <= 6; k++) tryIdx((coarse + k + m) % m);
  return best;
}

// Signed lateral offset from centreline (positive = left of travel direction).
export function lateralOffset(track, idx, x, y) {
  const c = track.centre[idx];
  return (x - c.x) * c.nx + (y - c.y) * c.ny;
}

// 'road' | 'kerb' | 'grass' for a world point.
export function surfaceAt(track, idx, x, y) {
  const off = Math.abs(lateralOffset(track, idx, x, y));
  const half = track.width / 2;
  if (off <= half) return 'road';
  if (off <= half + 14) return 'kerb';
  return 'grass';
}

// Start grid slots behind the start line (centreline index 0 area), two columns.
export function gridSlot(track, slot) {
  const back = 55 + Math.floor(slot / 2) * 58;
  const idx = (track.count - Math.round(back / (track.length / track.count)) + track.count) % track.count;
  const c = track.centre[idx];
  const side = slot % 2 === 0 ? -26 : 26;
  return {
    x: c.x + c.nx * side, y: c.y + c.ny * side,
    angle: Math.atan2(c.ty, c.tx), idx,
  };
}

// Point on the racing line a given number of samples ahead of idx.
export function racePoint(track, idx, ahead) {
  const c = track.centre[(idx + ahead + track.count) % track.count];
  return { x: c.x + c.nx * c.raceOff, y: c.y + c.ny * c.raceOff, curve: c.curve, idx: (idx + ahead + track.count) % track.count };
}

// Worst curvature magnitude within the next `ahead` samples (for braking).
export function brakingCurve(track, idx, ahead) {
  let worst = 0;
  for (let k = 4; k < ahead; k += 4) {
    const v = Math.abs(track.centre[(idx + k) % track.count].curve);
    if (v > worst) worst = v;
  }
  return worst;
}
