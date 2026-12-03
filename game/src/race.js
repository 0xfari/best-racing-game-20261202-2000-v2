// Race state v2: grid, countdown, laps, positions, timing, finish — and the
// deterministic posed scenes the screenshots are taken from (?shot=...).
// Six cars now: the player starts last (P6) in a 3x2 grid and fights through
// five rivals — MARA, JUNO, VEX, plus newcomers ORIN (yellow) and KESTREL
// (teal) — over 3 laps at sunset.
import { clamp } from './util.js';
import { createCar } from './car.js';
import { pointAt } from './track.js';

export const TOTAL_LAPS = 3;

const ROSTER = [
  { name: 'YOU', color: '#ff7a1a', accent: '#ffffff', isPlayer: true, lineOffset: 0, aiSkill: 1 },
  { name: 'MARA', color: '#2f7fe0', accent: '#bfe0ff', lineOffset: -26, aiSkill: 0.985 },
  { name: 'JUNO', color: '#37b24d', accent: '#c8f5cf', lineOffset: 26, aiSkill: 0.97 },
  { name: 'VEX', color: '#9b59d0', accent: '#e6ccff', lineOffset: 0, aiSkill: 0.955 },
  { name: 'ORIN', color: '#f5c542', accent: '#fff3c4', lineOffset: -13, aiSkill: 0.94 },
  { name: 'KESTREL', color: '#22c8c8', accent: '#c8f7f7', lineOffset: 13, aiSkill: 0.925 },
];

export function createRace(track) {
  const cars = [];
  // 3x2 grid behind the start line, player at the very back — the race is a
  // fight through the field, not a procession from pole.
  const slots = [
    { back: 70, side: -30 },
    { back: 70, side: 30 },
    { back: 140, side: -30 },
    { back: 140, side: 30 },
    { back: 210, side: -30 },
    { back: 210, side: 30 },
  ];
  // Grid order: MARA, JUNO, VEX, ORIN, KESTREL, YOU (player last).
  const order = [1, 2, 3, 4, 5, 0];
  for (let s = 0; s < 6; s++) {
    const spec = ROSTER[order[s]];
    const slot = slots[s];
    const p = pointAt(track, -slot.back);
    const nx = -Math.sin(p.angle);
    const ny = Math.cos(p.angle);
    cars.push(createCar({
      ...spec,
      x: p.x + nx * slot.side,
      y: p.y + ny * slot.side,
      angle: p.angle,
      progress: -slot.back,
      hint: p.index,
      lapStart: 0,
    }));
  }
  return {
    track,
    cars,
    player: cars[5],
    state: 'title', // title | countdown | racing | finished
    countdownT: 0,
    raceTime: 0,
    lapStart: 0,
    lastLapMs: 0,
    message: '',
    messageT: 0,
    finishShown: false,
    frozen: false,
    shotName: null,
    panD: 0, // intro camera pan: distance along the track on the title screen
    panPoint: null,
  };
}

export function startCountdown(race) {
  race.state = 'countdown';
  race.countdownT = 3.4;
  race.raceTime = 0;
  race.lapStart = 0;
  for (const c of race.cars) {
    c.progress = c.progress; // keep grid offsets
    c.lap = 1;
    c.finished = false;
    c.finishTime = Infinity;
    c.bestLap = Infinity;
    c.vx = 0;
    c.vy = 0;
  }
}

export function showMessage(race, text, seconds) {
  race.message = text;
  race.messageT = seconds;
}

// Rank key: finished cars by finish time, the rest by progress.
export function positions(race) {
  const ranked = [...race.cars].sort((a, b) => {
    const ka = a.finished ? 1e12 - a.finishTime : a.progress;
    const kb = b.finished ? 1e12 - b.finishTime : b.progress;
    return kb - ka;
  });
  return ranked;
}

export function playerPosition(race) {
  return positions(race).indexOf(race.player) + 1;
}

export function updateRace(race, dt) {
  if (race.messageT > 0) race.messageT -= dt;
  if (race.state === 'countdown') {
    race.countdownT -= dt;
    if (race.countdownT <= 0) {
      race.state = 'racing';
      race.raceTime = 0;
      race.lapStart = 0;
      showMessage(race, 'GO!', 0.9);
    }
    return;
  }
  if (race.state !== 'racing' && race.state !== 'finished') return;
  race.raceTime += dt;
  const total = race.track.total;
  for (const car of race.cars) {
    const lapNow = Math.floor(car.progress / total) + 1;
    if (!car.finished && lapNow > car.lap) {
      const lapMs = (race.raceTime - car.lapStart) * 1000;
      car.lastLapTime = lapMs;
      if (lapMs < car.bestLap) car.bestLap = lapMs;
      car.lap = lapNow;
      car.lapStart = race.raceTime;
      if (car.isPlayer) {
        if (lapNow === TOTAL_LAPS) showMessage(race, 'FINAL LAP', 2.2);
        else if (lapNow <= TOTAL_LAPS) showMessage(race, `LAP ${lapNow}/${TOTAL_LAPS}`, 1.4);
      }
    }
    if (!car.finished && car.progress >= TOTAL_LAPS * total) {
      car.finished = true;
      car.finishTime = race.raceTime;
      if (car.isPlayer) {
        race.state = 'finished';
        race.finishShown = true;
      }
    }
  }
}

// ---- Posed screenshot scenes (deterministic, no input needed) ----
// Each scene sets the cars, the clock and the overlay so one render frame
// already shows the game at its best. The loop runs with dt = 0 afterwards.
export function poseShot(race, name) {
  const track = race.track;
  const total = track.total;
  race.shotName = name;
  race.frozen = true;
  const place = (car, dist, side, speed, angleOff = 0) => {
    const p = pointAt(track, dist);
    const nx = -Math.sin(p.angle);
    const ny = Math.cos(p.angle);
    car.x = p.x + nx * side;
    car.y = p.y + ny * side;
    car.angle = p.angle + angleOff;
    car.progress = dist;
    car.hint = p.index;
    car.vx = Math.cos(car.angle) * speed;
    car.vy = Math.sin(car.angle) * speed;
    car.lateral = side;
    car.offTrack = Math.abs(side) > 50;
    car.drifting = false;
    car.speedKmh = Math.abs(speed) * 0.32;
    car._lastAlong = p.index >= 0 ? track.dist[p.index] : 0;
  };
  const you = race.player;
  const mara = race.cars[0];
  const juno = race.cars[1];
  const vex = race.cars[2];
  const orin = race.cars[3];
  const kestrel = race.cars[4];
  const allSix = [you, mara, juno, vex, orin, kestrel];
  if (name === 'start') {
    race.state = 'countdown';
    race.countdownT = 1.05; // red light "1" showing
    race.raceTime = 0;
    // Full 3x2 grid under the gantry, player last on the back row.
    place(mara, -70, -30, 0);
    place(juno, -70, 30, 0);
    place(vex, -140, -30, 0);
    place(orin, -140, 30, 0);
    place(kestrel, -210, -30, 0);
    place(you, -210, 30, 0);
    for (const c of allSix) c.lap = 1;
  } else if (name === 'race') {
    race.state = 'racing';
    race.raceTime = 68.4;
    race.lapStart = 41.2;
    for (const c of allSix) c.lap = 2;
    you.bestLap = 41200;
    // A six-car pack strung down the back straight, one of them on a boost pad.
    place(you, total * 0.70, -8, 540);
    you.boostT = 0.9; // caught the pad: boost glow + speed
    place(mara, total * 0.70 + 95, 22, 545);
    place(juno, total * 0.70 - 150, -30, 520);
    place(vex, total * 0.70 + 260, 10, 530);
    place(orin, total * 0.70 - 320, 28, 515);
    place(kestrel, total * 0.70 + 430, -14, 535);
    race.message = '';
  } else if (name === 'battle') {
    race.state = 'racing';
    race.raceTime = 96.8;
    race.lapStart = 55.1;
    for (const c of allSix) c.lap = 2;
    you.bestLap = 41200;
    // Side by side through the hairpin, player drifting on the inside,
    // sparks flying off the curb; the rest of the field right behind.
    const d = total * 0.55;
    place(you, d, -30, 430, 0.22);
    you.drifting = true;
    you.speedKmh = 138;
    place(mara, d + 18, 24, 445, -0.05);
    place(juno, d - 190, -10, 460);
    place(vex, d + 320, 0, 470);
    place(orin, d - 360, 26, 450);
    place(kestrel, d - 540, -22, 440);
    race.message = '';
  } else if (name === 'finish') {
    race.state = 'finished';
    race.raceTime = 132.847;
    race.finishShown = true;
    const finishers = [
      [you, 132.847], [mara, 134.102], [juno, 135.94],
      [vex, 137.455], [orin, 138.902], [kestrel, 140.311],
    ];
    for (const [c, t] of finishers) {
      c.lap = 3;
      c.finished = true;
      c.finishTime = t;
    }
    you.bestLap = 40800;
    you.lastLapTime = 41300;
    place(you, TOTAL_LAPS * total + 60, -6, 560);
    place(mara, TOTAL_LAPS * total - 240, 20, 540);
    place(juno, TOTAL_LAPS * total - 520, -24, 520);
    place(vex, TOTAL_LAPS * total - 800, 8, 510);
    place(orin, TOTAL_LAPS * total - 1060, -18, 505);
    place(kestrel, TOTAL_LAPS * total - 1300, 22, 500);
    race.message = '';
  }
  return race;
}
