// Apex Lap GP — the circuit: a closed Catmull-Rom spline through hand-placed control points,
// sampled into a centerline with tangents, normals and curvature. Everything else (car physics,
// AI racing line, lap timing, the minimap) reads this one geometry, so the road the player
// sees is the road the race is measured on.

export const ROAD_HALF_WIDTH = 46; // pixels from centerline to kerb
export const SAMPLES_PER_SEGMENT = 24;

// Control points of the "Harbour Loop" circuit, in world pixels. The shape mixes a long main
// straight (bottom), a fast sweeper (right), a tight hairpin (top-left) and an S-curve
// (top-right) so braking points differ corner to corner.
const CONTROL_POINTS = [
  [0, 420], [520, 430], [980, 400], [1280, 300], [1420, 120], [1330, -80],
  [1120, -150], [930, -60], [760, -170], [560, -230], [360, -160], [210, -240],
  [60, -190], [-60, -60], [-40, 140], [-140, 300],
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x: 0.5 * ((2 * p1.x) + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y: 0.5 * ((2 * p1.y) + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

export function buildCircuit() {
  const pts = CONTROL_POINTS.map(([x, y]) => ({ x, y }));
  const n = pts.length;
  const samples = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let s = 0; s < SAMPLES_PER_SEGMENT; s++) {
      samples.push(catmullRom(p0, p1, p2, p3, s / SAMPLES_PER_SEGMENT));
    }
  }
  // Tangents, normals, cumulative length and curvature per sample.
  let length = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = samples[(i - 1 + samples.length) % samples.length];
    const b = samples[(i + 1) % samples.length];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const m = Math.hypot(dx, dy) || 1;
    samples[i].tx = dx / m;
    samples[i].ty = dy / m;
    samples[i].nx = -samples[i].ty;
    samples[i].ny = samples[i].tx;
    const prev = samples[(i - 1 + samples.length) % samples.length];
    if (i > 0) length += Math.hypot(samples[i].x - prev.x, samples[i].y - prev.y);
    samples[i].dist = length;
  }
  const totalLength = length + Math.hypot(samples[0].x - samples[samples.length - 1].x, samples[0].y - samples[samples.length - 1].y);
  for (let i = 0; i < samples.length; i++) {
    const before = samples[(i - 6 + samples.length) % samples.length];
    const after = samples[(i + 6) % samples.length];
    const dot = Math.max(-1, Math.min(1, before.tx * after.tx + before.ty * after.ty));
    samples[i].curvature = Math.acos(dot); // 0 straight, grows in corners
  }
  return { samples, totalLength, startIndex: 0 };
}

// Nearest centerline sample to a world point, searching near a hint index first (cars move
// smoothly, so the nearest sample is almost always a few steps from the last one).
export function nearestSample(circuit, x, y, hint = 0) {
  const samples = circuit.samples;
  const count = samples.length;
  let best = hint % count;
  let bestD = Infinity;
  const window = 40;
  for (let k = -window; k <= window; k++) {
    const i = ((hint + k) % count + count) % count;
    const dx = samples[i].x - x;
    const dy = samples[i].y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  if (bestD > 300 * 300) { // far from hint (respawn, first frame): full search
    for (let i = 0; i < count; i++) {
      const dx = samples[i].x - x;
      const dy = samples[i].y - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = i; }
    }
  }
  const s = samples[best];
  const lateral = (x - s.x) * s.nx + (y - s.y) * s.ny; // signed distance from centerline
  return { index: best, sample: s, lateral, distance: Math.sqrt(bestD) };
}

// Race progress along the lap for one car: lap number times track length plus distance along
// the centerline, so positions compare fairly across the start/finish line.
export function raceProgress(circuit, lap, sampleIndex) {
  return lap * circuit.totalLength + circuit.samples[sampleIndex].dist;
}

export function pointAt(circuit, sampleIndex, lateral = 0) {
  const s = circuit.samples[((sampleIndex % circuit.samples.length) + circuit.samples.length) % circuit.samples.length];
  return { x: s.x + s.nx * lateral, y: s.y + s.ny * lateral, angle: Math.atan2(s.ty, s.tx) };
}

// --- drawing ---------------------------------------------------------------

function traceRoad(ctx, circuit, halfWidth, offset = 0) {
  const samples = circuit.samples;
  ctx.beginPath();
  for (let i = 0; i <= samples.length; i++) {
    const s = samples[i % samples.length];
    const x = s.x + s.nx * offset;
    const y = s.y + s.ny * offset;
    if (i === 0) ctx.moveTo(x - s.nx * halfWidth, y - s.ny * halfWidth);
    else ctx.lineTo(x - s.nx * halfWidth, y - s.ny * halfWidth);
  }
  for (let i = samples.length; i >= 0; i--) {
    const s = samples[i % samples.length];
    const x = s.x + s.nx * offset;
    const y = s.y + s.ny * offset;
    ctx.lineTo(x + s.nx * halfWidth, y + s.ny * halfWidth);
  }
  ctx.closePath();
}

export function drawCircuit(ctx, circuit, decorations) {
  // Grass infield/outfield with mow stripes.
  ctx.fillStyle = '#3f7d3a';
  ctx.fillRect(-900, -700, 3400, 1900);
  ctx.fillStyle = 'rgba(255,255,255,0.045)';
  for (let x = -900; x < 2500; x += 160) ctx.fillRect(x, -700, 80, 1900);

  // Kerbs: red/white band just outside the asphalt.
  traceRoad(ctx, circuit, ROAD_HALF_WIDTH + 9);
  ctx.fillStyle = '#c33';
  ctx.fill();
  ctx.save();
  traceRoad(ctx, circuit, ROAD_HALF_WIDTH + 9);
  ctx.clip();
  ctx.fillStyle = '#f4f4f4';
  const samples = circuit.samples;
  for (let i = 0; i < samples.length; i += 8) {
    const s = samples[i];
    ctx.fillRect(s.x - 14, s.y - 14, 28, 28);
  }
  ctx.restore();

  // Asphalt, center dashes, start/finish chequer.
  traceRoad(ctx, circuit, ROAD_HALF_WIDTH);
  ctx.fillStyle = '#3a3f46';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 3;
  ctx.setLineDash([26, 30]);
  ctx.beginPath();
  for (let i = 0; i <= samples.length; i++) {
    const s = samples[i % samples.length];
    if (i === 0) ctx.moveTo(s.x, s.y); else ctx.lineTo(s.x, s.y);
  }
  ctx.stroke();
  ctx.setLineDash([]);
  drawStartFinish(ctx, circuit);

  for (const d of decorations) d.draw(ctx);
}

function drawStartFinish(ctx, circuit) {
  const s = circuit.samples[circuit.startIndex];
  const cells = 10;
  const cell = (ROAD_HALF_WIDTH * 2) / cells;
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(Math.atan2(s.ty, s.tx));
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < cells; col++) {
      ctx.fillStyle = (row + col) % 2 === 0 ? '#111' : '#fff';
      ctx.fillRect(-cell, -ROAD_HALF_WIDTH + col * cell, cell, cell);
    }
  }
  ctx.restore();
}

// Trees, tyre stacks and a grandstand, placed once with a seeded scatter so every load of the
// page shows the same circuit furniture.
export function buildDecorations(circuit) {
  let seed = 1234567;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  const items = [];
  const samples = circuit.samples;
  for (let i = 0; i < samples.length; i += 7) {
    const s = samples[i];
    const side = rand() > 0.5 ? 1 : -1;
    const dist = ROAD_HALF_WIDTH + 34 + rand() * 130;
    const x = s.x + s.nx * dist * side + (rand() - 0.5) * 40;
    const y = s.y + s.ny * dist * side + (rand() - 0.5) * 40;
    if (rand() > 0.72) {
      items.push({
        draw(ctx) {
          ctx.fillStyle = '#6b4a2a';
          ctx.fillRect(x - 3, y - 3, 6, 12);
          ctx.fillStyle = '#2c5f2e';
          ctx.beginPath();
          ctx.arc(x, y - 6, 15 + (x % 7), 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#35763a';
          ctx.beginPath();
          ctx.arc(x - 5, y - 11, 9, 0, Math.PI * 2);
          ctx.fill();
        },
      });
    }
  }
  // Grandstand beside the main straight.
  const gs = samples[Math.floor(samples.length * 0.06)];
  items.push({
    draw(ctx) {
      const x = gs.x + gs.nx * (ROAD_HALF_WIDTH + 78);
      const y = gs.y + gs.ny * (ROAD_HALF_WIDTH + 78);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.atan2(gs.ty, gs.tx));
      ctx.fillStyle = '#8d99a6';
      ctx.fillRect(-110, -26, 220, 52);
      ctx.fillStyle = '#dfe6ee';
      ctx.fillRect(-110, -26, 220, 10);
      const crowd = ['#e63946', '#ffd23f', '#4cc9f0', '#f4f4f4', '#7bd389'];
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 26; c++) {
          ctx.fillStyle = crowd[(r * 7 + c * 3) % crowd.length];
          ctx.fillRect(-102 + c * 8, -12 + r * 9, 5, 5);
        }
      }
      ctx.restore();
    },
  });
  return items;
}
