// Ridgeline Run — screenshot scenes: ?shot=title|flight|landing|victory plays the
// real game forward from a fresh world with a simple autopilot, so each shot is
// a genuine render of the game's own code at a fixed seed.

import { RINGS, WORLD } from './config.js';
import { clamp } from './rng.js';
import { currentRing } from './missions.js';
import { groundAt } from './terrain.js';

const STEP = 1 / 30;

/**
 * A simple pilot: chase the next ring's altitude and lateral offset, hold a
 * cruise throttle, and fly a shallow glide to the runway once the course is done.
 */
export function autopilot(state) {
  const p = state.plane;
  const ring = currentRing(state.missions);
  let targetAlt;
  let targetZ = 0;
  let throttle = 0.72;
  if (ring) {
    targetAlt = ring.alt;
    targetZ = ring.z;
  } else {
    // Landing: glide down to the threshold, then flare to the runway itself.
    // The target reaches the runway surface just before the threshold, so the
    // plane actually touches down instead of floating past it.
    const dist = WORLD.runwayStart - p.x;
    targetAlt = WORLD.runwayElev + clamp(dist * 0.075, 1.5, 150);
    throttle = dist > 900 ? 0.5 : 0.3;
  }
  // Feedforward pitch: the pitch angle that gives the wanted vertical speed at
  // the current speed and lift. A feedback pitch from vertical speed oscillates
  // (the speed answers instantly while the pitch eases); this tracks smoothly.
  const lift = clamp(p.speed / 48, 0, 1.25);
  let wantVspeed = clamp((targetAlt - p.y) * 0.4, -18, 12);
  if (!ring && p.x >= WORLD.runwayStart - 100) {
    // Final flare: keep descending firmly until the wheels actually touch,
    // or the plane floats the length of the runway and runs off the end.
    const ground = groundAt(state.terrain, p.x);
    if (p.y > ground + 1.5) wantVspeed = Math.min(wantVspeed, -3.5);
  }
  const sinPitch = clamp(wantVspeed / Math.max(1, p.speed * lift), -0.6, 0.6);
  const pitchDeg = (Math.asin(sinPitch) * 180) / Math.PI;
  const pitch = clamp(pitchDeg / (pitchDeg >= 0 ? 24 : 20), -1, 1);
  const wantHeading = 90 - clamp((p.z - targetZ) * 0.35, -22, 22);
  const turn = clamp((wantHeading - p.heading) * 0.12, -1, 1);
  const throttleUp = p.speed < (ring ? 74 : 58) && throttle > p.throttle;
  const throttleDown = p.speed > 96 || (!ring && p.speed > 68);
  return { pitch, turn, throttleUp, throttleDown };
}

/** Run the autopilot forward for `seconds` of game time. */
function flyFor(game, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (game.state.screen !== 'playing') break;
    game.stepFixed(STEP, autopilot(game.state));
  }
}

/**
 * Set the game to the named scene and return the screen to show. The world is
 * reset to the fixed seed first, so the same shot always looks the same.
 */
export function stageShot(name, game) {
  game.reset(7);
  if (name === 'flight') {
    game.state.screen = 'playing';
    flyFor(game, 37);
    return;
  }
  if (name === 'landing') {
    // Mid-approach, as if the six rings were already flown.
    game.state.missions.phase = 'landing';
    game.state.missions.nextRing = 6;
    game.state.missions.ringsHit = 6;
    game.state.score = 650;
    game.state.time = 95; // a full sortie's clock, not a fresh one
    const p = game.state.plane;
    p.x = 7900;
    p.y = 150;
    p.z = 10;
    p.speed = 68;
    p.throttle = 0.42;
    p.heading = 90;
    game.state.screen = 'playing';
    flyFor(game, 8);
    return;
  }
  if (name === 'victory') {
    game.state.screen = 'playing';
    // Fly the whole sortie on autopilot: rings, then the landing.
    for (let i = 0; i < 6000; i += 1) {
      if (game.state.screen !== 'playing') break;
      game.stepFixed(STEP, autopilot(game.state));
    }
    return;
  }
  // Title (and anything unknown): a demo flight behind the title screen.
  game.state.screen = 'title';
  for (let i = 0; i < Math.round(14 / STEP); i += 1) game.attractStep(STEP);
}
