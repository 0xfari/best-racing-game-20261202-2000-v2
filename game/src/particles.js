import { clamp } from './util.js';

const SKID_CAP = 320;
const SMOKE_CAP = 90;
const DUST_CAP = 60;
const SPARK_CAP = 120;
const CONFETTI_CAP = 140;

const CONFETTI_COLORS = ['#ff7a1a', '#ffd23e', '#2f7fe0', '#37b24d', '#ff4d6d', '#22c8c8', '#ffffff'];

export function createParticles() {
  return { skids: [], smoke: [], dust: [], sparks: [], confetti: [] };
}

export function addSkid(p, x, y, angle) {
  p.skids.push({ x, y, angle, life: 1 });
  if (p.skids.length > SKID_CAP) p.skids.shift();
}

export function addSmoke(p, x, y) {
  p.smoke.push({ x, y, r: 6 + Math.random() * 6, life: 1, vy: -14 - Math.random() * 10 });
  if (p.smoke.length > SMOKE_CAP) p.smoke.shift();
}

export function addDust(p, x, y) {
  p.dust.push({ x, y, r: 5 + Math.random() * 7, life: 1 });
  if (p.dust.length > DUST_CAP) p.dust.shift();
}

export function addSparks(p, x, y) {
  for (let i = 0; i < 5; i++) {
    p.sparks.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 260,
      vy: (Math.random() - 0.5) * 260 - 60,
      life: 1,
    });
  }
  if (p.sparks.length > SPARK_CAP) p.sparks.splice(0, p.sparks.length - SPARK_CAP);
}

export function burstConfetti(p, x, y) {
  for (let i = 0; i < 90; i++) {
    p.confetti.push({
      x: x + (Math.random() - 0.5) * 120,
      y: y + (Math.random() - 0.5) * 80 - 40,
      vx: (Math.random() - 0.5) * 90,
      vy: 20 + Math.random() * 70,
      rot: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 6,
      color: CONFETTI_COLORS[(Math.random() * CONFETTI_COLORS.length) | 0],
      life: 1,
    });
  }
  if (p.confetti.length > CONFETTI_CAP) p.confetti.splice(0, p.confetti.length - CONFETTI_CAP);
}

export function updateParticles(p, dt) {
  for (const s of p.skids) s.life -= dt * 0.05;
  p.skids = p.skids.filter((s) => s.life > 0);
  for (const s of p.smoke) {
    s.life -= dt * 1.1;
    s.y += s.vy * dt;
    s.r += 14 * dt;
  }
  p.smoke = p.smoke.filter((s) => s.life > 0);
  for (const s of p.dust) {
    s.life -= dt * 1.4;
    s.r += 18 * dt;
  }
  p.dust = p.dust.filter((s) => s.life > 0);
  for (const s of p.sparks) {
    s.life -= dt * 2.2;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.vy += 320 * dt;
  }
  p.sparks = p.sparks.filter((s) => s.life > 0);
  for (const s of p.confetti) {
    s.life -= dt * 0.45;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.rot += s.vr * dt;
    s.vx *= 1 - 0.6 * dt;
  }
  p.confetti = p.confetti.filter((s) => s.life > 0);
}

export function drawParticles(ctx, p) {
  ctx.save();
  ctx.lineCap = 'round';
  for (const s of p.skids) {
    ctx.strokeStyle = 'rgba(12, 12, 16, ' + (0.5 * clamp(s.life, 0, 1)).toFixed(3) + ')';
    ctx.lineWidth = 5;
    ctx.beginPath();
    const dx = Math.cos(s.angle);
    const dy = Math.sin(s.angle);
    ctx.moveTo(s.x - dx * 13, s.y - dy * 13);
    ctx.lineTo(s.x + dx * 13, s.y + dy * 13);
    ctx.stroke();
  }
  for (const s of p.smoke) {
    ctx.fillStyle = 'rgba(200, 200, 210, ' + (0.34 * clamp(s.life, 0, 1)).toFixed(3) + ')';
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const s of p.dust) {
    ctx.fillStyle = 'rgba(190, 160, 110, ' + (0.4 * clamp(s.life, 0, 1)).toFixed(3) + ')';
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const s of p.sparks) {
    ctx.fillStyle = 'rgba(255, 180, 60, ' + clamp(s.life, 0, 1).toFixed(3) + ')';
    ctx.beginPath();
    ctx.arc(s.x, s.y, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const s of p.confetti) {
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.rot);
    ctx.globalAlpha = clamp(s.life, 0, 1);
    ctx.fillStyle = s.color;
    ctx.fillRect(-4, -2.5, 8, 5);
    ctx.restore();
  }
  ctx.restore();
}
