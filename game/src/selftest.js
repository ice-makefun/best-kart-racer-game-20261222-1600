// Built-in proof for Lantern Bay GP (?selftest=1): track geometry, lap
// counting, item rules, hazard outcomes, AI pace and standings — each
// check exercises the same code the race runs.

import {
  TRACK_LENGTH, START_S, LAPS, posAt, wrapS, deltaS, progressOf, rowS, ITEM_ROWS,
} from './track.js';
import {
  makeRacers, playerOf, standings, refreshPositions, topSpeed,
  hitHazard, advance, aiTargetSpeed, aiTargetD, rollItem,
} from './karts.js';

export function runSelftest() {
  const results = [];
  const check = (name, ok) => results.push({ name, ok: !!ok });
  const near = (a, b, eps) => Math.abs(a - b) <= eps;

  check('track is a closed loop of sane length',
    TRACK_LENGTH > 5200 && TRACK_LENGTH < 8600);
  const a = posAt(START_S, 0), b = posAt(START_S + TRACK_LENGTH, 0);
  check('posAt wraps exactly after one lap',
    near(a.x, b.x, 0.001) && near(a.y, b.y, 0.001));
  check('lateral offset moves karts sideways, not forward',
    near(Math.hypot(posAt(START_S, 50).x - a.x, posAt(START_S, 50).y - a.y), 50, 0.5));
  check('deltaS takes the short way across the line',
    deltaS(START_S - 30, START_S + 40) === 70 || near(deltaS(START_S - 30, START_S + 40), 70, 1));
  check('every item row sits on the circuit',
    ITEM_ROWS.every(f => rowS(f) >= 0 && rowS(f) < TRACK_LENGTH));

  const racers = makeRacers();
  const me = playerOf(racers);
  check('eight karts on the grid, player sixth',
    racers.length === 8 && me.slot === 5);
  check('grid slots sit behind the start line',
    racers.every(k => progressOf(k) < 0));
  refreshPositions(racers);
  check('pole position leads before the lights', racers[0].position === 1);

  // Lap counting: cross the line three times at racing speed.
  const runner = { ...me, s: wrapS(START_S - 40), d: 0, speed: 400, lap: 0,
                   started: false, lapStart: 0, bestLap: null, lastLap: null, finished: false };
  let event = advance(runner, 0.2, 1, LAPS);
  check('first crossing only starts the clock', event === 'start' && runner.lap === 0);
  runner.s = wrapS(START_S - 40);
  event = advance(runner, 0.2, 32, LAPS);
  check('crossing after a full lap starts lap two', event === 'lap' && runner.lap === 1);
  runner.s = wrapS(START_S - 40);
  event = advance(runner, 0.2, 63, LAPS);
  check('next crossing calls the final lap', event === 'final-lap' && runner.lap === LAPS - 1);
  check('best lap is tracked', runner.bestLap !== null && runner.bestLap <= 31);
  runner.s = wrapS(START_S - 40);
  event = advance(runner, 0.2, 93, LAPS);
  check('final crossing finishes the race', event === 'finish' && runner.finished && runner.lap === LAPS);
  check('progress passes the half-lap mark without wrapping',
    progressOf({ s: wrapS(START_S + TRACK_LENGTH * 0.75), lap: 1, started: true }) >
    progressOf({ s: wrapS(START_S + TRACK_LENGTH * 0.25), lap: 1, started: true }));

  // Items: leaders defend, tail-enders get fireworks.
  const fixed = v => () => v;
  check('leader rolls a defensive item', ['shield', 'coconut'].includes(rollItem(1, fixed(0.1))));
  check('last place can roll the Lantern Star', rollItem(8, fixed(0.55)) === 'star');
  check('midfield rolls mostly boosts', rollItem(4, fixed(0.2)) === 'boost');

  // Hazards: coconut vs shield, star and bare kart.
  const bare = { shield: 0, star: 0, spin: 0, boost: 1 };
  check('bare kart spins on a coconut', hitHazard(bare) === 'spin' && bare.spin > 0 && bare.boost === 0);
  const shielded = { shield: 5, star: 0, spin: 0, boost: 0 };
  check('bubble shield pops the coconut', hitHazard(shielded) === 'blocked' && shielded.shield === 0);
  const starred = { shield: 0, star: 4, spin: 0, boost: 0 };
  check('lantern star ignores the coconut', hitHazard(starred) === 'ignored' && starred.spin === 0);

  // Speed model.
  const kart = { ...me, d: 0, boost: 0, star: 0, spin: 0 };
  check('boost raises top speed', topSpeed({ ...kart, boost: 1 }) > topSpeed(kart) + 100);
  check('grass caps top speed hard', topSpeed({ ...kart, d: 150 }) < 240);
  check('spin caps top speed to a crawl', topSpeed({ ...kart, spin: 1 }) <= 60);

  // AI pace: brakes for bends, rubber-bands toward the player.
  const rival = racers[1];
  rival.s = wrapS(START_S + TRACK_LENGTH * 0.3); rival.d = 0; rival.lap = 1;
  me.s = wrapS(START_S + TRACK_LENGTH * 0.3); me.lap = 1;
  const evenPace = aiTargetSpeed(rival, me, 1);
  me.s = wrapS(me.s + 1400);
  check('rival speeds up when the player escapes', aiTargetSpeed(rival, me, 1) > evenPace);
  me.s = wrapS(me.s - 2800);
  check('rival eases off when far ahead', aiTargetSpeed(rival, me, 1) < evenPace);
  check('racing line stays on the asphalt',
    Math.abs(aiTargetD(rival, 10)) <= 70);

  // Standings: finished first by time, then by progress.
  const field = makeRacers();
  field[3].finished = true; field[3].finishTime = 95;
  field[1].finished = true; field[1].finishTime = 92;
  field[2].s = wrapS(START_S + 900); field[2].lap = 2;
  const order = standings(field);
  check('standings put the earliest finisher first',
    order[0].finishTime === 92 && order[1].finishTime === 95);
  check('unfinished karts rank by progress', order[2] === field[2]);

  return results;
}
