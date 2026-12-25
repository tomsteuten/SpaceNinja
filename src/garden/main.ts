/**
 * "Why does the Sun go down?" A garden, a rocket and the whole solar system.
 *
 * In the garden the Sun crosses the sky, always the way it really goes. The rocket climbs without a
 * cut until Earth is a ball, still turning by the same number. Then the map of the whole system is the
 * middle of everything: tap a world to go to it, and the one back arrow returns to the map. On some
 * worlds the rocket can land, to see the Sun come up there; coming home is always just before dawn.
 *
 * Two scenes meet at the top of the climb: the garden's (its own frame, see turning.ts) and the solar
 * system's (src/space). The camera is worked out in one and carried into the other.
 */
import * as THREE from 'three';
import './garden.css';
import dayUrl from './textures/earth-day.jpg';
import nightUrl from './textures/earth-night.jpg';
import cloudsUrl from './textures/earth-clouds.jpg';
import starsUrl from './textures/milky-way.jpg';
import rocketPicture from '../pictures/rocket.svg?raw';
import housePicture from '../pictures/house.svg?raw';
import handPicture from '../pictures/hand.svg?raw';
import speakerPicture from '../pictures/speaker.svg?raw';
import astronautPicture from '../pictures/astronaut.svg?raw';
import sunPicture from '../pictures/sun.svg?raw';
import { deviceHome } from './homes';
import { createGarden } from './garden';
import { createSky, EARTH_CENTRE, loadMaps } from './sky';
import { createSound, type Line } from './sound';
import { frameFor, pose, type Arrival } from './journey';
import { EARTH_R, hourAngle, isDay, spaceToGarden, sunDirection, turnAt } from './turning';
import { registerOffline } from '../session/offline';
import { createSystem, mapUrl } from '../space/system';
import { between, clampLook, eyeOf, FARTHEST, FIRST, flightSeconds, FOV, isTall, MAP_LOOK, mapShot, rocketSpot, worldShot, type Look, type Room, type Shot } from '../space/view';
import type { Ground } from '../space/ground';
import { LANDINGS } from '../space/landings';
import { called, EARTH_DAY, planetOf, WORLDS, worldOf, type World } from '../space/worlds';

const { smoothstep, lerp, clamp } = THREE.MathUtils;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('view'), words = $('words'), fly = $<HTMLButtonElement>('fly'), speaker = $<HTMLButtonElement>('sound'), hand = $('hand'), cover = $('cover');
const back = $('back'), homePin = $('homepin'), names = $('names'), haze = $('haze');
speaker.innerHTML = speakerPicture;
hand.innerHTML = handPicture;
homePin.innerHTML = housePicture;
back.innerHTML = '<svg viewBox="0 0 32 32" fill="none" stroke="#2d5fd0" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M27 16H6M15 6 5 16l10 10"/></svg>';

const UP_SECONDS = 8, DOWN_SECONDS = 6.5, IGNITION = 0.9;
/** The garden's day when nobody touches it, and the map's year, in seconds. */
const GARDEN_DAY = 100, MAP_YEAR = 12;
/** A landing or take-off, in seconds, and how much of it is spent in space before the ground. */
const DIVE_SECONDS = 6, AIR = 0.4;
/** Landings and homecomings are at this hour: dark, with the Sun about to rise. */
const BEFORE_DAWN = 5.1;

/** Where the child has seen the Sun come up, kept between visits if the browser allows. */
const MORNINGS = 'spaceninja:mornings';
function loadMornings(): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(MORNINGS) ?? '[]') as string[]); } catch { return new Set(); }
}

function start() {
  const home = deviceHome();
  const side: 1 | -1 = home.lat >= 0 ? 1 : -1;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.autoClear = false;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  let ratio = Math.min(devicePixelRatio || 1, 2);

  const camera = new THREE.PerspectiveCamera(50, 1, 0.3, 40000);
  const { maps, ready } = loadMaps({ day: dayUrl, night: nightUrl, clouds: cloudsUrl, stars: starsUrl, sun: mapUrl('sun')! });
  const sky = createSky(home, maps);
  const garden = createGarden();
  garden.scene.add(sky.sun);
  const system = createSystem(home, maps);
  const earth = system.bodies.get('earth')!;
  const sound = createSound();
  const grounds = new Map<string, Ground>(); // each built on its first landing
  const mornings = loadMornings();

  let turn = turnAt(15.4);
  let spin = 0; // radians a second, left over from a drag
  let travel = 0; // 0 garden, 1 space
  let heading: 0 | 1 = 0;
  let ignition = 0;
  let year = 0;
  let shown = 0; // the rest of the solar system fades in once Earth is a ball
  let framing = frameFor(1);
  const size = new THREE.Vector2();
  // Room for the picture beside a world and on the map, which has no big button.
  const room: Room = { width: 1, height: 1, clearHeight: 1, raise: 0 }, mapRoom: Room = { ...room };
  let time = 0, idle = 0, visit = 0;
  let nights = 0, tried = false, looked = false, landTried = false;
  let tour = false; // after a launch the view pulls back to the map by itself
  let mapVisits = 0;
  let landTurn = 0, dive = 0, diving: 0 | 1 = 0; // 1 is standing on the world in `focus`
  let news = ''; // something to say on the next look at the map
  let dawn: { turn: number; look: Look; k: number } | null = null; // Earth turning to morning before the trip down

  const resize = () => {
    const w = innerWidth, h = innerHeight;
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    size.set(w, h);
    camera.aspect = w / h;
    framing = frameFor(w / h);
    // What the words and the row of worlds leave free.
    const tall = w < h, short = h < 480;
    const fit = (r: Room, above: number, below: number) => Object.assign(r, { width: w, height: h, clearHeight: h - below - above, raise: (below - above) / 2 });
    fit(room, tall ? 90 : short ? 50 : 84, tall ? 230 : short ? 10 : 112);
    fit(mapRoom, tall ? 24 : short ? 50 : 84, tall ? 124 : 14);
  };
  addEventListener('resize', () => labels.forEach((l) => { l.wide = 0; }));
  addEventListener('resize', resize);
  resize();

  /* --- Where we are in space ------------------------------------------------------------------- */
  // `focus` null is the map. A flight goes from the shot left behind to the live view of the target.
  let focus: World | null = worldOf('earth');
  let look: Look = { ...FIRST };
  interface Flight { from: World | null; shot: Shot; k: number; seconds: number; map: number; heading: number }
  let flight: Flight | null = null;
  const looks = { yaw: 0, pitch: 0 }; // drifting on after a drag
  const landed = () => dive === 1 && diving === 1;
  /** Nothing is under way, so a tap may start something. */
  const free = () => travel === 1 && heading === 1 && dive === diving && !dawn;

  /** Earth is met on the side the garden is on, half in day and half in night. */
  const firstLook = (w: World): Look => (w.id === 'earth' ? { yaw: hourAngle(turn) >= 0 ? 72 : -72, pitch: 20 * side, zoom: 1 } : { ...FIRST, pitch: w.from ?? FIRST.pitch });
  const target = (): Shot => (focus ? worldShot(system.bodies.get(focus.id)!, look, room) : mapShot(look, mapRoom));
  const shot = (): Shot => (flight ? between(flight.shot, target(), flight.k) : target());
  const mapness = () => {
    const to = focus ? 0 : 1;
    return flight ? lerp(flight.map, to, smoothstep(flight.k, 0.1, 0.9)) : to;
  };
  const raise = () => lerp(room.raise, mapRoom.raise, mapness());
  const flying = () => (flight ? Math.sin(Math.PI * clamp(flight.k * 1.04 - 0.02, 0, 1)) ** 0.6 : 0);

  /* --- Words and buttons ------------------------------------------------------------------------ */
  const title = words.querySelector('b')!, body = words.querySelector('span')!;
  let spoken: Line | undefined;
  const show = (text: string, line?: Line, name = '') => {
    if (body.textContent === text && title.textContent === name) return;
    title.textContent = name;
    body.textContent = text;
    spoken = line;
    words.classList.remove('pop');
    void words.offsetWidth;
    words.classList.add('pop');
    if (line) sound.say(line); else sound.hush();
  };
  words.addEventListener('click', () => {
    sound.wake();
    if (spoken) sound.say(spoken); else sound.read(`${title.textContent}. ${body.textContent}`.replace(/^\. /, ''));
  });
  const landingsBy = (w: World) => WORLDS.filter((o) => o.land && (o === w || o.parent === w.id));
  const waiting = (w: World) => landingsBy(w).some((o) => !mornings.has(o.id));
  const labels = WORLDS.map((w) => {
    const button = names.appendChild(document.createElement('button'));
    button.type = 'button';
    button.textContent = w.name;
    if (w.id === 'earth') button.insertAdjacentHTML('beforeend', housePicture);
    // A little Sun where you can land. Moons are not named on the map, so there their planet carries it.
    if (landingsBy(w).length) button.insertAdjacentHTML('beforeend', `<i class="morning">${sunPicture}</i>`);
    button.addEventListener('click', () => goTo(w));
    return { button, world: w, body: system.bodies.get(w.id)!, wide: 0, over: !w.parent && w.at > 0 || w.id === 'sun' };
  });
  /** Everything on the screen that depends on where we are. */
  const dress = () => {
    const garden = travel === 0 && heading === 0, space = free(), ground = landed();
    const still = space && !flight;
    const landing = still && !ground && (focus?.id === 'earth' || !!focus?.land);
    document.body.classList.toggle('trip', garden || ground || landing);
    document.body.classList.toggle('canback', space && !!focus);
    document.body.classList.toggle('named', still && !ground);
    fly.innerHTML = landing ? (focus!.id === 'earth' ? housePicture : astronautPicture) : rocketPicture;
    fly.setAttribute('aria-label', !landing ? 'Fly up to space' : focus!.id === 'earth' ? 'Fly home to the garden' : `Land on ${called(focus!)}`);
    for (const { button, world } of labels) {
      button.classList.toggle('seen', !waiting(world));
      button.hidden = focus ? world.parent !== focus.id : !!world.parent;
    }
  };
  const nudge = (yes: boolean) => fly.classList.toggle('next', yes);
  show('Watch the Sun. Drag it to make the day go faster.');

  const sawMorning = (id: string) => {
    mornings.add(id);
    try { localStorage.setItem(MORNINGS, JSON.stringify([...mornings])); } catch { /* it still counts until the page closes */ }
  };

  const cut = (then: () => void) => {
    cover.classList.add('cut');
    setTimeout(() => { then(); cover.classList.remove('cut'); }, 320);
  };

  /** Up from the garden, or down to it. */
  const launch = (to: 0 | 1) => {
    if (heading === to) return;
    sound.wake();
    sound.hush();
    heading = to;
    ignition = to && travel === 0 ? IGNITION : 0;
    spin = 0;
    grip.clear();
    nudge(false);
    dawn = null;
    tour = !!to;
    if (to && travel === 0) {
      // Come out over the side the garden is on, with day on one half and night on the other.
      focus = worldOf('earth');
      look = firstLook(focus);
      flight = null;
      shown = 0;
    }
    show(to ? 'Up, up, up!' : 'Home in time for morning!');
    dress();
    if (calm.matches) cut(() => { if (heading === to) { ignition = 0; travel = to; arrived(); } });
  };

  const goTo = (to: World | null) => {
    if (!free() || landed()) return;
    sound.wake();
    tour = false;
    nudge(false);
    if (to === focus) { if (!flight) welcome(); return; }
    const from = focus, before = shot(), map = mapness();
    looks.yaw = looks.pitch = 0;
    focus = to;
    look = to ? firstLook(to) : { ...MAP_LOOK };
    // Which way the rocket's nose points: the way the target lies on the screen now.
    const way = (to ? system.bodies.get(to.id)!.position : new THREE.Vector3()).clone().sub(before.centre).applyQuaternion(before.quaternion.clone().invert());
    flight = { from, shot: before, k: 0, seconds: flightSeconds(from, to), map, heading: Math.hypot(way.x, way.y) > 1 ? clamp(Math.atan2(-way.x, way.y), -1.9, 1.9) : 0 };
    if (to) { if (to.parent) system.sharpen(to.parent); system.sharpen(to.id); system.face(to.id, look.yaw, flight.seconds + 2); }
    visit = 0;
    show(to ? `Off to ${called(to)}!` : 'Look at all the worlds!');
    dress();
    if (calm.matches) { const f = flight; cut(() => { if (flight === f) land(); }); }
  };
  /** The end of a flight. */
  const land = () => {
    flight = null;
    dress();
    welcome();
  };
  const welcome = () => {
    visit = 0; idle = 0;
    if (!focus) {
      mapVisits++;
      const next = WORLDS.find((w) => w.land && !mornings.has(w.id));
      if (news) show(news);
      else if (mapVisits === 1) show('You can tap any world to fly there.', 'any');
      else if (next && mapVisits % 2 === 0) show(next.parent ? `See the little Sun by ${planetOf(next).name}? Go there to land on ${called(next)}!` : `See the little Sun by ${next.name}? You can land there!`);
      else show('Every world goes round the Sun. Once round is one year.');
      news = '';
      return;
    }
    show(focus.painted ? `${focus.fact} This picture is a guess!` : focus.fact, focus.line, focus.name);
    nudge(!!focus.land || (focus.id === 'earth' && !waiting(focus)));
  };

  const groundOf = (w: World): Ground => {
    let ground = grounds.get(w.id);
    if (!ground) grounds.set(w.id, ground = LANDINGS[w.id]!.create(maps, home));
    haze.style.background = LANDINGS[w.id]!.veil;
    return ground;
  };
  /** Down to the world we are beside, or up from it. */
  const dropTo = (to: 0 | 1) => {
    if (!free() || flight || diving === to) return;
    sound.wake();
    sound.hush();
    nudge(false);
    diving = to;
    looks.yaw = looks.pitch = spin = 0;
    grip.clear();
    if (to) {
      renderer.compile(groundOf(focus!).scene, camera);
      landTurn = turnAt(BEFORE_DAWN);
      landTried = false;
    }
    show(to ? 'Down we go!' : 'Up, up, up!');
    dress();
    if (calm.matches) cut(() => { if (diving === to) { dive = to; touched(); } });
  };
  const touched = () => {
    idle = 0;
    dress();
    if (diving) show(LANDINGS[focus!.id]!.words.dark, undefined, focus!.name);
    else goTo(null); // straight back to the map
  };
  /** The Sun has crossed the horizon where we have landed. */
  const landCrossed = (day: boolean) => {
    const { id, name } = focus!, { words } = LANDINGS[id]!;
    sound.chime(day);
    if (!day) { show(words.sunset, undefined, name); return; }
    if (!mornings.has(id)) news = words.news;
    sawMorning(id);
    show(words.sunrise, undefined, name);
    nudge(true);
  };

  /** Home, always in time for the Sun to come up: Earth turns on to the end of the night first. */
  const goHome = () => {
    if (!free() || flight || focus?.id !== 'earth') return;
    sound.wake();
    nudge(false);
    tour = false;
    looks.yaw = looks.pitch = 0;
    const ahead = THREE.MathUtils.euclideanModulo(turnAt(BEFORE_DAWN) - turn, Math.PI * 2);
    if (calm.matches) { turn += ahead; look = firstLook(focus); launch(0); return; }
    dawn = { turn, look: { ...look }, k: 0 };
    show('Earth is turning your house to the morning!');
    dress();
  };
  const goBack = () => {
    if (landed()) dropTo(0);
    else if (focus) goTo(null);
  };

  fly.addEventListener('click', () => {
    if (travel === 0) launch(1);
    else if (landed()) dropTo(0);
    else if (focus?.land) dropTo(1);
    else goHome();
  });
  homePin.addEventListener('click', goHome);
  back.addEventListener('click', goBack);
  speaker.addEventListener('click', () => {
    sound.wake();
    speaker.setAttribute('aria-pressed', String(sound.toggle()));
  });

  const arrived = () => {
    idle = 0;
    dress();
    if (heading) welcome();
    else {
      tried = true; // no waiting: the Sun is on its way
      show('Still dark in the garden. Here comes the Sun!');
    }
  };

  /** The garden has just been carried across the line between day and night. */
  const crossed = (day: boolean) => {
    if (travel === 0 && heading === 0) {
      sound.chime(day);
      if (day) { sawMorning('earth'); show('Good morning! The Sun did not move. Earth turned back to it.'); nudge(true); }
      else { show('Night time! Where did the Sun go? Fly up and see!'); nudge(true); }
    } else if (travel === 1 && heading === 1 && focus?.id === 'earth' && !flight && !dawn && visit > 9) {
      nights++;
      if (nights < 5) sound.chime(day);
      show(day ? 'Good morning, house! Earth has turned you back to the Sun.' : 'Night time at your house. The Sun is still shining on the other side.', undefined, 'Earth');
    }
  };

  /* --- Fingers --------------------------------------------------------------------------------- */
  const ray = new THREE.Raycaster();
  const point = new THREE.Vector2();
  const grip = new Map<number, { x: number; y: number; at: number; moved: number }>();
  let pinch = 0, tapping = false;
  /** Where the Sun crosses the sky, a drag pulls it along. */
  const underSky = () => travel === 0 || landed();
  const turnBy = (delta: number) => {
    const was = isDay(turn);
    turn += Math.max(0, delta); // time only goes one way
    if (isDay(turn) !== was) crossed(!was);
  };
  const landTurnBy = (delta: number) => {
    const was = hourAngle(landTurn), { noon } = LANDINGS[focus!.id]!.words;
    landTurn += Math.max(0, delta);
    if (isDay(landTurn) !== Math.abs(was) < Math.PI / 2) landCrossed(isDay(landTurn));
    else if (noon && was < 0 && hourAngle(landTurn) >= 0 && isDay(landTurn)) show(noon, undefined, focus!.name);
  };
  const spread = () => { const [a, b] = [...grip.values()]; return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0; };
  const zoomBy = (factor: number) => {
    if (!free() || landed() || flight) return;
    idle = 0;
    // Zooming right out of a world is another way back to the map.
    if (focus && look.zoom * factor > FARTHEST) { grip.clear(); goTo(null); return; }
    look.zoom *= factor;
    clampLook(look, !focus);
  };

  canvas.addEventListener('pointerdown', (e) => {
    sound.wake();
    if (travel !== heading || dive !== diving || dawn) return;
    grip.set(e.pointerId, { x: e.clientX, y: e.clientY, at: e.timeStamp, moved: 0 });
    tapping = grip.size === 1;
    pinch = spread();
    spin = looks.yaw = looks.pitch = 0;
    try { canvas.setPointerCapture(e.pointerId); } catch { /* a synthetic pointer */ }
  });
  canvas.addEventListener('pointermove', (e) => {
    const g = grip.get(e.pointerId);
    if (!g) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y, dt = Math.max(0.004, (e.timeStamp - g.at) / 1000);
    g.x = e.clientX; g.y = e.clientY; g.at = e.timeStamp;
    g.moved += Math.abs(dx) + Math.abs(dy);
    if (g.moved > 12) tapping = false;
    if (underSky()) {
      // The Sun keeps up with the finger: its whole daytime path is twice `sky.side` wide.
      const half = Math.atan(Math.tan((framing.groundFov * Math.PI) / 360) * (innerWidth / innerHeight));
      const delta = Math.max(0, (dx / (innerWidth * (framing.sky.side / half))) * Math.PI * side);
      spin = clamp(spin * 0.6 + (delta / dt) * 0.4, 0, 3);
      if (g.moved > 12 && delta > 0) { idle = 0; if (travel) landTried = true; else tried = true; }
      if (travel) landTurnBy(delta); else turnBy(delta);
    } else if (grip.size > 1) {
      const now = spread();
      if (pinch > 0 && now > 0) zoomBy(pinch / now);
      pinch = now;
    } else {
      const k = 180 / Math.min(innerWidth, innerHeight) * (focus ? 0.8 : 0.35);
      look.yaw -= dx * k; look.pitch += dy * k;
      clampLook(look, !focus);
      looks.yaw = looks.yaw * 0.6 - (dx * k / dt) * 0.4;
      looks.pitch = looks.pitch * 0.6 + (dy * k / dt) * 0.4;
      if (g.moved > 12) { looked = true; idle = 0; }
    }
  });
  const release = (e: PointerEvent) => {
    const g = grip.get(e.pointerId);
    if (!g) return;
    sound.wake(); // a touch only counts as permission to play sound once it lifts
    grip.delete(e.pointerId);
    pinch = spread();
    if (e.timeStamp - g.at > 90 || grip.size) spin = looks.yaw = looks.pitch = 0;
    if (!tapping || e.type !== 'pointerup') return;
    spin = looks.yaw = looks.pitch = 0;
    ray.setFromCamera(point.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2), camera);
    if (!travel) { if (ray.intersectObject(garden.rocket.group, true).length) launch(1); return; }
    if (landed()) { if (ray.intersectObject(groundOf(focus!).rocket.group, true).length) dropTo(0); return; }
    // The camera is left in the garden's frame after drawing; worlds are found in their own.
    seeSystem(shot());
    ray.setFromCamera(point, camera);
    const id = system.pick(ray.ray, camera);
    if (id) goTo(worldOf(id));
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    zoomBy(Math.exp(clamp(e.deltaY, -120, 120) * 0.0016));
  }, { passive: false });
  addEventListener('keydown', (e) => {
    const x = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0, y = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0;
    if (e.key === 'Escape') goBack();
    if ((!x && !y) || travel !== heading || dive !== diving || dawn) return;
    sound.wake();
    e.preventDefault();
    idle = 0;
    if (!underSky()) { looks.yaw = x * 60; looks.pitch = y * 40; looked = true; }
    else if (x) { spin = 0.9; if (travel) landTried = true; else tried = true; } // either arrow hurries the Sun along
  });
  document.addEventListener('visibilitychange', () => sound.pause(document.hidden));

  /* --- Things pinned to the picture ------------------------------------------------------------- */
  const spot = new THREE.Vector3();
  const pinAt = (el: HTMLElement, x: number, y: number) => { el.style.transform = `translate(${x}px, ${y}px)`; };
  const updateHand = () => {
    const wanted = travel === heading && !flight && !grip.size && dive === diving && !dawn && (underSky() ? idle > ((travel ? landTried : tried) ? 20 : travel ? 5 : 3) : focus && !looked && idle > 7);
    hand.classList.toggle('on', !!wanted);
    if (!wanted) return;
    const k = calm.matches ? 0.5 : (time * 0.42) % 1, slide = smoothstep(k, 0.12, 0.8);
    let x: number, y: number;
    if (!underSky()) { x = innerWidth * (0.36 + slide * 0.28); y = room.clearHeight * 0.5 + (innerHeight - room.clearHeight) / 2 - room.raise; }
    else {
      // From the Sun, or over a dark sky from where it will come up.
      const now = travel ? landTurn : turn, at = (isDay(now) ? now : turnAt(8)) + slide * 0.75;
      (travel ? groundOf(focus!).sunAt(at, side, framing, spot) : spot.copy(sunDirection(at, home.lat, framing.sky, 0))).multiplyScalar(1000).add(camera.position).project(camera);
      x = ((spot.x + 1) / 2) * innerWidth; y = ((1 - spot.y) / 2) * innerHeight;
    }
    pinAt(hand, x, y);
    hand.style.opacity = String(calm.matches ? 1 : Math.min(1, k * 8, (1 - k) * 6));
  };
  type Box = { l: number; t: number; r: number; b: number };
  const hits = (a: Box, b: Box) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
  /** Names beside the worlds you can tap: planets on the map, or a visited planet's moons. Uses the system's camera. */
  const updateNames = () => {
    if (!free() || flight || landed()) return;
    const tall = isTall(room), pixels = innerHeight / 2 / Math.tan((FOV * Math.PI) / 360);
    const place = (p: THREE.Vector3) => {
      const depth = -spot.copy(p).applyMatrix4(camera.matrixWorldInverse).z;
      spot.copy(p).project(camera);
      return { x: ((spot.x + 1) / 2) * innerWidth, y: ((1 - spot.y) / 2) * innerHeight, depth };
    };
    const parent = focus && { ...place(system.bodies.get(focus.id)!.position), r: system.bodies.get(focus.id)!.radius };
    const sunAt = place(system.bodies.get('sun')!.position), high = tall ? 17 : 15;
    // Names keep clear of each other and of every world in the picture.
    const taken: Box[] = labels.filter((l) => !l.button.hidden).map(({ body: b }) => {
      const { x, y, depth } = place(b.position), r = (b.radius / depth) * pixels - 1;
      return { l: x - r, t: y - r, r: x + r, b: y + r };
    });
    for (const label of labels) {
      const { button, world, body: b } = label;
      if (button.hidden) continue;
      const { x, y, depth } = place(b.position), r = (b.viewRadius / b.radius > 1.5 && !focus ? 1.5 : 1) * (b.radius / depth) * pixels + 2;
      // Behind its planet a moon cannot be seen, so neither can its name.
      const lost = parent && depth > parent.depth && Math.hypot(x - parent.x, y - parent.y) < (parent.r / parent.depth) * pixels;
      button.style.visibility = lost ? 'hidden' : '';
      if (lost) continue;
      if (!label.wide) label.wide = button.offsetWidth;
      const half = label.wide / 2;
      // Names keep to the outside of the map, and swap sides rather than sit on another name.
      const spots = tall && !focus && world.id !== 'sun'
        ? (x > sunAt.x ? [1, -1] : [-1, 1]).map((d) => ({ x: x + d * (r + half), y }))
        : (label.over ? [-1, 1, -2] : [1, -1, 2]).map((d) => ({ x, y: y + Math.sign(d) * (r + high * (Math.abs(d) > 1 ? 2.2 : 1)) }));
      const boxes = spots.map((q) => ({ l: q.x - half, t: q.y - 9, r: q.x + half, b: q.y + 9 }));
      const best = Math.max(0, boxes.findIndex((box) => !taken.some((o) => hits(o, box))));
      const q = spots[best]!;
      taken.push(boxes[best]!);
      // A moon at the edge of a narrow screen keeps its whole name.
      const x0 = Math.min(Math.max(q.x, half + 4), innerWidth - half - 4);
      button.style.transform = `translate(${x0}px, ${q.y}px) translate(-50%, -50%)`;
    }
  };
  /** Uses the garden's camera, with the garden at the origin. */
  const updateHomePin = () => {
    let on = travel === 1 && heading === 1 && focus?.id === 'earth' && !flight && !dawn;
    if (on) {
      const d = camera.position.clone().normalize(), along = EARTH_CENTRE.dot(d);
      on = along < 0 || EARTH_CENTRE.lengthSq() - along * along > EARTH_R * EARTH_R; // not behind Earth
      if (on) {
        spot.set(0, 60, 0).project(camera);
        pinAt(homePin, ((spot.x + 1) / 2) * innerWidth, ((1 - spot.y) / 2) * innerHeight);
      }
    }
    homePin.hidden = !on;
  };

  /* --- Every frame --------------------------------------------------------------------------------- */
  let slow = 0;
  const step = (dt: number) => {
    time += dt; idle += dt;
    if (travel !== heading && !calm.matches) {
      if (ignition > 0) ignition -= dt;
      else {
        travel = clamp(travel + (heading ? dt / UP_SECONDS : -dt / DOWN_SECONDS), 0, 1);
        if (travel === heading) arrived();
      }
    }
    if (travel !== heading) return;
    if (dive !== diving && !calm.matches) {
      dive = clamp(dive + (diving ? dt : -dt) / DIVE_SECONDS, 0, 1);
      if (dive === diving) touched();
    }
    if (dawn) {
      dawn.k = Math.min(1, dawn.k + dt / 2.6);
      const k = smoothstep(dawn.k, 0, 1), end = turnAt(BEFORE_DAWN);
      turn = dawn.turn + THREE.MathUtils.euclideanModulo(end - dawn.turn, Math.PI * 2) * k;
      // To the morning side, where the house will be.
      const from = dawn.look, by = THREE.MathUtils.euclideanModulo(-72 - from.yaw + 180, 360) - 180;
      look = { yaw: from.yaw + by * k, pitch: lerp(from.pitch, 20 * side, k), zoom: lerp(from.zoom, 1, k) };
      if (dawn.k >= 1) launch(0);
      return;
    }
    if (!travel) {
      if (!grip.size) {
        const drift = idle > 3 || tried ? (Math.PI * 2) / GARDEN_DAY : 0;
        spin = drift + (spin - drift) * Math.exp(-dt * 2.2);
        turnBy(spin * dt);
      }
      return;
    }
    if (landed() && !grip.size) {
      const drift = idle > 4 || landTried ? (Math.PI * 2) / GARDEN_DAY : 0;
      spin = drift + (spin - drift) * Math.exp(-dt * 2.2);
      landTurnBy(spin * dt);
    }
    visit += dt;
    shown = Math.min(1, shown + dt / 1.6);
    const turned = ((Math.PI * 2) / EARTH_DAY) * dt * smoothstep(shown, 0, 1);
    turnBy(turned);
    if (flight && !calm.matches) {
      flight.k = Math.min(1, flight.k + dt / flight.seconds);
      if (flight.k >= 1) land();
    }
    if (!focus && !flight) year += dt / MAP_YEAR;
    if (!grip.size && !dive) {
      look.yaw += looks.yaw * dt; look.pitch += looks.pitch * dt;
      clampLook(look, !focus);
      looks.yaw *= Math.exp(-dt * 2.4); looks.pitch *= Math.exp(-dt * 2.4);
    }
    if (focus?.land && !flight && dive === 0 && !diving && visit > 8 && visit - dt <= 8 && !mornings.has(focus.id)) show(`Shall we land on ${called(focus)} and see the Sun come up?`, undefined, focus.name);
    if (tour && focus && !flight && visit > 13 && idle > 5) goTo(null);
    if (focus?.id === 'earth' && !flight && visit > 6 && visit - dt <= 6) {
      // Come back for the Moon, or here to see Earth turn?
      const moon = tour ? undefined : landingsBy(focus).find((w) => !mornings.has(w.id));
      if (moon) show(`See the little Sun by ${called(moon)}? You can land there!`, undefined, 'Earth');
      else show('Watch. Earth is turning. That is day, and that is night.', 'turning', 'Earth');
    }
    // Now and then a question, which `crossed` answers a few seconds later: by turns night and day.
    const ahead = THREE.MathUtils.euclideanModulo(Math.PI / 2 - turn, Math.PI), lead = (Math.PI * 2 * 5) / EARTH_DAY;
    if (focus?.id === 'earth' && !flight && visit > 9 && nights % 3 === 1 && ahead <= lead && ahead + turned > lead) show('Earth is still turning. Will it be day or night at your house next?', undefined, 'Earth');
  };

  const lens = (fov: number, near: number, far: number, raise: number) => {
    camera.fov = fov; camera.near = near; camera.far = far;
    camera.setViewOffset(size.x, size.y, 0, raise, size.x, size.y); // also updates the projection
    camera.updateMatrixWorld();
  };
  const seeSystem = (s: Shot) => {
    eyeOf(s, camera.position);
    // A flight across the middle goes round the Sun, not through it.
    if (camera.position.length() < 12 * EARTH_R) camera.position.setLength(12 * EARTH_R);
    camera.quaternion.copy(s.quaternion);
    lens(FOV, s.distance * 0.03, 1.2e6, raise());
  };

  /* Carrying a pose from the solar system into the garden's frame. */
  const toGarden = new THREE.Matrix4(), carry = new THREE.Quaternion(), frame = new THREE.Quaternion();
  const intoGarden = () => { spaceToGarden(turn, home.lat, toGarden); carry.setFromRotationMatrix(toGarden).multiply(system.earthFrame(frame).invert()); };
  const carried = (p: THREE.Vector3) => p.clone().sub(earth.position).applyQuaternion(carry).add(EARTH_CENTRE);

  const drawRocket = (position: THREE.Vector3, quaternion: THREE.Quaternion, scale: number) => {
    const rocket = garden.rocket.group;
    rocket.position.copy(position);
    rocket.quaternion.copy(quaternion);
    rocket.scale.setScalar(scale);
    if (!calm.matches && travel > 0.9) rocket.rotateZ(Math.sin(time * 0.9) * 0.05 * travel);
    if (!calm.matches && ignition > 0) rocket.position.x += Math.sin(time * 70) * 0.018;
  };
  const Z = new THREE.Vector3(0, 0, 1);

  /** Falling towards a world: closer and round to its morning side. */
  const falling = (): Shot => {
    const k = smoothstep(dive / AIR, 0, 1), body = system.bodies.get(focus!.id)!;
    const yaw = look.yaw + (THREE.MathUtils.euclideanModulo(-84 - look.yaw + 180, 360) - 180) * k;
    return worldShot(body, { yaw, pitch: lerp(look.pitch, 4, k), zoom: look.zoom * Math.pow(0.27 / look.zoom, k) }, room);
  };
  const drawLanding = () => {
    const still = calm.matches, moving = dive !== diving, down = clamp((dive - AIR) / (1 - AIR), 0, 1);
    const thrust = !moving ? 0 : diving ? 1 - smoothstep(down, 0.9, 1) : 1;
    const ground = groundOf(focus!);
    const { sunHeight } = ground.update({ camera, framing, turn: landTurn, side, homeTurn: turn, down, thrust, time, still, ratio });
    lens(framing.groundFov, 0.3, 2600, 0);
    renderer.render(ground.scene, camera);
    sound.update(smoothstep(sunHeight, -0.1, 0.1), 0, thrust * 0.8);
    homePin.hidden = true;
    updateHand();
  };

  const draw = (dt = 0) => {
    const still = calm.matches;
    haze.style.opacity = String(calm.matches ? 0 : smoothstep(dive, AIR - 0.17, AIR) * (1 - smoothstep(dive, AIR, AIR + 0.22)));
    if (dive > AIR) { renderer.clear(); drawLanding(); return; }
    intoGarden();
    renderer.clear();
    if (travel < 1) {
      const end = shot();
      const spotted = rocketSpot(room, end.distance, 0, 0);
      const arrival: Arrival = {
        position: carried(eyeOf(end)), quaternion: carry.clone().multiply(end.quaternion),
        sunPosition: carried(new THREE.Vector3()), sunRadius: system.bodies.get('sun')!.radius, rocket: spotted,
      };
      const sunDir = sunDirection(turn, home.lat, framing.sky, smoothstep(travel, 0.12, 0.6));
      const p = pose(travel, framing, sunDir, arrival);
      camera.position.copy(p.position);
      camera.quaternion.copy(p.quaternion);
      lens(p.fov, p.near, 45000, room.raise * smoothstep(travel, 0.2, 0.9));
      const moving = travel !== heading;
      const thrust = !moving ? 0 : ignition > 0 ? 0.35 + 0.65 * (1 - ignition / IGNITION) : heading ? 1 - smoothstep(travel, 0.8, 1) : lerp(0.75, 0.35, travel);
      drawRocket(p.rocketPosition, p.rocketQuaternion, p.rocketScale);
      sky.sun.visible = true;
      sky.update({
        camera, sunDir, stars: new THREE.Matrix4().makeRotationFromQuaternion(carry), lift: travel, altitude: p.altitude,
        sunPosition: p.sunPosition, sunRadius: p.sunRadius, time: still ? 0 : time, pixelRatio: ratio,
      });
      garden.update({ sunDir, lift: travel, altitude: p.altitude, time, grow: p.grow, thrust, still });
      sound.update(smoothstep(sunDir.y, -0.1, 0.1), 1 - smoothstep(travel, 0.05, 0.4), thrust);
      renderer.render(sky.scene, camera);
      renderer.render(garden.scene, camera);
    } else {
      const s = dive > 0 ? falling() : shot(), map = mapness(), go = dive > 0 ? smoothstep(dive, 0, AIR * 0.6) : flying();
      seeSystem(s);
      system.update({ camera, turn, year, map, shown, time: still ? 0 : time, dt: still ? 0 : dt, ratio, size, focus: focus?.id ?? null, leaving: flight && flight.k < 0.75 ? flight.from?.id ?? null : null });
      renderer.render(system.scene, camera);
      updateNames();

      // The same view again from the garden's side, for the rocket and the little house on Earth.
      // Always between us and the world, however close that is.
      const gap = focus && !flight ? s.distance - system.bodies.get(focus.id)!.radius : Infinity;
      const spotted = rocketSpot(room, Math.min(s.distance, gap / 0.45), go, flight?.heading ?? 0, map);
      camera.position.copy(carried(camera.position));
      camera.quaternion.premultiply(carry);
      camera.updateMatrixWorld();
      drawRocket(spotted.position.applyQuaternion(camera.quaternion).add(camera.position), camera.quaternion.clone().multiply(new THREE.Quaternion().setFromAxisAngle(Z, spotted.tilt)), spotted.scale);
      sky.sun.visible = false;
      const altitude = camera.position.distanceTo(EARTH_CENTRE) - EARTH_R;
      const near = map < 0.02 && altitude < 40 * EARTH_R;
      const p = pose(1, framing, Z, { position: camera.position, quaternion: camera.quaternion, sunPosition: Z, sunRadius: 1, rocket: spotted });
      const sunDir = sunDirection(turn, home.lat, framing.sky, 1);
      garden.update({ sunDir, lift: 1, altitude: near ? altitude : 1e6, time, grow: p.grow, thrust: go, still, rocketOnly: !near });
      sound.update(1, 0, go * 0.6);
      renderer.render(garden.scene, camera);
    }
    updateHomePin();
    updateHand();
  };

  let last = 0;
  const tick = (now: number) => {
    const gap = (now - last) / 1000;
    last = now;
    const dt = Math.min(gap, 0.05);
    step(dt);
    draw(dt);
    // On a slow device, trade sharpness for smoothness.
    slow = gap > 0.028 && gap < 0.3 ? slow + 1 : Math.max(0, slow - 1);
    if (slow > 50 && ratio > 0.8) { ratio = Math.max(0.8, ratio * 0.8); slow = 0; resize(); }
  };

  system.settle(year);
  dress();
  ready.then(() => {
    draw();
    cover.classList.add('away');
    last = performance.now();
    renderer.setAnimationLoop(tick);
    // The one-file build has no manifest and no files beside it. A new version may only take over
    // before the child has done anything.
    if (document.querySelector('link[rel=manifest]')) registerOffline(() => travel === 0 && heading === 0 && !tried);
  });

  if (import.meta.env.DEV || import.meta.env.VITE_PLAYTEST) {
    (window as unknown as { garden: unknown }).garden = {
      /** Hold one moment still, for pictures and checks. */
      hold(hour: number, lift: number, world?: string | null, landHour?: number, down = 1) {
        renderer.setAnimationLoop(null);
        turn = turnAt(hour); travel = lift; heading = lift > 0 ? 1 : 0; spin = 0; time = 2; shown = 1; flight = null;
        focus = world === null ? null : worldOf(world ?? 'earth');
        look = focus ? firstLook(focus) : { ...MAP_LOOK };
        if (focus) { system.sharpen(focus.id); system.face(focus.id, look.yaw, 0); }
        dive = diving = 0; dawn = null; tour = false;
        if (landHour !== undefined) { landTurn = turnAt(landHour); dive = down; diving = 1; }
        dress();
        if (lift === 1) { if (dive) touched(); else welcome(); }
        draw();
      },
      draw: () => draw(),
      /** Let time pass without waiting for it. */
      run(seconds: number) {
        renderer.setAnimationLoop(null);
        for (let t = 0; t < seconds; t += 1 / 30) step(1 / 30);
        draw(Math.min(seconds, 4)); // sizes ease in as they are drawn
      },
      state: () => ({ turn, travel, heading, day: isDay(turn), focus: focus?.id ?? null, flying: !!flight, dive, landTurn, mornings: [...mornings], year, look: { ...look }, words: body.textContent, name: title.textContent }),
      /** Where a world is on the screen, for a test's finger. */
      find(id: string) {
        seeSystem(shot());
        spot.copy(system.bodies.get(id)!.position).project(camera);
        return [((spot.x + 1) / 2) * innerWidth, ((1 - spot.y) / 2) * innerHeight];
      },
      home,
    };
  }
}

try {
  start();
} catch (error) {
  console.error(error);
  cover.textContent = 'This device cannot draw the garden. Try a newer browser.';
}
