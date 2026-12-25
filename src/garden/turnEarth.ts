/**
 * PROTOTYPE of the central moment (docs/plan-teaching.md), at turn.html. The game itself does not use it.
 *
 * The Sun goes down over the garden. The camera lets go of the ground: the Sun stops in the picture and the
 * garden tips away into the dark. Then the finger turns Earth, with a window beside it showing the garden.
 *
 *   turn.html                      the way that was chosen: let go, then the window opens from the house
 *   turn.html?way=window           no flight: the garden shrinks into the window, with Earth beside it
 *   turn.html?way=ride             the flight only, and no window
 *   &zone=Australia/Sydney         a house somewhere else
 */
import * as THREE from 'three';
import './garden.css';
import './turnEarth.css';
import dayUrl from './textures/earth-day.jpg';
import nightUrl from './textures/earth-night.jpg';
import cloudsUrl from './textures/earth-clouds.jpg';
import starsUrl from './textures/milky-way.jpg';
import sunUrl from '../space/maps/sun.jpg';
import speakerPicture from '../pictures/speaker.svg?raw';
import { createGarden, ROCKET_SPOT } from './garden';
import { createHint } from './hint';
import { deviceHome, homeFor } from './homes';
import { frameFor } from './journey';
import { clearSun, layoutFor, letGo, SPACE_FOV, SUNSET, turnUnder, type Box } from './letgo';
import { createSky, EARTH_CENTRE, loadMaps } from './sky';
import { createSound } from './sound';
import { EARTH_R as R, hourOf, isDay, spaceToGarden, sunDirection, turnAt } from './turning';
import { lineSeconds } from './voice';

const { smoothstep, lerp, clamp, DEG2RAD, euclideanModulo } = THREE.MathUtils;
const TAU = Math.PI * 2;
const $ = <T extends Element>(id: string) => document.querySelector(`#${id}`) as T;
const canvas = $<HTMLCanvasElement>('view'), pane = $<HTMLElement>('pane'), beam = $<SVGElement>('beam'), words = $<HTMLElement>('words');
const speaker = $<HTMLButtonElement>('sound'), gate = $<HTMLElement>('start'), cover = $<HTMLElement>('cover');
speaker.innerHTML = speakerPicture;

const asked = new URLSearchParams(location.search);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const way = asked.get('way') ?? (calm ? 'window' : 'both');
const home = asked.has('zone') ? homeFor(asked.get('zone')!, 0) : deviceHome();
const side: 1 | -1 = home.lat >= 0 ? 1 : -1;

/** How fast Earth turns, in radians a second: over the garden, while the camera leaves, and when nobody is turning it. */
const SINK = 5.2 * DEG2RAD, LEAVE = 6.5 * DEG2RAD, DRIFT = 1.6 * DEG2RAD;
const LEAVE_SECONDS = 8, OPEN_SECONDS = 1.6;
/** How far the finger may turn Earth back before it is let go and rolls on. */
const GIVE = 40 * DEG2RAD;
/** What to turn Earth to, one after the other, and how far past the shadow line counts. */
const GOALS = [
  { day: true, to: turnAt(8), ask: 'Your house is in the dark. Turn Earth, and take it back to the Sun!', done: 'Good morning! You turned your house to the Sun.' },
  { day: false, to: turnAt(19.4), ask: 'Now make it bedtime. Turn Earth, until your house is in the dark!', done: 'Good night! The Sun is still shining. Your house has turned away.' },
];

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.autoClear = false;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
const ratio = Math.min(devicePixelRatio || 1, 2);
const camera = new THREE.PerspectiveCamera(50, 1, 0.3, 45000);
const { maps, ready } = loadMaps({ day: dayUrl, night: nightUrl, clouds: cloudsUrl, stars: starsUrl, sun: sunUrl });
const sky = createSky(home, maps), garden = createGarden(), sound = createSound();
garden.scene.add(sky.sun);
const hint = createHint({ every: 5, from: 0.6, to: 3.4, day: 2.6, dark: 2.6 }); // hours the hand turns Earth in one go

let layout = layoutFor(1, 1, side), full: Box = { x: 0, y: 0, w: 1, h: 1 };
const resize = () => {
  renderer.setPixelRatio(ratio);
  renderer.setSize(innerWidth, innerHeight, false);
  layout = layoutFor(innerWidth, innerHeight, side);
  full = { x: 0, y: 0, w: innerWidth, h: innerHeight };
};
addEventListener('resize', resize);
resize();

let phase: 'wait' | 'garden' | 'leave' | 'play' = 'wait';
let turn = turnAt(15.6), left = SUNSET; // `left` is the turn at which the camera let go
let k = 0, open = 0; // how far the camera has gone, and how far the window has opened
let time = 0, spin = 0, goal = 0, goalTurn = 0, furthest = 0, told = 0, wobble = 9;
let queue: string[] = [];

const text = words.querySelector('span')!;
const show = (line: string, ...then: string[]) => {
  queue = then;
  text.textContent = line;
  told = time;
  words.classList.remove('pop'); void words.offsetWidth; words.classList.add('pop');
  sound.say(line);
};
/** The next time round that Earth is at this turn. */
const ahead = (to: number) => turn + euclideanModulo(to - turn, TAU);
const aim = (i: number) => { goal = i; if (GOALS[i]) goalTurn = ahead(GOALS[i].to); };

/* --- Where the camera is ---------------------------------------------------------------------- */
const toGarden = new THREE.Matrix4(), carry = new THREE.Quaternion();
const point = new THREE.Vector3(), ray = new THREE.Raycaster();
const focal = (fov: number, h: number) => h / 2 / Math.tan((fov * DEG2RAD) / 2);
const apart = () => (R * focal(SPACE_FOV, full.h)) / layout.earth.r;
/** Puts the camera `at` of the way out, drawing into a box of this size. */
function place(at: number, w: number, h: number) {
  const f = frameFor(w / h), v = letGo(at, turn, home.lat, f, apart());
  camera.position.copy(v.position);
  camera.quaternion.copy(v.quaternion);
  camera.fov = v.fov; camera.aspect = w / h;
  camera.near = clamp(v.away * 0.03, 0.3, 200);
  const slide = smoothstep(at, 0.15, 1);
  camera.setViewOffset(w, h, (w / 2 - layout.earth.x) * slide, (h / 2 - layout.earth.y) * slide, w, h);
  camera.updateMatrixWorld();
  return { f, away: v.away };
}
/** On the screen, in pixels, for a point in the garden's frame. */
const onScreen = (p: THREE.Vector3) => { p.project(camera); return { x: ((p.x + 1) / 2) * full.w, y: ((1 - p.y) / 2) * full.h }; };
/** Where the house is, or will be, from beside Earth. */
const houseAt = (when: number) => {
  // Its place in space then, seen from the garden's frame now.
  const p = new THREE.Vector3(0, R + 40, 0).applyMatrix4(new THREE.Matrix4().copy(spaceToGarden(when, home.lat)).invert());
  return onScreen(p.applyQuaternion(carry).add(EARTH_CENTRE));
};

let sunSeen = { x: 0, y: 0 }; // where the Sun is on the screen, for checking that it stays there
/** One picture: the garden at 0, beside Earth at 1, into this part of the screen. */
function picture(at: number, box: Box) {
  const y = full.h - box.y - box.h;
  renderer.setViewport(box.x, y, box.w, box.h);
  renderer.setScissor(box.x, y, box.w, box.h);
  renderer.setScissorTest(true);
  renderer.clear();
  const { f, away } = place(at, box.w, box.h);
  const altitude = Math.max(2, camera.position.distanceTo(EARTH_CENTRE) - R);
  const sunDir = sunDirection(turn, home.lat, f.sky, smoothstep(at, 0.1, 0.7));

  let sunPosition: THREE.Vector3, sunRadius: number;
  if (!at) {
    sunPosition = camera.position.clone().addScaledVector(sunDir, 20000);
    sunRadius = 20000 * Math.tan(3.3 * DEG2RAD);
  } else {
    // It stays where it was in the picture when the camera let go, whatever Earth and the camera do.
    const j = smoothstep(at, 0, 1), was = sunDirection(left, home.lat, f.sky, 0);
    const lens = new THREE.PerspectiveCamera(f.groundFov, camera.aspect, 0.3, 45000);
    lens.rotation.x = f.pitch; lens.updateMatrixWorld();
    const seen = was.multiplyScalar(1000).project(lens);
    const x = lerp(seen.x, (layout.sun.x / full.w) * 2 - 1, j), yy = lerp(seen.y, 1 - (layout.sun.y / full.h) * 2, j);
    // Earth never comes between us and it on the way: seeing it stay is the point.
    if (at < 1) clearSun(camera, x, yy, at);
    const ahead = point.set(x, yy, 0.5).unproject(camera).sub(camera.position).normalize();
    const depth = ahead.dot(new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion));
    const deep = 20000 * Math.pow(apart() / 20000, j);
    sunPosition = camera.position.clone().addScaledVector(ahead, deep / depth);
    const size = lerp(Math.tan(3.3 * DEG2RAD) * focal(f.groundFov, full.h), layout.sun.r, j);
    sunRadius = (size * (1 + 0.1 * Math.sin(wobble * 16) * Math.exp(-wobble * 3)) * deep) / focal(camera.fov, full.h);
  }
  if (box === full) sunSeen = onScreen(sunPosition.clone());
  const grow = Math.max(1, Math.pow(away / 24, 0.6));
  spaceToGarden(turn, home.lat, toGarden);
  sky.update({ camera, sunDir, stars: toGarden, lift: at, altitude, sunPosition, sunRadius, time: calm ? 0 : time, pixelRatio: ratio });
  garden.rocket.group.position.copy(ROCKET_SPOT).multiplyScalar(grow);
  garden.rocket.group.scale.setScalar(grow);
  garden.rocket.group.position.x *= side;
  garden.update({ sunDir, lift: at, altitude, time, grow, thrust: 0, still: calm });
  garden.plot.scale.x *= side; // the other way round in the south, so that the house never stands in front of the sunset
  renderer.render(sky.scene, camera);
  renderer.render(garden.scene, camera);
}

const mix = (a: Box, b: Box, t: number): Box => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), w: lerp(a.w, b.w, t), h: lerp(a.h, b.h, t) });
function draw() {
  carry.setFromRotationMatrix(spaceToGarden(turn, home.lat, toGarden));
  let box: Box | null = null;
  const beside = k > 0 || open > 0;
  if (beside) {
    const at = way === 'window' ? 1 : k;
    // The window is drawn first in time, last on the screen; the camera is left beside Earth for the hand and the finger.
    place(at, full.w, full.h);
    const house = houseAt(turn), o = smoothstep(open, 0, 1);
    if (open > 0) box = mix(way === 'window' ? full : { x: house.x - 6, y: house.y - 4, w: 12, h: 8 }, layout.pane, o);
    picture(at, full);
    if (box) {
      picture(0, box);
      place(at, full.w, full.h);
    }
    if (box) {
      const { x, y, w, h } = box;
      // A tail from the house to the nearest edge of the window, as on a speech bubble.
      const px = clamp(house.x, x + 34, x + w - 34), py = clamp(house.y, y + 34, y + h - 34);
      const across = Math.abs(house.x - clamp(house.x, x, x + w)) > Math.abs(house.y - clamp(house.y, y, y + h));
      const ends = across ? [[px, py - 14], [px, py + 14]] : [[px - 14, py], [px + 14, py]];
      // Up to the window, not over it.
      beam.style.clipPath = `path(evenodd, "M0 0H${full.w}V${full.h}H0Z M${x} ${y}h${w}v${h}h${-w}Z")`;
      beam.querySelector('polygon')!.setAttribute('points', `${house.x},${house.y} ${ends.join(' ')}`);
      Object.assign(pane.style, { transform: `translate(${x}px, ${y}px)`, width: `${w}px`, height: `${h}px` });
    }
  } else picture(0, full);
  pane.hidden = !box;
  beam.style.opacity = String(box && k + open >= 1 ? smoothstep(open, 0.6, 1) : 0);
  // Earth can be turned and has been asked to be: the way it goes, and a hand that really turns it.
  const target = GOALS[goal];
  if (phase === 'wait') { const b = $<HTMLElement>('play').getBoundingClientRect(); hint.point({ at: 'start', held: false, x: b.x + b.width / 2, y: b.y + b.height / 2, r: b.width / 2 }); }
  else if (phase === 'play' && target && !queue.length) {
    const to = Math.min(goalTurn, turn + 2);
    hint.point({ at: 'sun', held: grip !== null, day: true, path: Array.from({ length: 25 }, (_, i) => houseAt(lerp(turn, to, i / 24))) });
  } else hint.point(null);
  const near = 1 - smoothstep(k, 0.05, 0.4);
  sound.update(isDay(turn) ? 1 : 0, open > 0 ? 0.6 : near, 0);
}

/* --- Time ----------------------------------------------------------------------------------------- */
const talked = () => !sound.talking && time - told > (sound.heard ? 0.6 : lineSeconds(text.textContent!));
function advance(dt: number) {
  time += dt; wobble += dt;
  hint.tick(dt);
  if (phase === 'wait') return;
  if (queue.length && talked()) show(queue[0]!, ...queue.slice(1));
  if (phase === 'garden') {
    turn += SINK * dt;
    // Just before it touches the ground, so that it can be seen to stop.
    if (turn >= SUNSET - (way === 'window' ? 2 : 9) * DEG2RAD) {
      phase = 'leave'; left = turn;
      show('Watch the Sun. It stays still. Your garden is turning away!');
    }
    return;
  }
  if (phase === 'leave') {
    turn += LEAVE * dt;
    if (way !== 'window') k = Math.min(1, k + dt / LEAVE_SECONDS);
    if (way === 'window' || (way !== 'ride' && k >= 1)) open = Math.min(1, open + (calm ? 1 : dt / OPEN_SECONDS));
    if (way === 'ride' ? k >= 1 : open >= 1 && (way !== 'window' || turn > turnAt(20.5))) {
      phase = 'play'; furthest = turn; aim(0); hint.replay();
      show(GOALS[0]!.ask);
    }
    return;
  }
  if (grip === null) {
    if (GOALS[goal] && !queue.length) turn += hint.pull(true) * (Math.PI / 12);
    spin = DRIFT + (spin - DRIFT) * Math.exp(-dt * 2);
    turn += spin * dt;
    if (turn < furthest) turn += (furthest - turn) * (1 - Math.exp(-dt * 4)); // turned back, it rolls on again
  }
  furthest = Math.max(furthest, turn);
  const target = GOALS[goal];
  if (target && turn >= goalTurn) {
    sound.chime(target.day);
    const next = GOALS[goal + 1];
    aim(goal + 1);
    hint.replay();
    show(target.done, next ? next.ask : 'Turn Earth round and round! Look at your garden in the window.');
  }
}

/* --- The finger, on Earth ----------------------------------------------------------------------------- */
let grip: number | null = null, under: number | null = null, stamp = 0;
/** The turn under a point of the picture, in space, where the camera does not move. */
const turnAtPoint = (x: number, y: number) => {
  place(way === 'window' ? 1 : k, full.w, full.h);
  carry.setFromRotationMatrix(spaceToGarden(turn, home.lat, toGarden));
  ray.setFromCamera(new THREE.Vector2((x / full.w) * 2 - 1, 1 - (y / full.h) * 2), camera);
  const back = carry.clone().invert();
  ray.ray.origin.sub(EARTH_CENTRE).applyQuaternion(back);
  ray.ray.direction.applyQuaternion(back);
  return turnUnder(ray.ray, home.lat);
};
canvas.addEventListener('pointerdown', (e) => {
  sound.wake();
  if (phase !== 'play') return;
  const { earth, sun } = layout;
  // The Sun answers a touch, and stays where it is.
  if (Math.hypot(e.clientX - sun.x, e.clientY - sun.y) < sun.r * 1.1) { wobble = 0; hint.replay(); if (talked()) show('The Sun stays here. Turn Earth!'); return; }
  if (grip !== null || Math.hypot(e.clientX - earth.x, e.clientY - earth.y) > earth.r * 1.45) { hint.replay(); return; }
  grip = e.pointerId; under = turnAtPoint(e.clientX, e.clientY); stamp = e.timeStamp; spin = 0;
  try { canvas.setPointerCapture(e.pointerId); } catch { /* a synthetic pointer */ }
});
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerId !== grip) return;
  const now = turnAtPoint(e.clientX, e.clientY);
  if (now !== null && under !== null) {
    let by = clamp(euclideanModulo(now - under + Math.PI, TAU) - Math.PI, -0.5, 0.5);
    if (by < 0) by *= Math.max(0, 1 - (furthest - turn) / GIVE); // harder and harder to turn back
    const dt = Math.max(0.004, (e.timeStamp - stamp) / 1000);
    spin = clamp(spin * 0.6 + (by / dt) * 0.4, 0, 2.5);
    turn += by;
    furthest = Math.max(furthest, turn);
  }
  under = now; stamp = e.timeStamp;
});
const release = (e: PointerEvent) => { if (e.pointerId === grip) { grip = null; hint.replay(); if (e.timeStamp - stamp > 90) spin = 0; } };
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);
addEventListener('keydown', (e) => { if (phase === 'play' && /^Arrow/.test(e.key)) spin = 0.9; });
words.addEventListener('click', () => { sound.wake(); sound.say(text.textContent!); });
speaker.addEventListener('click', () => { sound.wake(); speaker.setAttribute('aria-pressed', String(sound.toggle())); });
document.addEventListener('visibilitychange', () => sound.pause(document.hidden));
gate.addEventListener('click', () => {
  gate.hidden = true;
  document.body.classList.remove('waiting');
  sound.wake();
  phase = 'garden';
  show('The Sun is going down. Where does it go?');
});

document.body.classList.add('waiting');
let last = 0;
const tick = (now: number) => { const dt = Math.min((now - last) / 1000, 0.05); last = now; advance(dt); draw(); };
ready.then(() => { draw(); cover.classList.add('away'); last = performance.now(); renderer.setAnimationLoop(tick); });

/** For pictures and checks: let time pass at once, and find things on the screen. */
Object.assign(window, { turnEarth: {
  run(seconds: number) { renderer.setAnimationLoop(null); for (let t = 0; t < seconds - 1e-6; t += 1 / 30) advance(1 / 30); draw(); },
  state: () => ({ way, phase, hour: hourOf(turn), turn, goal, k, open, words: text.textContent, layout, sun: sunSeen }),
  house: (hoursOn = 0) => { draw(); const p = houseAt(turn + (hoursOn * Math.PI) / 12); return [p.x, p.y]; },
} });
