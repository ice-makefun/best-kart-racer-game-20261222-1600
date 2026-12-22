// Racers, items and the arcade driving model for Lantern Bay GP.
// A kart is { s, d, speed, lap, ... } in track space; the player and
// the seven rivals share the same fields so collisions, items and the
// standings treat everyone alike.

import { TRACK_LENGTH, START_S, ROAD_HALF, wrapS, deltaS, curvatureAt, progressOf } from './track.js';

export const ITEMS = {
  boost:   { name: 'SAMBAL BOOST',  icon: '»', color: '#ff5a3c' },
  shield:  { name: 'BUBBLE SHIELD', icon: '○', color: '#54d8ff' },
  coconut: { name: 'COCONUT SLICK', icon: '●', color: '#c98a4b' },
  star:    { name: 'LANTERN STAR',  icon: '★', color: '#ffc93c' },
};

// Item roulette, weighted by race position: leaders defend, the back
// of the pack gets the fireworks. position is 1..8.
export function rollItem(position, rnd = Math.random) {
  const table = position <= 2
    ? [['shield', 45], ['coconut', 40], ['boost', 15]]
    : position <= 5
      ? [['boost', 42], ['shield', 24], ['coconut', 22], ['star', 12]]
      : [['boost', 38], ['star', 34], ['shield', 16], ['coconut', 12]];
  let total = 0;
  for (const [, w] of table) total += w;
  let pick = rnd() * total;
  for (const [item, w] of table) { pick -= w; if (pick <= 0) return item; }
  return 'boost';
}

const ROSTER = [
  { name: 'YOU',   body: '#12b5a5', trim: '#ffcf4d', helmet: '#ff5a3c', skill: 1.00, player: true },
  { name: 'MINA',  body: '#ff5a7a', trim: '#ffffff', helmet: '#7a2d8f', skill: 0.985 },
  { name: 'BIMO',  body: '#3c78ff', trim: '#ffcf4d', helmet: '#123a7a', skill: 0.975 },
  { name: 'SARI',  body: '#ffc93c', trim: '#c63c2d', helmet: '#2d7a4f', skill: 0.965 },
  { name: 'JOKO',  body: '#7a4fd0', trim: '#54d8ff', helmet: '#2b1a4f', skill: 0.955 },
  { name: 'RANI',  body: '#ff8a3c', trim: '#7a2d12', helmet: '#ffffff', skill: 0.945 },
  { name: 'DIMAS', body: '#2d9e5f', trim: '#eaffea', helmet: '#ffcf4d', skill: 0.935 },
  { name: 'TIA',   body: '#e8e4da', trim: '#ff5a7a', helmet: '#12b5a5', skill: 0.925 },
];

// Grid order: the player starts 6th of 8, two rows of work to do.
const GRID = [1, 2, 3, 4, 5, 0, 6, 7];

export function makeRacers() {
  return GRID.map((rosterIdx, slot) => {
    const r = ROSTER[rosterIdx];
    const row = Math.floor(slot / 2), col = slot % 2;
    return {
      ...r, slot,
      s: wrapS(START_S - 70 - row * 92),
      d: col === 0 ? -46 : 46,
      speed: 0, lap: 0, started: false, dVel: 0, yaw: 0,
      item: null, roulette: 0, boost: 0, shield: 0, star: 0,
      spin: 0, drift: 0, driftDir: 0, finished: false, finishTime: null,
      lapStart: 0, bestLap: null, lastLap: null, position: slot + 1,
      phase: slot * 1.37, itemTimer: 2 + slot, bumpCool: 0,
    };
  });
}

export function playerOf(racers) { return racers.find(k => k.player); }

// Standings: finished karts by time, then everyone else by progress.
export function standings(racers) {
  return [...racers].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return progressOf(b) - progressOf(a);
  });
}

export function refreshPositions(racers) {
  standings(racers).forEach((k, i) => { k.position = i + 1; });
}

// Top speed right now, honouring boosts, star, spin and the grass.
export function topSpeed(kart, difficulty = 1) {
  if (kart.spin > 0) return 60;
  let top = (kart.player ? 468 : 452 * kart.skill * difficulty);
  if (kart.boost > 0) top = Math.max(top, 612);
  if (kart.star > 0) top = Math.max(top, 552);
  if (Math.abs(kart.d) > ROAD_HALF + 6 && kart.boost <= 0) top = Math.min(top, 218);
  return top;
}

// What a coconut does to a kart: shield pops it, star ignores it,
// everyone else spins. Returns 'blocked' | 'ignored' | 'spin'.
export function hitHazard(kart) {
  if (kart.star > 0) return 'ignored';
  if (kart.shield > 0) { kart.shield = 0; return 'blocked'; }
  kart.spin = 1.15;
  kart.boost = 0;
  return 'spin';
}

// Advance one kart along the track, counting completed laps at the
// line. The first crossing only starts the clock (the grid sits behind
// the line); after that each crossing completes a lap.
// Returns 'start' | 'lap' | 'final-lap' | 'finish' | null.
export function advance(kart, dt, raceTime, totalLaps) {
  const before = deltaS(START_S, kart.s);
  kart.s = wrapS(kart.s + kart.speed * dt);
  const after = deltaS(START_S, kart.s);
  if (!kart.finished && before < 0 && after >= 0 && kart.speed > 0) {
    if (!kart.started) {
      kart.started = true;
      kart.lapStart = raceTime;
      return 'start';
    }
    kart.lastLap = raceTime - kart.lapStart;
    if (kart.bestLap === null || kart.lastLap < kart.bestLap) kart.bestLap = kart.lastLap;
    kart.lap += 1;
    kart.lapStart = raceTime;
    if (kart.lap >= totalLaps) {
      kart.finished = true;
      kart.finishTime = raceTime;
      return 'finish';
    }
    if (kart.lap === totalLaps - 1) return 'final-lap';
    return 'lap';
  }
  return null;
}

// AI target speed: skill, braking for the bend ahead, gentle rubber
// banding toward the player so the pack stays a race, not a parade.
export function aiTargetSpeed(kart, player, difficulty = 1) {
  const ahead = Math.max(
    Math.abs(curvatureAt(kart.s + 160)),
    Math.abs(curvatureAt(kart.s + 340)) * 0.85,
  );
  let target = topSpeed(kart, difficulty);
  target *= Math.min(1, Math.max(0.52, 1.06 - ahead * 150));
  const gap = progressOf(player) - progressOf(kart);
  if (!kart.finished) target *= 1 + Math.max(-0.055, Math.min(0.075, gap / 9000));
  if (kart.finished) target = Math.min(target, 240);
  return target;
}

// AI racing line: lean to the inside of the coming bend, with a
// personal weave so rivals do not stack into one queue.
export function aiTargetD(kart, raceTime) {
  const bend = curvatureAt(kart.s + 260);
  const inside = Math.max(-58, Math.min(58, bend * 21000));
  const weave = Math.sin(kart.s / 620 + kart.phase + raceTime * 0.12) * 24;
  return Math.max(-ROAD_HALF + 26, Math.min(ROAD_HALF - 26, inside + weave));
}

export { TRACK_LENGTH };
