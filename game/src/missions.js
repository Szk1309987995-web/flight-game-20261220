// Ridgeline Run — missions: the ring course, the runway landing, crashes and
// scoring. A sortie is two missions back to back: fly the six rings in order,
// then bring the plane down on the runway.

import { RINGS, SCORE, WORLD, COLOURS } from './config.js';
import { clamp } from './rng.js';
import { groundAt, overRiver, overRunway } from './terrain.js';

/** Fresh mission state for a new sortie. */
export function newMissions() {
  return {
    phase: 'rings', // 'rings' | 'landing' | 'done'
    nextRing: 0,
    ringsHit: 0,
    ringFlash: 0,
    lastRingBonus: 0,
    crashReason: '',
    landing: null, // filled on a successful touchdown
  };
}

/** The ring the pilot is flying to now (null once the course is done). */
export function currentRing(missions) {
  return missions.phase === 'rings' ? RINGS[missions.nextRing] : null;
}

/**
 * Check the plane against the course. Returns 'ring' when a ring is passed,
 * 'landed' on a good touchdown, 'crashed' with missions.crashReason set, else ''.
 */
export function updateMissions(state, dt) {
  const { plane, missions } = state;
  if (missions.ringFlash > 0) missions.ringFlash -= dt;
  const ground = groundAt(state.terrain, plane.x);

  // --- Ring course ---
  if (missions.phase === 'rings') {
    const ring = RINGS[missions.nextRing];
    const crossed = plane.x >= ring.x - 4 && plane.prevX < ring.x - 4;
    if (crossed) {
      const altErr = Math.abs(plane.y - ring.alt);
      const zErr = Math.abs(plane.z - ring.z);
      if (altErr <= ring.r && zErr <= ring.r) {
        const centre = altErr <= ring.r * 0.45 && zErr <= ring.r * 0.45;
        const gained = SCORE.ring + (centre ? SCORE.ringCentreBonus : 0);
        state.score += gained;
        state.fuel = clamp(state.fuel + 6, 0, 100);
        missions.ringsHit += 1;
        missions.nextRing += 1;
        missions.ringFlash = 1.4;
        missions.lastRingBonus = gained;
        state.audio.chime(centre);
        if (missions.nextRing >= RINGS.length) {
          missions.phase = 'landing';
          state.banner = 'COURSE CLEAR — LAND ON RUNWAY 09';
          state.bannerTime = 3;
        }
        return 'ring';
      }
      // Flew past the ring without going through it: it stays missed, move on.
      missions.nextRing += 1;
      state.banner = 'RING MISSED — NEXT RING';
      state.bannerTime = 2;
      if (missions.nextRing >= RINGS.length) {
        missions.phase = 'landing';
        state.banner = 'COURSE CLEAR — LAND ON RUNWAY 09';
        state.bannerTime = 3;
      }
      return 'missed';
    }
  }

  // --- Ground contact ---
  if (plane.y <= ground + 1.5) {
    if (overRunway(plane.x) && missions.phase === 'landing') {
      const headingErr = Math.abs(((plane.heading - 90 + 540) % 360) - 180);
      const gentle = plane.vspeed >= -6.5 && plane.speed <= 96 && headingErr <= 32;
      if (gentle) {
        const fuelBonus = Math.round(state.fuel * SCORE.fuelBonusPerUnit);
        const conditionBonus = Math.round((100 - state.damage) * SCORE.conditionBonusPerPoint);
        const timeBonus = Math.max(0, Math.round((SCORE.parSeconds - state.time) * SCORE.timeBonusPerSecond));
        const landingBonus = SCORE.landing + fuelBonus + conditionBonus + timeBonus;
        state.score += landingBonus;
        missions.landing = {
          fuelBonus, conditionBonus, timeBonus, landingBonus,
          vspeed: plane.vspeed, speed: plane.speed,
        };
        missions.phase = 'done';
        state.audio.thud();
        return 'landed';
      }
      if (plane.vspeed >= -13 && plane.speed <= 120) {
        // Hard touchdown: the airframe takes a hit and bounces back up.
        state.damage += 26;
        plane.y = ground + 6;
        plane.vspeed = 4;
        plane.speed *= 0.82;
        state.banner = 'HARD LANDING — AIRFRAME DAMAGED';
        state.bannerTime = 2.5;
        state.audio.thud();
        if (state.damage >= 100) {
          missions.crashReason = 'Airframe broke apart after a hard landing.';
          return 'crashed';
        }
        return 'bounce';
      }
      missions.crashReason = 'Came in too fast and too steep for runway 09.';
      return 'crashed';
    }
    if (overRiver(plane.x)) {
      missions.crashReason = 'Ditched in the river — the valley claims another.';
    } else if (plane.x > WORLD.length) {
      missions.crashReason = 'Flew past the valley and out of the map.';
    } else {
      missions.crashReason = plane.vspeed < -9
        ? 'Hit the hillside in a steep dive.'
        : 'Clipped the terrain — the valley is unforgiving.';
    }
    return 'crashed';
  }

  // --- Airframe limits ---
  if (state.damage >= 100) {
    missions.crashReason = 'The airframe gave out under the strain.';
    return 'crashed';
  }
  if (plane.x < -40) {
    missions.crashReason = 'Turned back west and left the course.';
    return 'crashed';
  }
  return '';
}

/** Draw the rings ahead: the next one glows gold, later ones are dim, hit ones green. */
export function drawRings(ctx, cam, state, timeSec) {
  const s = WORLD.scale;
  for (let i = 0; i < RINGS.length; i += 1) {
    const ring = RINGS[i];
    const sx = (ring.x - cam.x) * s;
    if (sx < -120 || sx > ctx.canvas.width + 120) continue;
    const sy = cam.horizonY - (ring.alt - cam.y) * s;
    const r = ring.r * s;
    const hit = i < state.missions.ringsHit; // rings are flown in order, so hits are the first ones
    const missed = !hit && i < state.missions.nextRing;
    const isNext = state.missions.phase === 'rings' && i === state.missions.nextRing;
    ctx.save();
    if (isNext) {
      const pulse = 0.6 + 0.4 * Math.sin(timeSec * 4);
      ctx.shadowColor = COLOURS.ring;
      ctx.shadowBlur = 18 + pulse * 14;
      ctx.strokeStyle = COLOURS.ring;
      ctx.lineWidth = 5;
      // Beacon arrow above the next ring.
      const bob = Math.sin(timeSec * 3) * 5;
      ctx.fillStyle = COLOURS.ring;
      ctx.beginPath();
      ctx.moveTo(sx, sy - r - 26 + bob);
      ctx.lineTo(sx - 9, sy - r - 40 + bob);
      ctx.lineTo(sx + 9, sy - r - 40 + bob);
      ctx.closePath();
      ctx.fill();
    } else if (hit) {
      ctx.strokeStyle = COLOURS.ringDone;
      ctx.lineWidth = 4;
    } else if (missed) {
      ctx.strokeStyle = 'rgba(255, 90, 77, 0.6)';
      ctx.lineWidth = 3.5;
    } else {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 3.5;
    }
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;
    // Ring number.
    ctx.fillStyle = isNext ? COLOURS.ring : 'rgba(255,255,255,0.8)';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(i + 1), sx, sy - r - 46);
    ctx.restore();
  }

  // Flash +points text where the last ring was hit.
  if (state.missions.ringFlash > 0 && state.missions.nextRing > 0) {
    const ring = RINGS[state.missions.nextRing - 1];
    const sx = (ring.x - cam.x) * s;
    const sy = cam.horizonY - (ring.alt - cam.y) * s;
    ctx.save();
    ctx.globalAlpha = clamp(state.missions.ringFlash, 0, 1);
    ctx.fillStyle = COLOURS.ring;
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`+${state.missions.lastRingBonus}`, sx, sy - ring.r * s - 62);
    ctx.restore();
  }
}
