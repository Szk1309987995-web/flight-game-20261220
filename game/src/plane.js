// Ridgeline Run — the aircraft: its flight model (throttle, pitch, bank, lift,
// stall, overspeed, fuel, damage) and the side-profile drawing of the plane.

import { PLANE, WORLD } from './config.js';
import { clamp, lerp, rad } from './rng.js';
import { groundAt } from './terrain.js';

/** A fresh aircraft at the start of the course. */
export function newPlane() {
  return {
    x: PLANE.startX,
    y: PLANE.startAlt,
    z: 0,
    speed: PLANE.startSpeed,
    heading: 90,
    pitch: 0,
    bank: 0,
    vspeed: 0,
    throttle: 0.62,
    gearDown: false,
    engineOn: true,
    propAngle: 0,
  };
}

/**
 * Advance the aircraft one step. `ctrl` carries pitch (-1..1, + is climb),
 * turn (-1..1, + is right), throttleUp / throttleDown booleans. Returns events:
 * stalled, overspeed, fuelOut, plus the ground clearance for the caller.
 */
export function stepPlane(plane, ctrl, dt, state) {
  const events = { stalled: false, overspeed: false, fuelOut: false };
  // Throttle.
  if (ctrl.throttleUp) plane.throttle = clamp(plane.throttle + 0.55 * dt, 0, 1);
  if (ctrl.throttleDown) plane.throttle = clamp(plane.throttle - 0.55 * dt, 0, 1);
  if (!plane.engineOn) plane.throttle = 0;

  // Pitch and bank ease toward the commanded values.
  const wantedPitch = ctrl.pitch >= 0 ? ctrl.pitch * PLANE.maxClimbDeg : ctrl.pitch * -PLANE.maxDiveDeg;
  plane.pitch = clamp(
    plane.pitch + clamp(wantedPitch - plane.pitch, -PLANE.pitchRate * dt, PLANE.pitchRate * dt),
    PLANE.maxDiveDeg, PLANE.maxClimbDeg,
  );
  const wantedBank = ctrl.turn * PLANE.maxBankDeg;
  plane.bank = clamp(
    plane.bank + clamp(wantedBank - plane.bank, -PLANE.bankRate * dt, PLANE.bankRate * dt),
    -PLANE.maxBankDeg, PLANE.maxBankDeg,
  );

  // Heading follows the bank: a banked plane turns.
  plane.heading += (plane.bank / PLANE.maxBankDeg) * PLANE.turnRate * (plane.speed / PLANE.cruiseSpeed) * dt;
  plane.heading = ((plane.heading % 360) + 360) % 360;

  // Airspeed chases the throttle's target, with extra drag in a climb or a dive.
  const targetSpeed = PLANE.minSpeed + plane.throttle * (PLANE.cruiseSpeed * 1.45 - PLANE.minSpeed);
  const drag = PLANE.drag + Math.abs(plane.pitch) * 0.012;
  plane.speed += clamp(targetSpeed - plane.speed, -PLANE.accel * drag * 3 * dt, PLANE.accel * dt);
  if (!plane.engineOn) plane.speed += (52 - plane.speed) * 0.25 * dt;
  plane.speed = clamp(plane.speed, 18, PLANE.maxSpeed);

  // Lift: below stall speed the wing gives up and the plane sinks.
  const lift = clamp(plane.speed / PLANE.stallSpeed, 0, 1.25);
  const climb = plane.speed * Math.sin(rad(plane.pitch)) * lift;
  const sink = (1 - Math.min(lift, 1)) * 14;
  plane.vspeed = climb - sink;
  plane.y += plane.vspeed * dt;
  if (plane.y < -4) plane.y = -4;

  // Ground track: heading 90 is due east; turning off course costs eastward speed
  // and drifts the plane sideways (the z axis, shown on the course-deviation needle).
  const offCourse = rad(plane.heading - 90);
  plane.x += plane.speed * Math.cos(offCourse) * dt;
  plane.z += plane.speed * Math.sin(offCourse) * dt;

  // Fuel: the engine drinks with the throttle; empty means a dead-stick glide.
  if (plane.engineOn) {
    state.fuel -= (PLANE.fuelBase + PLANE.fuelPerThrottle * plane.throttle) * dt;
    if (state.fuel <= 0) {
      state.fuel = 0;
      plane.engineOn = false;
      events.fuelOut = true;
    }
  }

  // Overspeed in a steep dive strains the airframe.
  if (plane.speed > PLANE.overspeed) {
    state.damage += 9 * dt;
    events.overspeed = true;
  }
  if (plane.speed < PLANE.stallSpeed) events.stalled = true;

  // Gear comes down automatically low and slow, ready for the runway.
  const agl = plane.y - groundAt(state.terrain, plane.x);
  plane.gearDown = agl < 130 && plane.speed < 105;

  plane.propAngle += (4 + plane.throttle * 26) * dt;
  return { ...events, agl };
}

/** Draw the plane in side profile at screen position (sx, sy), banked and pitched. */
export function drawPlane(ctx, sx, sy, plane, timeSec) {
  const s = WORLD.scale;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(rad(-plane.pitch) * 0.9);
  ctx.rotate(rad(plane.bank) * 0.12);
  const L = 46 * s; // fuselage length on screen
  const H = 15 * s;
  // Shadow on the ground far below is drawn by the caller; here is the aircraft.
  // Tail.
  ctx.fillStyle = '#b3372c';
  ctx.beginPath();
  ctx.moveTo(-L * 0.42, -H * 0.1);
  ctx.lineTo(-L * 0.58, -H * 1.15);
  ctx.lineTo(-L * 0.42, -H * 0.9);
  ctx.closePath();
  ctx.fill();
  // Fuselage.
  const body = ctx.createLinearGradient(0, -H, 0, H);
  body.addColorStop(0, '#f2665a');
  body.addColorStop(0.55, '#e8493c');
  body.addColorStop(1, '#a82e24');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(L * 0.5, 0);
  ctx.quadraticCurveTo(L * 0.28, -H * 0.85, -L * 0.18, -H * 0.62);
  ctx.quadraticCurveTo(-L * 0.5, -H * 0.5, -L * 0.52, -H * 0.08);
  ctx.quadraticCurveTo(-L * 0.5, H * 0.55, -L * 0.2, H * 0.62);
  ctx.quadraticCurveTo(L * 0.3, H * 0.7, L * 0.5, 0);
  ctx.closePath();
  ctx.fill();
  // Cabin windows, lit.
  ctx.fillStyle = '#bfe6ff';
  ctx.beginPath();
  ctx.ellipse(L * 0.08, -H * 0.34, L * 0.13, H * 0.26, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(L * 0.26, -H * 0.3, L * 0.08, H * 0.2, 0, 0, Math.PI * 2);
  ctx.fill();
  // Wing (seen edge-on from the chase view, with a bright tip light).
  ctx.fillStyle = '#f4f1e6';
  ctx.beginPath();
  ctx.moveTo(-L * 0.05, -H * 0.1);
  ctx.lineTo(L * 0.22, -H * 0.28);
  ctx.lineTo(L * 0.3, -H * 0.05);
  ctx.lineTo(-L * 0.02, H * 0.28);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffd98a';
  ctx.beginPath();
  ctx.arc(L * 0.3, -H * 0.08, 2.2, 0, Math.PI * 2);
  ctx.fill();
  // Spinning propeller.
  const px = L * 0.52;
  ctx.strokeStyle = 'rgba(40, 40, 40, 0.75)';
  ctx.lineWidth = 2.4;
  const a = plane.propAngle;
  ctx.beginPath();
  ctx.moveTo(px + Math.cos(a) * H * 1.25, Math.sin(a) * H * 1.25);
  ctx.lineTo(px - Math.cos(a) * H * 1.25, -Math.sin(a) * H * 1.25);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(px + Math.cos(a + Math.PI / 2) * H * 1.1, Math.sin(a + Math.PI / 2) * H * 1.1);
  ctx.lineTo(px - Math.cos(a + Math.PI / 2) * H * 1.1, -Math.sin(a + Math.PI / 2) * H * 1.1);
  ctx.stroke();
  ctx.fillStyle = '#333';
  ctx.beginPath();
  ctx.arc(px, 0, 3.4, 0, Math.PI * 2);
  ctx.fill();
  // Landing gear, when down.
  if (plane.gearDown) {
    ctx.strokeStyle = '#2b2b2b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(L * 0.18, H * 0.55);
    ctx.lineTo(L * 0.18, H * 1.15);
    ctx.moveTo(-L * 0.22, H * 0.55);
    ctx.lineTo(-L * 0.22, H * 1.15);
    ctx.stroke();
    ctx.fillStyle = '#222';
    ctx.beginPath();
    ctx.arc(L * 0.18, H * 1.2, 3.6, 0, Math.PI * 2);
    ctx.arc(-L * 0.22, H * 1.2, 3.6, 0, Math.PI * 2);
    ctx.fill();
  }
  // Navigation lights: red left, green right, blinking white strobe.
  const blink = Math.sin(timeSec * 6) > 0.6;
  ctx.fillStyle = '#ff3b30';
  ctx.beginPath();
  ctx.arc(-L * 0.5, -H * 0.1, 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2fd05a';
  ctx.beginPath();
  ctx.arc(L * 0.28, -H * 0.3, 2.4, 0, Math.PI * 2);
  ctx.fill();
  if (blink) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, H * 0.62, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
