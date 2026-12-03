// Car physics v2: one arcade model shared by the player and the AI.
// Velocity-vector model: forward speed, lateral slide, grip that lets the
// tail step out when drifting, grass that drags the car down off the road.
// v2 adds two sunset-era systems: boost pads (a ~1.2 s surge when a car
// crosses a glowing chevron strip) and slipstream (a small top-speed bonus
// for sitting in the car ahead's wake, shown with a DRAFT tag).
import { clamp, wrapAngle } from './util.js';
import { ROAD_HALF_WIDTH, nearestOnTrack, onBoostPad } from './track.js';

export const CAR_RADIUS = 24;

export function createCar(opts) {
  return {
    name: opts.name,
    color: opts.color,
    accent: opts.accent || '#ffffff',
    isPlayer: !!opts.isPlayer,
    x: opts.x,
    y: opts.y,
    angle: opts.angle,
    vx: 0,
    vy: 0,
    // Continuous distance along the track (negative = behind the start line).
    progress: opts.progress ?? 0,
    hint: opts.hint ?? 0,
    lateral: 0,
    offTrack: false,
    drifting: false,
    steerVis: 0,
    speedKmh: 0,
    lap: 1,
    finished: false,
    finishTime: Infinity,
    lastLapTime: 0,
    bestLap: Infinity,
    lapStart: 0,
    lineOffset: opts.lineOffset ?? 0,
    aiSkill: opts.aiSkill ?? 1,
    boostT: 0, // seconds of boost pad surge left
    drafting: false, // in another car's slipstream this frame
    _padId: -1, // last boost pad crossed (so one crossing fires once)
  };
}

// Slipstream: a car directly behind another car, within ~70 units and close
// across the road, picks up a small top-speed bonus. main.js calls this once
// per frame before physics; updateCarPhysics reads car.drafting.
export function applySlipstream(cars) {
  for (const car of cars) {
    car.drafting = false;
    if (car.finished) continue;
    for (const other of cars) {
      if (other === car || other.finished) continue;
      const gap = other.progress - car.progress;
      if (gap > 8 && gap < 70 && Math.abs(other.lateral - car.lateral) < 42) {
        car.drafting = true;
        break;
      }
    }
  }
}

// input: { throttle 0..1, brake 0..1, steer -1..1, drift bool }
// Returns { offTrack, drifting, speedKmh }.
export function updateCarPhysics(car, input, dt, track) {
  const fwdX = Math.cos(car.angle);
  const fwdY = Math.sin(car.angle);
  const rightX = -fwdY;
  const rightY = fwdX;
  let vf = car.vx * fwdX + car.vy * fwdY;
  let vl = car.vx * rightX + car.vy * rightY;

  // Boost pad surge: higher top speed and a shove of extra acceleration.
  if (car.boostT > 0) car.boostT -= dt;
  const maxSpeed = 620 * (car.drafting ? 1.06 : 1) + (car.boostT > 0 ? 160 : 0);
  const accel = 430 + (car.boostT > 0 ? 300 : 0);
  const brakeForce = 780;
  if (input.throttle > 0 && vf < maxSpeed) {
    vf += input.throttle * accel * dt * (1 - Math.max(0, vf) / (maxSpeed * 1.15));
  }
  if (input.brake > 0) {
    if (vf > 12) vf -= input.brake * brakeForce * dt;
    else vf -= input.brake * 260 * dt; // reverse
    if (vf < -170) vf = -170;
  }
  // Drag and rolling resistance.
  vf -= vf * 0.22 * dt;
  vf -= Math.sign(vf) * 10 * dt;
  if (Math.abs(vf) < 4 && input.throttle === 0 && input.brake === 0) vf = 0;

  // Steering: yaw grows with speed up to a point, then the car pushes wide.
  const speedFactor = clamp(Math.abs(vf) / 200, 0, 1);
  const maxYaw = 2.7;
  const yaw = input.steer * maxYaw * speedFactor * (vf >= 0 ? 1 : -1);
  car.angle += yaw * dt;
  car.steerVis += (input.steer - car.steerVis) * Math.min(1, dt * 10);

  // Grip: the velocity vector is pulled toward the heading. Drifting loosens it.
  const wantDrift = input.drift && Math.abs(vf) > 210;
  const grip = wantDrift ? 1.7 : 7.5;
  vl *= Math.exp(-grip * dt);

  const nFwdX = Math.cos(car.angle);
  const nFwdY = Math.sin(car.angle);
  const nRightX = -nFwdY;
  const nRightY = nFwdX;
  car.vx = nFwdX * vf + nRightX * vl;
  car.vy = nFwdY * vf + nRightY * vl;
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // Track position: nearest sample, continuous progress, off-track check.
  const near = nearestOnTrack(track, car.x, car.y, car.hint);
  car.hint = near.index;
  car.lateral = near.lateral;
  let delta = near.along - (car._lastAlong ?? near.along);
  if (delta > track.total / 2) delta -= track.total;
  if (delta < -track.total / 2) delta += track.total;
  car._lastAlong = near.along;
  // Only trust progress while the car is near the road; a big teleport resets it.
  if (Math.abs(delta) < 120) car.progress += delta;
  car.offTrack = Math.abs(car.lateral) > ROAD_HALF_WIDTH - 8;
  if (car.offTrack) {
    car.vx *= Math.exp(-0.85 * dt);
    car.vy *= Math.exp(-0.85 * dt);
    if (Math.abs(vf) > 300) {
      car.vx *= Math.exp(-0.4 * dt);
      car.vy *= Math.exp(-0.4 * dt);
    }
  }
  // Boost pad: crossing a glowing strip fires the surge once per crossing.
  const pad = onBoostPad(track, car.progress, car.lateral);
  if (pad && car._padId !== pad.id) {
    car.boostT = 1.2;
    car._padId = pad.id;
  } else if (!pad && car._padId !== -1) {
    car._padId = -1;
  }
  car.drifting = wantDrift || (Math.abs(vl) > 130 && Math.abs(vf) > 240);
  car.speedKmh = Math.abs(vf) * 0.32;
  return { offTrack: car.offTrack, drifting: car.drifting, speedKmh: car.speedKmh };
}

// Simple circle-vs-circle shove so cars cannot drive through each other.
export function resolveCarCollisions(cars) {
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = CAR_RADIUS * 2 - 4;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rel < 0) {
          const imp = -rel * 0.4;
          a.vx -= nx * imp;
          a.vy -= ny * imp;
          b.vx += nx * imp;
          b.vy += ny * imp;
        }
      }
    }
  }
}
