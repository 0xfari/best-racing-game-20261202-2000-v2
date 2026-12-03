import { TAU, clamp, lerp, formatTime, ordinal } from './util.js';
import { ROAD_HALF_WIDTH, pointAt, inCurbZone } from './track.js';
import { CAR_RADIUS } from './car.js';
import { TOTAL_LAPS, positions, playerPosition } from './race.js';
import { drawParticles } from './particles.js';

export function createCamera() {
  const cam = {
    x: 0,
    y: 0,
    zoom: 1,
    follow(tx, ty, dt) {
      const k = 1 - Math.exp(-5 * Math.max(dt, 0.001));
      cam.x = lerp(cam.x, tx, k);
      cam.y = lerp(cam.y, ty, k);
    },
    snap(tx, ty) {
      cam.x = tx;
      cam.y = ty;
    },
  };
  return cam;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(12, 10, 24, 0.72)';
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 170, 80, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function drawGrass(ctx, cam, W, H) {
  const z = cam.zoom;
  const left = cam.x - W / 2 / z;
  const top = cam.y - H / 2 / z;
  const right = cam.x + W / 2 / z;
  const bottom = cam.y + H / 2 / z;
  const grad = ctx.createLinearGradient(left, top, right, bottom);
  grad.addColorStop(0, '#3d5a2e');
  grad.addColorStop(0.55, '#476b33');
  grad.addColorStop(1, '#2e4a26');
  ctx.fillStyle = grad;
  ctx.fillRect(left, top, right - left, bottom - top);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
  const stripeH = 130;
  const first = Math.floor(top / stripeH) * stripeH;
  for (let y = first; y < bottom; y += stripeH * 2) {
    ctx.fillRect(left, y, right - left, stripeH);
  }
}

function drawDecor(ctx, track) {
  const decor = track.decor;
  for (const g of decor.gravel) {
    ctx.fillStyle = 'rgba(198, 164, 110, 0.85)';
    ctx.beginPath();
    ctx.ellipse(g.x, g.y, g.r, g.r * 0.62, 0.4, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(170, 135, 85, 0.5)';
    ctx.beginPath();
    ctx.ellipse(g.x - g.r * 0.25, g.y + 4, g.r * 0.55, g.r * 0.34, 0.4, 0, TAU);
    ctx.fill();
  }
  for (const t of decor.trees) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.beginPath();
    ctx.ellipse(t.x + 6, t.y + 9, t.r, t.r * 0.7, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#274d1f';
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.r, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#3a6b2c';
    ctx.beginPath();
    ctx.arc(t.x - t.r * 0.25, t.y - t.r * 0.3, t.r * 0.62, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#557f3a';
    ctx.beginPath();
    ctx.arc(t.x - t.r * 0.3, t.y - t.r * 0.4, t.r * 0.3, 0, TAU);
    ctx.fill();
  }
  for (const b of decor.bushes) {
    ctx.fillStyle = '#33582a';
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#4a7a38';
    ctx.beginPath();
    ctx.arc(b.x - b.r * 0.2, b.y - b.r * 0.25, b.r * 0.55, 0, TAU);
    ctx.fill();
  }
  for (const s of decor.tyreStacks) {
    ctx.fillStyle = '#c22e2e';
    ctx.beginPath();
    ctx.arc(s.x, s.y, 11, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#f2f2f2';
    ctx.beginPath();
    ctx.arc(s.x, s.y, 7, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#c22e2e';
    ctx.beginPath();
    ctx.arc(s.x, s.y, 3.5, 0, TAU);
    ctx.fill();
  }
  for (const s of decor.stands) {
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.angle);
    ctx.fillStyle = '#23202e';
    roundRect(ctx, -s.w / 2, -s.h / 2, s.w, s.h, 6);
    ctx.fill();
    ctx.fillStyle = '#3a3348';
    ctx.fillRect(-s.w / 2 + 6, -s.h / 2 + 5, s.w - 12, 10);
    const palette = ['#ff5d5d', '#ffd23e', '#5db4ff', '#7be495', '#ff9de2', '#ffffff', '#ffb347'];
    let di = 0;
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 9; c++) {
        const dx = -s.w / 2 + 12 + c * 11;
        const dy = -s.h / 2 + 20 + r * 11;
        ctx.fillStyle = palette[(di * 7 + r * 3 + c) % palette.length];
        ctx.beginPath();
        ctx.arc(dx, dy, 3.2, 0, TAU);
        ctx.fill();
        di++;
      }
    }
    ctx.restore();
  }
  for (const l of decor.lights) {
    const glow = ctx.createRadialGradient(l.x, l.y, 4, l.x, l.y, 130);
    glow.addColorStop(0, 'rgba(255, 220, 140, 0.30)');
    glow.addColorStop(1, 'rgba(255, 220, 140, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(l.x, l.y, 130, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#1c1a26';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(l.x, l.y);
    ctx.lineTo(l.x, l.y - 46);
    ctx.stroke();
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath();
    ctx.arc(l.x, l.y - 48, 7, 0, TAU);
    ctx.fill();
  }
}

function trackPath(ctx, track) {
  ctx.beginPath();
  ctx.moveTo(track.pts[0].x, track.pts[0].y);
  for (let i = 1; i < track.count; i++) ctx.lineTo(track.pts[i].x, track.pts[i].y);
  ctx.closePath();
}

function drawTrack(ctx, track) {
  ctx.save();
  trackPath(ctx, track);
  ctx.strokeStyle = '#e8e4da';
  ctx.lineWidth = ROAD_HALF_WIDTH * 2 + 16;
  ctx.lineJoin = 'round';
  ctx.stroke();
  trackPath(ctx, track);
  ctx.strokeStyle = '#2c2c34';
  ctx.lineWidth = ROAD_HALF_WIDTH * 2;
  ctx.stroke();
  trackPath(ctx, track);
  ctx.strokeStyle = 'rgba(232, 232, 232, 0.55)';
  ctx.lineWidth = 3;
  ctx.setLineDash([26, 34]);
  ctx.stroke();
  ctx.setLineDash([]);
  for (const [zs, ze] of track.curbZones) {
    for (let d = zs; d <= ze; d += 15) {
      const p = pointAt(track, d);
      const red = Math.floor((d - zs) / 15) % 2 === 0;
      ctx.fillStyle = red ? '#d7263d' : '#f5f5f5';
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(p.x + p.nx * side * (ROAD_HALF_WIDTH + 5), p.y + p.ny * side * (ROAD_HALF_WIDTH + 5), 7.5, 0, TAU);
        ctx.fill();
      }
    }
  }
  const start = pointAt(track, 0);
  ctx.save();
  ctx.translate(start.x, start.y);
  ctx.rotate(start.angle);
  const cols = 8;
  const rows = 2;
  const cell = (ROAD_HALF_WIDTH * 2) / cols;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#f5f5f5';
      ctx.fillRect(-ROAD_HALF_WIDTH + c * cell, -9 + r * 9, cell, 9);
    }
  }
  ctx.restore();
  ctx.save();
  ctx.translate(start.x, start.y);
  ctx.rotate(start.angle);
  ctx.fillStyle = '#1b1826';
  ctx.fillRect(-10, -ROAD_HALF_WIDTH - 26, 20, 20);
  ctx.fillRect(-10, ROAD_HALF_WIDTH + 6, 20, 20);
  ctx.fillStyle = '#ff7a1a';
  ctx.fillRect(-14, -ROAD_HALF_WIDTH - 30, 28, 12);
  ctx.restore();
  ctx.save();
  ctx.translate(start.x, start.y);
  ctx.rotate(start.angle);
  ctx.fillStyle = '#241f33';
  roundRect(ctx, -16, -ROAD_HALF_WIDTH - 12, 32, ROAD_HALF_WIDTH * 2 + 24, 8);
  ctx.fill();
  ctx.fillStyle = '#ffb347';
  ctx.font = 'bold 21px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.save();
  ctx.translate(0, 0);
  ctx.rotate(Math.PI / 2);
  ctx.fillText('EMBER CIRCUIT', 0, 0);
  ctx.restore();
  ctx.restore();
  for (const pad of track.boostPads) {
    const p = pointAt(track, pad);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    ctx.shadowColor = '#19e3ff';
    ctx.shadowBlur = 22;
    ctx.fillStyle = '#19e3ff';
    for (let k = -1; k <= 1; k++) {
      ctx.beginPath();
      ctx.moveTo(k * 26 - 8, -26);
      ctx.lineTo(k * 26 + 12, 0);
      ctx.lineTo(k * 26 - 8, 26);
      ctx.lineTo(k * 26 + 2, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.restore();
}

function drawCar(ctx, car, time) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.beginPath();
  ctx.ellipse(14, 18, 30, 14, car.angle, 0, TAU);
  ctx.fill();
  if (car.isPlayer) {
    const pulse = 30 + Math.sin(time * 4) * 2.5;
    ctx.strokeStyle = 'rgba(255, 170, 60, 0.95)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, pulse, 0, TAU);
    ctx.stroke();
  }
  ctx.rotate(car.angle);
  ctx.fillStyle = '#15121e';
  roundRect(ctx, -24, -15, 12, 30, 3);
  ctx.fill();
  const wheelTurn = clamp(car.steerVis, -1, 1) * 0.45;
  ctx.save();
  ctx.translate(15, -13);
  ctx.rotate(wheelTurn);
  ctx.fillStyle = '#0e0c14';
  roundRect(ctx, -6, -3.5, 12, 7, 2);
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.translate(15, 13);
  ctx.rotate(wheelTurn);
  ctx.fillStyle = '#0e0c14';
  roundRect(ctx, -6, -3.5, 12, 7, 2);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = car.color;
  roundRect(ctx, -23, -13, 46, 26, 8);
  ctx.fill();
  ctx.fillStyle = car.accent;
  ctx.fillRect(-6, -13, 7, 26);
  ctx.fillStyle = '#101018';
  ctx.beginPath();
  ctx.ellipse(-4, 0, 9, 8, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#9fd8ff';
  ctx.beginPath();
  ctx.moveTo(4, -7);
  ctx.lineTo(12, -5);
  ctx.lineTo(12, 5);
  ctx.lineTo(4, 7);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath();
  ctx.arc(23, -7, 2.6, 0, TAU);
  ctx.arc(23, 7, 2.6, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 233, 168, 0.13)';
  ctx.beginPath();
  ctx.moveTo(23, -8);
  ctx.lineTo(120, -34);
  ctx.lineTo(120, 34);
  ctx.lineTo(23, 8);
  ctx.closePath();
  ctx.fill();
  ctx.rotate(-car.angle);
  ctx.restore();
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.8)';
  const label = car.isPlayer ? 'YOU' : car.name;
  ctx.strokeText(label, 0, -CAR_RADIUS - 8);
  ctx.fillStyle = car.isPlayer ? '#ffb347' : '#ffffff';
  ctx.fillText(label, 0, -CAR_RADIUS - 8);
  ctx.restore();
}

function drawAtmosphere(ctx, W, H) {
  const glow = ctx.createRadialGradient(W * 0.5, H * 0.32, 40, W * 0.5, H * 0.5, Math.max(W, H) * 0.75);
  glow.addColorStop(0, 'rgba(255, 150, 60, 0.14)');
  glow.addColorStop(0.6, 'rgba(255, 120, 50, 0.05)');
  glow.addColorStop(1, 'rgba(255, 120, 50, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
  const vig = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.42, W / 2, H / 2, Math.max(W, H) * 0.78);
  vig.addColorStop(0, 'rgba(8, 6, 18, 0)');
  vig.addColorStop(1, 'rgba(8, 6, 18, 0.55)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, W, H);
}

function drawHud(ctx, W, H, ui) {
  const { race, track, input, time, paused } = ui;
  const player = race.player;
  const pos = playerPosition(race);
  const ordered = positions(race);

  panel(ctx, 16, 16, 218, 96);
  ctx.fillStyle = '#ffb347';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('LAP ' + Math.min(player.lap, TOTAL_LAPS) + '/' + TOTAL_LAPS, 30, 48);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillText(formatTime(race.raceTime * 1000), 30, 76);
  ctx.fillStyle = '#b9b3c9';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText('BEST ' + (player.bestLap === null ? '--:--.---' : formatTime(player.bestLap * 1000)), 30, 98);

  panel(ctx, W - 150, 16, 134, 76);
  ctx.fillStyle = '#ffb347';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('P' + pos, W - 83, 52);
  ctx.fillStyle = '#b9b3c9';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText('OF 6', W - 83, 76);

  if (race.state === 'racing' || race.state === 'countdown') {
    const towerH = 34 + ordered.length * 26;
    panel(ctx, W - 214, 104, 198, towerH);
    ctx.fillStyle = '#b9b3c9';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('FIELD', W - 200, 126);
    ordered.forEach((car, i) => {
      const y = 140 + i * 26;
      ctx.fillStyle = car.color;
      ctx.beginPath();
      ctx.arc(W - 196, y - 4, 6, 0, TAU);
      ctx.fill();
      ctx.fillStyle = car.isPlayer ? '#ffb347' : '#ffffff';
      ctx.font = (car.isPlayer ? 'bold ' : '') + '15px system-ui, sans-serif';
      ctx.fillText((i + 1) + '  ' + car.name, W - 184, y);
      ctx.fillStyle = '#b9b3c9';
      ctx.textAlign = 'right';
      ctx.fillText(car.finished ? 'FIN' : 'L' + Math.min(car.lap, TOTAL_LAPS), W - 30, y);
      ctx.textAlign = 'left';
    });
  }

  const boost = player.boostT > 0;
  panel(ctx, W - 238, H - 96, 222, 80);
  ctx.fillStyle = boost ? '#19e3ff' : '#ffffff';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(String(Math.round(player.speedKmh)), W - 66, H - 40);
  ctx.fillStyle = '#b9b3c9';
  ctx.font = '15px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('km/h', W - 58, H - 40);
  const barW = 190;
  const frac = clamp(player.speedKmh / 220, 0, 1);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  roundRect(ctx, W - 222, H - 30, barW, 10, 5);
  ctx.fill();
  ctx.fillStyle = boost ? '#19e3ff' : '#ffb347';
  roundRect(ctx, W - 222, H - 30, Math.max(10, barW * frac), 10, 5);
  ctx.fill();
  if (boost) {
    ctx.fillStyle = '#19e3ff';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('BOOST', W - 30, H - 66);
  }

  const b = track.bounds;
  const mapW = 196;
  const mapH = 132;
  const mapX = 16;
  const mapY = H - 16 - mapH;
  panel(ctx, mapX, mapY, mapW, mapH);
  const sx = (mapW - 16) / (b.maxX - b.minX);
  const sy = (mapH - 16) / (b.maxY - b.minY);
  const sc = Math.min(sx, sy);
  const ox = mapX + 8 + ((mapW - 16) - (b.maxX - b.minX) * sc) / 2;
  const oy = mapY + 8 + ((mapH - 16) - (b.maxY - b.minY) * sc) / 2;
  ctx.strokeStyle = 'rgba(255, 179, 71, 0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  track.pts.forEach((pt, i) => {
    const mx = ox + (pt.x - b.minX) * sc;
    const my = oy + (pt.y - b.minY) * sc;
    if (i === 0) ctx.moveTo(mx, my);
    else ctx.lineTo(mx, my);
  });
  ctx.closePath();
  ctx.stroke();
  for (const car of race.cars) {
    const mx = ox + (car.x - b.minX) * sc;
    const my = oy + (car.y - b.minY) * sc;
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.arc(mx, my, car.isPlayer ? 5 : 3.5, 0, TAU);
    ctx.fill();
    if (car.isPlayer) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  const pedalY = H - 84;
  const pedalDefs = [
    { key: 'left', label: '◀', x: W / 2 - 190, w: 62, active: input.steer < -0.15 },
    { key: 'right', label: '▶', x: W / 2 - 118, w: 62, active: input.steer > 0.15 },
    { key: 'brake', label: 'BRAKE', x: W / 2 - 44, w: 96, active: input.brake > 0.1 },
    { key: 'gas', label: 'GAS', x: W / 2 + 62, w: 96, active: input.throttle > 0.1 },
  ];
  input.pedals = {};
  for (const pd of pedalDefs) {
    const rect = { x: pd.x, y: pedalY, w: pd.w, h: 64 };
    input.pedals[pd.key] = rect;
    if (pd.key === 'left') input.pedals.steerLeft = rect;
    if (pd.key === 'right') input.pedals.steerRight = rect;
    ctx.fillStyle = pd.active ? 'rgba(255, 179, 71, 0.85)' : 'rgba(12, 10, 24, 0.72)';
    roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 170, 80, 0.4)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = pd.active ? '#1a1226' : '#ffffff';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(pd.label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 1);
    ctx.textBaseline = 'alphabetic';
  }

  if (player.offTrack && race.state === 'racing') {
    const blink = Math.sin(time * 8) > 0;
    if (blink) {
      ctx.fillStyle = '#ffb347';
      ctx.font = 'bold 22px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('OFF TRACK — BACK ON THE ROAD', W / 2, 132);
    }
  }

  if (race.message && race.messageT > 0) {
    const alpha = clamp(race.messageT, 0, 1);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = race.message === 'GO!' ? '#7be495' : '#ffffff';
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(race.message, W / 2, H * 0.42);
    ctx.globalAlpha = 1;
  }

  if (race.state === 'countdown') {
    const n = Math.max(1, Math.ceil(race.countdown));
    const lit = 4 - n;
    for (let i = 0; i < 3; i++) {
      const cx = W / 2 - 52 + i * 52;
      ctx.fillStyle = i < lit ? '#ff3b30' : 'rgba(255, 255, 255, 0.18)';
      ctx.beginPath();
      ctx.arc(cx, 84, 17, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.5)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 120px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(n), W / 2, H * 0.42 + 40);
  }

  if (race.state === 'title') {
    ctx.fillStyle = 'rgba(8, 6, 18, 0.74)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#ffb347';
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('EMBER CIRCUIT', W / 2, H * 0.30);
    ctx.fillStyle = '#ffffff';
    ctx.font = '26px system-ui, sans-serif';
    ctx.fillText('Sunset Grand Prix — 3 laps, 6 cars, one sunset', W / 2, H * 0.30 + 44);
    ctx.fillStyle = '#cfc9dd';
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillText('W / ↑ gas      S / ↓ brake      A D steer      SPACE drift      P pause', W / 2, H * 0.30 + 108);
    ctx.fillText('Mouse pedals work too — steer, brake, gas', W / 2, H * 0.30 + 138);
    const pulse = 0.65 + Math.sin(time * 3) * 0.35;
    ctx.globalAlpha = pulse;
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText('PRESS ENTER OR CLICK TO RACE', W / 2, H * 0.30 + 196);
    ctx.globalAlpha = 1;
  }

  if (paused && race.state !== 'title') {
    ctx.fillStyle = 'rgba(8, 6, 18, 0.7)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 48px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', W / 2, H * 0.45);
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText('Press P to resume', W / 2, H * 0.45 + 40);
  }

  if (race.state === 'finished') {
    const cardW = 460;
    const cardH = 400;
    const cx = (W - cardW) / 2;
    const cy = (H - cardH) / 2;
    panel(ctx, cx, cy, cardW, cardH);
    const won = pos === 1;
    ctx.fillStyle = won ? '#7be495' : '#ffb347';
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(won ? 'YOU WIN!' : 'FINISH!', W / 2, cy + 56);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText(ordinal(pos) + ' PLACE  ·  ' + formatTime((player.finishTime || 0) * 1000), W / 2, cy + 92);
    ctx.strokeStyle = 'rgba(255, 170, 80, 0.3)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx + 24, cy + 110);
    ctx.lineTo(cx + cardW - 24, cy + 110);
    ctx.stroke();
    const finishers = [...race.cars].sort((a, b) => (a.finishTime ?? Infinity) - (b.finishTime ?? Infinity));
    finishers.forEach((car, i) => {
      const y = cy + 140 + i * 30;
      ctx.fillStyle = car.color;
      ctx.beginPath();
      ctx.arc(cx + 44, y - 5, 6, 0, TAU);
      ctx.fill();
      ctx.fillStyle = car.isPlayer ? '#ffb347' : '#ffffff';
      ctx.font = (car.isPlayer ? 'bold ' : '') + '17px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText((i + 1) + '  ' + car.name, cx + 60, y);
      ctx.fillStyle = '#b9b3c9';
      ctx.textAlign = 'right';
      ctx.fillText(car.finishTime === null ? 'RACING' : formatTime(car.finishTime * 1000), cx + cardW - 30, y);
      ctx.textAlign = 'center';
    });
    const pulse = 0.65 + Math.sin(time * 3) * 0.35;
    ctx.globalAlpha = pulse;
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillText('Press R to race again', W / 2, cy + cardH - 24);
    ctx.globalAlpha = 1;
  }
}

export function draw(ctx, W, H, ui) {
  const { race, track, particles, cam, time, paused } = ui;
  drawGrass(ctx, cam, W, H);
  ctx.save();
  ctx.setTransform(cam.zoom, 0, 0, cam.zoom, W / 2 - cam.x * cam.zoom, H / 2 - cam.y * cam.zoom);
  drawDecor(ctx, track);
  drawTrack(ctx, track);
  drawParticles(ctx, particles);
  for (const car of race.cars) {
    drawCar(ctx, car, time);
  }
  ctx.restore();
  drawAtmosphere(ctx, W, H);
  drawHud(ctx, W, H, ui);
  void inCurbZone;
}
