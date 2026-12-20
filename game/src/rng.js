// Ridgeline Run — deterministic randomness: a small seeded generator and smooth
// value noise, so the terrain, trees and clouds are the same for every run of a
// given seed (and the screenshot scenes are reproducible).

/** Mulberry32: a tiny seeded PRNG. */
export function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smooth 1-D value noise from a seeded lattice: value at x, wavelength in metres. */
export function makeNoise(seed, wavelength) {
  const rng = makeRng(seed);
  const lattice = new Map();
  const at = (i) => {
    if (!lattice.has(i)) lattice.set(i, rng() * 2 - 1);
    return lattice.get(i);
  };
  const fade = (t) => t * t * (3 - 2 * t);
  return function noise(x) {
    const p = x / wavelength;
    const i = Math.floor(p);
    const f = p - i;
    return at(i) * (1 - fade(f)) + at(i + 1) * fade(f);
  };
}

/** Clamp a number into [lo, hi]. */
export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Linear interpolation. */
export function lerp(a, b, t) {
  return a + (b - a) * t;
}

/** Smoothstep 0..1 between edge0 and edge1. */
export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Degrees to radians. */
export function rad(deg) {
  return (deg * Math.PI) / 180;
}
