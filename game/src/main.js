import { buildTrack } from './track.js';
import { createRace, startCountdown, updateRace, positions, playerPosition, poseShot } from './race.js';
import { updateCarPhysics, resolveCarCollisions } from './car.js';
import { driveAI } from './ai.js';
import { createInput, attachInput, pollInput, consumeEnter, consumePause } from './input.js';
import { createAudio, ensureAudio, setEngineSound, setSkidSound, beep, fanfare } from './audio.js';
import { createParticles, addSkid, addSmoke, addDust, burstConfetti, updateParticles } from './particles.js';
import { createCamera, draw } from './render.js';
import { clamp, formatTime } from './util.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const demo = params.get('demo') === '1';

const track = buildTrack();
let race = createRace(track);
const input = createInput();
attachInput(input, canvas);
let audio = null;
try {
  audio = createAudio();
} catch (err) {
  audio = null;
}
const particles = createParticles();
const cam = createCamera();

let paused = false;
let lastCount = 4;
let lastState = race.state;
let demoFinishTimer = 0;

function snapCamera() {
  cam.snap(race.player.x, race.player.y);
}

function restartRace() {
  race = createRace(track);
  lastCount = 4;
  lastState = race.state;
  demoFinishTimer = 0;
  snapCamera();
  startCountdown(race);
}

if (shot) {
  poseShot(race, shot);
  snapCamera();
  if (shot === 'battle') {
    const p = race.player;
    const fx = Math.cos(p.angle);
    const fy = Math.sin(p.angle);
    for (let k = 0; k < 14; k++) {
      const bx = p.x - fx * (24 + k * 9) + -fy * k * 1.4;
      const by = p.y - fy * (24 + k * 9) + fx * k * 1.4;
      addSkid(particles, bx, by, p.angle + 0.3);
    }
    for (let k = 0; k < 8; k++) {
      addSmoke(particles, p.x - fx * (18 + k * 8), p.y - fy * (18 + k * 8));
    }
  }
  if (shot === 'finish') {
    burstConfetti(particles, race.player.x, race.player.y);
  }
} else {
  snapCamera();
}

if (demo && race.state === 'title') {
  startCountdown(race);
}

function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

canvas.addEventListener('pointerdown', () => {
  if (audio) {
    try {
      ensureAudio(audio);
    } catch (err) {
      /* audio unavailable */
    }
  }
  if (!shot && race.state === 'title') {
    startCountdown(race);
  }
});

window.addEventListener('keydown', (e) => {
  if ((e.code === 'KeyR' || e.key === 'r' || e.key === 'R') && !shot && race.state === 'finished') {
    restartRace();
  }
});

function computeDrafting() {
  for (const car of race.cars) {
    car.drafting = false;
    const fx = Math.cos(car.angle);
    const fy = Math.sin(car.angle);
    for (const other of race.cars) {
      if (other === car) continue;
      const dx = other.x - car.x;
      const dy = other.y - car.y;
      const d = Math.hypot(dx, dy);
      if (d < 70 && d > 4 && (dx * fx + dy * fy) / d > 0.86) {
        car.drafting = true;
        break;
      }
    }
  }
}

let last = performance.now();

function frame(now) {
  requestAnimationFrame(frame);
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;

  if (shot) {
    updateParticles(particles, dt);
    cam.follow(race.player.x, race.player.y, dt);
    draw(ctx, canvas.width, canvas.height, { race, track, particles, input, cam, time: now / 1000, paused: false });
    return;
  }

  pollInput(input);

  if (consumePause(input) && race.state !== 'title') {
    paused = !paused;
  }

  if (!paused) {
    if (race.state === 'title' && consumeEnter(input)) {
      if (audio) {
        try {
          ensureAudio(audio);
        } catch (err) {
          /* audio unavailable */
        }
      }
      startCountdown(race);
    }
    if (race.state === 'finished' && consumeEnter(input)) {
      restartRace();
    }

    const wasFinished = race.player.finished;
    computeDrafting();

    if (race.state === 'racing' || race.state === 'countdown' || race.state === 'finished') {
      const player = race.player;
      let playerCmd;
      if (race.state === 'racing') {
        playerCmd = demo
          ? driveAI(player, track, dt, player.raceDist)
          : { throttle: input.throttle, brake: input.brake, steer: input.steer, drift: input.drift };
      } else {
        playerCmd = { throttle: 0, brake: 0, steer: 0, drift: false };
      }
      updateCarPhysics(player, playerCmd, dt, track);
      for (const car of race.cars) {
        if (car.isPlayer) continue;
        const cmd =
          !car.finished && (race.state === 'racing' || race.state === 'finished')
            ? driveAI(car, track, dt, player.raceDist)
            : { throttle: 0, brake: 0, steer: 0, drift: false };
        updateCarPhysics(car, cmd, dt, track);
      }
      resolveCarCollisions(race.cars);
      updateRace(race, dt);

      if (race.state === 'countdown') {
        const c = Math.ceil(race.countdown);
        if (c !== lastCount) {
          lastCount = c;
          if (audio && c >= 1 && c <= 3) {
            try {
              beep(audio, 440);
            } catch (err) {
              /* audio unavailable */
            }
          }
        }
      }
      if (race.state === 'racing' && lastState === 'countdown') {
        if (audio) {
          try {
            beep(audio, 880);
          } catch (err) {
            /* audio unavailable */
          }
        }
      }
      lastState = race.state;

      if (!wasFinished && race.player.finished) {
        if (audio) {
          try {
            fanfare(audio);
          } catch (err) {
            /* audio unavailable */
          }
        }
        burstConfetti(particles, race.player.x, race.player.y);
        demoFinishTimer = 0;
      }

      if (race.player.drifting) {
        const fx = Math.cos(race.player.angle);
        const fy = Math.sin(race.player.angle);
        addSkid(particles, race.player.x - fx * 16, race.player.y - fy * 16, race.player.angle);
        if (Math.random() < 0.6) {
          addSmoke(particles, race.player.x - fx * 20, race.player.y - fy * 20);
        }
      }
      if (race.player.offTrack && race.player.speedKmh > 100) {
        addDust(particles, race.player.x, race.player.y);
      }

      if (audio) {
        try {
          setEngineSound(audio, clamp(race.player.speedKmh / 200, 0, 1), demo ? 0.7 : input.throttle);
          setSkidSound(audio, race.player.drifting ? 0.8 : 0);
        } catch (err) {
          /* audio unavailable */
        }
      }

      if (demo && race.state === 'finished') {
        demoFinishTimer += dt;
        if (demoFinishTimer > 5) {
          restartRace();
        }
      }
    }

    updateParticles(particles, dt);
    cam.follow(race.player.x, race.player.y, dt);
  }

  draw(ctx, canvas.width, canvas.height, { race, track, particles, input, cam, time: now / 1000, paused });

  if (demo) {
    document.title =
      'Ember Circuit — P' +
      playerPosition(race) +
      ' · LAP ' +
      Math.min(race.player.lap, 3) +
      '/3 · ' +
      formatTime(race.raceTime * 1000) +
      ' · ' +
      Math.round(race.player.speedKmh) +
      ' km/h';
  }
  void positions;
}

requestAnimationFrame(frame);
