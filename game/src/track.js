// Lantern Bay GP — the harbour circuit: a closed spline through a night
// market, past the stalls and the grandstand, around the bay and back
// under the lantern strings to the finish gantry.
// Coordinates are world units; karts live in (s, d) space — s is arc
// length along the centre line, d is lateral offset, positive to the
// driver's right. Everything visual is derived from that pair.

export const ROAD_HALF = 96;          // half the asphalt width
export const LAPS = 3;

// Control points of the loop, clockwise from the start straight.
const CONTROL = [
  [-950, 640], [-420, 790], [320, 790], [840, 640], [1060, 280],
  [800, -30], [990, -430], [640, -780], [140, -620], [-260, -840],
  [-760, -720], [-1040, -320], [-760, 30], [-1060, 380],
];

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return {
    x: 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t +
      (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
      (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    y: 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t +
      (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
      (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  };
}

// Sample the spline densely and precompute arc length, tangent, normal
// (pointing to the driver's right) and signed curvature per sample.
function buildSamples() {
  const pts = [];
  const n = CONTROL.length, per = 72;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n], p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n], p3 = CONTROL[(i + 2) % n];
    for (let j = 0; j < per; j++) pts.push(catmull(p0, p1, p2, p3, j / per));
  }
  let length = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    a.s = length;
    length += Math.hypot(b.x - a.x, b.y - a.y);
  }
  for (let i = 0; i < pts.length; i++) {
    const prev = pts[(i - 3 + pts.length) % pts.length];
    const next = pts[(i + 3) % pts.length];
    const dx = next.x - prev.x, dy = next.y - prev.y;
    const m = Math.hypot(dx, dy) || 1;
    pts[i].tx = dx / m; pts[i].ty = dy / m;          // tangent
    pts[i].nx = -pts[i].ty; pts[i].ny = pts[i].tx;   // right normal
    pts[i].angle = Math.atan2(pts[i].ty, pts[i].tx);
  }
  for (let i = 0; i < pts.length; i++) {
    const a = pts[(i - 6 + pts.length) % pts.length];
    const b = pts[(i + 6) % pts.length];
    let da = b.angle - a.angle;
    while (da > Math.PI) da -= Math.PI * 2;
    while (da < -Math.PI) da += Math.PI * 2;
    const ds = ((b.s - a.s) + length) % length || 1;
    pts[i].curv = da / ds;                            // + = right turn
  }
  return { pts, length };
}

const built = buildSamples();
export const SAMPLES = built.pts;
export const TRACK_LENGTH = built.length;

export function wrapS(s) {
  return ((s % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;
}

// Signed shortest distance from a to b along the track.
export function deltaS(a, b) {
  let d = wrapS(b) - wrapS(a);
  if (d > TRACK_LENGTH / 2) d -= TRACK_LENGTH;
  if (d < -TRACK_LENGTH / 2) d += TRACK_LENGTH;
  return d;
}

function sampleAt(s) {
  const w = wrapS(s);
  let lo = 0, hi = SAMPLES.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (SAMPLES[mid].s <= w) lo = mid; else hi = mid - 1;
  }
  const a = SAMPLES[lo], b = SAMPLES[(lo + 1) % SAMPLES.length];
  const seg = ((b.s - a.s) + TRACK_LENGTH) % TRACK_LENGTH || 1;
  const t = Math.min(1, Math.max(0, (w - a.s) / seg));
  return { a, b, t };
}

// World position + heading for a kart at (s, d).
export function posAt(s, d = 0) {
  const { a, b, t } = sampleAt(s);
  const lerp = (u, v) => u + (v - u) * t;
  let tx = lerp(a.tx, b.tx), ty = lerp(a.ty, b.ty);
  const m = Math.hypot(tx, ty) || 1; tx /= m; ty /= m;
  const cx = lerp(a.x, b.x), cy = lerp(a.y, b.y);
  const nx = -ty, ny = tx;
  return {
    x: cx + nx * d, y: cy + ny * d, cx, cy,
    tx, ty, nx, ny, angle: Math.atan2(ty, tx),
    curv: lerp(a.curv, b.curv),
  };
}

export function curvatureAt(s) { return posAt(s, 0).curv; }

// The start/finish line sits on the harbour straight.
export const START_S = (() => {
  let best = 0, bd = 1e9;
  for (const p of SAMPLES) {
    const d = Math.hypot(p.x - 0, p.y - 790);
    if (d < bd) { bd = d; best = p.s; }
  }
  return best;
})();

// Race progress measured from the start line: lap counts completed
// laps, grid slots behind the line start slightly negative, and the
// finish is exactly LAPS * length.
export function progressOf(kart) {
  let rel = wrapS(kart.s - START_S);
  if (!kart.started && kart.lap === 0 && rel > TRACK_LENGTH / 2) rel -= TRACK_LENGTH;
  return kart.lap * TRACK_LENGTH + rel;
}

// Item-box rows and chili boost pads, as fractions of a lap from start.
export const ITEM_ROWS = [0.14, 0.36, 0.58, 0.80, 0.94];
export const BOOST_PADS = [
  { frac: 0.25, d: -42 }, { frac: 0.47, d: 44 },
  { frac: 0.70, d: -44 }, { frac: 0.88, d: 40 },
];
export const rowS = frac => wrapS(START_S + frac * TRACK_LENGTH);

// Deterministic scenery: lantern poles, palms, market stalls, houses and
// crowd clusters placed off the asphalt, alternating sides. Seeded so
// every run (and every screenshot) shows the same bay.
function seeded(seed) {
  let v = seed >>> 0;
  return () => ((v = (v * 1664525 + 1013904223) >>> 0) / 4294967296);
}

export const SCENERY = (() => {
  const rnd = seeded(20261222);
  const out = [];
  const kinds = ['palm', 'stall', 'house', 'palm', 'stall', 'tree'];
  for (let i = 0; i < 150; i++) {
    const s = (i / 150) * TRACK_LENGTH + rnd() * 60;
    const side = i % 2 === 0 ? 1 : -1;
    const off = ROAD_HALF + 55 + rnd() * 190;
    const p = posAt(s, side * off);
    // Keep the infield harbour clear of buildings.
    if (Math.hypot(p.x, p.y + 60) < 330 && rnd() < 0.7) continue;
    out.push({
      kind: kinds[Math.floor(rnd() * kinds.length)],
      x: p.x, y: p.y, rot: rnd() * Math.PI * 2,
      scale: 0.8 + rnd() * 0.55, hue: Math.floor(rnd() * 5),
      phase: rnd() * Math.PI * 2,
    });
  }
  // Lantern poles hug both kerbs the whole way round.
  for (let s = 0; s < TRACK_LENGTH; s += 210) {
    for (const side of [-1, 1]) {
      const p = posAt(s + (side > 0 ? 105 : 0), side * (ROAD_HALF + 26));
      out.push({ kind: 'lantern', x: p.x, y: p.y, rot: p.angle,
                 scale: 1, hue: Math.floor(s / 210) % 4, phase: s });
    }
  }
  // Grandstand + crowd beside the start straight, boats on the bay.
  const g = posAt(START_S + 40, -(ROAD_HALF + 150));
  out.push({ kind: 'grandstand', x: g.x, y: g.y, rot: g.angle, scale: 1, hue: 0, phase: 0 });
  for (let i = 0; i < 7; i++) {
    out.push({ kind: 'boat', x: -260 + i * 95 + rnd() * 40, y: -150 + (i % 3) * 130,
               rot: rnd() * 0.8 - 0.4, scale: 0.8 + rnd() * 0.5, hue: i % 4, phase: rnd() * 6 });
  }
  return out;
})();

// Strings of festival lights strung across the road at intervals.
export const LIGHT_STRINGS = (() => {
  const out = [];
  for (let s = 320; s < TRACK_LENGTH; s += 640) out.push(wrapS(START_S + s));
  return out;
})();
