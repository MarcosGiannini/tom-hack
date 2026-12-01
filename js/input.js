const KEY_ACTIONS = {
  ArrowLeft: "left",
  KeyA: "left",
  ArrowRight: "right",
  KeyD: "right",
  ArrowDown: "down",
  KeyS: "down",
  KeyZ: "jump",
  Space: "jump",
  KeyX: "shoot",
  KeyC: "switch",
  Escape: "pause",
  KeyP: "pause"
};

const GAMEPAD_DEAD_ZONE = 0.25;
const GAMEPAD_ACTIONS = ["left", "right", "up", "down", "jump", "shoot", "switch", "pause"];

export class InputManager {
  constructor() {
    this.actions = new Set();
    this.pressed = new Set();
    this.released = new Set();
    this.previous = new Set();
    this.touchHeld = new Map();
    this.sources = new Map();
    this.active = false;
    this.pauseHandler = null;
    this.bindKeyboard();
    this.bindTouch();
  }

  bindKeyboard() {
    window.addEventListener("keydown", (event) => {
      const action = KEY_ACTIONS[event.code];
      if (!action) return;
      if (this.active) event.preventDefault();
      this.setAction(action, true, event.code);
    });
    window.addEventListener("keyup", (event) => {
      const action = KEY_ACTIONS[event.code];
      if (!action) return;
      if (this.active) event.preventDefault();
      this.setAction(action, false, event.code);
    });
    window.addEventListener("blur", () => {
      this.clear();
    });
  }

  bindTouch() {
    const controls = document.querySelectorAll("[data-touch]");
    controls.forEach((button) => {
      const action = button.dataset.touch;
      const release = (event) => {
        event.preventDefault();
        button.dataset.pressed = "false";
        this.touchHeld.delete(action);
        this.setAction(action, false, `touch-${action}`);
      };
      button.addEventListener("pointerdown", (event) => {
        event.preventDefault();
        button.setPointerCapture(event.pointerId);
        button.dataset.pressed = "true";
        this.touchHeld.set(action, event.pointerId);
        this.setAction(action, true, `touch-${action}`);
      });
      button.addEventListener("pointerup", release);
      button.addEventListener("pointercancel", release);
      button.addEventListener("lostpointercapture", release);
    });
  }

  setAction(action, held, source = action) {
    const wasHeld = this.actions.has(action);
    let sources = this.sources.get(action);
    if (!sources) {
      sources = new Set();
      this.sources.set(action, sources);
    }
    if (held) sources.add(source);
    else sources.delete(source);
    const isHeld = sources.size > 0;
    if (isHeld && !wasHeld) this.pressed.add(action);
    if (!isHeld && wasHeld) this.released.add(action);
    if (isHeld) this.actions.add(action);
    else this.actions.delete(action);
    if (!sources.size) this.sources.delete(action);
  }

  update() {
    const gamepads = navigator.getGamepads?.() ?? [];
    const connected = [...gamepads].find((pad) => pad?.connected);
    const axisX = connected?.axes[0] ?? 0;
    const axisY = connected?.axes[1] ?? 0;
    const current = connected ? {
      left: axisX < -GAMEPAD_DEAD_ZONE || connected.buttons[14]?.pressed,
      right: axisX > GAMEPAD_DEAD_ZONE || connected.buttons[15]?.pressed,
      up: axisY < -GAMEPAD_DEAD_ZONE || connected.buttons[12]?.pressed,
      down: axisY > GAMEPAD_DEAD_ZONE || connected.buttons[13]?.pressed,
      jump: connected.buttons[0]?.pressed,
      shoot: connected.buttons[2]?.pressed,
      switch: connected.buttons[3]?.pressed,
      pause: connected.buttons[9]?.pressed
    } : {};

    for (const action of GAMEPAD_ACTIONS) {
      const source = `pad-${action}`;
      const down = Boolean(current[action]);
      const wasDown = this.previous.has(source);
      if (down && !wasDown) this.setAction(action, true, source);
      if (!down && wasDown) this.setAction(action, false, source);
      if (down) this.previous.add(source);
      else this.previous.delete(source);
    }
  }

  isDown(action) {
    return this.actions.has(action);
  }

  consume(action) {
    const result = this.pressed.has(action);
    this.pressed.delete(action);
    return result;
  }

  wasReleased(action) {
    const result = this.released.has(action);
    this.released.delete(action);
    return result;
  }

  endFrame() {
    this.pressed.clear();
    this.released.clear();
  }

  clear() {
    this.actions.clear();
    this.pressed.clear();
    this.released.clear();
    this.sources.clear();
    this.touchHeld.clear();
  }
}
