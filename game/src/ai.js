// AI driver: follows the racing line, brakes for corners, and rubber-bands
// gently so the field stays close for a whole race without feeling rigged.
import { clamp, wrapAngle } from './util.js';
import { curvatureAhead, pointAt } from './track.js';

// Returns { throttle, brake, steer, drift } for one AI car.
export function driveAI(car, track, dt, playerProgress) {
  const speed = Math.hypot(car.vx, car.vy);
  const look = 130 + speed * 0.42;
  const target = pointAt(track, car.progress + look);
  // Each AI holds its own line across the road width.
  const nx = -Math.sin(target.angle);
  const ny = Math.cos(target.angle);
  const tx = target.x + nx * car.lineOffset;
  const ty = target.y + ny * car.lineOffset;
  const desired = Math.atan2(ty - car.y, tx - car.x);
  const steer = clamp(wrapAngle(desired - car.angle) * 2.4, -1, 1);

  // Corner speed: the sharper the turn ahead, the slower the target.
  const curv = Math.abs(curvatureAhead(track, car.progress, 280));
  let targetSpeed = clamp(620 - curv * 950, 235, 620);
  // Rubber band: a car far behind the player gets a little extra pace, a car
  // far ahead eases off, so the race never spreads out into a procession.
  const gap = playerProgress - car.progress;
  if (gap > 500) targetSpeed *= 1.07;
  else if (gap < -500) targetSpeed *= 0.94;
  targetSpeed *= car.aiSkill;

  const input = { throttle: 0, brake: 0, steer, drift: false };
  if (speed < targetSpeed) input.throttle = 1;
  else if (speed > targetSpeed + 40) input.brake = 1;
  // The AI never drifts on purpose; it is quick enough without it.
  return input;
}
