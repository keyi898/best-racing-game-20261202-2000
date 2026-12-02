// Apex Lap GP — player input: arrow keys / WASD drive, Space is the handbrake, and holding
// the mouse steers the car toward the cursor (with W/Up or a second finger of throttle from
// holding the mouse button while pressing W). P pauses, R restarts, M mutes. Key state is
// polled once per frame so steering is smooth, not event-rate limited.

export function makeInput(canvas) {
  const keys = new Set();
  const input = {
    steer: 0, throttle: 0, brake: 0, handbrake: false,
    mouseDown: false, mouseX: 0, mouseY: 0,
    pressedPause: false, pressedRestart: false, pressedMute: false,
  };

  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    if (k === 'p') input.pressedPause = true;
    if (k === 'r') input.pressedRestart = true;
    if (k === 'm') input.pressedMute = true;
    keys.add(k);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('pointerdown', (e) => {
    input.mouseDown = true;
    input.mouseX = e.clientX;
    input.mouseY = e.clientY;
  });
  window.addEventListener('pointerup', () => { input.mouseDown = false; });
  window.addEventListener('pointermove', (e) => {
    input.mouseX = e.clientX;
    input.mouseY = e.clientY;
  });

  // Fold the raw key/mouse state into driving controls for this frame. `carScreenAngle` is
  // the player's heading on screen; mouse steering turns toward the cursor relative to it.
  input.poll = (car, camera) => {
    const left = keys.has('arrowleft') || keys.has('a');
    const right = keys.has('arrowright') || keys.has('d');
    const up = keys.has('arrowup') || keys.has('w');
    const down = keys.has('arrowdown') || keys.has('s');

    input.steer = (right ? 1 : 0) - (left ? 1 : 0);
    input.throttle = up ? 1 : 0;
    input.brake = down ? 1 : 0;
    input.handbrake = keys.has(' ');

    if (input.mouseDown && car && camera) {
      // World-space cursor: steer toward it, throttle while held.
      const wx = camera.x + (input.mouseX - camera.viewW / 2) / camera.zoom;
      const wy = camera.y + (input.mouseY - camera.viewH / 2) / camera.zoom;
      const desired = Math.atan2(wy - car.y, wx - car.x);
      let diff = desired - car.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      input.steer = Math.max(-1, Math.min(1, diff * 1.8));
      if (!down) input.throttle = 1;
    }
    return input;
  };

  input.consumeToggles = () => {
    const out = { pause: input.pressedPause, restart: input.pressedRestart, mute: input.pressedMute };
    input.pressedPause = input.pressedRestart = input.pressedMute = false;
    return out;
  };

  return input;
}
