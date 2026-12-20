// Ridgeline Run — the valley: ground height, river, runway, trees, clouds and
// distant mountains, all generated from a seed, and the code that draws them.

import { WORLD, COLOURS } from './config.js';
import { makeNoise, makeRng, clamp, lerp, smoothstep } from './rng.js';

const SAMPLE_STEP = 8;

/** Rolling hill height (metres above sea level) at world x, before river/runway cuts. */
function hillHeight(x, noiseA, noiseB) {
  return 62 + 30 * noiseA(x) + 14 * noiseB(x) + 8 * noiseA(x * 2.7 + 400);
}

/**
 * Ground elevation in metres at world x. The river dips below the waterline and
 * the runway approach is flattened to the runway elevation.
 */
export function groundHeightAt(x, terrain) {
  const { noiseA, noiseB } = terrain;
  let h = hillHeight(x, noiseA, noiseB);
  // River valley: smooth dip down to below the waterline.
  const river = smoothstep(WORLD.riverStart - 260, WORLD.riverStart, x)
    * (1 - smoothstep(WORLD.riverEnd, WORLD.riverEnd + 260, x));
  h = lerp(h, -6, river);
  // Runway plateau: flat ground from well before the threshold (a clear
  // approach corridor down the valley) to past the far end.
  const flat = smoothstep(WORLD.runwayStart - 1200, WORLD.runwayStart - 60, x)
    * (1 - smoothstep(WORLD.runwayEnd + 40, WORLD.runwayEnd + 380, x));
  return lerp(h, WORLD.runwayElev, flat);
}

/** Build every static feature of the valley from a seed. */
export function buildTerrain(seed) {
  const noiseA = makeNoise(seed * 31 + 7, 900);
  const noiseB = makeNoise(seed * 17 + 3, 260);
  const terrain = { seed, noiseA, noiseB, heights: [], trees: [], clouds: [], peaks: [] };
  const count = Math.ceil(WORLD.length / SAMPLE_STEP) + 2;
  for (let i = 0; i < count; i += 1) {
    terrain.heights.push(groundHeightAt(i * SAMPLE_STEP, terrain));
  }
  const rng = makeRng(seed * 101 + 5);
  // Trees: clumps on the hillsides, never in the river or on the runway.
  for (let x = 60; x < WORLD.length; x += 26 + rng() * 46) {
    if (x > WORLD.riverStart - 120 && x < WORLD.riverEnd + 120) continue;
    if (x > WORLD.runwayStart - 260 && x < WORLD.runwayEnd + 200) continue;
    const h = groundHeightAt(x, terrain);
    if (h < 8) continue;
    const n = 1 + Math.floor(rng() * 3);
    for (let k = 0; k < n; k += 1) {
      terrain.trees.push({ x: x + rng() * 40 - 20, y: h, size: 7 + rng() * 9 });
    }
  }
  // Clouds drift slowly across the sky.
  for (let i = 0; i < 14; i += 1) {
    terrain.clouds.push({
      x: rng() * WORLD.length,
      y: 300 + rng() * 260,
      size: 34 + rng() * 46,
      speed: 2 + rng() * 4,
    });
  }
  // Far mountain ridge silhouettes (parallax layer).
  for (let i = 0; i < 22; i += 1) {
    terrain.peaks.push({ x: i * 480 + rng() * 160, h: 150 + rng() * 190, w: 380 + rng() * 260 });
  }
  return terrain;
}

/** Ground elevation at x, from the precomputed samples. */
export function groundAt(terrain, x) {
  const i = clamp(x / SAMPLE_STEP, 0, terrain.heights.length - 1.001);
  const lo = Math.floor(i);
  const frac = i - lo;
  return lerp(terrain.heights[lo], terrain.heights[Math.min(lo + 1, terrain.heights.length - 1)], frac);
}

/** Is world x over the river? */
export function overRiver(x) {
  return x > WORLD.riverStart && x < WORLD.riverEnd;
}

/** Is world x over the runway strip? */
export function overRunway(x) {
  return x >= WORLD.runwayStart && x <= WORLD.runwayEnd;
}

/** Convert world metres to screen pixels for a camera. */
export function worldToScreen(cam, wx, wy) {
  return {
    x: (wx - cam.x) * WORLD.scale,
    y: cam.horizonY - (wy - cam.y) * WORLD.scale,
  };
}

/** Draw the sky, sun, mountains, hills, river, trees and runway for this camera. */
export function drawTerrain(ctx, cam, terrain, timeSec, canvasW, canvasH) {
  const s = WORLD.scale;
  // Sky: dawn gradient, warm near the horizon.
  const sky = ctx.createLinearGradient(0, 0, 0, canvasH);
  sky.addColorStop(0, COLOURS.skyTop);
  sky.addColorStop(0.55, COLOURS.skyMid);
  sky.addColorStop(1, COLOURS.skyLow);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, canvasW, canvasH);

  // Low sun, fixed in the sky to the east.
  const sunX = canvasW * 0.78;
  const sunY = canvasH * 0.2;
  const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 130);
  glow.addColorStop(0, 'rgba(255, 226, 150, 0.95)');
  glow.addColorStop(0.35, 'rgba(255, 205, 120, 0.45)');
  glow.addColorStop(1, 'rgba(255, 205, 120, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - 140, sunY - 140, 280, 280);
  ctx.fillStyle = COLOURS.sun;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 26, 0, Math.PI * 2);
  ctx.fill();

  // Far mountain ridge, slow parallax.
  ctx.fillStyle = COLOURS.mountainFar;
  ctx.beginPath();
  ctx.moveTo(-4, canvasH);
  for (const p of terrain.peaks) {
    const px = ((p.x - cam.x * 0.35) * s) % (canvasW + 900) - 450;
    const py = cam.horizonY - (p.h - cam.y) * s * 0.55;
    ctx.lineTo(px - p.w / 2, cam.horizonY - (60 - cam.y) * s * 0.55);
    ctx.lineTo(px, py);
    ctx.lineTo(px + p.w / 2, cam.horizonY - (60 - cam.y) * s * 0.55);
  }
  ctx.lineTo(canvasW + 4, canvasH);
  ctx.closePath();
  ctx.fill();

  // Clouds, drifting with the wind.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  for (const c of terrain.clouds) {
    const cx = (((c.x + timeSec * c.speed - cam.x * 0.6) * s) % (canvasW + 400)) - 200;
    const cy = cam.horizonY - (c.y - cam.y) * s * 0.8;
    if (cx < -160 || cx > canvasW + 160 || cy < -80 || cy > canvasH) continue;
    ctx.beginPath();
    ctx.ellipse(cx, cy, c.size, c.size * 0.38, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - c.size * 0.55, cy + 6, c.size * 0.55, c.size * 0.3, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + c.size * 0.55, cy + 5, c.size * 0.6, c.size * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Hills: the ground profile across the visible window.
  const x0 = Math.max(0, cam.x - 60);
  const x1 = Math.min(WORLD.length + 400, cam.x + canvasW / s + 60);
  ctx.beginPath();
  ctx.moveTo((x0 - cam.x) * s, canvasH + 4);
  for (let x = x0; x <= x1; x += SAMPLE_STEP) {
    const p = worldToScreen(cam, x, groundAt(terrain, x));
    ctx.lineTo(p.x, p.y);
  }
  ctx.lineTo((x1 - cam.x) * s, canvasH + 4);
  ctx.closePath();
  const hill = ctx.createLinearGradient(0, cam.horizonY - 260, 0, canvasH);
  hill.addColorStop(0, COLOURS.meadow);
  hill.addColorStop(0.5, COLOURS.hill);
  hill.addColorStop(1, COLOURS.hillShade);
  ctx.fillStyle = hill;
  ctx.fill();

  // River: a blue band where the ground dips below the waterline.
  if (x1 > WORLD.riverStart - 300 && x0 < WORLD.riverEnd + 300) {
    const a = worldToScreen(cam, WORLD.riverStart - 40, WORLD.waterLevel);
    const b = worldToScreen(cam, WORLD.riverEnd + 40, WORLD.waterLevel);
    const riverGrad = ctx.createLinearGradient(0, a.y, 0, a.y + 26);
    riverGrad.addColorStop(0, COLOURS.river);
    riverGrad.addColorStop(1, COLOURS.riverDeep);
    ctx.fillStyle = riverGrad;
    ctx.fillRect(a.x, a.y, b.x - a.x, canvasH - a.y + 4);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    for (let i = 0; i < 4; i += 1) {
      const wx = WORLD.riverStart + 60 + i * 110 + Math.sin(timeSec * 0.8 + i * 2) * 18;
      const p = worldToScreen(cam, wx, WORLD.waterLevel + 1);
      ctx.fillRect(p.x, p.y + 4 + i * 5, 46, 2);
    }
  }

  // Trees on the hillsides.
  for (const t of terrain.trees) {
    if (t.x < x0 || t.x > x1) continue;
    const p = worldToScreen(cam, t.x, t.y);
    const h = t.size * s;
    ctx.fillStyle = COLOURS.treeTrunk;
    ctx.fillRect(p.x - 1.5, p.y - h * 0.35, 3, h * 0.35);
    ctx.fillStyle = COLOURS.tree;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - h);
    ctx.lineTo(p.x - h * 0.42, p.y - h * 0.28);
    ctx.lineTo(p.x + h * 0.42, p.y - h * 0.28);
    ctx.closePath();
    ctx.fill();
  }

  // Runway: dark strip with centre dashes, threshold bars and a windsock.
  if (x1 > WORLD.runwayStart - 200 && x0 < WORLD.runwayEnd + 200) {
    const a = worldToScreen(cam, WORLD.runwayStart, WORLD.runwayElev);
    const b = worldToScreen(cam, WORLD.runwayEnd, WORLD.runwayElev);
    ctx.fillStyle = COLOURS.runway;
    ctx.fillRect(a.x, a.y - 5, b.x - a.x, 10);
    ctx.fillStyle = COLOURS.runwayMark;
    const dash = 26;
    for (let x = WORLD.runwayStart + 60; x < WORLD.runwayEnd - 40; x += dash * 2) {
      const p = worldToScreen(cam, x, WORLD.runwayElev);
      ctx.fillRect(p.x, a.y - 1.5, dash, 3);
    }
    // Threshold bars at both ends.
    for (const tx of [WORLD.runwayStart + 14, WORLD.runwayEnd - 26]) {
      const p = worldToScreen(cam, tx, WORLD.runwayElev);
      ctx.fillRect(p.x, a.y - 4, 12, 8);
    }
    // Windsock on a pole beside the threshold.
    const wp = worldToScreen(cam, WORLD.runwayStart - 30, WORLD.runwayElev);
    ctx.strokeStyle = '#d8d8d0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(wp.x, wp.y);
    ctx.lineTo(wp.x, wp.y - 26);
    ctx.stroke();
    ctx.fillStyle = '#ff7a3d';
    ctx.beginPath();
    ctx.moveTo(wp.x, wp.y - 26);
    ctx.lineTo(wp.x + 20 + Math.sin(timeSec * 1.4) * 3, wp.y - 22);
    ctx.lineTo(wp.x, wp.y - 18);
    ctx.closePath();
    ctx.fill();
    // Runway label on the threshold.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('09', (a.x + 40), a.y - 12);
  }
}
