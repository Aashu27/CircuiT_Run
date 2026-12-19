// A real browser button keeps the permission request in the driver's tap.
// Unity supplies its garage rectangle in normalized canvas coordinates.
(() => {
  "use strict";
  const button = document.getElementById("tilt-start");
  const game = document.getElementById("unity-canvas");
  const sensor = window.DeviceOrientationEvent;
  const idle = 0, pending = 1, ready = 2, unavailable = -1;
  let state = idle, request = 0, timeout, angle = 0, lastSample = 0;
  let listening = false, displayed = false, rect = null;

  function orientation() {
    const value = window.screen.orientation?.angle ?? window.orientation ?? 0;
    return (value + 360) % 360;
  }

  function sample(event) {
    const {beta, gamma} = event;
    if (!listening || document.hidden || !Number.isFinite(beta) || !Number.isFinite(gamma)) return;
    // Project gravity onto the displayed right edge. Euler angles alone flip
    // at the landscape gimbal lock. A lowered right edge always steers right.
    const rad = Math.PI / 180;
    const rotation = orientation() * rad;
    const right = Math.cos(beta * rad) * Math.sin(gamma * rad) * Math.cos(rotation)
                + Math.sin(beta * rad) * Math.sin(rotation);
    angle = Math.asin(Math.max(-1, Math.min(1, right))) / rad;
    lastSample = performance.now();
    if (state === pending) {
      clearTimeout(timeout);
      state = ready;
    }
  }

  function stop(next = idle) {
    ++request;
    clearTimeout(timeout);
    window.removeEventListener("deviceorientation", sample);
    listening = false;
    state = next;
    angle = lastSample = 0;
    button.disabled = false;
    button.textContent = "Start with tilt";
    button.hidden = true;
    displayed = false;
  }

  function place() {
    if (!displayed) return;
    const r = game.getBoundingClientRect();
    const [x,y,w,h] = rect;
    Object.assign(button.style, {
      left: (r.left + x * r.width) + "px", top: (r.top + y * r.height) + "px",
      width: w * r.width + "px", height: h * r.height + "px",
      fontSize: Math.max(14, h * r.height * 0.33) + "px"
    });
  }
  window.addEventListener("resize", place);
  document.addEventListener("visibilitychange", () => {
    angle = 0;
    if (!document.hidden) lastSample = performance.now();
  });
  button.addEventListener("click", async () => {
    if (state !== idle || !displayed) return;
    const id = ++request;
    state = pending;
    button.disabled = true;
    button.textContent = "Checking tilt…";
    try {
      if (!window.isSecureContext || !sensor) return stop(unavailable);
      if (typeof sensor.requestPermission === "function") {
        const permission = await sensor.requestPermission();
        if (id !== request) return;
        if (permission !== "granted") return stop(unavailable);
      }
      listening = true;
      window.addEventListener("deviceorientation", sample);
      timeout = setTimeout(() => { if (id === request) stop(unavailable); }, 2500);
    } catch (_) {
      if (id === request) stop(unavailable);
    }
  });

  window.circuitTilt = {
    garage(x,y,w,h) {
      if (state === ready || state === unavailable) {
        button.hidden = true;
        displayed = false;
        game.focus({preventScroll:true});
        return state;
      }
      if (!displayed || rect[0] !== x || rect[1] !== y || rect[2] !== w || rect[3] !== h) {
        rect = [x,y,w,h];
        displayed = true;
        button.hidden = false;
        place();
      }
      return state;
    },
    read() {
      // Allow time for fresh events after a long synchronous track load.
      if (state !== ready || document.hidden || performance.now() - lastSample > 3000) return 999;
      return angle;
    },
    stop
  };
})();
