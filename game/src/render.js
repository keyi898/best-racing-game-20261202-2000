// render.js — canvas drawing: grass, asphalt ribbon, kerbs, start line,
// skid marks, sparks, and six cars told apart by silhouette and colour.

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const skids = []; // {x,y,a} fading tyre marks

  function addSkid(x, y, angle) {
    skids.push({ x, y, a: angle, life: 1 });
    if (skids.length > 900) skids.splice(0, skids.length - 900);
  }

  function drawTrack(track, cam) {
    const W = canvas.width, H = canvas.height;
    ctx.fillStyle = '#2e6b34';
    ctx.fillRect(0, 0, W, H);
    // Mowed stripes on the grass (world-aligned, cheap and readable).
    ctx.fillStyle = '#2a6130';
    const stripe = 160 * cam.zoom;
    const ox = (-cam.x * cam.zoom) % (stripe * 2);
    for (let x = ox - stripe * 2; x < W; x += stripe * 2) ctx.fillRect(x, 0, stripe, H);

    const toScreen = (x, y) => [(x - cam.x) * cam.zoom + W / 2, (y - cam.y) * cam.zoom + H / 2];
    const ribbon = (offset, width, style) => {
      ctx.beginPath();
      const m = track.count;
      for (let i = 0; i <= m; i += 2) {
        const c = track.centre[i % m];
        const [sx, sy] = toScreen(c.x + c.nx * (offset + width / 2), c.y + c.ny * (offset + width / 2));
        if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
      }
      for (let i = m; i >= 0; i -= 2) {
        const c = track.centre[i % m];
        const [sx, sy] = toScreen(c.x + c.nx * (offset - width / 2), c.y + c.ny * (offset - width / 2));
        ctx.lineTo(sx, sy);
      }
      ctx.closePath(); ctx.fillStyle = style; ctx.fill();
    };
    // Kerb base, then alternating red/white blocks, then asphalt.
    ribbon(0, track.width + 28, '#d8d8d8');
    const m = track.count;
    for (let i = 0; i < m; i += 6) {
      const c = track.centre[i], c2 = track.centre[(i + 6) % m];
      ctx.fillStyle = (Math.floor(i / 6) % 2 === 0) ? '#c93a2e' : '#f4f4f4';
      for (const side of [1, -1]) {
        const inner = track.width / 2, outer = track.width / 2 + 14;
        ctx.beginPath();
        let [x1, y1] = toScreen(c.x + c.nx * inner * side, c.y + c.ny * inner * side);
        let [x2, y2] = toScreen(c2.x + c2.nx * inner * side, c2.y + c2.ny * inner * side);
        let [x3, y3] = toScreen(c2.x + c2.nx * outer * side, c2.y + c2.ny * outer * side);
        let [x4, y4] = toScreen(c.x + c.nx * outer * side, c.y + c.ny * outer * side);
        ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4);
        ctx.closePath(); ctx.fill();
      }
    }
    ribbon(0, track.width, '#3c4147');
    // Centre dashes.
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = Math.max(1, 3 * cam.zoom);
    ctx.setLineDash([18 * cam.zoom, 22 * cam.zoom]);
    ctx.beginPath();
    for (let i = 0; i <= m; i += 2) {
      const c = track.centre[i % m];
      const [sx, sy] = toScreen(c.x, c.y);
      if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
    }
    ctx.stroke(); ctx.setLineDash([]);
    drawStartLine(track, toScreen);
    // Skid marks under the cars.
    for (const s of skids) {
      const [sx, sy] = toScreen(s.x, s.y);
      ctx.save(); ctx.translate(sx, sy); ctx.rotate(s.a);
      ctx.fillStyle = `rgba(15,15,15,${0.35 * s.life})`;
      ctx.fillRect(-7 * cam.zoom, -2 * cam.zoom, 14 * cam.zoom, 4 * cam.zoom);
      ctx.restore();
      s.life -= 0.002;
    }
    for (let i = skids.length - 1; i >= 0; i--) if (skids[i].life <= 0) skids.splice(i, 1);
    return toScreen;
  }

  function drawStartLine(track, toScreen) {
    const c = track.centre[0];
    const half = track.width / 2;
    const rows = 2, cols = 8, cell = track.width / cols;
    for (let r = 0; r < rows; r++) {
      for (let col = 0; col < cols; col++) {
        const off = -half + col * cell + cell / 2;
        const along = (r - 0.5) * cell;
        const x = c.x + c.nx * off + c.tx * along, y = c.y + c.ny * off + c.ty * along;
        const [sx, sy] = toScreen(x, y);
        ctx.fillStyle = (r + col) % 2 === 0 ? '#111' : '#fff';
        ctx.save(); ctx.translate(sx, sy); ctx.rotate(Math.atan2(c.ty, c.tx));
        ctx.fillRect(-cell / 2, -cell / 2, cell, cell);
        ctx.restore();
      }
    }
    // Gantry banner text across the line.
    const [gx, gy] = toScreen(c.x, c.y);
    ctx.save(); ctx.translate(gx, gy); ctx.rotate(Math.atan2(c.ty, c.tx) + Math.PI / 2);
    ctx.fillStyle = '#ffd75e'; ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('LANTERN LOOP GP', 0, -track.width / 2 - 16);
    ctx.restore();
  }

  function drawCar(car, toScreen, zoom) {
    const [sx, sy] = toScreen(car.x, car.y);
    ctx.save(); ctx.translate(sx, sy); ctx.rotate(car.angle); ctx.scale(zoom, zoom);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(2, 3, 17, 9, 0, 0, Math.PI * 2); ctx.fill();
    const { color, dark, shape } = car.def;
    // Wheels.
    ctx.fillStyle = '#151515';
    for (const [wx, wy] of [[10, -8], [10, 8], [-10, -8], [-10, 8]]) ctx.fillRect(wx - 4, wy - 2.5, 8, 5);
    // Body by silhouette.
    ctx.fillStyle = color; ctx.strokeStyle = dark; ctx.lineWidth = 1.5;
    ctx.beginPath();
    if (shape === 'wedge') { ctx.moveTo(18, 0); ctx.lineTo(6, -8); ctx.lineTo(-14, -8); ctx.lineTo(-16, 0); ctx.lineTo(-14, 8); ctx.lineTo(6, 8); }
    else if (shape === 'hatch') { ctx.moveTo(15, -6); ctx.lineTo(15, 6); ctx.lineTo(-15, 7); ctx.lineTo(-15, -7); }
    else if (shape === 'coupe') { ctx.moveTo(17, 0); ctx.quadraticCurveTo(10, -8, -2, -8); ctx.lineTo(-14, -6); ctx.lineTo(-14, 6); ctx.lineTo(-2, 8); ctx.quadraticCurveTo(10, 8, 17, 0); }
    else { ctx.moveTo(14, -8); ctx.lineTo(14, 8); ctx.lineTo(-15, 8); ctx.lineTo(-15, -8); } // van: boxy
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // Cabin / glass.
    ctx.fillStyle = '#1b2a38';
    if (shape === 'van') ctx.fillRect(4, -6, 8, 12);
    else if (shape === 'hatch') ctx.fillRect(-6, -5, 12, 10);
    else ctx.fillRect(-4, -5, 10, 10);
    // Stripe + headlights.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(14, -5, 3, 2); ctx.fillRect(14, 3, 3, 2);
    if (car.isPlayer) { ctx.fillStyle = '#ffd75e'; ctx.fillRect(-14, -2, 4, 4); }
    ctx.restore();
    // Kerb sparks.
    if (car.spark > 0.3) {
      ctx.fillStyle = '#ffd75e';
      for (let i = 0; i < 5; i++) {
        ctx.fillRect(sx + (Math.random() - 0.5) * 26, sy + (Math.random() - 0.5) * 18, 2.5, 2.5);
      }
    }
    // Name tag.
    ctx.fillStyle = car.isPlayer ? '#ffd75e' : 'rgba(255,255,255,0.85)';
    ctx.font = 'bold 11px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(car.def.name, sx, sy - 18 * zoom);
  }

  return { ctx, drawTrack, drawCar, addSkid };
}
