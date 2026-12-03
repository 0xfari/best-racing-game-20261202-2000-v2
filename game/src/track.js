import { TAU, clamp, lerp, mulberry32, wrapAngle } from './util.js';

export const ROAD_HALF_WIDTH = 58;

const CONTROL = [
  [420, 1150], [760, 1080], [1100, 1015], [1460, 980], [1790, 1030],
  [2030, 1180], [2120, 1420], [1980, 1600], [1620, 1650], [1300, 1560],
  [1120, 1400], [980, 1580], [700, 1660], [420, 1560], [280, 1340],
];

const SAMPLES_PER_SEGMENT = 48;

function splinePoint(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  const x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
  const y = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
  return { x, y };
}

function wrapDistance(track, d) {
  let v = d % track.total;
  if (v < 0) v += track.total;
  return v;
}

export function buildTrack() {
  const n = CONTROL.length;
  const pts = [];
  for (let s = 0; s < n; s++) {
    const p0 = CONTROL[(s - 1 + n) % n];
    const p1 = CONTROL[s];
    const p2 = CONTROL[(s + 1) % n];
    const p3 = CONTROL[(s + 2) % n];
    for (let k = 0; k < SAMPLES_PER_SEGMENT; k++) {
      pts.push(splinePoint(p0, p1, p2, p3, k / SAMPLES_PER_SEGMENT));
    }
  }
  const count = pts.length;
  const dist = new Array(count).fill(0);
  const angle = new Array(count).fill(0);
  for (let i = 1; i < count; i++) {
    const dx = pts[i].x - pts[i - 1].x;
    const dy = pts[i].y - pts[i - 1].y;
    dist[i] = dist[i - 1] + Math.hypot(dx, dy);
  }
  const closing = Math.hypot(pts[0].x - pts[count - 1].x, pts[0].y - pts[count - 1].y);
  const total = dist[count - 1] + closing;
  for (let i = 0; i < count; i++) {
    const a = pts[(i + 1) % count];
    const b = pts[(i - 1 + count) % count];
    angle[i] = Math.atan2(a.y - b.y, a.x - b.x);
  }
  const track = { pts, dist, angle, count, total, curbZones: [], decor: null, bounds: null, boostPads: [] };
  track.curbZones = [
    [total * 0.30, total * 0.36],
    [total * 0.52, total * 0.58],
    [total * 0.86, total * 0.93],
  ];
  track.boostPads = [total * 0.10, total * 0.60];
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  track.bounds = { minX: minX - 160, minY: minY - 160, maxX: maxX + 160, maxY: maxY + 160 };
  track.decor = buildDecor(track);
  return track;
}

function sidePoint(track, d, lateral) {
  const p = pointAt(track, d);
  return { x: p.x + p.nx * lateral, y: p.y + p.ny * lateral };
}

function buildDecor(track) {
  const rng = mulberry32(20261202);
  const trees = [];
  for (let i = 0; i < 90; i++) {
    const d = rng() * track.total;
    const side = rng() < 0.5 ? -1 : 1;
    const off = side * (ROAD_HALF_WIDTH + 30 + rng() * 230);
    const p = sidePoint(track, d, off);
    trees.push({ x: p.x, y: p.y, r: 16 + rng() * 22 });
  }
  const bushes = [];
  for (let i = 0; i < 60; i++) {
    const d = rng() * track.total;
    const side = rng() < 0.5 ? -1 : 1;
    const off = side * (ROAD_HALF_WIDTH + 12 + rng() * 110);
    const p = sidePoint(track, d, off);
    bushes.push({ x: p.x, y: p.y, r: 7 + rng() * 9 });
  }
  const stands = [];
  const standFracs = [0.015, 0.032, 0.049, 0.066, 0.083, 0.10, 0.117, 0.134];
  for (const f of standFracs) {
    const p = pointAt(track, track.total * f);
    const bx = p.x + p.nx * -175;
    const by = p.y + p.ny * -175;
    const dots = [];
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 9; c++) {
        dots.push([(rng() * 0xffffff) | 0, r, c]);
      }
    }
    stands.push({ x: bx, y: by, angle: p.angle, w: 120, h: 52, dots });
  }
  const tyreStacks = [];
  const stackSpots = [0.30, 0.315, 0.53, 0.545, 0.56, 0.87];
  for (const f of stackSpots) {
    for (const side of [-1, 1]) {
      const p = sidePoint(track, track.total * f, side * (ROAD_HALF_WIDTH + 20));
      tyreStacks.push({ x: p.x, y: p.y });
    }
  }
  const gravel = [];
  for (const f of [0.37, 0.59, 0.94]) {
    const p = sidePoint(track, track.total * f, 105);
    gravel.push({ x: p.x, y: p.y, r: 42 + rng() * 20 });
  }
  const lights = [];
  for (const f of [0.02, 0.06, 0.10, 0.97]) {
    const p = sidePoint(track, track.total * f, -125);
    lights.push({ x: p.x, y: p.y });
  }
  return { trees, bushes, stands, tyreStacks, gravel, lights };
}

export function pointAt(track, d) {
  const w = wrapDistance(track, d);
  const dist = track.dist;
  let lo = 0;
  let hi = track.count - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (dist[mid] <= w) lo = mid;
    else hi = mid - 1;
  }
  const i = lo;
  const j = (i + 1) % track.count;
  const segLen = (j === 0 ? track.total : dist[j]) - dist[i];
  const frac = segLen > 0 ? clamp((w - dist[i]) / segLen, 0, 1) : 0;
  const x = lerp(track.pts[i].x, track.pts[j].x, frac);
  const y = lerp(track.pts[i].y, track.pts[j].y, frac);
  let da = wrapAngle(track.angle[j] - track.angle[i]);
  const angle = track.angle[i] + da * frac;
  return { x, y, angle, nx: -Math.sin(angle), ny: Math.cos(angle) };
}

export function nearestOnTrack(track, x, y, hint) {
  const count = track.count;
  let best = -1;
  let bestD2 = Infinity;
  const start = Number.isFinite(hint) ? ((hint % count) + count) % count : 0;
  const span = Number.isFinite(hint) ? 70 : count;
  for (let k = 0; k < span; k++) {
    const i = (start + k) % count;
    const dx = track.pts[i].x - x;
    const dy = track.pts[i].y - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = i;
    }
  }
  if (Number.isFinite(hint) && bestD2 > 90 * 90) {
    for (let i = 0; i < count; i++) {
      const dx = track.pts[i].x - x;
      const dy = track.pts[i].y - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
  }
  const p = track.pts[best];
  const a = track.angle[best];
  const nx = -Math.sin(a);
  const ny = Math.cos(a);
  const lateral = (x - p.x) * nx + (y - p.y) * ny;
  const d = track.dist[best];
  return { d, dist: d, lateral, offset: lateral, index: best, i: best, x: p.x, y: p.y, angle: a };
}

export function curvatureAhead(track, d, look) {
  const a0 = pointAt(track, d).angle;
  const a1 = pointAt(track, d + look).angle;
  return wrapAngle(a1 - a0);
}

export function inCurbZone(track, d) {
  const w = wrapDistance(track, d);
  for (const [s, e] of track.curbZones) {
    if (w >= s && w <= e) return true;
  }
  return false;
}

export { TAU };
