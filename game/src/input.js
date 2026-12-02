// input.js — keyboard + mouse driving controls, plus race keys (pause etc.).

export function createInput(canvas) {
  const keys = new Set();
  const state = {
    keys,
    mouseDown: false, mouseX: 0, mouseY: 0,
    pausePressed: false, restartPressed: false, mutePressed: false,
    anyKey: false,
  };
  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    if (!keys.has(k)) {
      if (k === 'p') state.pausePressed = true;
      if (k === 'r') state.restartPressed = true;
      if (k === 'm') state.mutePressed = true;
    }
    keys.add(k); state.anyKey = true;
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  canvas.addEventListener('pointerdown', (e) => { state.mouseDown = true; setMouse(e); });
  window.addEventListener('pointerup', () => { state.mouseDown = false; });
  canvas.addEventListener('pointermove', setMouse);
  function setMouse(e) {
    const r = canvas.getBoundingClientRect();
    state.mouseX = (e.clientX - r.left) * (canvas.width / r.width);
    state.mouseY = (e.clientY - r.top) * (canvas.height / r.height);
  }
  return state;
}

// Player input from keys; mouse (hold) steers toward the cursor on screen.
export function playerInput(state, car, camera) {
  const k = state.keys;
  let throttle = 0, steer = 0;
  if (k.has('arrowup') || k.has('w')) throttle = 1;
  if (k.has('arrowdown') || k.has('s')) throttle = -1;
  if (k.has('arrowleft') || k.has('a')) steer = -1;
  if (k.has('arrowright') || k.has('d')) steer = 1;
  const handbrake = k.has(' ');
  if (state.mouseDown && car && camera) {
    const sx = (car.x - camera.x) * camera.zoom + 640;
    const sy = (car.y - camera.y) * camera.zoom + 360;
    const want = Math.atan2(state.mouseY - sy, state.mouseX - sx);
    const diff = Math.atan2(Math.sin(want - car.angle), Math.cos(want - car.angle));
    steer = Math.max(-1, Math.min(1, diff * 2.0));
    if (throttle === 0) throttle = 1;
  }
  return { throttle, steer, handbrake };
}
