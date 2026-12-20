// Ridgeline Run — tuning constants: the world, the course, the aircraft and the rules.
// One place for every number the other files share, so a balance change is a one-line edit.

export const WORLD = {
  /** Course length in metres, west to east. */
  length: 9500,
  /** The river cuts the valley between these x positions. */
  riverStart: 5050,
  riverEnd: 5480,
  /** Runway strip, flat ground at runwayElev. */
  runwayStart: 8500,
  runwayEnd: 9250,
  runwayElev: 34,
  /** Water surface height in the river. */
  waterLevel: 2,
  /** Pixels per metre on screen. */
  scale: 1.1,
};

export const RINGS = [
  { x: 1500, alt: 260, z: 0, r: 55 },
  { x: 2800, alt: 340, z: -40, r: 55 },
  { x: 4100, alt: 210, z: 50, r: 55 },
  { x: 5265, alt: 300, z: 0, r: 60 },
  { x: 6600, alt: 340, z: -55, r: 55 },
  { x: 7450, alt: 230, z: 45, r: 55 },
];

export const PLANE = {
  /** Take-off / start position. */
  startX: 120,
  startAlt: 220,
  startSpeed: 72,
  /** Airspeed model (m/s). */
  minSpeed: 30,
  maxSpeed: 165,
  cruiseSpeed: 92,
  accel: 9,
  drag: 0.35,
  /** Pitch the pilot can command, degrees. */
  maxClimbDeg: 24,
  maxDiveDeg: -20,
  pitchRate: 55,
  /** Turn model. */
  maxBankDeg: 38,
  bankRate: 70,
  turnRate: 17,
  /** Below this speed the wing stops flying. */
  stallSpeed: 48,
  /** Above this speed the airframe takes damage. */
  overspeed: 152,
  /** Fuel: seconds of cruise roughly. */
  fuelMax: 100,
  fuelBase: 0.16,
  fuelPerThrottle: 0.42,
  ringFuelBonus: 6,
  damageMax: 100,
};

export const SCORE = {
  ring: 100,
  ringCentreBonus: 25,
  landing: 300,
  fuelBonusPerUnit: 2,
  conditionBonusPerPoint: 1,
  timeBonusPerSecond: 2,
  parSeconds: 190,
};

export const COLOURS = {
  skyTop: '#2e6fb0',
  skyMid: '#7db8dd',
  skyLow: '#f6c98a',
  sun: '#ffd98a',
  mountainFar: '#7d94b8',
  mountainNear: '#5d7d5a',
  hill: '#4d8a4a',
  hillShade: '#3a6e3c',
  meadow: '#69a854',
  river: '#3f8fd2',
  riverDeep: '#2a6ea8',
  tree: '#2f6b33',
  treeTrunk: '#6b4a2f',
  runway: '#4a4d52',
  runwayMark: '#f2f2e8',
  ring: '#ffcf3d',
  ringGlow: 'rgba(255, 207, 61, 0.35)',
  ringDone: '#7ddb6a',
  planeBody: '#e8493c',
  planeTrim: '#f4f1e6',
  planeDark: '#8c2b22',
  hudPanel: 'rgba(10, 22, 34, 0.72)',
  hudText: '#eaf4ff',
  hudDim: '#9db8cc',
  hudWarn: '#ffb03d',
  hudBad: '#ff5a4d',
  hudGood: '#7ddb6a',
};
