import { pointAt } from './track.js';
import { createCar } from './car.js';

export const TOTAL_LAPS = 3;

const ROSTER = [
  { name: 'MARA', color: '#2f7fe0', accent: '#bcd8ff', skill: 0.985 },
  { name: 'JUNO', color: '#37b24d', accent: '#c8f0cf', skill: 0.97 },
  { name: 'VEX', color: '#9b59d0', accent: '#e3c8ff', skill: 0.955 },
  { name: 'ORIN', color: '#f5c542', accent: '#fff3bf', skill: 0.94 },
  { name: 'KESTREL', color: '#22c8c8', accent: '#c2f5f5', skill: 0.925 },
  { name: 'YOU', color: '#ff7a1a', accent: '#ffd9b0', skill: 1.0 },
];

const GRID_BACK = [70, 70, 140, 140, 210, 210];
const GRID_SIDE = [-30, 30, -30, 30, -30, 30];

function gridSpot(track, slot) {
  const back = GRID_BACK[slot];
  const side = GRID_SIDE[slot];
  const d = (track.total - back + track.total) % track.total;
  const p = pointAt(track, d);
  return {
    x: p.x + p.nx * side,
    y: p.y + p.ny * side,
    angle: p.angle,
    progress: d,
    raceDist: -back,
  };
}

export function createRace(track) {
  const cars = ROSTER.map((r, i) => {
    const spot = gridSpot(track, i);
    return createCar({
      name: r.name,
      color: r.color,
      accent: r.accent,
      isPlayer: r.name === 'YOU',
      x: spot.x,
      y: spot.y,
      angle: spot.angle,
      lineOffset: GRID_SIDE[i],
      aiSkill: r.skill,
      progress: spot.progress,
      raceDist: spot.raceDist,
    });
  });
  const player = cars.find((c) => c.isPlayer);
  return {
    track,
    cars,
    player,
    state: 'title',
    countdown: 0,
    raceTime: 0,
    message: '',
    messageT: 0,
    results: [],
  };
}

export function startCountdown(race) {
  race.state = 'countdown';
  race.countdown = 3.4;
  race.raceTime = 0;
  race.message = '';
  race.messageT = 0;
  for (const car of race.cars) {
    car.lap = 1;
    car.lapStart = 0;
    car.finished = false;
    car.finishTime = null;
    car.lastLapTime = null;
    car.bestLap = null;
  }
}

export function showMessage(race, text, seconds) {
  race.message = text;
  race.messageT = seconds;
}

function wrapDelta(delta, total) {
  let v = delta;
  while (v > total / 2) v -= total;
  while (v < -total / 2) v += total;
  return v;
}

export function positions(race) {
  return [...race.cars].sort((a, b) => b.raceDist - a.raceDist);
}

export function playerPosition(race) {
  return positions(race).indexOf(race.player) + 1;
}

export function updateRace(race, dt) {
  if (race.messageT > 0) {
    race.messageT -= dt;
    if (race.messageT <= 0) race.message = '';
  }
  if (race.state === 'countdown') {
    race.countdown -= dt;
    if (race.countdown <= 0) {
      race.state = 'racing';
      race.raceTime = 0;
      showMessage(race, 'GO!', 1.0);
    }
    return;
  }
  if (race.state !== 'racing' && race.state !== 'finished') return;

  race.raceTime += dt;

  const total = race.track.total;
  for (const car of race.cars) {
    if (car.finished) continue;
    const delta = wrapDelta(car.progress - car.prevProgress, total);
    car.raceDist += delta;
    car.prevProgress = car.progress;
    const lap = Math.max(1, Math.floor(car.raceDist / total) + 1);
    if (lap !== car.lap) {
      if (car.isPlayer && race.state === 'racing') {
        const lapTime = race.raceTime - car.lapStart;
        car.lastLapTime = lapTime;
        if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
        car.lapStart = race.raceTime;
        if (lap === TOTAL_LAPS) showMessage(race, 'FINAL LAP', 2.0);
        else if (lap <= TOTAL_LAPS) showMessage(race, 'LAP ' + lap + '/' + TOTAL_LAPS, 2.0);
      }
      car.lap = lap;
    }
    if (car.raceDist >= TOTAL_LAPS * total) {
      car.finished = true;
      car.finishTime = race.raceTime;
      car.raceDist = TOTAL_LAPS * total + 100000 - car.finishTime * 100;
      race.results.push(car);
      if (car.isPlayer && race.state === 'racing') {
        race.state = 'finished';
      }
    }
  }
}

function placeOnTrack(race, car, frac, lateral, angleBoost) {
  const total = race.track.total;
  const d = frac * total;
  const p = pointAt(race.track, d);
  car.x = p.x + p.nx * lateral;
  car.y = p.y + p.ny * lateral;
  car.angle = p.angle + (angleBoost || 0);
  car.progress = d;
  car.prevProgress = d;
  car.hint = 0;
  car.vx = 0;
  car.vy = 0;
  car.drifting = false;
  car.offTrack = false;
  car.boostT = 0;
}

export function poseShot(race, name) {
  const total = race.track.total;
  if (name === 'start') {
    race.cars.forEach((car, i) => {
      const spot = gridSpot(race.track, i);
      car.x = spot.x;
      car.y = spot.y;
      car.angle = spot.angle;
      car.progress = spot.progress;
      car.prevProgress = spot.progress;
      car.raceDist = spot.raceDist;
      car.lap = 1;
      car.finished = false;
      car.finishTime = null;
      car.lastLapTime = null;
      car.bestLap = null;
      car.lapStart = 0;
      car.vx = 0;
      car.vy = 0;
      car.drifting = false;
      car.speedKmh = 0;
    });
    race.state = 'countdown';
    race.countdown = 1.0;
    race.raceTime = 0;
    race.message = '';
    race.messageT = 0;
    return;
  }
  if (name === 'race') {
    race.state = 'racing';
    race.raceTime = 68.4;
    race.message = '';
    race.messageT = 0;
    const gaps = [0, -38, -72, -105, -140, -178];
    const sides = [18, -22, 24, -14, 28, -26];
    race.cars.forEach((car, i) => {
      const frac = 0.44 + gaps[i] / total;
      placeOnTrack(race, car, frac, sides[i], 0);
      car.lap = 2;
      car.raceDist = total + frac * total;
      car.prevProgress = car.progress;
      car.lapStart = 36.1;
      car.lastLapTime = 32.3;
      car.bestLap = 31.2;
      car.speedKmh = 150 + (5 - i) * 12;
    });
    return;
  }
  if (name === 'battle') {
    race.state = 'racing';
    race.raceTime = 96.8;
    race.message = '';
    race.messageT = 0;
    const hairpin = 0.55;
    const pNow = pointAt(race.track, hairpin * total);
    const pAhead = pointAt(race.track, hairpin * total + 70);
    let ix = Math.cos(pAhead.angle) - Math.cos(pNow.angle);
    let iy = Math.sin(pAhead.angle) - Math.sin(pNow.angle);
    const il = Math.hypot(ix, iy) || 1;
    ix /= il;
    iy /= il;
    const order = ['MARA', 'JUNO', 'VEX', 'ORIN', 'KESTREL', 'YOU'];
    const byName = {};
    for (const car of race.cars) byName[car.name] = car;
    const backMarks = [0, -46, -95, -150, -210, -260];
    order.forEach((n, i) => {
      const car = byName[n];
      if (n === 'YOU') {
        car.x = pNow.x + ix * 26;
        car.y = pNow.y + iy * 26;
        car.angle = pNow.angle + 0.38;
        car.drifting = true;
        car.steerVis = -0.8;
        car.speedKmh = 186;
      } else if (n === 'MARA') {
        car.x = pNow.x - ix * 24;
        car.y = pNow.y - iy * 24;
        car.angle = pNow.angle - 0.1;
        car.drifting = false;
        car.speedKmh = 178;
      } else {
        const d = (hairpin * total + backMarks[i]) % total;
        const pp = pointAt(race.track, d);
        car.x = pp.x + pp.nx * (i % 2 === 0 ? 20 : -20);
        car.y = pp.y + pp.ny * (i % 2 === 0 ? 20 : -20);
        car.angle = pp.angle;
        car.drifting = false;
        car.speedKmh = 150 + i * 4;
      }
      car.progress = hairpin * total + (n === 'YOU' || n === 'MARA' ? 0 : backMarks[i]);
      car.prevProgress = car.progress;
      car.raceDist = total + car.progress;
      car.lap = 2;
      car.lapStart = 62.4;
      car.lastLapTime = 31.8;
      car.bestLap = 30.9;
    });
    return;
  }
  if (name === 'finish') {
    const finishOrder = [
      ['YOU', 132.847],
      ['MARA', 134.102],
      ['JUNO', 135.94],
      ['VEX', 137.455],
      ['ORIN', 138.902],
      ['KESTREL', 140.311],
    ];
    race.state = 'finished';
    race.raceTime = 140.311;
    race.message = '';
    race.messageT = 0;
    race.results = [];
    const byName = {};
    for (const car of race.cars) byName[car.name] = car;
    finishOrder.forEach(([n, t], i) => {
      const car = byName[n];
      const past = 340 - i * 52;
      placeOnTrack(race, car, past / total, i % 2 === 0 ? 16 : -18, 0);
      car.lap = 3;
      car.raceDist = TOTAL_LAPS * total + past;
      car.prevProgress = car.progress;
      car.finished = true;
      car.finishTime = t;
      car.bestLap = 30.9;
      car.lastLapTime = 31.4;
      car.speedKmh = 0;
      race.results.push(car);
    });
  }
}
