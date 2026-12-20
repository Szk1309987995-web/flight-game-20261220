// Ridgeline Run — the game itself: state, the frame loop, the camera, screen
// flow (title / playing / paused / crashed / victory) and the wiring between
// input, physics, missions, terrain, HUD and sound.

import { WORLD, PLANE } from './config.js';
import { clamp, lerp } from './rng.js';
import { buildTerrain, drawTerrain, groundAt, worldToScreen } from './terrain.js';
import { newPlane, stepPlane, drawPlane } from './plane.js';
import { Input } from './input.js';
import { newMissions, updateMissions, drawRings } from './missions.js';
import { drawHUD, drawTitle, drawPaused, drawCrashed, drawVictory } from './hud.js';
import { AudioEngine } from './audio.js';
import { stageShot, autopilot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusLine = document.getElementById('status');
const input = new Input(canvas);
const audio = new AudioEngine();
input.onFirstGesture = () => audio.ensure();

let state = null;
let cam = { x: 0, y: 0, horizonY: 0 };
let prevScreen = 'title';
let lastNow = 0;
let framesRendered = 0;
let shotStaged = false;

/** Build a fresh sortie. Seed 7 is the fixed seed the screenshots use. */
function createState(seed) {
  const terrain = buildTerrain(seed);
  return {
    seed,
    terrain,
    plane: newPlane(),
    missions: newMissions(),
    audio,
    screen: 'title',
    time: 0,
    score: 0,
    fuel: 100,
    damage: 0,
    banner: '',
    bannerTime: 0,
    stalled: false,
    overspeed: false,
    groundBelow: 0,
    animTime: 0,
    best: 0,
  };
}

function reset(seed = 7) {
  const best = state ? state.best : 0;
  state = createState(seed);
  state.best = best;
  state.screen = 'title';
  // Title offsets: the plane sits up and left, clear of the title panel.
  cam.x = state.plane.x - (canvas.width * 0.22) / WORLD.scale;
  cam.y = state.plane.y - (canvas.height * 0.30) / WORLD.scale;
  cam.horizonY = canvas.height * 0.62;
}

/** One fixed step of a live sortie with the given controls. */
function stepFixed(dt, ctrl) {
  const p = state.plane;
  p.prevX = p.x;
  const events = stepPlane(p, ctrl, dt, state);
  state.stalled = events.stalled;
  state.overspeed = events.overspeed;
  state.groundBelow = groundAt(state.terrain, p.x);
  state.time += dt;
  if (state.bannerTime > 0) state.bannerTime -= dt;
  if (events.fuelOut) {
    state.banner = 'FUEL EMPTY — GLIDE TO THE RUNWAY';
    state.bannerTime = 3;
  }
  if (events.stalled) audio.alarm(state.time);
  const result = updateMissions(state, dt);
  if (result === 'crashed') {
    state.screen = 'crashed';
    audio.crash();
    audio.update(0, 0, false);
  } else if (result === 'landed') {
    state.screen = 'victory';
    state.best = Math.max(state.best, state.score);
    audio.update(0, 0, false);
  }
  return result;
}

/** One step of the title screen's demo flight: physics only, no scoring or crashes. */
function attractStep(dt) {
  const p = state.plane;
  p.prevX = p.x;
  stepPlane(p, autopilot(state), dt, state);
  state.fuel = 100;
  state.damage = 0;
  if (p.x > 8600 || p.y < groundAt(state.terrain, p.x) + 4) {
    state.plane = newPlane();
    state.missions = newMissions();
    state.time = 0;
    state.score = 0;
  }
}

function startGame() {
  reset(7);
  state.screen = 'playing';
  audio.ensure();
  setStatus('Flying. Fly the six rings, then land on runway 09.');
}

function setStatus(text) {
  statusLine.textContent = text;
}

/** Handle one click id from the current screen's buttons. */
function handleClick(id) {
  if (!id || id === 'canvas') return;
  if (state.screen === 'title' && id === 'start') startGame();
  else if (state.screen === 'paused' && id === 'resume') state.screen = 'playing';
  else if (id === 'restart') startGame();
  else if (id === 'title') {
    reset(7);
    state.screen = 'title';
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = clamp((now - lastNow) / 1000, 0, 0.05);
  lastNow = now;
  const w = canvas.width;
  const h = canvas.height;
  cam.horizonY = h * 0.62;
  state.animTime += dt;

  // --- Update ---
  if (state.screen === 'playing') {
    const ctrl = {
      pitch: input.pitch,
      turn: input.turn,
      throttleUp: input.throttleUp,
      throttleDown: input.throttleDown,
    };
    stepFixed(dt, ctrl);
    audio.update(state.plane.throttle, state.plane.speed, true);
    if (input.wasPressed('KeyP') || input.wasPressed('Escape')) state.screen = 'paused';
  } else if (state.screen === 'title') {
    attractStep(dt);
    audio.update(0, 0, false);
    if (input.wasPressed('Enter') || input.wasPressed('Space')) startGame();
  } else if (state.screen === 'paused') {
    if (input.wasPressed('KeyP') || input.wasPressed('Escape')) state.screen = 'playing';
    if (input.wasPressed('KeyR')) startGame();
  } else if (state.screen === 'crashed' || state.screen === 'victory') {
    if (input.wasPressed('Enter') || input.wasPressed('KeyR')) startGame();
  }
  if (input.wasPressed('KeyM')) {
    audio.setMuted(!audio.muted);
  }
  const clicked = input.takeClick();
  handleClick(clicked);

  // --- Camera: chase the plane, eased. On the menu screens the plane sits up
  // and left, clear of the panel; in flight it sits at 32% width, 45% height.
  const showcase = state.screen === 'title' || state.screen === 'victory' || state.screen === 'crashed';
  const wxFrac = showcase ? 0.22 : 0.32;
  const wyFrac = showcase ? 0.30 : 0.17;
  const targetX = state.plane.x - (w * wxFrac) / WORLD.scale;
  const targetY = state.plane.y - (h * wyFrac) / WORLD.scale;
  if (state.screen !== prevScreen) {
    cam.x = targetX;
    cam.y = targetY;
    prevScreen = state.screen;
  } else {
    cam.x = lerp(cam.x, targetX, 1 - Math.pow(0.001, dt));
    cam.y = lerp(cam.y, targetY, 1 - Math.pow(0.001, dt));
  }

  // --- Render ---
  drawTerrain(ctx, cam, state.terrain, state.animTime, w, h);
  drawRings(ctx, cam, state, state.animTime);
  // Soft shadow on the ground below the plane.
  const groundY = groundAt(state.terrain, state.plane.x);
  const shadow = worldToScreen(cam, state.plane.x, groundY);
  const planeScreen = worldToScreen(cam, state.plane.x, state.plane.y);
  const altAbove = Math.max(0, state.plane.y - groundY);
  ctx.fillStyle = `rgba(20, 40, 20, ${clamp(0.3 - altAbove * 0.0006, 0.05, 0.3)})`;
  ctx.beginPath();
  ctx.ellipse(shadow.x, shadow.y - 2, 34 * clamp(1 - altAbove * 0.001, 0.5, 1), 5, 0, 0, Math.PI * 2);
  ctx.fill();
  drawPlane(ctx, planeScreen.x, planeScreen.y, state.plane, state.animTime);

  // --- Screens and HUD ---
  let buttons = [];
  if (state.screen === 'playing' || state.screen === 'paused') {
    drawHUD(ctx, state, w, h);
  }
  if (state.screen === 'title') buttons = drawTitle(ctx, state, w, h);
  else if (state.screen === 'paused') buttons = drawPaused(ctx, state, w, h);
  else if (state.screen === 'crashed') buttons = drawCrashed(ctx, state, w, h);
  else if (state.screen === 'victory') buttons = drawVictory(ctx, state, w, h);
  input.registerButtons(buttons);
  input.endFrame();

  framesRendered += 1;
  if (!shotStaged) {
    const params = new URLSearchParams(window.location.search);
    const shot = params.get('shot');
    if (shot) {
      shotStaged = true;
      // Pass getters, not snapshots: reset() replaces the state object, so the
      // staging code must always see the current one.
      stageShot(shot, {
        get state() { return state; },
        reset,
        stepFixed,
        attractStep,
      });
    }
  }
  if (shotStaged && framesRendered > 3) {
    window.__shotReady = true;
  }
}

function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}

window.addEventListener('resize', resize);
reset(7);
resize();
setStatus('Ridgeline Run. Press Enter or click Take Off to fly.');

// Test and screenshot hooks: the live state, reset and stepping, for play-tests.
window.__game = {
  get state() { return state; },
  get cam() { return cam; },
  reset,
  stepFixed,
  attractStep,
};

requestAnimationFrame((now) => {
  lastNow = now;
  requestAnimationFrame(frame);
});
