// Ridgeline Run — the instruments and the screens: the HUD (altitude, speed,
// heading tape, fuel, damage, throttle, score, timer, rings, course progress,
// attitude indicator), warnings, banners, and the title / pause / crash /
// victory screens with their clickable buttons.

import { RINGS, SCORE, WORLD, COLOURS } from './config.js';
import { clamp } from './rng.js';
import { currentRing } from './missions.js';

const FONT = 'system-ui, sans-serif';

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = COLOURS.hudPanel;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function label(ctx, text, x, y, size, color, align = 'left') {
  ctx.fillStyle = color;
  ctx.font = `${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, x, y);
}

function bar(ctx, x, y, w, h, frac, color, bg = 'rgba(255,255,255,0.18)') {
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 3);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, w * clamp(frac, 0, 1), h, 3);
  ctx.fill();
}

function headingName(deg) {
  const d = ((deg % 360) + 360) % 360;
  if (d < 22.5 || d >= 337.5) return 'N';
  if (d < 67.5) return 'NE';
  if (d < 112.5) return 'E';
  if (d < 157.5) return 'SE';
  if (d < 202.5) return 'S';
  if (d < 247.5) return 'SW';
  if (d < 292.5) return 'W';
  return 'NW';
}

function fmtTime(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

/** The heading tape across the top centre of the screen. */
function drawCompass(ctx, heading, cx, y, w) {
  panel(ctx, cx - w / 2, y - 18, w, 44);
  ctx.save();
  ctx.beginPath();
  ctx.rect(cx - w / 2, y - 18, w, 44);
  ctx.clip();
  const pxPerDeg = 3.2;
  for (let d = -60; d <= 60; d += 5) {
    const deg = Math.round(heading + d);
    const x = cx + d * pxPerDeg;
    const norm = ((deg % 360) + 360) % 360;
    const major = norm % 30 === 0;
    const cardinal = norm % 90 === 0;
    ctx.strokeStyle = major ? COLOURS.hudText : 'rgba(234,244,255,0.45)';
    ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(x, y + 16);
    ctx.lineTo(x, y + 16 - (major ? 12 : 7));
    ctx.stroke();
    if (cardinal) {
      label(ctx, ['N', 'E', 'S', 'W'][Math.round(norm / 90) % 4], x, y + 2, 13, COLOURS.hudText, 'center');
    } else if (major) {
      label(ctx, String(norm).padStart(3, '0'), x, y + 2, 10, COLOURS.hudDim, 'center');
    }
  }
  ctx.restore();
  // Centre caret and digital heading.
  ctx.fillStyle = COLOURS.ring;
  ctx.beginPath();
  ctx.moveTo(cx - 7, y - 18);
  ctx.lineTo(cx + 7, y - 18);
  ctx.lineTo(cx, y - 8);
  ctx.closePath();
  ctx.fill();
  label(ctx, `${String(Math.round(((heading % 360) + 360) % 360)).padStart(3, '0')}° ${headingName(heading)}`, cx, y + 40, 13, COLOURS.hudText, 'center');
}

/** Attitude indicator: horizon tilts with bank, shifts with pitch. */
function drawAttitude(ctx, plane, cx, cy, r) {
  panel(ctx, cx - r - 10, cy - r - 10, r * 2 + 20, r * 2 + 20);
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate((-plane.bank * Math.PI) / 180);
  const pitchShift = clamp(plane.pitch, -25, 25) * 1.6;
  ctx.fillStyle = '#3f7ec2';
  ctx.fillRect(-r - 2, -r - 2 - pitchShift, r * 2 + 4, r + 2 + pitchShift);
  ctx.fillStyle = '#7a5a38';
  ctx.fillRect(-r - 2, -pitchShift, r * 2 + 4, r + 2 + pitchShift);
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-r, -pitchShift);
  ctx.lineTo(r, -pitchShift);
  ctx.stroke();
  ctx.restore();
  // Fixed aircraft symbol.
  ctx.strokeStyle = COLOURS.ring;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.55, cy);
  ctx.lineTo(cx + r * 0.55, cy);
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx, cy + r * 0.28);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  label(ctx, 'ATT', cx, cy + r + 24, 11, COLOURS.hudDim, 'center');
}

/** Course progress bar along the bottom: rings, runway and the plane's place. */
function drawProgress(ctx, state, w, h) {
  const bw = Math.min(520, w * 0.42);
  const x = (w - bw) / 2;
  const y = h - 26;
  ctx.fillStyle = 'rgba(10,22,34,0.6)';
  ctx.beginPath();
  ctx.roundRect(x, y, bw, 8, 4);
  ctx.fill();
  for (let ri = 0; ri < RINGS.length; ri += 1) {
    const ring = RINGS[ri];
    const rx = x + (ring.x / WORLD.length) * bw;
    const hit = state.missions.ringsHit > ri;
    ctx.fillStyle = hit ? COLOURS.hudGood : COLOURS.ring;
    ctx.beginPath();
    ctx.arc(rx, y + 4, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  const rw = x + (WORLD.runwayStart / WORLD.length) * bw;
  ctx.fillStyle = COLOURS.hudText;
  ctx.fillRect(rw, y - 2, (WORLD.runwayEnd - WORLD.runwayStart) / WORLD.length * bw, 12);
  const px = x + clamp(state.plane.x / WORLD.length, 0, 1) * bw;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(px, y - 9);
  ctx.lineTo(px - 6, y - 17);
  ctx.lineTo(px + 6, y - 17);
  ctx.closePath();
  ctx.fill();
}

/** The in-flight HUD. */
export function drawHUD(ctx, state, w, h) {
  const p = state.plane;
  const agl = Math.max(0, Math.round(p.y - state.groundBelow));
  const spdKmh = Math.round(p.speed * 3.6);
  const ring = currentRing(state.missions);

  // Left instruments: altitude, speed, vertical speed.
  panel(ctx, 14, 14, 190, 96);
  label(ctx, 'ALT', 26, 36, 11, COLOURS.hudDim);
  label(ctx, `${Math.round(p.y)} m`, 26, 62, 22, COLOURS.hudText);
  label(ctx, `AGL ${agl} m`, 128, 36, 11, COLOURS.hudDim);
  label(ctx, 'SPD', 26, 86, 11, COLOURS.hudDim);
  label(ctx, `${spdKmh} km/h`, 26, 106, 18, spdKmh > 540 ? COLOURS.hudBad : COLOURS.hudText);
  label(ctx, `V/S ${p.vspeed >= 0 ? '+' : ''}${p.vspeed.toFixed(1)} m/s`, 128, 86, 11, COLOURS.hudDim);

  // Heading tape, top centre.
  drawCompass(ctx, p.heading, w / 2, 30, 300);

  // Right panel: score, time, rings, fuel, damage, throttle.
  panel(ctx, w - 214, 14, 200, 132);
  label(ctx, 'SCORE', w - 202, 36, 11, COLOURS.hudDim);
  label(ctx, String(state.score), w - 202, 62, 22, COLOURS.hudText);
  label(ctx, fmtTime(state.time), w - 26, 36, 14, COLOURS.hudText, 'right');
  label(ctx, `RINGS ${state.missions.ringsHit}/6`, w - 202, 84, 12, COLOURS.hudText);
  label(ctx, 'FUEL', w - 202, 102, 11, COLOURS.hudDim);
  bar(ctx, w - 158, 94, 132, 8, state.fuel / 100, state.fuel < 25 ? COLOURS.hudBad : COLOURS.hudGood);
  label(ctx, 'DMG', w - 202, 122, 11, COLOURS.hudDim);
  bar(ctx, w - 158, 114, 132, 8, state.damage / 100, state.damage > 60 ? COLOURS.hudBad : COLOURS.hudWarn);
  label(ctx, 'THR', w - 202, 142, 11, COLOURS.hudDim);
  bar(ctx, w - 158, 134, 132, 8, p.throttle, p.engineOn ? '#7db8dd' : COLOURS.hudBad);
  if (!p.engineOn) label(ctx, 'ENGINE OUT', w - 26, 62, 12, COLOURS.hudBad, 'right');

  // Attitude indicator, bottom left.
  drawAttitude(ctx, p, 62, h - 78, 38);

  // Next-ring readout and course deviation.
  if (ring) {
    const dist = Math.max(0, Math.round(ring.x - p.x));
    const dev = Math.round(p.z - ring.z);
    panel(ctx, w / 2 - 150, h - 74, 300, 52);
    label(ctx, `NEXT RING ${state.missions.nextRing + 1} · ${dist} m`, w / 2, h - 56, 13, COLOURS.hudText, 'center');
    const devX = w / 2 + clamp(dev, -80, 80) * 1.1;
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.moveTo(w / 2 - 90, h - 42);
    ctx.lineTo(w / 2 + 90, h - 42);
    ctx.stroke();
    ctx.fillStyle = Math.abs(dev) <= ring.r ? COLOURS.hudGood : COLOURS.hudWarn;
    ctx.beginPath();
    ctx.arc(devX, h - 42, 5, 0, Math.PI * 2);
    ctx.fill();
    label(ctx, dev >= 0 ? `DEV +${dev} m →` : `DEV ${dev} m ←`, w / 2, h - 28, 11, COLOURS.hudDim, 'center');
  } else if (state.missions.phase === 'landing') {
    const dist = Math.max(0, Math.round(WORLD.runwayStart - p.x));
    panel(ctx, w / 2 - 150, h - 74, 300, 52);
    label(ctx, `LAND ON RUNWAY 09 · ${dist} m`, w / 2, h - 56, 13, COLOURS.ring, 'center');
    label(ctx, p.gearDown ? 'GEAR DOWN — GENTLE, SLOW, STRAIGHT' : 'SLOW DOWN — GEAR COMES DOWN LOW', w / 2, h - 38, 11, COLOURS.hudDim, 'center');
  }

  drawProgress(ctx, state, w, h);

  // Controls hint, bottom right.
  label(ctx, 'W/S climb · A/D turn · Shift/Ctrl throttle · P pause · M sound', w - 14, h - 40, 11, 'rgba(234,244,255,0.6)', 'right');

  // Warnings.
  const warnY = 128;
  let wy = warnY;
  const warn = (text, color) => {
    ctx.save();
    ctx.globalAlpha = 0.65 + 0.35 * Math.sin(state.time * 8);
    label(ctx, text, w / 2, wy, 20, color, 'center');
    ctx.restore();
    wy += 26;
  };
  if (state.stalled) warn('⚠ STALL — ADD THROTTLE, LEVEL OFF', COLOURS.hudBad);
  if (state.overspeed) warn('⚠ OVERSPEED — EASE OFF THE DIVE', COLOURS.hudWarn);
  if (state.fuel < 25 && p.engineOn) warn(`⚠ LOW FUEL — ${Math.round(state.fuel)} LEFT`, COLOURS.hudWarn);
  if (!p.engineOn) warn('ENGINE OUT — GLIDE TO THE RUNWAY', COLOURS.hudBad);

  // Banner messages (ring cleared, course clear, hard landing).
  if (state.bannerTime > 0) {
    ctx.save();
    ctx.globalAlpha = clamp(state.bannerTime, 0, 1);
    label(ctx, state.banner, w / 2, h * 0.32, 24, COLOURS.ring, 'center');
    ctx.restore();
  }
}

/** A centred button; returns its rect for click registration. */
function button(ctx, id, text, cx, y, w = 240, h = 46, primary = true) {
  const x = cx - w / 2;
  ctx.fillStyle = primary ? COLOURS.ring : 'rgba(255,255,255,0.14)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = primary ? 'rgba(0,0,0,0.25)' : 'rgba(255,255,255,0.3)';
  ctx.lineWidth = 1;
  ctx.stroke();
  label(ctx, text, cx, y + h / 2 + 6, 17, primary ? '#231a05' : COLOURS.hudText, 'center');
  return { x, y, w, h, id };
}

function dim(ctx, w, h, alpha = 0.55) {
  ctx.fillStyle = `rgba(8, 16, 26, ${alpha})`;
  ctx.fillRect(0, 0, w, h);
}

/** Title screen over the live valley scene. Returns the buttons drawn. */
export function drawTitle(ctx, state, w, h) {
  dim(ctx, w, h, 0.45);
  const cx = w / 2;
  label(ctx, 'RIDGELINE RUN', cx, h * 0.24, 54, '#ffffff', 'center');
  label(ctx, 'A dawn sortie down the valley — six rings, one runway, one tank of fuel.', cx, h * 0.24 + 34, 16, '#d7e6f2', 'center');
  panel(ctx, cx - 300, h * 0.36, 600, 132);
  label(ctx, 'MISSION', cx - 280, h * 0.36 + 26, 12, COLOURS.ring);
  label(ctx, '1 · Fly the six gold rings in order — each one tops up your fuel.', cx - 280, h * 0.36 + 52, 14, COLOURS.hudText);
  label(ctx, '2 · Then land gently on runway 09: slow, straight, gear down.', cx - 280, h * 0.36 + 76, 14, COLOURS.hudText);
  label(ctx, 'Watch your fuel and your airframe — a stall or a dive can end the sortie.', cx - 280, h * 0.36 + 100, 14, COLOURS.hudText);
  label(ctx, 'W / ↑ climb    S / ↓ descend    A / D turn    Shift / Ctrl throttle    P pause    M sound', cx, h * 0.36 + 152, 13, '#b9cfdf', 'center');
  const buttons = [button(ctx, 'start', 'TAKE OFF  ▶', cx, h * 0.60)];
  if (state.best > 0) label(ctx, `BEST SCORE ${state.best}`, cx, h * 0.60 + 74, 14, COLOURS.ring, 'center');
  label(ctx, 'An original game — built from scratch, no borrowed art or music.', cx, h - 24, 11, 'rgba(234,244,255,0.55)', 'center');
  return buttons;
}

/** Pause overlay. */
export function drawPaused(ctx, state, w, h) {
  dim(ctx, w, h, 0.6);
  const cx = w / 2;
  label(ctx, 'PAUSED', cx, h * 0.3, 44, '#ffffff', 'center');
  label(ctx, `Score ${state.score} · Rings ${state.missions.ringsHit}/6 · Fuel ${Math.round(state.fuel)}`, cx, h * 0.3 + 32, 15, '#d7e6f2', 'center');
  return [
    button(ctx, 'resume', 'RESUME  ▶', cx, h * 0.44),
    button(ctx, 'restart', 'RESTART SORTIE', cx, h * 0.44 + 58, 240, 46, false),
    button(ctx, 'title', 'BACK TO TITLE', cx, h * 0.44 + 116, 240, 46, false),
  ];
}

/** Crash screen. */
export function drawCrashed(ctx, state, w, h) {
  dim(ctx, w, h, 0.62);
  const cx = w / 2;
  label(ctx, 'SORTIE LOST', cx, h * 0.26, 46, COLOURS.hudBad, 'center');
  label(ctx, state.missions.crashReason, cx, h * 0.26 + 36, 16, '#f2d7d4', 'center');
  panel(ctx, cx - 210, h * 0.38, 420, 110);
  label(ctx, `SCORE  ${state.score}`, cx, h * 0.38 + 34, 18, COLOURS.hudText, 'center');
  label(ctx, `Rings ${state.missions.ringsHit}/6 · Time ${fmtTime(state.time)} · Fuel ${Math.round(state.fuel)} · Damage ${Math.round(state.damage)}`, cx, h * 0.38 + 62, 13, COLOURS.hudDim, 'center');
  label(ctx, 'Tip: keep speed above 50 m/s in the turns and mind the hillside.', cx, h * 0.38 + 88, 12, '#b9cfdf', 'center');
  return [
    button(ctx, 'restart', 'FLY AGAIN  ▶', cx, h * 0.58),
    button(ctx, 'title', 'BACK TO TITLE', cx, h * 0.58 + 58, 240, 46, false),
  ];
}

/** Victory screen with the score breakdown. */
export function drawVictory(ctx, state, w, h) {
  dim(ctx, w, h, 0.5);
  const cx = w / 2;
  label(ctx, 'LANDED — SORTIE COMPLETE', cx, h * 0.2, 40, COLOURS.hudGood, 'center');
  label(ctx, 'Runway 09, wheels down, engine safe. The valley is yours.', cx, h * 0.2 + 32, 15, '#d7e6f2', 'center');
  const L = state.missions.landing || { fuelBonus: 0, conditionBonus: 0, timeBonus: 0, landingBonus: 0, vspeed: 0, speed: 0 };
  panel(ctx, cx - 230, h * 0.32, 460, 178);
  const rows = [
    [`Rings flown  ${state.missions.ringsHit}/6`, state.score - L.landingBonus],
    ['Landing bonus', SCORE.landing],
    [`Fuel left  ${Math.round(state.fuel)}`, L.fuelBonus],
    [`Airframe condition  ${Math.round(100 - state.damage)}`, L.conditionBonus],
    [`Time bonus  (${fmtTime(state.time)} vs par ${fmtTime(SCORE.parSeconds)})`, L.timeBonus],
  ];
  let y = h * 0.32 + 30;
  for (const [text, value] of rows) {
    label(ctx, text, cx - 210, y, 14, COLOURS.hudText);
    label(ctx, String(value), cx + 210, y, 14, COLOURS.hudText, 'right');
    y += 28;
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.beginPath();
  ctx.moveTo(cx - 210, y - 6);
  ctx.lineTo(cx + 210, y - 6);
  ctx.stroke();
  label(ctx, 'TOTAL SCORE', cx - 210, y + 22, 16, COLOURS.ring);
  label(ctx, String(state.score), cx + 210, y + 22, 20, COLOURS.ring, 'right');
  label(ctx, `Touchdown at ${Math.abs(L.vspeed).toFixed(1)} m/s, ${Math.round(L.speed * 3.6)} km/h`, cx, h * 0.32 + 214, 12, COLOURS.hudDim, 'center');
  return [
    button(ctx, 'restart', 'FLY AGAIN  ▶', cx, h * 0.68),
    button(ctx, 'title', 'BACK TO TITLE', cx, h * 0.68 + 58, 240, 46, false),
  ];
}
