// Particles v2: skid marks that stay on the asphalt, tyre smoke, grass
// dust, finish-line confetti, and orange sparks that fly when a car kisses
// a curb at speed. Skid marks are capped so memory never grows.
import { mulberry32 } from './util.js';

export function createParticles() {
  return {
    skids: [], // {x, y, angle, len, alpha}
    smoke: [], // {x, y, vx, vy, life, maxLife, size}
    dust: [],
    confetti: [], // {x, y, vx, vy, rot, vr, color, life}
    sparks: [], // {x, y, vx, vy, life, maxLife}
  };
}

export function addSkid(p, x, y, angle) {
  p.skids.push({ x, y, angle, len: 26, alpha: 0.5 });
  if (p.skids.length > 320) p.skids.splice(0, p.skids.length - 320);
}

export function addSmoke(p, x, y, vx, vy) {
  if (p.smoke.length > 90) return;
  p.smoke.push({ x, y, vx, vy, life: 0.7, maxLife: 0.7, size: 10 + Math.random() * 10 });
}

export function addDust(p, x, y, vx, vy) {
  if (p.dust.length > 60) return;
  p.dust.push({ x, y, vx, vy, life: 0.5, maxLife: 0.5, size: 6 + Math.random() * 8 });
}

// Orange streaks: a car hitting a curb at speed throws a fan of sparks
// backwards and outwards from the contact point.
export function addSparks(p, x, y, count = 6) {
  if (p.sparks.length > 120) return;
  for (let i = 0; i < count; i++) {
    const a = Math.random() * 6.2832;
    const sp = 140 + Math.random() * 260;
    p.sparks.push({
      x, y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      life: 0.28 + Math.random() * 0.22,
      maxLife: 0.5,
    });
  }
  if (p.sparks.length > 140) p.sparks.splice(0, p.sparks.length - 140);
}

export function burstConfetti(p, x, y, count = 160) {
  const rng = mulberry32((Math.random() * 1e9) | 0);
  const colors = ['#ffb020', '#ff5a3c', '#37b24d', '#2f7fe0', '#ffffff', '#ff7a1a'];
  for (let i = 0; i < count; i++) {
    p.confetti.push({
      x: x + (rng() - 0.5) * 500,
      y: y - rng() * 260,
      vx: (rng() - 0.5) * 90,
      vy: 30 + rng() * 80,
      rot: rng() * 6.28,
      vr: (rng() - 0.5) * 9,
      color: colors[(rng() * colors.length) | 0],
      life: 2.6 + rng() * 1.4,
    });
  }
}

export function updateParticles(p, dt) {
  for (const s of p.smoke) {
    s.life -= dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.size += 26 * dt;
  }
  p.smoke = p.smoke.filter((s) => s.life > 0);
  for (const s of p.dust) {
    s.life -= dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.size += 18 * dt;
  }
  p.dust = p.dust.filter((s) => s.life > 0);
  for (const s of p.sparks) {
    s.life -= dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.vx *= Math.exp(-3.2 * dt);
    s.vy *= Math.exp(-3.2 * dt);
  }
  p.sparks = p.sparks.filter((s) => s.life > 0);
  for (const c of p.confetti) {
    c.life -= dt;
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.vy += 26 * dt;
    c.rot += c.vr * dt;
  }
  p.confetti = p.confetti.filter((c) => c.life > 0);
  for (const s of p.skids) s.alpha = Math.max(0.18, s.alpha - dt * 0.008);
}

export function drawParticles(ctx, p, cam) {
  // Skid marks.
  ctx.save();
  ctx.lineCap = 'round';
  for (const s of p.skids) {
    ctx.strokeStyle = `rgba(12,12,16,${s.alpha})`;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(s.x - Math.cos(s.angle) * s.len * 0.5, s.y - Math.sin(s.angle) * s.len * 0.5);
    ctx.lineTo(s.x + Math.cos(s.angle) * s.len * 0.5, s.y + Math.sin(s.angle) * s.len * 0.5);
    ctx.stroke();
  }
  ctx.restore();
  // Smoke puffs.
  for (const s of p.smoke) {
    const a = (s.life / s.maxLife) * 0.34;
    ctx.fillStyle = `rgba(226,226,232,${a})`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.size, 0, 6.2832);
    ctx.fill();
  }
  // Grass dust.
  for (const s of p.dust) {
    const a = (s.life / s.maxLife) * 0.4;
    ctx.fillStyle = `rgba(190,170,110,${a})`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.size, 0, 6.2832);
    ctx.fill();
  }
  // Sparks: short bright orange streaks, drawn along their velocity.
  ctx.save();
  ctx.lineCap = 'round';
  for (const s of p.sparks) {
    const a = (s.life / s.maxLife) * 0.95;
    ctx.strokeStyle = `rgba(255,176,60,${a})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(s.x, s.y);
    ctx.lineTo(s.x - s.vx * 0.035, s.y - s.vy * 0.035);
    ctx.stroke();
  }
  ctx.restore();
  // Confetti (screen-space pieces fall in world space around the finish).
  for (const c of p.confetti) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.fillStyle = c.color;
    ctx.fillRect(-5, -3, 10, 6);
    ctx.restore();
  }
}
