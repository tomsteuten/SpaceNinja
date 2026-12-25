/**
 * Beside Earth, where a finger does the moving: Earth turns, the Moon goes round Earth, and Earth goes round the
 * Sun. Never the Sun. Each of the three has a few things to ask for, and a hand that really does it for a child who
 * only watches; none has to be done, and after them it is all just there to play with.
 *
 * Time goes the way it really goes. Earth, in its turning and in its year, is a heavy ball that rolls on
 * (heavy.ts). The Moon may be taken either way, because looking for its shapes is a matter of here and there.
 */
import * as THREE from 'three';
import { createHeavy, type Heavy } from './heavy';
import type { Hint, Pointing } from './hint';
import type { Home } from './homes';
import { layoutFor, mixStage, roundUnder, stageFor, sunFrom, turnUnder, type Box, type Mode, type Stage } from './letgo';
import type { Beside, Nearby } from './nearby';
import type { Pane } from './pane';
import type { Sound } from './sound';
import { moonHeight, moonPhase, turnNow } from './tonight';
import { hourAngle, isDay, turnAt } from './turning';

const { smoothstep, lerp, clamp, DEG2RAD, euclideanModulo } = THREE.MathUtils;
const TAU = Math.PI * 2, HOUR = Math.PI / 12;
const near = (a: number, b: number) => Math.abs(hourAngle(a - b));

/** From one picture to another, and the window opening, in seconds. */
const MIX = 2, OPEN = 1.5;
/** Earth turning by itself on the first trip: how long until, how long for, and how long to look at it after. */
const SHOW = { wait: 1.4, turn: 6, rest: 0.8 };
/** How fast each goes by itself, in radians a second: Earth's turning always, the others once there is nothing left to ask. */
const DRIFT = { turn: 1.6 * DEG2RAD, moon: 5 * DEG2RAD, year: 6 * DEG2RAD };
/** How far the hand takes each in one go. */
const HAND = { turn: 2.6 * HOUR, moon: 50 * DEG2RAD, year: 62 * DEG2RAD };

interface Step { /** Where to take it to. */ to: () => number; /** What to say when it is done, truthfully: `own` if by the child. */ done: (own: boolean) => string; /** How near counts, where it can be come at from both sides. */ within?: number; ask: string; day?: boolean; /** This is what lights its picture. */ counts?: boolean }

export interface Earthside {
  turn: number;
  readonly mode: Mode;
  /** The stage as it is now, for a flight to leave from or arrive at. */
  readonly stage: Stage;
  /** Everything there was to ask for here has been done. */
  readonly rested: boolean;
  /** Whether the window is open, or on its way. */
  open: boolean;
  resize(w: number, h: number): void;
  /** Come here: `guided` is the first time, when the one thing to do is asked for. */
  enter(guided: boolean): void;
  choose(mode: Mode): void;
  /** Back to Earth as it is met from the map, before a flight. True once it is. */
  settle(dt: number): boolean;
  /** In through the window: Earth rolls on to now, and the garden comes to meet us. */
  goIn(then: () => void): void;
  readonly goingIn: boolean;
  /** How much of the house on the other side there is, 0 to 1. */
  readonly other: number;
  /** How hard Earth is being held back, 0 to 1. */
  readonly held: number;
  /** Where the birthday is on the way round the Sun, and whether it has come. */
  cake(): Birthday | null;
  advance(dt: number): void;
  /** `fresh` draws the window again whether or not its turn has come. */
  draw(time: number, fresh?: boolean): void;
  down(e: PointerEvent): void;
  move(e: PointerEvent): void;
  up(e: PointerEvent): void;
  key(forward: boolean): void;
  /** What the hand should show, once there is nothing left to say. */
  pointing(): Pointing | null;
  state(): object;
}

export interface Birthday { x: number; y: number; size: number; show: number; come: number }

export interface Needs {
  canvas: HTMLCanvasElement; nearby: Nearby; pane: Pane; hint: Hint; sound: Sound; home: Home; ratio: () => number; calm: () => boolean;
  show(line: string, ...then: string[]): void;
  /** Something is still being said, or is about to be. */
  busy(): boolean;
  /** There is more to say before anything is asked for. */
  waiting(): boolean;
  /** Its picture may light up. */
  learned(mode: Mode): void;
  now(): Date;
}

export function createEarthside(n: Needs): Earthside {
  const { nearby, pane, hint, sound, home, show } = n, side: 1 | -1 = home.lat >= 0 ? 1 : -1;
  let w = 1, h = 1, stages: Record<Mode, Stage>, panes: Box;
  let mode: Mode = 'turn', from: Stage | null = null, k = 1; // from one picture to the next
  const weight = { moon: 0, year: 0 }, was = { ...weight };
  const spinning = createHeavy(0), year = createHeavy(0);
  let turn = 0, phase = 0, pace = 0; // the Moon, and how fast it was going
  let steps: Step[] = [], step = 0, goal = 0, rounds = 0;
  let opened = 0, open = false, going: { from: number; by: number; k: number; then: () => void } | null = null;
  let met = false, other = 0; // the house on the other side: there once Earth has been turned to morning and to bedtime
  let far = false, wobble = 9, frame = 0, crossings = 0, heavySaid = 0, idle = 0;
  /** On the first trip Earth is first seen to turn by itself, into the evening, with everything else still. */
  let showing: { from: number; by: number; t: number } | null = null;
  let rest: number | null = null; // where the Moon settles once its shape has been found, so that what is said of it stays true
  let own = false; // the child has had a hand in what was asked for
  let grip: { id: number; under: number | null; stamp: number; x: number; y: number; moved: number; on: boolean } | null = null;

  const tonight = () => moonPhase(n.now());
  const ahead = (now: number, to: number) => now + euclideanModulo(to - now, TAU);
  const STEPS: Record<Mode, () => Step[]> = {
    turn: () => [
      { to: () => ahead(turn, turnAt(8)), day: true, counts: true, ask: 'Your house is in the dark. Turn Earth, and take it back to the Sun!', done: (own) => `Good morning! ${own ? 'You' : 'Earth'} turned your house to the Sun.` },
      { to: () => ahead(turn, turnAt(19.6)), day: false, ask: 'Now make it bedtime. Turn your house away from the Sun!', done: () => 'Good night! The Sun is still shining. Your house has turned away.' },
    ],
    moon: () => {
      const now = tonight(), dark = (1 - Math.cos(now)) / 2 < 0.03;
      return [
        { to: () => ahead(phase, Math.PI), within: 9 * DEG2RAD, day: true, counts: true, ask: 'Take the Moon round Earth, until it is big and round!', done: () => 'A full Moon! Now we can see all of its sunny side.' },
        { to: () => ahead(phase, 318 * DEG2RAD), within: 9 * DEG2RAD, day: true, ask: 'Now make it very, very thin!', done: () => 'A thin Moon! Most of its sunny side is facing away from us.' },
        { to: () => ahead(phase, now), within: 5 * DEG2RAD, day: true, ask: 'Now take it to where it really is tonight!', done: () => (dark ? 'Tonight the Moon is dark. Its sunny side is facing away from us.' : 'This is the real Moon tonight. Can you find it in the sky?') },
      ];
    },
    year: () => [
      { to: () => TAU * (rounds + 1), day: true, counts: true, ask: 'Take Earth all the way round the Sun!', done: () => 'Once round the Sun is one year. Happy birthday! One more candle.' },
    ],
  };
  const begin = (list: Step[]) => { steps = list; step = 0; aim(); };
  const aim = () => { if (steps[step]) goal = steps[step]!.to(); own = false; hint.replay(); };
  const wanted = () => steps[step];
  /** How far there is to go, for the arrow and the hand alike. Forward, the way everything really goes, but for a Moon only just taken too far. */
  const left = () => {
    const by = goal - (mode === 'turn' ? turn : mode === 'moon' ? phase : year.now);
    return wanted()?.within && (by < -1.2 || by > TAU) ? euclideanModulo(by, TAU) : by;
  };

  const stageNow = (): Stage => (from && k < 1 ? mixStage(from, stages[mode], smoothstep(k, 0, 1)) : stages[mode]);
  const scene = (time = 0): Beside => ({
    turn, time, stage: stageNow(), year: year.now, phase, moonness: weight.moon, yearness: weight.year,
    trail: rounds ? 1 : year.now / TAU, wobble, other,
  });
  /**
   * While the Moon is what is moved, the house is always where it is night and the Moon is up, as far as there is
   * such a place. So the window is never untrue, and Earth turns only a little as the Moon goes round.
   */
  const houseUnder = () => { const n = Math.floor(phase / TAU); return n * TAU + (105 + (150 * (phase - n * TAU)) / TAU) * DEG2RAD; };

  const change = (to: Mode) => {
    from = stageNow(); k = n.calm() ? 1 : 0;
    Object.assign(was, weight);
    mode = to;
    if (k === 1) { weight.moon = Number(to === 'moon'); weight.year = Number(to === 'year'); }
    far = false; grip = null; rest = null; idle = 0;
    document.body.dataset.mode = to;
  };

  const setTurn = (to: number, quiet = false) => {
    const before = isDay(turn);
    turn = to;
    if (quiet || isDay(turn) === before || wanted()) return;
    // Now it is all there to play with, and the house says what has happened, the first few times.
    sound.chime(!before);
    if (crossings++ < 4 && !n.busy()) show(before ? 'Good night, house! Earth has turned it away from the Sun.' : 'Good morning, house! Earth has turned it back to the Sun.');
  };

  /** Has what was asked for been done? */
  const check = () => {
    const s = wanted(), at = mode === 'turn' ? turn : mode === 'moon' ? phase : year.now;
    if (!s || (s.within ? near(at, goal) > s.within : at < goal)) return;
    sound.chime(s.day !== false);
    if (mode === 'year') rounds++;
    step++;
    if (s.counts) n.learned(mode);
    if (mode === 'moon') { rest = phase + hourAngle(goal - phase); grip = null; pace = 0; idle = -8; }
    const next = wanted();
    const said = s.done(own);
    show(said, next ? next.ask : { turn: 'The Sun is really much bigger, and very, very far away.', moon: 'The Moon is always there. We just see it from different sides.', year: 'And Earth spins 365 times on the way!' }[mode]);
    aim();
    if (mode === 'turn' && !next && !met) { met = true; show(said, 'Look, another house, on the other side! It is morning there. Tap it!', 'The Sun is really much bigger, and very, very far away.'); }
  };

  const heavy = (): Heavy | null => (mode === 'turn' ? spinning : mode === 'year' ? year : null);
  /** The turn, or how far round, under a point of the picture. */
  const under = (x: number, y: number): number | null => {
    const s = scene(), ray = nearby.ray(x, y, s);
    if (mode === 'turn') return turnUnder(ray, home.lat);
    const middle = new THREE.Vector3();
    if (mode === 'moon') return roundUnder(ray, side, middle);
    // Round the Sun: which way Earth is from it is the way opposite to the Sun's from Earth.
    middle.copy(sunFrom(s.year, side)).multiplyScalar(s.stage.apart);
    return roundUnder(ray, side, middle);
  };

  const api: Earthside = {
    get turn() { return turn; },
    set turn(to) { turn = to; spinning.set(to); },
    get mode() { return mode; },
    get stage() { return stageNow(); },
    get rested() { return !wanted() && !showing; },
    get open() { return open; },
    set open(to) { open = to; if (n.calm()) opened = Number(to); },
    get goingIn() { return !!going; },
    get other() { return other; },
    get held() { return heavy()?.held ?? 0; },
    cake() {
      if (weight.year < 0.02) return null;
      const l = layoutFor('year', w, h, home.lat), a = nearby.yearSpot(0), dx = a.x - l.sun.x, dy = a.y - l.sun.y, far = Math.hypot(dx, dy) || 1, size = l.sun.r * 1.35;
      // Just inside the ring, where the year begins.
      const in_ = l.earth.r + size * 0.55 + 6;
      return { x: a.x - (dx / far) * in_, y: a.y - (dy / far) * in_, size, show: weight.year, come: rounds };
    },

    resize(width, height) {
      w = width; h = height;
      const of = (m: Mode) => stageFor(m, w, h, home.lat);
      stages = { turn: of('turn'), moon: of('moon'), year: of('year') };
      panes = layoutFor('turn', w, h, home.lat).pane;
    },
    enter(first) {
      change('turn'); k = 1; weight.moon = weight.year = 0;
      met = !first; if (first) other = 0; going = null; api.open = true; spinning.set(turn); wobble = 9;
      begin([]);
      showing = first ? { from: turn, by: ahead(turn, turnAt(22.5)) - turn, t: 0 } : null;
      if (first) show('Now watch your house! The Sun stays still. Earth turns, and it gets dark.'); else show('Here is Earth, and your house. Turn it, or choose a picture!');
    },
    choose(to) {
      if (going) return;
      showing = null;
      change(to);
      api.open = to !== 'year';
      if (to === 'moon') {
        phase = 40 * DEG2RAD; pace = 0;
        const t = houseUnder();
        turn -= TAU * Math.floor((turn - t) / TAU) + TAU; // the same place, a turn or so before the house is to be
      } else if (to === 'year') { year.set(0); rounds = 0; }
      else spinning.set(turn);
      begin(STEPS[to]());
      if (to === 'turn') show(isDay(turn) ? 'Turn Earth! Make it morning, then make it night.' : steps[0]!.ask);
      else if (to === 'moon') show('Here is the Moon. The Sun shines on one side of it.', steps[0]!.ask);
      else show('Now we are far away. Earth goes round the Sun.', steps[0]!.ask);
    },
    settle(dt) {
      open = false; showing = null;
      opened = n.calm() ? 0 : Math.max(0, opened - dt / 0.5);
      if (mode !== 'turn') { change('turn'); begin([]); }
      return k >= 1 && opened <= 0;
    },
    goIn(then) {
      if (going) return;
      if (mode !== 'turn') change('turn');
      begin([]);
      grip = null; far = false; showing = null;
      spinning.set(turn);
      if (n.calm()) { api.turn = turnNow(n.now(), home); then(); return; }
      open = true;
      going = { from: turn, by: euclideanModulo(turnNow(n.now(), home) - turn, TAU), k: 0, then };
    },

    advance(dt) {
      other = clamp(other + (met ? dt : -dt) / 1.2, 0, 1);
      wobble += dt; idle += grip ? -idle : dt;
      if (k < 1) {
        k = Math.min(1, k + dt / MIX);
        const e = smoothstep(k, 0, 1);
        weight.moon = lerp(was.moon, Number(mode === 'moon'), e);
        weight.year = lerp(was.year, Number(mode === 'year'), e);
      }
      if (mode !== 'year' && year.now) {
        // Left half-way round its year, Earth goes the short way back to where the Sun is on the right side.
        const off = hourAngle(year.now), by = 3 * dt;
        year.set(Math.abs(off) <= by || k >= 1 ? 0 : off - Math.sign(off) * by);
      }
      // Earth has far to go when the Moon has gone past the Sun, and a whole day would flash by in the window. So it shuts meanwhile.
      const away = mode === 'moon' && Math.abs(houseUnder() - turn) > 0.7;
      opened = clamp(opened + (away ? -4 * dt : open ? dt : -dt) / OPEN, 0, 1);
      if (going) {
        const g = going;
        g.k = Math.min(1, g.k + dt / (g.by > 0.3 ? 4 : 2.6));
        setTurn(g.from + g.by * smoothstep(g.k, 0, 0.6), true);
        if (g.k >= 1) { going = null; opened = 0; open = false; g.then(); }
        return;
      }
      if (showing) {
        const s = showing, before = isDay(turn);
        s.t += dt;
        turn = s.from + s.by * smoothstep(s.t, SHOW.wait, SHOW.wait + SHOW.turn);
        spinning.set(turn);
        if (before && !isDay(turn)) sound.chime(false);
        if (s.t > SHOW.wait + SHOW.turn + SHOW.rest) { showing = null; begin(STEPS.turn()); show(steps[0]!.ask); }
        return;
      }
      if (k < 0.6) return;
      const s = wanted(), hand = s && !grip && !n.waiting() ? hint.pull() * HAND[mode] * Math.sign(left() || 1) : 0;
      if (mode === 'turn') {
        if (!grip) { if (hand) spinning.drag(hand, Infinity); spinning.roll(dt, DRIFT.turn); }
        setTurn(spinning.now);
        if (spinning.held > 0.4 && grip && heavySaid < 2 && !n.busy()) { heavySaid++; show('Earth is heavy, and only rolls one way. Let go, and see!'); }
      } else if (mode === 'moon') {
        if (!grip) {
          const drift = s || idle < 4 ? 0 : DRIFT.moon;
          pace = drift + (pace - drift) * Math.exp(-dt * 2.5);
          phase += hand + pace * dt;
          if (hand || drift) rest = null;
          if (rest !== null) phase = lerp(rest, phase, Math.exp(-dt * 4));
        }
        const off = houseUnder() - turn;
        turn += clamp(off * (1 - Math.exp(-dt * 5)), -2.6 * dt, 2.6 * dt);
        spinning.set(turn);
      } else if (!grip) { if (hand) year.drag(hand, Infinity); year.roll(dt, s || idle < 4 ? 0 : DRIFT.year); }
      check();
    },

    draw(time, fresh = false) {
      const s = scene(time), box = layoutBox(s);
      // Every second picture is enough for the little window, and less still when nothing moves.
      if (box && (fresh || opened < 1 || going || frame++ % (grip || mode === 'moon' ? 2 : 3) === 0)) {
        nearby.ground(box.w, box.h, {
          turn, time, far, rocket: null, thrust: 0, shadows: false,
          moon: weight.moon > 0.4 ? { phase, big: true } : going && moonHeight(n.now(), home) > 0 ? { phase: tonight(), big: false } : null,
        });
        pane.take(n.canvas, box.w, box.h, n.ratio());
      }
      nearby.beside(s);
      const at = far ? nearby.farHouse() : nearby.house(turn);
      pane.place(box, at, going ? 1 - smoothstep(going.k, 0.55, 0.65) : smoothstep(opened, 0.6, 1), w, h);
      pane.button.classList.toggle('far', far);
    },

    down(e) {
      idle = 0;
      if (grip || going || k < 1) return;
      const s = nearby.sun;
      if (Math.hypot(e.clientX - s.x, e.clientY - s.y) < s.r * 1.1) {
        wobble = 0;
        if (!n.busy()) show({ turn: 'The Sun stays here. Turn Earth!', moon: 'The Sun stays here, and shines on the Moon.', year: 'The Sun stays in the middle. Take Earth round!' }[mode]);
        return;
      }
      if (showing) return;
      const l = layoutFor(mode, w, h, home.lat);
      const reach = Math.hypot(e.clientX - (mode === 'year' ? l.sun.x : l.earth.x), e.clientY - (mode === 'year' ? l.sun.y : l.earth.y));
      const on = mode === 'turn' ? reach < l.earth.r * 1.45 : reach < l.ring + 60 && reach > (mode === 'year' ? l.sun.r : 0);
      if (on) rest = null;
      grip = { id: e.pointerId, under: on ? under(e.clientX, e.clientY) : null, stamp: e.timeStamp, x: e.clientX, y: e.clientY, moved: 0, on };
      if (on) { heavy()?.drop(true); pace = 0; } else hint.replay();
      try { n.canvas.setPointerCapture(e.pointerId); } catch { /* a synthetic pointer */ }
    },
    move(e) {
      if (!grip || e.pointerId !== grip.id) return;
      grip.moved += Math.hypot(e.clientX - grip.x, e.clientY - grip.y);
      grip.x = e.clientX; grip.y = e.clientY;
      const at = grip.on ? under(e.clientX, e.clientY) : null, dt = Math.max(0.004, (e.timeStamp - grip.stamp) / 1000);
      if (at !== null && grip.under !== null) {
        own = true;
        const by = clamp(hourAngle(at - grip.under), -0.5, 0.5), ball = heavy();
        if (ball) ball.drag(by, dt); else { phase += by; pace = clamp(pace * 0.6 + (by / dt) * 0.4, -3, 3); }
      }
      grip.under = at; grip.stamp = e.timeStamp;
    },
    up(e) {
      if (!grip || e.pointerId !== grip.id) return;
      const { moved, on } = grip, stopped = e.timeStamp - grip.stamp > 90;
      grip = null;
      hint.replay();
      heavy()?.drop(stopped);
      if (stopped) pace = 0;
      if (moved > 12 || e.type !== 'pointerup' || mode !== 'turn') return;
      // A tap on a house shows what it looks like there.
      const close = (p: { x: number; y: number }) => Math.hypot(p.x - e.clientX, p.y - e.clientY), there = close(nearby.farHouse()), here = close(nearby.house(turn));
      if (on && met && Math.min(there, here) < 48) {
        far = there < here;
        const day = isDay(turn) !== far;
        show(far ? day ? 'On the other side of Earth it is daytime. They play while you sleep!' : 'On the other side of Earth it is night. They are asleep, while you play!'
          : day ? 'This is your house. It is daytime here.' : 'This is your house. It is night here.');
      }
    },
    key(forward) { if (showing) return; own = true; rest = null; const b = heavy(); if (b) b.drag(forward ? 0.12 : -0.12, 0.1); else phase += forward ? 0.12 : -0.12; idle = 0; },

    pointing() {
      if (!wanted() || going || k < 1) return null;
      const now = mode === 'turn' ? turn : mode === 'moon' ? phase : year.now, to = now + clamp(left(), -2, mode === 'year' ? 1.5 : 2);
      const at = (x: number) => (mode === 'turn' ? nearby.house(x) : mode === 'moon' ? nearby.moonSpot(x) : nearby.yearSpot(x));
      return { at: 'path', held: grip !== null, path: Array.from({ length: 25 }, (_, i) => at(lerp(now, to, i / 24))) };
    },
    state: () => ({ mode, step, rested: !wanted(), turn, phase, year: year.now, rounds, opened, window: far ? 'far' : 'home', held: heavy()?.held ?? 0, sun: { ...nearby.sun }, mixing: k < 1 }),
  };
  const layoutBox = (s: Beside): Box | null => {
    if (opened <= 0) return null;
    const e = smoothstep(opened, 0, 1), house = nearbyHouse(s), a: Box = { x: house.x - 6, y: house.y - 4, w: 12, h: 8 }, b = panes, g = going ? smoothstep(going.k, 0.55, 1) : 0;
    const mix = (p: Box, q: Box, t: number): Box => ({ x: lerp(p.x, q.x, t), y: lerp(p.y, q.y, t), w: lerp(p.w, q.w, t), h: lerp(p.h, q.h, t) });
    return mix(mix(a, b, e), { x: 0, y: 0, w, h }, g);
  };
  /** Where the house is before this picture has been drawn. */
  const nearbyHouse = (s: Beside) => { nearby.ray(0, 0, s); return nearby.house(turn); };
  return api;
}
