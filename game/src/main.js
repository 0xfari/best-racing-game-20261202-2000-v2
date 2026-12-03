// Bootstrap + game loop v2. Serves the title screen (with a slow camera pan
// travelling the track), the countdown, the race, and the deterministic
// ?shot= scenes used for the entry's screenshots.
import { buildTrack, pointAt, inCurbZone } from './track.js';
import { createCar } from './car.js';
import { updateCarPhysics, resolveCarCollisions, applySlipstream } from './car.js';
import { driveAI } from './ai.js';
import { createRace, startCountdown, updateRace, poseShot, TOTAL_LAPS } from './race.js';
import { createInput, attachInput, pollInput, consumeEnter, consumePause } from './input.js';
import { createAudio, ensureAudio, setEngineSound, setSkidSound, beep, fanfare } from './audio.js';
import { createParticles, addSkid, addSmoke, addDust, addSparks, burstConfetti, updateParticles } from './particles.js';
import { draw, createCamera } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const track = buildTrack();
const race = createRace(track);
const input = createInput();
attachInput(input, canvas);
const audio = createAudio();
const particles = createParticles();
const cam = createCamera();

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
let paused = false;
let lastBeep = -1;
let fanfareDone = false;
// Attract mode (?demo=1): the race starts by itself and an autopilot drives
// the player's car, so the game can be watched without touching the keys.
const demo = params.get('demo') === '1';
if (demo && !shot) {
  startCountdown(race);
  race.demo = true;
}

if (shot) {
  poseShot(race, shot);
  if (shot === 'battle') {
    // Pre-seed drift smoke, skid marks and curb sparks behind the player's car.
    const p = race.player;
    const bx = Math.cos(p.angle);
    const by = Math.sin(p.angle);
    for (let i = 0; i < 14; i++) {
      addSkid(particles, p.x - bx * (30 + i * 12), p.y - by * (30 + i * 12) + (i % 2 === 0 ? -12 : 12), p.angle);
      addSmoke(particles, p.x - bx * (34 + i * 10), p.y - by * (34 + i * 10), -bx * 30, -by * 30);
    }
    addSparks(particles, p.x - bx * 26, p.y - by * 26 + 14, 12);
    addSparks(particles, p.x - bx * 44, p.y - by * 44 - 12, 8);
  }
  if (shot === 'finish') {
    burstConfetti(particles, race.player.x, race.player.y, 150);
    updateParticles(particles, 0.9);
  }
}

function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

canvas.addEventListener('pointerdown', () => {
  ensureAudio(audio);
  if (race.state === 'title') startCountdown(race);
});

window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyR' && race.state === 'finished') {
    const fresh = createRace(track);
    Object.assign(race, fresh);
    race.state = 'title';
    particles.skids.length = 0;
    particles.smoke.length = 0;
    particles.confetti.length = 0;
    particles.sparks.length = 0;
    fanfareDone = false;
  }
});

let last = performance.now();
function frame(now) {
  const rawDt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const time = now / 1000;
  pollInput(input);
  if (consumePause(input) && race.state !== 'title') paused = !paused;

  // Intro camera pan: on the title screen the camera drifts along the
  // centerline so the player sees the whole sunset circuit before racing.
  if (race.state === 'title' && !race.frozen) {
    race.panD = (race.panD + rawDt * 110) % track.total;
    race.panPoint = pointAt(track, race.panD);
  }

  if (!race.frozen && !paused) {
    const dt = Math.min(rawDt, 0.033);
    if (consumeEnter(input) && race.state === 'title') {
      ensureAudio(audio);
      startCountdown(race);
    }
    // Countdown beeps.
    if (race.state === 'countdown') {
      const n = Math.ceil(race.countdownT - 0.4);
      if (n !== lastBeep && n >= 1) {
        lastBeep = n;
        beep(audio, 660);
      }
      if (race.countdownT <= 0.4 && lastBeep !== 0) {
        lastBeep = 0;
        beep(audio, 990, 0.3);
      }
    }
    updateRace(race, dt);
    const racing = race.state === 'racing' || race.state === 'countdown';
    if (racing) {
      // Locked on the grid until GO: no car moves during the countdown.
      const locked = race.state === 'countdown';
      const zero = { throttle: 0, brake: 0, steer: 0, drift: false };
      // Slipstream is recomputed every frame: sitting in a wake pays.
      applySlipstream(race.cars);
      const playerInput = locked ? zero
        : race.demo ? driveAI(race.player, track, dt, race.player.progress)
          : { throttle: input.throttle, brake: input.brake, steer: input.steer, drift: input.drift };
      updateCarPhysics(race.player, playerInput, dt, track);
      for (const car of race.cars) {
        if (car.isPlayer) continue;
        const aiInput = locked ? zero : driveAI(car, track, dt, race.player.progress);
        updateCarPhysics(car, aiInput, dt, track);
      }
      resolveCarCollisions(race.cars);
      // Particles: smoke while drifting, dust on grass, sparks on curbs.
      const p = race.player;
      if (p.drifting && Math.abs(p.speedKmh) > 60) {
        const bx = Math.cos(p.angle);
        const by = Math.sin(p.angle);
        addSmoke(particles, p.x - bx * 24, p.y - by * 24, -bx * 40 + (Math.random() - 0.5) * 40, -by * 40 + (Math.random() - 0.5) * 40);
        addSkid(particles, p.x - bx * 20, p.y - by * 20 + 12, p.angle);
        addSkid(particles, p.x - bx * 20, p.y - by * 20 - 12, p.angle);
      }
      if (p.offTrack && Math.abs(p.speedKmh) > 40) {
        addDust(particles, p.x, p.y, (Math.random() - 0.5) * 60, (Math.random() - 0.5) * 60);
      }
      for (const car of race.cars) {
        if (inCurbZone(track, car.progress) && Math.abs(car.speedKmh) > 90 && Math.random() < 0.3) {
          addSparks(particles, car.x, car.y, 5);
        }
      }
      updateParticles(particles, dt);
      setEngineSound(audio, p.speedKmh, input.throttle, true);
      setSkidSound(audio, p.drifting);
      if (race.state === 'finished' && !fanfareDone) {
        fanfareDone = true;
        fanfare(audio);
        burstConfetti(particles, p.x, p.y, 160);
      }
    } else {
      setEngineSound(audio, 0, 0, false);
      setSkidSound(audio, false);
    }
  }
  draw(ctx, canvas.width, canvas.height, { race, track, particles, input, cam, time, paused });
  if (demo) {
    // Expose the live state in the title so a headless run can verify the race.
    const p = race.player;
    document.title = `demo state=${race.state} lap=${p.lap} progress=${Math.round(p.progress)} pos=${race.cars.slice().sort((a, b) => b.progress - a.progress).indexOf(p) + 1} time=${race.raceTime.toFixed(1)} speed=${Math.round(p.speedKmh)}`;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
