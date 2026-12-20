// Ridgeline Run — input: keyboard (arrows / WASD for pitch and turn, Shift / Ctrl
// and R / F for throttle, P pause, M mute, Enter / R to start or restart) and
// mouse clicks on the on-screen buttons the HUD registers each frame.

const KEY_PITCH_UP = ['ArrowUp', 'KeyW'];
const KEY_PITCH_DOWN = ['ArrowDown', 'KeyS'];
const KEY_TURN_LEFT = ['ArrowLeft', 'KeyA'];
const KEY_TURN_RIGHT = ['ArrowRight', 'KeyD'];
const KEY_THROTTLE_UP = ['ShiftLeft', 'ShiftRight', 'KeyR'];
const KEY_THROTTLE_DOWN = ['ControlLeft', 'ControlRight', 'KeyF'];

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.down = new Set();
    this.pressed = new Set();
    this.clicks = [];
    this.buttons = [];
    this.onFirstGesture = null;
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.code);
      this.down.add(e.code);
      this.noteGesture();
    });
    window.addEventListener('keyup', (e) => this.down.delete(e.code));
    window.addEventListener('blur', () => this.down.clear());
    canvas.addEventListener('pointerdown', (e) => {
      const rect = canvas.getBoundingClientRect();
      this.clicks.push({ x: e.clientX - rect.left, y: e.clientY - rect.top });
      this.noteGesture();
    });
  }

  noteGesture() {
    if (this.onFirstGesture) {
      const fn = this.onFirstGesture;
      this.onFirstGesture = null;
      fn();
    }
  }

  held(codes) {
    return codes.some((c) => this.down.has(c));
  }

  wasPressed(code) {
    return this.pressed.has(code);
  }

  /** Pitch command -1 (dive) .. 1 (climb). */
  get pitch() {
    return (this.held(KEY_PITCH_UP) ? 1 : 0) - (this.held(KEY_PITCH_DOWN) ? 1 : 0);
  }

  /** Turn command -1 (left) .. 1 (right). */
  get turn() {
    return (this.held(KEY_TURN_RIGHT) ? 1 : 0) - (this.held(KEY_TURN_LEFT) ? 1 : 0);
  }

  get throttleUp() {
    return this.held(KEY_THROTTLE_UP);
  }

  get throttleDown() {
    return this.held(KEY_THROTTLE_DOWN);
  }

  /** Buttons the HUD drew this frame, in {x, y, w, h, id} form. */
  registerButtons(list) {
    this.buttons = list;
  }

  /** Id of a button clicked since the last call, or null. Consumes the click. */
  takeClick() {
    if (this.clicks.length === 0) return null;
    const click = this.clicks.shift();
    for (const b of this.buttons) {
      if (click.x >= b.x && click.x <= b.x + b.w && click.y >= b.y && click.y <= b.y + b.h) return b.id;
    }
    return 'canvas';
  }

  /** Clear per-frame edge state at the end of a frame. */
  endFrame() {
    this.pressed.clear();
  }
}
