import { clamp, lerp, wrapAngle } from './util.js';
import { ROAD_HALF_WIDTH, nearestOnTrack } from './track.js';

export const CAR_RADIUS = 24;

const MAX_SPEED = 620;
const ACCEL = 430;
const BRAKE_FORCE = 780;
const REVERSE_CAP = -170;
const DRAG = 0.22;
const MAX_YAW = 2.7;
const GRIP = 7.5;
const DRIFT_GRIP = 1.7;
const DRIFT_MIN_SPEED = 210;
const BOOST_SURGE = 520;
const BOOST_TOP = 180;
const DRAFT_TOP = 40;
const DRAFT_RANGE = 70;

export function createCar(opts) {
  const o = opts || {};
  return {
    name: o.name || 'CAR',
    color: o.color || '#888888',
    accent: o.accent || '#ffffff',
    isPlayer: !!o.isPlayer,
    x: o.x || 0,
    y: o.y || 0,
    angle: o.angle || 0,
    vx: 0,
    vy: 0,
    progress: o.progress || 0,
    hint: o.hint || 0,
    lateral: 0,
    offTrack: false,
    drifting: false,
    steerVis: 0,
    speedKmh: 0,
    lap: 1,
    finished: false,
    finishTime: null,
    lastLapTime: null,
    bestLap: null,
    lapStart: 0,
    lineOffset: o.lineOffset || 0,
    aiSkill: o.aiSkill || 1,
    boostT: 0,
    drafting: false,
    raceDist: o.raceDist || 0,
    boostCd: 0,
    prevProgress: o.progress || 0,
  };
}

export function updateCarPhysics(car, input, dt, track) {
  const cmd = input || {};
  const throttle = clamp(cmd.throttle || 0, 0, 1);
  const brake = clamp(cmd.brake || 0, 0, 1);
  const steer = clamp(cmd.steer || 0, -1, 1);
  const drift = !!cmd.drift;

  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  const rx = -Math.sin(car.angle);
  const ry = Math.cos(car.angle);

  let forwardSpeed = car.vx * fx + car.vy * fy;
  const lateralSpeed = car.vx * rx + car.vy * ry;

  const speedFactor = clamp(Math.abs(forwardSpeed) / 240, 0, 1) * (forwardSpeed >= 0 ? 1 : -1);
  const yaw = steer * MAX_YAW * speedFactor;
  car.angle = wrapAngle(car.angle + yaw * dt);

  const nfx = Math.cos(car.angle);
  const nfy = Math.sin(car.angle);

  if (car.boostT > 0) {
    forwardSpeed += BOOST_SURGE * dt;
  }
  if (throttle > 0) {
    forwardSpeed += ACCEL * throttle * dt;
  }
  if (brake > 0) {
    if (forwardSpeed > 5) {
      forwardSpeed -= BRAKE_FORCE * brake * dt;
      if (forwardSpeed < 0) forwardSpeed = 0;
    } else {
      forwardSpeed -= ACCEL * 0.7 * brake * dt;
      if (forwardSpeed < REVERSE_CAP) forwardSpeed = REVERSE_CAP;
    }
  }
  if (car.drafting) {
    forwardSpeed += 60 * dt;
  }

  const topSpeed = MAX_SPEED + (car.boostT > 0 ? BOOST_TOP : 0) + (car.drafting ? DRAFT_TOP : 0);
  forwardSpeed = clamp(forwardSpeed, REVERSE_CAP, topSpeed);

  let dragNow = DRAG;
  if (car.offTrack) dragNow += 1.6;
  forwardSpeed *= Math.exp(-dragNow * dt);

  car.drifting = drift && Math.abs(forwardSpeed) > DRIFT_MIN_SPEED;
  let grip = car.drifting ? DRIFT_GRIP : GRIP;
  if (car.offTrack) grip *= 0.55;
  const blend = 1 - Math.exp(-grip * dt);
  const wantVx = nfx * forwardSpeed;
  const wantVy = nfy * forwardSpeed;
  car.vx = lerp(car.vx, wantVx, blend);
  car.vy = lerp(car.vy, wantVy, blend);

  car.x += car.vx * dt;
  car.y += car.vy * dt;

  const near = nearestOnTrack(track, car.x, car.y, car.hint);
  car.progress = near.d;
  car.lateral = near.lateral;
  car.hint = near.index;
  car.offTrack = Math.abs(near.lateral) > ROAD_HALF_WIDTH + 6;

  if (car.boostCd > 0) car.boostCd -= dt;
  if (car.boostT > 0) car.boostT -= dt;
  if (car.boostCd <= 0 && track.boostPads) {
    for (const pad of track.boostPads) {
      let diff = Math.abs(car.progress - pad);
      const wrapDiff = Math.min(diff, track.total - diff);
      if (wrapDiff < 26) {
        car.boostT = 1.1;
        car.boostCd = 3.0;
        break;
      }
    }
  }

  car.speedKmh = Math.abs(forwardSpeed) * 0.32;
  car.steerVis = lerp(car.steerVis, steer, 1 - Math.exp(-10 * dt));
  void lateralSpeed;
}

export function resolveCarCollisions(cars) {
  const minDist = CAR_RADIUS * 2;
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 >= minDist * minDist || d2 < 0.0001) continue;
      const d = Math.sqrt(d2);
      const nx = dx / d;
      const ny = dy / d;
      const overlap = (minDist - d) / 2;
      a.x -= nx * overlap;
      a.y -= ny * overlap;
      b.x += nx * overlap;
      b.y += ny * overlap;
      const relVx = b.vx - a.vx;
      const relVy = b.vy - a.vy;
      const push = (relVx * nx + relVy * ny) * 0.4;
      a.vx += nx * push;
      a.vy += ny * push;
      b.vx -= nx * push;
      b.vy -= ny * push;
    }
  }
}
