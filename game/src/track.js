// Ember Circuit v2 — the circuit: a closed Catmull-Rom spline through
// hand-placed control points, sampled into a dense centerline with cumulative
// distance, tangents and normals. v2 adds the sunset furniture: boost pads on
// the two straights, grandstands along the start straight, tyre stacks at the
// hairpin and chicane entries, gravel traps at corner exits, and floodlight
// poles down the main straight. All race logic (progress, laps, off-track,
// AI racing line) reads from this module.
import { TAU, clamp, lerp, mulberry32, wrapAngle } from './util.js';

export const ROAD_HALF_WIDTH = 58;

// Control points, clockwise around the loop (y down). Start/finish sits on
// the top straight, heading east. Features: long start straight, fast right
// sweeper, tight left hairpin, an S-chicane, and a final right hander onto
// the straight.
const CONTROL = [
  [420, 1150], [760, 1080], [1100, 1015], [1460, 980], [1790, 1030],
  [2030, 1180], [2120, 1420], [1980, 1600], [1620, 1650], [1300, 1560],
  [1120, 1400], [980, 1580], [700, 1660], [420, 1560], [280, 1340],
];

const SAMPLES_PER_SEGMENT = 48;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack() {
  const n = CONTROL.length;
  const pts = [];
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n];
    const p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n];
    const p3 = CONTROL[(i + 2) % n];
    for (let k = 0; k < SAMPLES_PER_SEGMENT; k++) {
      pts.push(catmullRom(p0, p1, p2, p3, k / SAMPLES_PER_SEGMENT));
    }
  }
  const count = pts.length;
  const dist = new Float64Array(count + 1);
  for (let i = 0; i < count; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % count];
    dist[i + 1] = dist[i] + Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  const total = dist[count];
  const angle = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    const a = pts[(i - 1 + count) % count];
    const b = pts[(i + 1) % count];
    angle[i] = Math.atan2(b[1] - a[1], b[0] - a[0]);
  }
  // Curb zones: [startDist, endDist] along the loop where red/white curbs are drawn.
  const curbZones = [
    [total * 0.30, total * 0.36],
    [total * 0.52, total * 0.58],
    [total * 0.86, total * 0.93],
  ];
  // Boost pads: glowing chevron strips on the two straights. Driving over
  // one fires a ~1.2 s speed boost (car.js reads these).
  const boostPads = [
    { id: 0, d: total * 0.10, len: 110 },
    { id: 1, d: total * 0.70, len: 110 },
  ];
  // Grandstands: seeded blocks on both sides of the start straight, each a
  // dark base with rows of tiny coloured spectators (render.js draws them).
  const grandstands = [];
  for (const side of [-1, 1]) {
    for (const [d0, len] of [[-260, 190], [-30, 190], [200, 190], [430, 190]]) {
      grandstands.push({ d: d0, len, side, seed: 7001 + grandstands.length * 131 });
    }
  }
  // Tyre stacks: red/white stacks guarding the hairpin and chicane entries.
  const tireStacks = [];
  for (const d of [total * 0.515, total * 0.535, total * 0.555, total * 0.575]) {
    tireStacks.push({ d, side: 1 });
    tireStacks.push({ d: d + 14, side: -1 });
  }
  for (const d of [total * 0.295, total * 0.315]) {
    tireStacks.push({ d, side: -1 });
    tireStacks.push({ d: d + 14, side: 1 });
  }
  // Gravel traps: tan runoff patches at the corner exits.
  const gravel = [
    { d: total * 0.365, side: 1, rx: 95, ry: 46 },
    { d: total * 0.585, side: -1, rx: 105, ry: 50 },
    { d: total * 0.935, side: 1, rx: 90, ry: 44 },
  ];
  // Floodlight poles down the main straight; their pools of light fall on
  // the asphalt (render.js draws both).
  const floodlights = [];
  for (const [d, side] of [[-140, -1], [90, 1], [320, -1], [550, 1]]) {
    floodlights.push({ d, side });
  }
  // Decor: trees and bushes placed outside the road, seeded so they never move.
  const rng = mulberry32(20261202);
  const decor = [];
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [x, y] of pts) {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  for (let tries = 0; tries < 900 && decor.length < 130; tries++) {
    const x = minX - 120 + rng() * (maxX - minX + 240);
    const y = minY - 120 + rng() * (maxY - minY + 240);
    const near = nearestRaw(pts, dist, total, x, y, -1);
    if (near.lateral > ROAD_HALF_WIDTH + 46 && near.lateral < ROAD_HALF_WIDTH + 320) {
      decor.push({ x, y, r: 14 + rng() * 22, kind: rng() < 0.72 ? 'tree' : 'bush' });
    }
  }
  return {
    pts, dist, angle, count, total, curbZones, decor,
    boostPads, grandstands, tireStacks, gravel, floodlights,
    bounds: { minX: minX - 160, maxX: maxX + 160, minY: minY - 160, maxY: maxY + 160 },
  };
}

// Raw nearest-sample search over the whole centerline. Returns index, lateral
// (signed distance from the centerline, + is to the left of travel) and distance.
function nearestRaw(pts, dist, total, x, y, hint) {
  const count = pts.length;
  let best = -1;
  let bestD2 = Infinity;
  if (hint >= 0) {
    for (let off = -80; off <= 80; off++) {
      const i = (hint + off + count) % count;
      const dx = pts[i][0] - x;
      const dy = pts[i][1] - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
    // If the window found nothing close, the car jumped: fall back to a full scan.
    if (bestD2 > 220 * 220) {
      best = -1;
      bestD2 = Infinity;
    }
  }
  if (best < 0) {
    for (let i = 0; i < count; i++) {
      const dx = pts[i][0] - x;
      const dy = pts[i][1] - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
  }
  const i = best;
  const a = Math.atan2(pts[(i + 1) % count][1] - pts[(i - 1 + count) % count][1], pts[(i + 1) % count][0] - pts[(i - 1 + count) % count][0]);
  const nx = -Math.sin(a);
  const ny = Math.cos(a);
  const lateral = (x - pts[i][0]) * nx + (y - pts[i][1]) * ny;
  return { index: i, along: dist[i], lateral, dist: Math.sqrt(bestD2) };
}

export function nearestOnTrack(track, x, y, hint) {
  return nearestRaw(track.pts, track.dist, track.total, x, y, hint);
}

// Point on the centerline at continuous distance d (wraps around the loop).
export function pointAt(track, d) {
  const total = track.total;
  let dd = ((d % total) + total) % total;
  const { dist, pts, angle, count } = track;
  let lo = 0;
  let hi = count;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (dist[mid + 1] < dd) lo = mid + 1;
    else hi = mid;
  }
  const i = Math.min(lo, count - 1);
  const segLen = dist[i + 1] - dist[i] || 1;
  const t = clamp((dd - dist[i]) / segLen, 0, 1);
  const a = pts[i];
  const b = pts[(i + 1) % count];
  return {
    x: lerp(a[0], b[0], t),
    y: lerp(a[1], b[1], t),
    angle: angle[i] + wrapAngle(angle[(i + 1) % count] - angle[i]) * t,
    index: i,
  };
}

// Signed curvature ahead: how much the track turns over the next `look` units.
export function curvatureAhead(track, d, look) {
  const a0 = pointAt(track, d).angle;
  const a1 = pointAt(track, d + look).angle;
  return wrapAngle(a1 - a0);
}

// Is distance d inside one of the curb zones?
export function inCurbZone(track, d) {
  const dd = ((d % track.total) + track.total) % track.total;
  return track.curbZones.some(([s, e]) => dd >= s && dd <= e);
}

// Is a car (progress d, lateral offset) sitting on a boost pad? Returns the
// pad object, or null. car.js uses this to fire the boost once per crossing.
export function onBoostPad(track, d, lateral) {
  if (Math.abs(lateral) > ROAD_HALF_WIDTH) return null;
  for (const pad of track.boostPads) {
    const dd = ((d - pad.d) % track.total + track.total) % track.total;
    if (dd < pad.len) return pad;
  }
  return null;
}
