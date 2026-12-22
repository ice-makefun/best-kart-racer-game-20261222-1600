// Lantern Bay GP — race director: state, input, physics step, items,
// collisions, banners and the staged screenshot scenes. The driving
// model is arcade (s, d) track space: steering moves you across the
// asphalt, bends push you wide, drifting charges a mini-turbo.

import {
  TRACK_LENGTH, ROAD_HALF, START_S, LAPS, ITEM_ROWS, BOOST_PADS,
  wrapS, deltaS, posAt, rowS, curvatureAt,
} from './track.js';
import {
  ITEMS, makeRacers, playerOf, standings, refreshPositions,
  topSpeed, hitHazard, advance, aiTargetSpeed, aiTargetD, rollItem,
} from './karts.js';
import { draw, BUTTONS, W, H } from './render.js';
import { initAudio, updateAudio, sfx, setMuted, isMuted } from './audio.js';
import { runSelftest } from './selftest.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const DIFFICULTIES = [
  { name: 'CHILL 🌙', factor: 0.93 },
  { name: 'SPICY 🌶', factor: 1.0 },
  { name: 'EXTRA HOT 🔥', factor: 1.045 },
];

const state = {
  phase: 'title', paused: false, time: 0, raceTime: 0, countdown: 0,
  totalLaps: LAPS, racers: makeRacers(), boxes: [], hazards: [],
  particles: [], skids: [], banner: null, shake: 0, hover: null,
  difficulty: 1, difficultyName: DIFFICULTIES[1].name, camAngle: 0,
  lastCountBeep: 99, goTimer: 0, shotMode: null,
};
const player = () => playerOf(state.racers);
const keys = new Set();
let mouseSteer = 0;

function resetBoxes() {
  state.boxes = [];
  for (const frac of ITEM_ROWS) {
    for (const d of [-64, -32, 0, 32, 64]) {
      state.boxes.push({ s: rowS(frac), d, respawn: 0 });
    }
  }
}
resetBoxes();

function banner(text, sub = '', color = '#ffe066', seconds = 2.2) {
  state.banner = { text, sub, color, timer: seconds };
}

function burst(x, y, color, count = 16, speed = 130) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2, v = speed * (0.35 + Math.random());
    state.particles.push({
      kind: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      r: 4 + Math.random() * 6, color, life: 0.55, maxLife: 0.55, alpha: 0.8,
    });
  }
}

function confetti(x, y, count = 90) {
  const colors = ['#ffc93c', '#ff5a7a', '#54d8ff', '#5dff8a', '#ff8a3c', '#ffffff'];
  for (let i = 0; i < count; i++) {
    state.particles.push({
      kind: 'confetti', x: x + (Math.random() - 0.5) * 420,
      y: y + (Math.random() - 0.5) * 160,
      vx: (Math.random() - 0.5) * 90, vy: 40 + Math.random() * 90,
      rot: Math.random() * 6, color: colors[i % colors.length],
      life: 2.4, maxLife: 2.4, alpha: 0.95, r: 6,
    });
  }
}

export function startRace() {
  state.racers = makeRacers();
  state.hazards = []; state.particles = []; state.skids = [];
  resetBoxes();
  state.raceTime = 0; state.countdown = 3.2; state.lastCountBeep = 99;
  state.phase = 'countdown'; state.paused = false; state.banner = null;
  refreshPositions(state.racers);
}

function useItem(kart) {
  if (!kart.item || kart.spin > 0) return;
  const item = kart.item;
  kart.item = null;
  const p = posAt(kart.s, kart.d);
  if (item === 'boost') {
    kart.boost = Math.max(kart.boost, 1.7);
    if (kart.player) { sfx.boost(); banner('» SAMBAL BOOST!', '', '#ffb03c', 1.1); }
    burst(p.x, p.y, '#ff7a2d', 18, 170);
  } else if (item === 'shield') {
    kart.shield = 9;
    if (kart.player) { sfx.shield(); banner('○ BUBBLE SHIELD!', '', '#54d8ff', 1.1); }
  } else if (item === 'star') {
    kart.star = 6.5;
    if (kart.player) { sfx.star(); banner('★ LANTERN STAR!', 'Untouchable — smash through!', '#ffc93c', 1.4); }
    burst(p.x, p.y, '#ffc93c', 26, 200);
  } else if (item === 'coconut') {
    state.hazards.push({
      s: wrapS(kart.s - 78), d: kart.d, owner: kart.name, grace: 1.2, life: 26,
    });
    if (kart.player) { sfx.drop(); banner('● COCONUT DROPPED!', '', '#e8b07a', 1.0); }
  }
}

function pickupCheck(kart) {
  if (kart.item || kart.roulette > 0 || kart.finished) return;
  for (const box of state.boxes) {
    if (box.respawn > 0) continue;
    if (Math.abs(deltaS(kart.s, box.s)) < 44 && Math.abs(kart.d - box.d) < 44) {
      box.respawn = 6;
      kart.roulette = 0.75;
      const p = posAt(box.s, box.d);
      burst(p.x, p.y, '#54d8ff', 14, 140);
      if (kart.player) sfx.pickup();
      return;
    }
  }
}

function hazardCheck(kart) {
  if (kart.finished) return;
  for (let i = state.hazards.length - 1; i >= 0; i--) {
    const hz = state.hazards[i];
    if (hz.owner === kart.name && hz.grace > 0) continue;
    if (Math.abs(deltaS(kart.s, hz.s)) < 40 && Math.abs(kart.d - hz.d) < 40) {
      state.hazards.splice(i, 1);
      const result = hitHazard(kart);
      const p = posAt(kart.s, kart.d);
      if (result === 'spin') {
        burst(p.x, p.y, '#c98a4b', 20, 160);
        if (kart.player) { sfx.spin(); state.shake = 0.7; banner('● SPIN OUT!', '', '#ff8a7a', 1.2); }
      } else if (result === 'blocked') {
        burst(p.x, p.y, '#54d8ff', 18, 150);
        if (kart.player) { sfx.blocked(); banner('○ SHIELD POPPED IT!', '', '#54d8ff', 1.1); }
      }
      return;
    }
  }
}

function boostPadCheck(kart) {
  if (kart.finished) return;
  for (const pad of BOOST_PADS) {
    if (Math.abs(deltaS(kart.s, rowS(pad.frac))) < 52 && Math.abs(kart.d - pad.d) < 48) {
      if (kart.boost < 0.85) {
        kart.boost = 0.95;
        if (kart.player) sfx.boost();
      }
    }
  }
}

function tickTimers(kart, dt) {
  for (const key of ['boost', 'shield', 'star', 'spin', 'bumpCool']) {
    if (kart[key] > 0) kart[key] = Math.max(0, kart[key] - dt);
  }
  if (kart.roulette > 0) {
    kart.roulette -= dt;
    if (kart.roulette <= 0) {
      kart.item = rollItem(kart.position);
      if (kart.player) {
        banner(`${ITEMS[kart.item].icon} ${ITEMS[kart.item].name}!`,
          'SPACE to use it', '#ffffff', 1.3);
      }
    }
  }
}

function stepPlayer(dt) {
  const kart = player();
  const steer = Math.max(-1, Math.min(1,
    (keys.has('left') ? -1 : 0) + (keys.has('right') ? 1 : 0) + mouseSteer));
  const throttle = keys.has('up') || mouseSteer !== 0;
  const braking = keys.has('down');
  const drifting = keys.has('drift') && steer !== 0 && kart.speed > 240 && kart.spin <= 0;
  const top = topSpeed(kart);

  if (kart.spin > 0) {
    kart.speed = Math.max(40, kart.speed - 520 * dt);
    kart.yaw += dt * 11;
  } else {
    if (throttle) kart.speed += 300 * dt * (1 - kart.speed / (top * 1.25));
    else kart.speed -= 130 * dt;
    if (braking) kart.speed -= 460 * dt;
    if (kart.speed > top) kart.speed = Math.max(top, kart.speed - 340 * dt);
    kart.speed = Math.max(0, Math.min(640, kart.speed));

    // Steering across the asphalt; bends throw the kart wide.
    const steerPower = (150 + kart.speed * 0.42) * (drifting ? 1.45 : 1);
    kart.dVel += steer * steerPower * dt * 3.2;
    kart.dVel -= curvatureAt(kart.s) * kart.speed * kart.speed * 0.055 * dt * 10;
    kart.dVel *= Math.pow(0.0018, dt); // lateral grip
    kart.d += kart.dVel * dt;

    if (drifting) {
      if (kart.driftDir !== steer) { kart.drift = 0; kart.driftDir = steer; }
      kart.drift += dt;
      kart.yaw += ((steer * 0.52) - kart.yaw) * Math.min(1, dt * 9);
      const p = posAt(kart.s, kart.d);
      state.particles.push({
        kind: 'smoke', x: p.x - p.tx * 34, y: p.y - p.ty * 34,
        vx: -p.tx * 40 + (Math.random() - 0.5) * 40,
        vy: -p.ty * 40 + (Math.random() - 0.5) * 40,
        r: 10 + Math.random() * 8,
        color: kart.drift >= 0.85 ? '#54d8ff' : '#e8e4da',
        life: 0.6, maxLife: 0.6, alpha: 0.5,
      });
      state.skids.push({
        x1: p.x - p.tx * 30 - p.nx * 24, y1: p.y - p.ty * 30 - p.ny * 24,
        x2: p.x - p.tx * 44 - p.nx * 24, y2: p.y - p.ty * 44 - p.ny * 24, life: 2.6,
      });
      state.skids.push({
        x1: p.x - p.tx * 30 + p.nx * 24, y1: p.y - p.ty * 30 + p.ny * 24,
        x2: p.x - p.tx * 44 + p.nx * 24, y2: p.y - p.ty * 44 + p.ny * 24, life: 2.6,
      });
    } else {
      if (kart.drift >= 0.85 && kart.spin <= 0) {
        kart.boost = Math.max(kart.boost, 0.85);
        sfx.boost();
        banner('» MINI-TURBO!', '', '#54d8ff', 0.9);
      }
      kart.drift = 0; kart.driftDir = 0;
      kart.yaw += ((steer * 0.20) - kart.yaw) * Math.min(1, dt * 8);
    }
  }

  // Soft lantern fence at the edge of the grass.
  if (Math.abs(kart.d) > ROAD_HALF + 74) {
    kart.d = Math.sign(kart.d) * (ROAD_HALF + 74);
    kart.dVel *= -0.25;
    if (kart.speed > 300) { kart.speed *= 0.82; state.shake = Math.max(state.shake, 0.35); sfx.bump(); }
  }
  if (Math.abs(kart.d) > ROAD_HALF + 8 && kart.speed > 120 && Math.random() < 0.5) {
    const p = posAt(kart.s, kart.d);
    state.particles.push({
      kind: 'smoke', x: p.x, y: p.y, vx: (Math.random() - 0.5) * 60,
      vy: (Math.random() - 0.5) * 60, r: 8, color: '#7ac74f',
      life: 0.45, maxLife: 0.45, alpha: 0.55,
    });
  }
  return drifting;
}

function stepAI(kart, dt) {
  const diff = DIFFICULTIES[state.difficulty].factor;
  const target = aiTargetSpeed(kart, player(), diff);
  if (kart.spin > 0) {
    kart.speed = Math.max(40, kart.speed - 520 * dt);
    kart.yaw += dt * 11;
  } else {
    const rate = kart.speed < target ? 235 : 420;
    kart.speed += Math.max(-rate * dt, Math.min(rate * dt, target - kart.speed));
    const dTarget = aiTargetD(kart, state.raceTime);
    kart.d += Math.max(-190 * dt, Math.min(190 * dt, (dTarget - kart.d) * dt * 2.4));
    kart.yaw += (((dTarget - kart.d) * 0.004) - kart.yaw) * Math.min(1, dt * 5);
    // Rivals use what they pick up, after a human-ish pause.
    if (kart.item) {
      kart.itemTimer -= dt;
      if (kart.itemTimer <= 0) { useItem(kart); kart.itemTimer = 2.5 + Math.random() * 3; }
    }
  }
  kart.d = Math.max(-ROAD_HALF - 40, Math.min(ROAD_HALF + 40, kart.d));
}

function collisions() {
  const racers = state.racers;
  for (let i = 0; i < racers.length; i++) {
    for (let j = i + 1; j < racers.length; j++) {
      const a = racers[i], b = racers[j];
      const ds = deltaS(a.s, b.s), dd = b.d - a.d;
      if (Math.abs(ds) < 62 && Math.abs(dd) < 56) {
        // Lantern Star smashes through; shield holds its line.
        if (a.star > 0 && b.spin <= 0 && b.shield <= 0) { b.spin = 1.0; continue; }
        if (b.star > 0 && a.spin <= 0 && a.shield <= 0) { a.spin = 1.0; continue; }
        const push = (56 - Math.abs(dd)) / 2 * (dd >= 0 ? 1 : -1);
        a.d -= push * 0.7; b.d += push * 0.7;
        const faster = a.speed > b.speed ? a : b;
        const slower = faster === a ? b : a;
        if (Math.abs(ds) < 40) {
          faster.speed = Math.max(slower.speed, faster.speed - 26);
        }
        if ((a.player || b.player) && player().bumpCool <= 0) {
          player().bumpCool = 0.5;
          state.shake = Math.max(state.shake, 0.3);
          sfx.bump();
        }
      }
    }
  }
}

function onLapEvent(kart, event) {
  if (!event) return;
  if (kart.player) {
    if (event === 'final-lap') { sfx.lap(true); banner('★ FINAL LAP!', 'Bring it home!', '#ffe066', 2.0); }
    else if (event === 'lap') {
      sfx.lap(false);
      banner(`LAP ${kart.lap + 1} / ${state.totalLaps}`,
        `last lap ${kart.lastLap ? kart.lastLap.toFixed(1) + 's' : ''}`, '#ffffff', 1.6);
    } else if (event === 'finish') {
      refreshPositions(state.racers);
      state.phase = 'finish';
      const won = kart.position === 1;
      sfx.finish(won);
      const p = posAt(kart.s, kart.d);
      confetti(p.x, p.y, won ? 130 : 60);
      banner(won ? '★ FIRST ACROSS THE LINE!' : `FINISHED ${kart.position}${['st','nd','rd'][kart.position - 1] || 'th'}!`,
        '', won ? '#ffe066' : '#ffffff', 2.6);
    }
  }
}

function stepRace(dt) {
  state.raceTime += dt;
  const drifting = stepPlayer(dt);
  for (const kart of state.racers) {
    if (!kart.player) stepAI(kart, dt);
    tickTimers(kart, dt);
    const event = advance(kart, dt, state.raceTime, state.totalLaps);
    onLapEvent(kart, event);
    pickupCheck(kart);
    hazardCheck(kart);
    boostPadCheck(kart);
    if (kart.star > 0 && Math.random() < 0.65) {
      const p = posAt(kart.s, kart.d);
      state.particles.push({
        kind: 'spark', x: p.x, y: p.y, vx: (Math.random() - 0.5) * 70,
        vy: (Math.random() - 0.5) * 70, r: 6, color: '#ffc93c',
        life: 0.5, maxLife: 0.5, alpha: 0.85,
      });
    }
  }
  collisions();
  refreshPositions(state.racers);
  return drifting;
}

function stepAmbient(dt) {
  for (const box of state.boxes) if (box.respawn > 0) box.respawn -= dt;
  for (let i = state.hazards.length - 1; i >= 0; i--) {
    state.hazards[i].grace -= dt;
    state.hazards[i].life -= dt;
    if (state.hazards[i].life <= 0) state.hazards.splice(i, 1);
  }
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const pt = state.particles[i];
    pt.life -= dt;
    pt.x += pt.vx * dt; pt.y += pt.vy * dt;
    if (pt.kind === 'confetti') { pt.rot += dt * 6; pt.vy += 30 * dt; }
    if (pt.life <= 0) state.particles.splice(i, 1);
  }
  for (let i = state.skids.length - 1; i >= 0; i--) {
    state.skids[i].life -= dt;
    if (state.skids[i].life <= 0) state.skids.splice(i, 1);
  }
  if (state.banner) state.banner.timer -= dt;
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 1.8);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  state.time += dt;
  let drifting = false;

  if (!state.paused && !state.shotMode) {
    if (state.phase === 'countdown') {
      state.countdown -= dt;
      const beep = Math.ceil(state.countdown - 0.4);
      if (beep !== state.lastCountBeep && beep >= 0 && beep <= 3) {
        state.lastCountBeep = beep;
        sfx.count(beep === 0);
      }
      // Launch revs: holding drive through the countdown is fine.
      if (state.countdown <= 0) {
        state.phase = 'race';
        banner('GO!', '', '#5dff8a', 1.0);
      }
    } else if (state.phase === 'race' || state.phase === 'finish') {
      drifting = stepRace(dt);
      if (state.phase === 'finish') {
        // Player cruises past the line while results settle.
        const kart = player();
        kart.speed = Math.max(150, kart.speed - 90 * dt);
      }
    }
    stepAmbient(dt);
  }
  const kart = player();
  updateAudio(dt, Math.abs(kart.speed) / 620,
    state.phase === 'race' || state.phase === 'countdown', drifting);
  draw(ctx, state);
  requestAnimationFrame(frame);
}

// ---- input -------------------------------------------------------------------

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ShiftLeft: 'drift', ShiftRight: 'drift',
};
window.addEventListener('keydown', e => {
  initAudio();
  if (KEYMAP[e.code]) { keys.add(KEYMAP[e.code]); e.preventDefault(); }
  if (e.repeat) return;
  if (e.code === 'Space' || e.code === 'KeyE') {
    e.preventDefault();
    if (state.phase === 'race') useItem(player());
    else if (state.phase === 'title') startRace();
  }
  if (e.code === 'Enter') {
    if (state.phase === 'title' || state.phase === 'finish') startRace();
  }
  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (state.phase === 'race' || state.phase === 'countdown') state.paused = !state.paused;
  }
  if (e.code === 'KeyM') setMuted(!isMuted());
  if (e.code === 'KeyR' && state.phase !== 'title') startRace();
});
window.addEventListener('keyup', e => {
  if (KEYMAP[e.code]) keys.delete(KEYMAP[e.code]);
});

function canvasPoint(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - rect.left) * (W / rect.width),
    y: (e.clientY - rect.top) * (H / rect.height),
  };
}
const inRect = (p, r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;

canvas.addEventListener('pointermove', e => {
  const p = canvasPoint(e);
  state.hover = inRect(p, BUTTONS.start) ? 'start'
    : inRect(p, BUTTONS.again) ? 'again' : null;
  if (mouseSteer !== 0) mouseSteer = p.x < W / 2 ? -1 : 1;
});
canvas.addEventListener('pointerdown', e => {
  initAudio();
  const p = canvasPoint(e);
  if (state.phase === 'title') {
    if (inRect(p, BUTTONS.start)) { sfx.click(); startRace(); }
    else if (inRect(p, BUTTONS.difficulty)) {
      state.difficulty = (state.difficulty + 1) % DIFFICULTIES.length;
      state.difficultyName = DIFFICULTIES[state.difficulty].name;
      sfx.click();
    }
    return;
  }
  if (state.phase === 'finish' && inRect(p, BUTTONS.again)) { sfx.click(); startRace(); return; }
  if (state.phase === 'race' && inRect(p, BUTTONS.item)) { useItem(player()); return; }
  if (state.phase === 'race' || state.phase === 'countdown') {
    mouseSteer = p.x < W / 2 ? -1 : 1;
    keys.add('up');
  }
});
const releaseMouse = () => { if (mouseSteer !== 0) keys.delete('up'); mouseSteer = 0; };
window.addEventListener('blur', () => { keys.clear(); mouseSteer = 0; });
canvas.addEventListener('pointerup', releaseMouse);
canvas.addEventListener('pointerleave', releaseMouse);

// ---- staged screenshot scenes --------------------------------------------------
// ?shot=cover|grid|items|finish freezes a real race moment so the entry
// screenshots are honest renders of the game's own code.

function place(kart, frac, d, lap, speed) {
  kart.s = wrapS(START_S + frac * TRACK_LENGTH);
  kart.d = d; kart.lap = lap; kart.started = true; kart.speed = speed; kart.yaw = 0;
}

function stageShot(mode) {
  state.shotMode = mode;
  state.racers = makeRacers();
  resetBoxes(); state.hazards = []; state.particles = []; state.skids = [];
  const me = player();
  const byName = name => state.racers.find(k => k.name === name);

  if (mode === 'grid') {
    state.phase = 'countdown'; state.countdown = 1.6; state.raceTime = 0;
    refreshPositions(state.racers);
    return;
  }
  state.phase = 'race';

  if (mode === 'cover') {
    // Mid-drift through the market bend, rival alongside, item row ahead.
    state.raceTime = 38.4;
    place(me, 0.905, -18, 1, 512);
    me.item = 'boost'; me.drift = 0.92; me.yaw = -0.5; me.bestLap = 31.8;
    place(byName('MINA'), 0.901, 48, 1, 498);
    place(byName('BIMO'), 0.894, -58, 1, 505);
    place(byName('SARI'), 0.926, 6, 1, 490);
    place(byName('JOKO'), 0.878, 30, 1, 486);
    place(byName('RANI'), 0.862, -34, 1, 480);
    place(byName('DIMAS'), 0.848, 52, 1, 472);
    place(byName('TIA'), 0.834, -8, 1, 466);
    banner('» DRIFT!', '', '#54d8ff', 9);
    const p = posAt(me.s, me.d);
    for (let i = 0; i < 34; i++) {
      state.particles.push({
        kind: 'smoke',
        x: p.x - p.tx * (26 + i * 6) + p.nx * 30 + (Math.random() - 0.5) * 30,
        y: p.y - p.ty * (26 + i * 6) + p.ny * 30 + (Math.random() - 0.5) * 30,
        vx: 0, vy: 0, r: 13 + i * 0.7,
        color: i < 9 ? '#54d8ff' : '#e8e4da',
        life: 0.6, maxLife: 0.6, alpha: 0.8,
      });
    }
    for (let i = 0; i < 9; i++) {
      const q = posAt(me.s - i * 26, me.d + i * 3);
      state.skids.push({
        x1: q.x - q.nx * 24, y1: q.y - q.ny * 24,
        x2: q.x - q.tx * 26 - q.nx * 24, y2: q.y - q.ty * 26 - q.ny * 24, life: 3,
      });
      state.skids.push({
        x1: q.x + q.nx * 24, y1: q.y + q.ny * 24,
        x2: q.x - q.tx * 26 + q.nx * 24, y2: q.y - q.ty * 26 + q.ny * 24, life: 3,
      });
    }
  } else if (mode === 'items') {
    // Star power through the item row, coconut slick waiting behind.
    state.raceTime = 57.2;
    place(me, 0.565, 10, 1, 548);
    me.star = 5.2; me.item = 'coconut'; me.bestLap = 30.9;
    place(byName('MINA'), 0.578, -46, 1, 502);
    byName('MINA').shield = 6;
    place(byName('BIMO'), 0.552, 56, 1, 495);
    place(byName('SARI'), 0.538, -20, 1, 488);
    place(byName('JOKO'), 0.522, 34, 1, 481);
    place(byName('RANI'), 0.506, -52, 1, 474);
    place(byName('DIMAS'), 0.492, 12, 1, 468);
    place(byName('TIA'), 0.478, -30, 1, 461);
    state.hazards.push({ s: wrapS(me.s - 190), d: -28, owner: 'SARI', grace: 0, life: 20 });
    state.hazards.push({ s: wrapS(me.s + 330), d: 38, owner: 'MINA', grace: 0, life: 20 });
    banner('★ LANTERN STAR!', 'Untouchable — smash through!', '#ffc93c', 9);
    const p = posAt(me.s, me.d);
    burst(p.x, p.y, '#ffc93c', 30, 210);
    for (const pt of state.particles) { pt.life = pt.maxLife; }
  } else if (mode === 'finish') {
    // First across the line under the gantry, confetti falling.
    state.raceTime = 94.6;
    place(me, 0.012, -6, 3, 520);
    me.finished = true; me.finishTime = 94.6; me.bestLap = 30.4; me.boost = 0.8;
    const order = ['MINA', 'BIMO', 'SARI', 'JOKO', 'RANI', 'DIMAS', 'TIA'];
    order.forEach((name, i) => {
      const kart = byName(name);
      place(kart, 0.985 - i * 0.016, i % 2 ? 42 : -44, 2, 492 - i * 6);
    });
    banner('★ FIRST ACROSS THE LINE!', 'Lantern Bay champion!', '#ffe066', 9);
    const p = posAt(me.s, me.d);
    confetti(p.x, p.y, 120);
  }
  refreshPositions(state.racers);
  if (mode === 'finish') me.position = 1;
}

// ---- boot ----------------------------------------------------------------------

const params = new URLSearchParams(location.search);
if (params.has('selftest')) {
  window.__selftest = runSelftest();
  state.phase = 'title';
} else if (params.has('shot')) {
  stageShot(params.get('shot'));
}
window.__game = { state, startRace, useItem: () => useItem(player()), player, standings };
requestAnimationFrame(frame);
