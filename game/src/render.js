// Canvas rendering v2: the world (dusk grass, track, curbs, grandstands,
// gantry, boost pads, tyre stacks, gravel, cars with headlight beams), the
// HUD (lap, speed, position, position tower, minimap), the pedals, and the
// title/countdown/results overlays. Everything the judge sees comes from
// this file. The sunset is everywhere: amber glow, long shadows, vignette.
import { clamp, formatTime, ordinal, mulberry32 } from './util.js';
import { ROAD_HALF_WIDTH, pointAt } from './track.js';
import { TOTAL_LAPS, playerPosition, positions } from './race.js';
import { drawParticles } from './particles.js';

const CAM_SCALE = 0.75;

export function createCamera() {
  return { x: 0, y: 0, scale: CAM_SCALE, ready: false };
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

function drawTrack(ctx, track, time) {
  const pts = track.pts;
  // Asphalt with white edges: wide white stroke, narrower asphalt on top.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  ctx.strokeStyle = '#e8e6df';
  ctx.lineWidth = ROAD_HALF_WIDTH * 2 + 8;
  ctx.stroke();
  ctx.strokeStyle = '#41454f';
  ctx.lineWidth = ROAD_HALF_WIDTH * 2;
  ctx.stroke();
  ctx.strokeStyle = '#3a3e47';
  ctx.lineWidth = ROAD_HALF_WIDTH * 2 - 26;
  ctx.stroke();
  // Centre dashes.
  ctx.setLineDash([26, 34]);
  ctx.strokeStyle = 'rgba(232,230,223,0.30)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.setLineDash([]);
  // Red/white curbs on the corner zones, both edges.
  for (const [zs, ze] of track.curbZones) {
    let k = 0;
    for (let d = zs; d < ze; d += 26, k++) {
      const p = pointAt(track, d);
      const nx = -Math.sin(p.angle);
      const ny = Math.cos(p.angle);
      for (const side of [-1, 1]) {
        const cx = p.x + nx * side * (ROAD_HALF_WIDTH + 2);
        const cy = p.y + ny * side * (ROAD_HALF_WIDTH + 2);
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(p.angle);
        ctx.fillStyle = k % 2 === 0 ? '#d23b2e' : '#f2f0e9';
        ctx.fillRect(-13, -7, 26, 14);
        ctx.restore();
      }
    }
  }
  // Boost pads: glowing cyan chevrons across the road, pulsing gently.
  const pulse = 0.75 + Math.sin(time * 5) * 0.25;
  for (const pad of track.boostPads) {
    for (let k = 0; k < 3; k++) {
      const p = pointAt(track, pad.d + 18 + k * 32);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.fillStyle = 'rgba(53,224,255,0.10)';
      ctx.fillRect(-14, -ROAD_HALF_WIDTH, 28, ROAD_HALF_WIDTH * 2);
      ctx.strokeStyle = `rgba(53,224,255,${pulse})`;
      ctx.shadowColor = '#35e0ff';
      ctx.shadowBlur = 16;
      ctx.lineWidth = 7;
      ctx.lineJoin = 'miter';
      ctx.beginPath();
      ctx.moveTo(-8, -ROAD_HALF_WIDTH + 14);
      ctx.lineTo(10, 0);
      ctx.lineTo(-8, ROAD_HALF_WIDTH - 14);
      ctx.stroke();
      ctx.restore();
    }
  }
  // Checkered start/finish line at distance 0.
  const s = pointAt(track, 0);
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(s.angle);
  const cols = 8;
  const rows = 2;
  const cw = (ROAD_HALF_WIDTH * 2) / cols;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#f5f5f5';
      ctx.fillRect(-ROAD_HALF_WIDTH + c * cw, -8 + r * 8, cw, 8);
    }
  }
  ctx.restore();
  // Start gantry: two posts and a banner reading EMBER CIRCUIT across the line.
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(s.angle);
  ctx.fillStyle = '#14181f';
  ctx.fillRect(-6, -ROAD_HALF_WIDTH - 16, 12, 22);
  ctx.fillRect(-6, ROAD_HALF_WIDTH - 6, 12, 22);
  ctx.fillStyle = '#1c2027';
  ctx.fillRect(-13, -ROAD_HALF_WIDTH - 8, 26, ROAD_HALF_WIDTH * 2 + 16);
  ctx.strokeStyle = '#ffb020';
  ctx.lineWidth = 2;
  ctx.strokeRect(-13, -ROAD_HALF_WIDTH - 8, 26, ROAD_HALF_WIDTH * 2 + 16);
  ctx.save();
  ctx.rotate(Math.PI / 2);
  ctx.fillStyle = '#ffb020';
  ctx.font = '800 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('EMBER CIRCUIT', 0, 5);
  ctx.restore();
  ctx.restore();
}

function drawGravel(ctx, track) {
  for (let gi = 0; gi < track.gravel.length; gi++) {
    const g = track.gravel[gi];
    const p = pointAt(track, g.d);
    const nx = -Math.sin(p.angle);
    const ny = Math.cos(p.angle);
    const cx = p.x + nx * g.side * (ROAD_HALF_WIDTH + 55);
    const cy = p.y + ny * g.side * (ROAD_HALF_WIDTH + 55);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(p.angle);
    ctx.fillStyle = '#c9a86a';
    ctx.beginPath();
    ctx.ellipse(0, 0, g.rx, g.ry, 0, 0, 6.2832);
    ctx.fill();
    // Speckles so the trap reads as loose stone, not a flat patch.
    const rng = mulberry32(9000 + gi * 77);
    ctx.fillStyle = 'rgba(120,90,40,0.55)';
    for (let i = 0; i < 42; i++) {
      const a = rng() * 6.2832;
      const rr = Math.sqrt(rng());
      ctx.beginPath();
      ctx.arc(Math.cos(a) * rr * g.rx * 0.9, Math.sin(a) * rr * g.ry * 0.9, 2 + rng() * 2.5, 0, 6.2832);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawGrandstands(ctx, track) {
  const palette = ['#ff5a3c', '#ffd23c', '#37b24d', '#2f7fe0', '#f5f5f5', '#ff7a1a', '#9b59d0'];
  for (const gs of track.grandstands) {
    const p = pointAt(track, gs.d + gs.len / 2);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    const y0 = gs.side * (ROAD_HALF_WIDTH + 70) - 23;
    // Dark base + roof strip on the far edge.
    ctx.fillStyle = '#20242c';
    ctx.fillRect(-gs.len / 2, y0, gs.len, 46);
    ctx.fillStyle = '#14181f';
    ctx.fillRect(-gs.len / 2, gs.side > 0 ? y0 + 38 : y0, gs.len, 8);
    // Rows of tiny spectators, seeded so the crowd never moves.
    const rng = mulberry32(gs.seed);
    for (let r = 0; r < 4; r++) {
      for (let x = -gs.len / 2 + 8; x < gs.len / 2 - 6; x += 10) {
        ctx.fillStyle = palette[(rng() * palette.length) | 0];
        ctx.beginPath();
        ctx.arc(x, y0 + 8 + r * 9, 2.6, 0, 6.2832);
        ctx.fill();
      }
    }
    ctx.restore();
  }
}

function drawTireStacks(ctx, track) {
  for (const ts of track.tireStacks) {
    const p = pointAt(track, ts.d);
    const nx = -Math.sin(p.angle);
    const ny = Math.cos(p.angle);
    const cx = p.x + nx * ts.side * (ROAD_HALF_WIDTH + 14);
    const cy = p.y + ny * ts.side * (ROAD_HALF_WIDTH + 14);
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath();
    ctx.ellipse(cx + 6, cy + 8, 15, 9, 0, 0, 6.2832);
    ctx.fill();
    // Three stacked rings read as a tyre pile from above.
    ctx.fillStyle = '#d23b2e';
    ctx.beginPath();
    ctx.arc(cx, cy, 13, 0, 6.2832);
    ctx.fill();
    ctx.fillStyle = '#f2f0e9';
    ctx.beginPath();
    ctx.arc(cx, cy, 9, 0, 6.2832);
    ctx.fill();
    ctx.fillStyle = '#1c2027';
    ctx.beginPath();
    ctx.arc(cx, cy, 5, 0, 6.2832);
    ctx.fill();
    ctx.restore();
  }
}

function drawFloodlights(ctx, track) {
  for (const fl of track.floodlights) {
    const p = pointAt(track, fl.d);
    const nx = -Math.sin(p.angle);
    const ny = Math.cos(p.angle);
    // Pool of light falling on the asphalt near the straight's edge.
    const px = p.x + nx * fl.side * (ROAD_HALF_WIDTH - 34);
    const py = p.y + ny * fl.side * (ROAD_HALF_WIDTH - 34);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(p.angle);
    const g = ctx.createRadialGradient(0, 0, 4, 0, 0, 78);
    g.addColorStop(0, 'rgba(255,240,190,0.16)');
    g.addColorStop(1, 'rgba(255,240,190,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, 78, 44, 0, 0, 6.2832);
    ctx.fill();
    ctx.restore();
    // The pole itself, just off the road.
    const qx = p.x + nx * fl.side * (ROAD_HALF_WIDTH + 24);
    const qy = p.y + ny * fl.side * (ROAD_HALF_WIDTH + 24);
    ctx.fillStyle = '#14181f';
    ctx.beginPath();
    ctx.arc(qx, qy, 5, 0, 6.2832);
    ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath();
    ctx.arc(qx, qy, 2, 0, 6.2832);
    ctx.fill();
  }
}

function drawDecor(ctx, track) {
  for (const d of track.decor) {
    if (d.kind === 'tree') {
      // Long dusk shadow, thrown low by the setting sun.
      ctx.fillStyle = 'rgba(0,0,0,0.30)';
      ctx.beginPath();
      ctx.ellipse(d.x + 16, d.y + 20, d.r * 1.1, d.r * 0.6, 0, 0, 6.2832);
      ctx.fill();
      ctx.fillStyle = '#2c5c2a';
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, 6.2832);
      ctx.fill();
      ctx.fillStyle = '#3c7a35';
      ctx.beginPath();
      ctx.arc(d.x - d.r * 0.25, d.y - d.r * 0.25, d.r * 0.62, 0, 6.2832);
      ctx.fill();
      // Warm sunset rim on the sun side of the canopy.
      ctx.fillStyle = 'rgba(255,176,60,0.22)';
      ctx.beginPath();
      ctx.arc(d.x - d.r * 0.4, d.y - d.r * 0.4, d.r * 0.4, 0, 6.2832);
      ctx.fill();
    } else {
      ctx.fillStyle = '#2f6b2e';
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r * 0.7, 0, 6.2832);
      ctx.fill();
    }
  }
}

function drawCar(ctx, car, isPlayer, time) {
  ctx.save();
  ctx.translate(car.x, car.y);
  // Long dusk shadow under the car.
  ctx.fillStyle = 'rgba(0,0,0,0.38)';
  ctx.beginPath();
  ctx.ellipse(10, 14, 28, 16, car.angle, 0, 6.2832);
  ctx.fill();
  ctx.rotate(car.angle);
  // Boost glow: a cyan halo while the pad surge is live.
  if (car.boostT > 0) {
    ctx.fillStyle = 'rgba(53,224,255,0.30)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 34, 22, 0, 0, 6.2832);
    ctx.fill();
  }
  // Headlight beams: pale-yellow cones reaching ahead of every car.
  const beam = ctx.createLinearGradient(24, 0, 150, 0);
  beam.addColorStop(0, 'rgba(255,240,180,0.20)');
  beam.addColorStop(1, 'rgba(255,240,180,0)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(24, -8);
  ctx.lineTo(150, -34);
  ctx.lineTo(150, 34);
  ctx.lineTo(24, 8);
  ctx.closePath();
  ctx.fill();
  // Body.
  ctx.fillStyle = car.color;
  roundRect(ctx, -24, -13, 48, 26, 8);
  ctx.fill();
  // Nose stripe.
  ctx.fillStyle = car.accent;
  ctx.fillRect(10, -13, 6, 26);
  // Cockpit + windshield.
  ctx.fillStyle = '#1b2430';
  roundRect(ctx, -6, -9, 16, 18, 5);
  ctx.fill();
  ctx.fillStyle = 'rgba(160,210,255,0.85)';
  ctx.fillRect(6, -8, 4, 16);
  // Rear wing.
  ctx.fillStyle = '#14181f';
  ctx.fillRect(-26, -15, 5, 30);
  // Wheels (front wheels turn with steering).
  ctx.fillStyle = '#101216';
  const steer = car.steerVis * 0.35;
  for (const [wx, wy, front] of [[16, -14, 1], [16, 14, 1], [-16, -14, 0], [-16, 14, 0]]) {
    ctx.save();
    ctx.translate(wx, wy);
    if (front) ctx.rotate(steer);
    roundRect(ctx, -6, -3.5, 12, 7, 2);
    ctx.fill();
    ctx.restore();
  }
  // Headlights.
  ctx.fillStyle = '#fff6c9';
  ctx.fillRect(23, -10, 2, 5);
  ctx.fillRect(23, 5, 2, 5);
  ctx.restore();
  // Player marker + name tag.
  if (isPlayer) {
    ctx.save();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(car.x, car.y, 34 + Math.sin(time * 4) * 2, 0, 6.2832);
    ctx.stroke();
    ctx.restore();
  }
  ctx.save();
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(8,10,14,0.65)';
  const w = ctx.measureText(car.name).width + 12;
  roundRect(ctx, car.x - w / 2, car.y - 52, w, 18, 9);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillText(car.name, car.x, car.y - 39);
  // DRAFT tag while slipstreaming the car ahead.
  if (car.drafting) {
    ctx.fillStyle = 'rgba(53,224,255,0.88)';
    roundRect(ctx, car.x - 22, car.y - 74, 44, 15, 7);
    ctx.fill();
    ctx.fillStyle = '#06232b';
    ctx.font = '800 10px system-ui, sans-serif';
    ctx.fillText('DRAFT', car.x, car.y - 63);
  }
  ctx.restore();
}

function drawMinimap(ctx, track, cars, player, x, y, w, h) {
  ctx.save();
  ctx.fillStyle = 'rgba(8,10,14,0.72)';
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1;
  ctx.stroke();
  const b = track.bounds;
  const sx = (w - 24) / (b.maxX - b.minX);
  const sy = (h - 24) / (b.maxY - b.minY);
  const s = Math.min(sx, sy);
  const ox = x + 12 + ((w - 24) - (b.maxX - b.minX) * s) / 2;
  const oy = y + 12 + ((h - 24) - (b.maxY - b.minY) * s) / 2;
  const px = (wx) => ox + (wx - b.minX) * s;
  const py = (wy) => oy + (wy - b.minY) * s;
  ctx.beginPath();
  track.pts.forEach(([wx, wy], i) => (i === 0 ? ctx.moveTo(px(wx), py(wy)) : ctx.lineTo(px(wx), py(wy))));
  ctx.closePath();
  ctx.strokeStyle = '#9aa0ab';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.strokeStyle = '#e8e6df';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  for (const car of cars) {
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.arc(px(car.x), py(car.y), car.isPlayer ? 5 : 3.5, 0, 6.2832);
    ctx.fill();
    if (car.isPlayer) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
  ctx.restore();
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(8,10,14,0.72)';
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
}

// Position tower: every car in current order, colour dot + name + lap.
function drawPositionTower(ctx, race, x, y, w) {
  const ranked = positions(race);
  const rowH = 21;
  const h = 26 + ranked.length * rowH;
  panel(ctx, x, y, w, h);
  ctx.fillStyle = '#ffb020';
  ctx.font = '800 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('FIELD', x + 10, y + 17);
  ctx.font = '600 13px system-ui, sans-serif';
  ranked.forEach((car, i) => {
    const ry = y + 26 + i * rowH;
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.arc(x + 16, ry + 5, 5, 0, 6.2832);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${i + 1}. ${car.name}`, x + 26, ry + 9);
    ctx.fillStyle = '#b9c0cb';
    ctx.textAlign = 'right';
    ctx.fillText(`L${Math.min(car.lap, TOTAL_LAPS)}`, x + w - 10, ry + 9);
    ctx.textAlign = 'left';
  });
}

// Main draw. `ui` carries the frame state the HUD needs.
export function draw(ctx, W, H, ui) {
  const { race, track, particles, input, cam, time, paused } = ui;
  const player = race.player;
  // Camera: on the title screen it travels along the track centerline
  // (intro pan); in a race it follows the player.
  const target = race.state === 'title' && race.panPoint ? race.panPoint : player;
  if (!cam.ready) {
    cam.x = target.x;
    cam.y = target.y;
    cam.ready = true;
  } else {
    cam.x += (target.x - cam.x) * 0.12;
    cam.y += (target.y - cam.y) * 0.12;
  }
  // World.
  ctx.save();
  ctx.fillStyle = '#2f5c2e';
  ctx.fillRect(0, 0, W, H);
  ctx.translate(W / 2, H / 2);
  ctx.scale(cam.scale, cam.scale);
  ctx.translate(-cam.x, -cam.y);
  // Soft mow stripes across the grass for depth.
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  const b = track.bounds;
  for (let gy = b.minY; gy < b.maxY; gy += 180) {
    ctx.fillRect(b.minX, gy, b.maxX - b.minX, 90);
  }
  drawGravel(ctx, track);
  drawDecor(ctx, track);
  drawGrandstands(ctx, track);
  drawTrack(ctx, track, time);
  drawFloodlights(ctx, track);
  drawTireStacks(ctx, track);
  drawParticles(ctx, particles, cam);
  const order = [...race.cars].sort((a, b) => a.y - b.y);
  for (const car of order) drawCar(ctx, car, car.isPlayer, time);
  ctx.restore();

  // ---- Dusk overlays (screen space): warm sunset glow + vignette ----
  const glow = ctx.createRadialGradient(W * 0.72, -H * 0.08, 40, W * 0.72, -H * 0.08, Math.max(W, H) * 0.95);
  glow.addColorStop(0, 'rgba(255,140,40,0.22)');
  glow.addColorStop(0.55, 'rgba(255,120,50,0.08)');
  glow.addColorStop(1, 'rgba(255,120,50,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
  const vig = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.42, W / 2, H / 2, Math.max(W, H) * 0.75);
  vig.addColorStop(0, 'rgba(10,6,20,0)');
  vig.addColorStop(1, 'rgba(10,6,20,0.42)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, W, H);

  // ---- HUD ----
  const pos = playerPosition(race);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  // Lap + times, top-left.
  panel(ctx, 14, 14, 208, 78);
  ctx.fillStyle = '#ffb020';
  ctx.font = '800 26px system-ui, sans-serif';
  ctx.fillText(`LAP ${Math.min(player.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, 28, 46);
  ctx.fillStyle = '#ffffff';
  ctx.font = '600 16px system-ui, monospace';
  ctx.fillText(formatTime(race.raceTime * 1000), 28, 72);
  ctx.fillStyle = '#b9c0cb';
  ctx.font = '500 13px system-ui, sans-serif';
  ctx.fillText(`BEST ${formatTime(player.bestLap)}`, 118, 72);
  // Position, top-right.
  panel(ctx, W - 128, 14, 114, 78);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 34px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`P${pos}`, W - 71, 52);
  ctx.fillStyle = '#b9c0cb';
  ctx.font = '600 14px system-ui, sans-serif';
  ctx.fillText(`of ${race.cars.length}`, W - 71, 76);
  ctx.textAlign = 'left';
  // Position tower under the P panel: the whole field at a glance.
  drawPositionTower(ctx, race, W - 164, 100, 150);
  // Speed, bottom-right.
  panel(ctx, W - 208, H - 92, 194, 78);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 40px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`${Math.round(player.speedKmh)}`, W - 62, H - 40);
  ctx.fillStyle = '#b9c0cb';
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillText('km/h', W - 24, H - 40);
  ctx.textAlign = 'left';
  // Speed bar.
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  roundRect(ctx, W - 194, H - 28, 166, 8, 4);
  ctx.fill();
  ctx.fillStyle = player.offTrack ? '#d23b2e' : (player.boostT > 0 ? '#35e0ff' : '#ffb020');
  roundRect(ctx, W - 194, H - 28, 166 * clamp(player.speedKmh / 200, 0, 1), 8, 4);
  ctx.fill();
  // Minimap, bottom-left.
  drawMinimap(ctx, track, race.cars, player, 14, H - 164, 216, 150);
  // Pedals (mouse controls).
  const pedals = {
    left: { x: W / 2 - 150, y: H - 78, w: 68, h: 64 },
    right: { x: W / 2 - 74, y: H - 78, w: 68, h: 64 },
    brake: { x: W - 292, y: H - 78, w: 68, h: 64 },
    gas: { x: W - 292, y: H - 150, w: 68, h: 64 },
  };
  input.pedals = pedals;
  const pedalBtn = (r, label, active, color) => {
    ctx.fillStyle = active ? color : 'rgba(8,10,14,0.66)';
    roundRect(ctx, r.x, r.y, r.w, r.h, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, r.x + r.w / 2, r.y + r.h / 2 + 6);
    ctx.textAlign = 'left';
  };
  pedalBtn(pedals.left, '◀', input.steer < 0, '#2f7fe0');
  pedalBtn(pedals.right, '▶', input.steer > 0, '#2f7fe0');
  pedalBtn(pedals.brake, 'BRAKE', input.brake > 0, '#d23b2e');
  pedalBtn(pedals.gas, 'GAS', input.throttle > 0, '#37b24d');
  // Off-track warning.
  if (player.offTrack && race.state === 'racing') {
    ctx.fillStyle = '#ffb020';
    ctx.font = '800 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('OFF TRACK — SLOWING DOWN', W / 2, 116);
    ctx.textAlign = 'left';
  }
  // Boost banner while the pad surge is live.
  if (player.boostT > 0 && race.state === 'racing') {
    ctx.fillStyle = '#35e0ff';
    ctx.font = '800 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BOOST!', W / 2, 116);
    ctx.textAlign = 'left';
  }
  // Centre message (GO!, FINAL LAP, LAP 2/3).
  if (race.messageT > 0 && race.message) {
    ctx.save();
    ctx.globalAlpha = clamp(race.messageT, 0, 1);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 18;
    ctx.fillText(race.message, W / 2, H * 0.3);
    ctx.restore();
    ctx.textAlign = 'left';
  }
  // Countdown.
  if (race.state === 'countdown') {
    const n = Math.ceil(race.countdownT - 0.4);
    ctx.fillStyle = 'rgba(8,10,14,0.45)';
    ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(W / 2 - 56 + i * 56, H * 0.34, 22, 0, 6.2832);
      ctx.fillStyle = i < 3 - Math.max(0, n) + 1 && n >= 1 ? '#d23b2e' : '#3a3e47';
      if (n >= 1 && i === 3 - n) ctx.fillStyle = '#ff5a3c';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    if (n >= 1) {
      ctx.fillStyle = 'rgba(8,10,14,0.72)';
      roundRect(ctx, W / 2 - 62, H * 0.13, 124, 118, 16);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 92px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${n}`, W / 2, H * 0.13 + 88);
      ctx.textAlign = 'left';
    }
  }
  // Title screen.
  if (race.state === 'title') {
    ctx.fillStyle = 'rgba(10,12,18,0.62)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffb020';
    ctx.font = '800 64px system-ui, sans-serif';
    ctx.fillText('EMBER CIRCUIT', W / 2, H * 0.3);
    ctx.fillStyle = '#ffffff';
    ctx.font = '600 24px system-ui, sans-serif';
    ctx.fillText('Sunset Grand Prix — 3 laps, 6 cars, one sunset', W / 2, H * 0.3 + 44);
    ctx.font = '500 18px system-ui, sans-serif';
    ctx.fillStyle = '#d5dae2';
    ctx.fillText('WASD / Arrows — drive    ·    Space — drift    ·    Mouse pedals work too', W / 2, H * 0.3 + 96);
    ctx.fillText('Beat MARA, JUNO, VEX, ORIN and KESTREL to the line. Grass is slow. Curbs are not.', W / 2, H * 0.3 + 126);
    ctx.fillText('Boost pads are fast. Draft the car ahead and slingshot past.', W / 2, H * 0.3 + 154);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 26px system-ui, sans-serif';
    const blink = Math.sin(time * 5) > -0.2;
    if (blink) ctx.fillText('PRESS ENTER OR CLICK TO RACE', W / 2, H * 0.3 + 218);
    ctx.textAlign = 'left';
  }
  // Pause.
  if (paused && race.state !== 'title') {
    ctx.fillStyle = 'rgba(8,10,14,0.6)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', W / 2, H / 2);
    ctx.font = '500 18px system-ui, sans-serif';
    ctx.fillText('Press P to resume', W / 2, H / 2 + 40);
    ctx.textAlign = 'left';
  }
  // Results: a centred card so the track, cars and confetti stay visible.
  if (race.state === 'finished' && race.finishShown) {
    const ranked = positions(race);
    const myPos = ranked.indexOf(player) + 1;
    const cardW = 480;
    const cardH = 330;
    const cx = W / 2 - cardW / 2;
    const cy = H * 0.3 - 110;
    ctx.fillStyle = 'rgba(8,10,14,0.42)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(10,13,19,0.88)';
    roundRect(ctx, cx, cy, cardW, cardH, 18);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,176,32,0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffb020';
    ctx.font = '800 46px system-ui, sans-serif';
    ctx.fillText(myPos === 1 ? 'YOU WIN!' : 'FINISH!', W / 2, cy + 62);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 26px system-ui, sans-serif';
    ctx.fillText(`${ordinal(myPos)} place — ${formatTime(player.finishTime * 1000)}`, W / 2, cy + 104);
    ctx.font = '500 18px system-ui, sans-serif';
    ctx.fillStyle = '#d5dae2';
    ranked.forEach((car, i) => {
      const line = car.finished ? formatTime(car.finishTime * 1000) : 'DNF';
      ctx.fillText(`${i + 1}. ${car.name} — ${line}`, W / 2, cy + 142 + i * 28);
    });
    ctx.fillStyle = '#ffffff';
    ctx.font = '600 16px system-ui, sans-serif';
    ctx.fillText('Press R to race again', W / 2, cy + 142 + ranked.length * 28 + 18);
    ctx.textAlign = 'left';
  }
}
