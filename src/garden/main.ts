/**
 * "Why does the Sun go down?" A garden, a rocket and the whole solar system.
 *
 * The garden opens at the time of day it really is. The rocket goes, time runs on to the evening, and just before the
 * Sun touches the ground the camera lets go of Earth: the Sun stops, and the garden tips away into the dark. Beside
 * Earth a finger turns Earth, takes the Moon round it, and takes Earth round the Sun (beside.ts); never the Sun.
 * From there the way is open to the map and every world on it, and home again through the little window.
 *
 * Two scenes meet beside Earth: the garden's (its own frame, see turning.ts), drawn by nearby.ts, and the solar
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
import speakerPicture from '../pictures/speaker.svg?raw';
import astronautPicture from '../pictures/astronaut.svg?raw';
import planetPicture from '../pictures/planet.svg?raw';
import { createEarthside } from './beside';
import { createCake } from './cake';
import { deviceHome } from './homes';
import { createGarden } from './garden';
import { createSky, EARTH_CENTRE, loadMaps } from './sky';
import { createSound } from './sound';
import type { Friend } from './models';
import { createHint, type Pointing } from './hint';
import { askFor, HOME, loadPictures, nextAt, onMap, savePictures, type Next, type Where } from './goal';
import { createNearby, growAt } from './nearby';
import { createPane } from './pane';
import { createPictures } from './pictures';
import { lineSeconds } from './voice';
import { frameFor } from './journey';
import { LET_GO, stageCamera, type Mode } from './letgo';
import { moonHeight, moonPhase, turnNow } from './tonight';
import { EARTH_R, hourAngle, hourOf, isDay, spaceToGarden, sunDirection, turnAt } from './turning';
import { registerOffline } from '../session/offline';
import { createSystem, mapUrl } from '../space/system';
import { between, clampLook, eyeOf, FARTHEST, firstView, flightSeconds, FOV, isTall, MAP_IN, MAP_LOOK, MAP_OUT, mapShot, rocketSpot, round, worldShot, type Look, type Room, type Shot } from '../space/view';
import type { Ground } from '../space/ground';
import { LANDINGS } from '../space/landings';
import { called, EARTH_DAY, isNear, MOON_MET, moonSeconds, morningLine, shownSize, WORLDS, worldOf, yearLine, type World } from '../space/worlds';

const { smoothstep, lerp, clamp, euclideanModulo, DEG2RAD } = THREE.MathUtils;
const TAU = Math.PI * 2;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('view'), words = $('words'), fly = $<HTMLButtonElement>('fly'), speaker = $<HTMLButtonElement>('sound'), cover = $('cover');
const back = $('back'), names = $('names'), haze = $('haze'), gate = $('start'), again = $('again');
speaker.innerHTML = speakerPicture;
again.innerHTML = `${rocketPicture}<svg viewBox="0 0 32 32" fill="none" stroke="#2d5fd0" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M27.5 19A12 12 0 1 1 25 8.2M25.8 2.5V9h-6.5"/></svg>`;
back.innerHTML = '<svg viewBox="0 0 32 32" fill="none" stroke="#2d5fd0" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M27 16H6M15 6 5 16l10 10"/></svg>';

/** The rocket on its pad roars for this long, in seconds, before it lifts; and it comes down again in this long. */
const IGNITION = 1, TOUCHDOWN = 2.4;
/** When the first trip begins, and how long before evening a later one may be for time to run on to it. */
const FIRST_TRIP = turnAt(15.2), SOON = 72 * DEG2RAD;
/** How fast the garden turns as the Sun sinks, and while the camera is leaving, in radians a second. */
const LEAVE_SECONDS = 5.5;
/** A landing or take-off, in seconds, and how much of it is spent in space before the ground. */
const DIVE_SECONDS = 6, AIR = 0.4;
/** The hand's show, in seconds. */
const SHOW = { every: 4.6, from: 0.6, to: 3 };
/** Seconds of doing nothing before the hand has an idea: a look round, then where to go. */
const IDEA = { look: 6, go: 12 };
/** Where the Moon is on its way round when it is met from the map, in its own seconds: beside Earth, and all in the picture. */
const MOON_WAITS = 5;
/**
 * A landing is just before dawn, and the world turns by itself, as it really does. How fast, in radians a second:
 * slowly enough to say hello to whoever is there before the Sun comes, then on through the day.
 */
const BEFORE_DAWN = 5.05, WORLD_TURNS = { dawn: 1.15 * DEG2RAD, day: 3.6 * DEG2RAD, night: 9 * DEG2RAD };

/**
 * A world's year beside ours: Earth goes round the Sun, and the world goes round at its own true pace,
 * anticlockwise as seen from the north. Far worlds hardly move, which is the point.
 */
function yearWheel(w: World): string {
  const ours = 6, inner = w.year < 365, earth = w.id === 'earth' ? 25 : inner ? 27 : 16, own = inner ? 16 : 27;
  const go = (r: number, seconds: number, dot: string) => `<circle r="${r}" class="orbit"/><g style="animation-duration:${seconds.toFixed(2)}s"><circle cx="${r}" ${dot}/></g>`;
  return `<svg viewBox="-34 -34 68 68"><circle r="8" fill="#ffb02e"/>${go(earth, ours, 'r="5" fill="#2f86e8"')}${w.id === 'earth' ? '' : go(own, (ours * w.year) / 365.25, 'r="6" fill="#e0503c"')}</svg>`;
}

function start() {
  const home = deviceHome(), side: 1 | -1 = home.lat >= 0 ? 1 : -1;
  const testing = import.meta.env.DEV || import.meta.env.VITE_PLAYTEST;
  /** The time now. A test may choose it: ?now=2026-12-25T21:00Z */
  const pretend = testing ? new URLSearchParams(location.search).get('now') : null;
  const clock = () => (pretend ? new Date(pretend) : new Date());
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
  const nearby = createNearby({ renderer, camera, sky, garden, home, calm: () => calm.matches });
  const system = createSystem(home, maps);
  const earth = system.bodies.get(HOME)!;
  const sound = createSound(), hint = createHint(SHOW), pane = createPane(), cake = createCake();
  const grounds = new Map<string, Ground>(); // each built on its first landing
  const lit = loadPictures(); // the pictures that have been done, kept between visits
  const seen = new Set<string>(); // the worlds flown to since the page opened

  let started = false; // nothing happens, and nothing can be heard, before the first touch
  /** `space` is the map, or beside a world, or standing on one. */
  let place: 'garden' | /** The rocket goes and the Sun sinks. */ 'blast' | /** The camera has let go. */ 'leave' | 'earth' | 'space' = 'garden';
  let gone = 0; // seconds since the rocket was pressed, or how far the camera has gone
  let run = { from: 0, by: 0, seconds: 1, late: false }; // time running on to the evening, or `late`: it is not
  let rocketDown = 0; // seconds until the rocket is back on its pad
  let toMap = false; // on the way out from beside Earth
  let next: Next | null = null, reminders = 0; // what there is to touch now (goal.ts), and how often it has been asked for
  let quiet = 0, idle = 0, visit = 0; // seconds since the last touch or line, since the last touch, and here
  let shown = 0; // the rest of the solar system fades in once we leave Earth
  let framing = frameFor(1), wobble = 9;
  const size = new THREE.Vector2();
  // Room for the picture beside a world and on the map, which has no big button.
  const room: Room = { width: 1, height: 1, clearHeight: 1, raise: 0 }, mapRoom: Room = { ...room };
  let time = 0, moons = 0, looked = false, mapVisits = 0;
  let landTurn = 0, dive = 0, diving: 0 | 1 = 0; // 1 is standing on the world in `focus`
  let morning = false; // it has come, where we stand

  /* --- Words --------------------------------------------------------------------------------------- */
  const title = words.querySelector('b')!, body = words.querySelector('span')!, wheel = words.querySelector('i')!;
  let queue: string[] = [], told = 0;
  /** Say a line, then the others after it. The name is only read when it is new. */
  const show = (text: string, name = '', ...then: string[]) => {
    queue = then.filter(Boolean);
    if (body.textContent === text && title.textContent === name) return;
    const fresh = name && name !== title.textContent;
    title.textContent = name;
    body.textContent = text;
    wheel.hidden = !focus?.orbit || place !== 'space' || text !== yearLine(focus);
    words.classList.toggle('year', !wheel.hidden);
    if (!wheel.hidden) wheel.innerHTML = yearWheel(focus!);
    told = time;
    quiet = 0;
    words.classList.remove('pop');
    void words.offsetWidth;
    words.classList.add('pop');
    sound.say(fresh ? `${name}. ${text}` : text);
  };
  const repeat = () => { told = time; quiet = 0; sound.say(`${title.textContent}. ${body.textContent}`.replace(/^\. /, '')); };
  words.addEventListener('click', () => { sound.wake(); repeat(); });
  const busy = () => queue.length > 0 || sound.talking;

  const earthside = createEarthside({
    canvas, nearby, pane, hint, sound, home, ratio: () => ratio, calm: () => calm.matches, now: clock,
    show: (line, ...then) => show(line, '', ...then), busy, waiting: () => queue.length > 0,
    learned: (mode) => { lit.add(mode); savePictures(lit); dress(); },
  });
  /** The first trip begins in the afternoon, so that the Sun is there to be watched. After that it is the time it really is. */
  let made = false; // the garden is at that afternoon, not at the real time
  const opening = () => { made = !lit.has('turn'); return made ? FIRST_TRIP : turnNow(clock(), home); };
  earthside.turn = opening();

  const resize = () => {
    const w = innerWidth, h = innerHeight;
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    size.set(w, h);
    framing = frameFor(w / h);
    nearby.size(w, h, ratio);
    earthside.resize(w, h);
    // What the words leave free.
    const tall = w < h, short = h < 480;
    const fit = (r: Room, above: number, below: number) => Object.assign(r, { width: w, height: h, clearHeight: h - below - above, raise: (below - above) / 2 });
    fit(room, tall ? 90 : short ? 50 : 84, tall ? 230 : short ? 10 : 112);
    fit(mapRoom, tall ? 92 : short ? 50 : 84, tall ? 96 : 14);
  };
  addEventListener('resize', () => labels.forEach((l) => { l.wide = 0; }));
  addEventListener('resize', resize);

  /* --- Where we are in space ------------------------------------------------------------------- */
  // `focus` null is the map. A flight goes from the shot left behind to the live view of the target.
  let focus: World | null = null;
  let far = false; // the map of every world, not only the near ones
  let farness = 0; // the same, eased, for the rocket's place on it
  let look: Look = { ...MAP_LOOK };
  interface Flight { from: World | null; shot: Shot; k: number; seconds: number; map: number; heading: number }
  let flight: Flight | null = null;
  const looks = { yaw: 0, pitch: 0 }; // drifting on after a drag
  const landed = () => place === 'space' && dive === 1 && diving === 1;
  /** Out in space with nothing under way, so a tap may start something. */
  const free = () => place === 'space' && dive === diving;

  /** A world where it will be when we get there. */
  const there = (id: string) => ({ ...system.bodies.get(id)!, position: system.placeOf(id, moons) });
  const firstLook = (w: World, from?: number): Look => firstView(there(w.id), w.parent ? there(w.parent) : undefined, room, from);
  /** Earth is met, and left, exactly as it is seen from beside it. */
  const earthShot = (): Shot => {
    const s = earthside.stage, frame = system.earthFrame();
    return { centre: earth.position.clone(), quaternion: frame.multiply(stageCamera(s, side).quaternion), distance: s.distance };
  };
  const target = (): Shot => (focus?.id === HOME ? earthShot() : focus ? worldShot(system.bodies.get(focus.id)!, look, room) : mapShot(look, mapRoom, far));
  const shot = (): Shot => {
    if (!flight) return target();
    const family = (w: World | null) => w && (w.parent ?? w.id), home = family(focus);
    return home && home === family(flight.from) ? round(flight.shot, target(), flight.k, system.bodies.get(home)!.position) : between(flight.shot, target(), flight.k);
  };
  const mapness = () => {
    const to = focus ? 0 : 1;
    return flight ? lerp(flight.map, to, smoothstep(flight.k, 0.1, 0.9)) : to;
  };
  /** How much this is still, or already, the picture from beside Earth. */
  const earthness = () => (flight && focus?.id === HOME ? smoothstep(flight.k, 0.1, 0.95) : flight?.from?.id === HOME ? 1 - smoothstep(flight.k, 0.05, 0.9) : 0);
  /** How far the picture is moved from the middle of the screen, in pixels. */
  const shift = () => {
    const e = earthness(), s = earthside.stage;
    return { x: lerp(0, size.x / 2 - s.x, e), y: lerp(lerp(room.raise, mapRoom.raise, mapness()), size.y / 2 - s.y, e) };
  };
  const flying = () => (flight ? Math.sin(Math.PI * clamp(flight.k * 1.04 - 0.02, 0, 1)) ** 0.6 : 0);

  /* --- Buttons ---------------------------------------------------------------------------------- */
  /** Where the child is, for what to touch next. */
  const where = (): Where => ({
    place: place === 'garden' ? 'garden' : place !== 'space' ? 'earth' : landed() ? 'ground' : focus ? 'beside' : 'map',
    world: focus?.id, mode: earthside.mode, rested: earthside.rested, morning, far, lit, seen,
  });
  const ask = () => { const at = where(); return askFor(nextAt(at), at); };
  /** Ask for it again, after a wait or a touch somewhere else. */
  const remind = () => {
    hint.replay();
    if (!next || busy()) return;
    const line = ask();
    if (body.textContent === line) repeat(); else show(line, title.textContent!);
  };
  const labels = WORLDS.map((w) => {
    const button = names.appendChild(document.createElement('button'));
    button.type = 'button';
    button.textContent = w.name;
    if (w.id === HOME) button.insertAdjacentHTML('beforeend', housePicture);
    if (w.land) button.insertAdjacentHTML('beforeend', astronautPicture); // the rocket can land there
    button.addEventListener('click', () => goTo(w));
    return { button, world: w, body: system.bodies.get(w.id)!, wide: 0, over: !w.parent && w.at > 0 || w.id === 'sun' };
  });
  // The way out to the rest, on the map of the near ones.
  const more = names.appendChild(document.createElement('button'));
  more.id = 'more';
  more.type = 'button';
  more.innerHTML = `${planetPicture}<span>More</span>`;
  more.setAttribute('aria-label', 'More worlds');
  more.addEventListener('click', () => goTo(null, true));
  const pictures = createPictures($('pictures'), (mode) => choose(mode), () => leaveEarth());
  /** Everything on the screen that depends on where we are. */
  const dress = () => {
    const still = free() && !flight, ground = landed(), landing = still && !ground && !!focus?.land;
    const set = (name: string, on: boolean) => document.body.classList.toggle(name, on);
    const beside = place === 'earth' && !toMap && !earthside.goingIn;
    set('waiting', !started);
    set('go', place === 'garden' && rocketDown <= 0 || ground || landing);
    set('canback', started && (place === 'garden' || beside || free()));
    // The first turning of Earth comes by itself. After it, and on every later visit, everything is there to choose.
    set('beside', beside && lit.has('turn'));
    set('named', still && !ground);
    set('riding', place === 'leave' || place === 'blast');
    fly.innerHTML = landing ? astronautPicture : rocketPicture;
    fly.setAttribute('aria-label', !landing ? 'Fly up to space' : `Land on ${called(focus!)}`);
    back.setAttribute('aria-label', place === 'earth' ? 'Home to the garden' : place === 'garden' ? 'Back to the start' : ground || focus ? 'Back to all the worlds' : far ? 'Back to the near worlds' : 'Back to Earth');
    for (const { button, world } of labels) button.hidden = focus ? world.parent !== focus.id : !onMap(world.id, far);
    more.hidden = !!focus || far;
  };

  const cut = (then: () => void) => {
    cover.classList.add('cut', 'dark');
    setTimeout(() => { then(); cover.classList.remove('cut'); }, 320);
  };

  /** Work out what there is to touch now, and start pointing afresh if it has changed. */
  const guide = () => {
    const now = started && dive === diving && !flight && !toMap && !earthside.goingIn && place !== 'blast' && place !== 'leave' && rocketDown <= 0 ? nextAt(where()) : null;
    pictures.dress({ lit, open: earthside.mode, next: now?.touch === 'picture' && !busy() ? now.picture! : null });
    if (now?.touch === next?.touch && now?.world === next?.world && now?.picture === next?.picture && now?.soft === next?.soft) return;
    next = now;
    reminders = 0;
    hint.replay();
  };

  /* --- The garden, and letting go of it --------------------------------------------------------- */
  const hello = (): [string, ...string[]] => (isDay(earthside.turn)
    ? ['This is your garden. Every evening the Sun goes down. Where does it go?', 'Let’s find out! Press the rocket.']
    : ['It is night at your house. Where has the Sun gone?', 'Let’s find out! Press the rocket.']);
  /** The first touch: it also lets the voice speak, so the first line is said from inside it. */
  const begin = (afresh: boolean) => {
    if (started) return;
    started = true;
    gate.hidden = true;
    sound.wake();
    idle = 0;
    if (afresh) { lit.clear(); seen.clear(); savePictures(lit); mapVisits = 0; earthside.turn = opening(); }
    dress();
    const [first, ...then] = hello();
    show(first, '', ...then);
  };
  /** Back to the big play button. Once Earth has been turned, it can all be played again from there. */
  const stop = () => {
    started = false;
    sound.hush();
    queue = [];
    title.textContent = body.textContent = '';
    fly.classList.remove('next');
    gate.hidden = false;
    again.hidden = !lit.has('turn');
    dress();
  };
  gate.addEventListener('click', () => begin(false));
  again.addEventListener('click', (e) => { e.stopPropagation(); begin(true); });

  /**
   * The rocket goes, and time runs on to the evening. Not from the night or the morning, though: the Sun would race
   * right across the sky, which is the one thing not to show. Then we just come out beside Earth, as it is now.
   */
  const launch = () => {
    if (place !== 'garden' || rocketDown > 0) return;
    sound.wake();
    // Home again before Earth was ever turned: from the afternoon, as at first.
    if (!lit.has('turn') && euclideanModulo(LET_GO - earthside.turn, TAU) > SOON) { cut(() => { earthside.turn = opening(); launch(); }); return; }
    sound.hush();
    place = 'blast';
    gone = 0;
    const by = euclideanModulo(LET_GO - earthside.turn, TAU), late = by > SOON;
    run = { from: earthside.turn, by, seconds: clamp(by / (26 * DEG2RAD), 4.6, 8), late };
    show(late ? 'Up, up, up!' : 'Up, up, up! Now watch the Sun.');
    dress();
    if (calm.matches) if (late) hurry(); else cut(() => { earthside.turn = LET_GO; letGoNow(); });
  };
  /**
   * Just before the Sun touches the ground everything stops, and we go up. Earth waits until we are there and the
   * camera is still: while both move, nobody can tell which of them it is.
   */
  const letGoNow = () => {
    if (place !== 'blast') return;
    place = 'leave';
    gone = 0;
    show('Stop! Let’s go up high, and see what is really happening.');
    dress();
  };
  const arrive = () => {
    if (place !== 'leave') return;
    place = 'earth';
    earthside.enter(!lit.has('turn'));
    idle = visit = 0;
    dress();
  };
  /** Somebody who has seen it before may go straight on. */
  const hurry = () => {
    if (!lit.has('turn') || cover.classList.contains('cut')) return;
    cut(() => {
      const now = run.late ? earthside.turn : turnAt(20.6);
      place = 'leave'; arrive();
      earthside.turn = now;
    });
  };

  const choose = (mode: Mode) => {
    if (place !== 'earth' || toMap || earthside.goingIn) return;
    sound.wake();
    idle = 0;
    earthside.choose(mode);
    dress();
  };
  /** Home through the window: the garden as it is now, and the rocket comes down after us. */
  const goHome = () => {
    if (place !== 'earth' || toMap || earthside.goingIn) return;
    sound.wake();
    show('Home we go, to the time it really is!');
    const inside = () => {
      place = 'garden';
      made = false;
      idle = 0;
      rocketDown = calm.matches ? 0 : TOUCHDOWN;
      const day = isDay(earthside.turn), up = Math.cos(earthside.turn - moonPhase(clock())) > 0.1 && moonHeight(clock(), home) > 8 * DEG2RAD;
      show(day ? 'Home again! It is daytime. Earth has turned your house to the Sun.' : 'Home again! It is night. Earth has turned your house away from the Sun.', '', !day && up ? 'Look, there is the Moon! Can you see it out of your window too?' : '');
      dress();
    };
    if (calm.matches) cut(() => earthside.goIn(inside)); else earthside.goIn(inside);
    dress();
  };
  pane.button.addEventListener('click', goHome);
  /** Out to the map: Earth as it is met from there first, and then the flight. */
  const leaveEarth = () => {
    if (place !== 'earth' || toMap || earthside.goingIn) return;
    sound.wake();
    toMap = true;
    dress();
  };

  /* --- Space -------------------------------------------------------------------------------------- */
  /** To a world, or to the map: the near one unless `out`. */
  const goTo = (to: World | null, out = false) => {
    if (!started || !free() || landed()) return;
    sound.wake();
    if (to === focus && (to || out === far)) { if (!flight) welcome(); return; }
    // On the map our Moon is not where its orbit has it, so nobody sees it moved to where it is best met.
    if (!focus && !flight && to?.id === HOME) moons = MOON_WAITS;
    if (!focus && !flight && to?.id === 'moon') moons = moonSeconds(to.year) * euclideanModulo((MOON_MET - to.at) / 360, 1);
    const from = focus, before = shot(), map = mapness(), yaw = look.yaw;
    looks.yaw = looks.pitch = 0;
    focus = to;
    if (!to) far = out;
    look = !to || to.id === HOME ? { ...MAP_LOOK } : firstLook(to, from && to.parent === from.id ? euclideanModulo(yaw + 180, 360) - 180 : undefined);
    // Which way the rocket's nose points: the way the target lies on the screen now.
    const way = (to ? system.placeOf(to.id, moons) : new THREE.Vector3()).clone().sub(before.centre).applyQuaternion(before.quaternion.clone().invert());
    flight = { from, shot: before, k: 0, seconds: flightSeconds(from, to), map, heading: Math.hypot(way.x, way.y) > 1 ? clamp(Math.atan2(-way.x, way.y), -1.9, 1.9) : 0 };
    if (to) LANDINGS[to.id]?.fetch?.();
    if (to) { if (to.parent) system.sharpen(to.parent); system.sharpen(to.id); system.face(to.id, look.yaw, flight.seconds + 2); }
    visit = 0;
    show(to?.id === HOME ? 'Back to Earth!' : to ? `Off to ${called(to)}!` : out ? 'Look at all the worlds!' : 'Let’s look at the map!');
    dress();
    if (calm.matches) { const f = flight; cut(() => { if (flight === f) land(); }); }
  };
  /** The end of a flight. */
  const land = () => {
    flight = null;
    if (focus?.id === HOME) {
      focus = null;
      place = 'earth';
      shown = 0;
      idle = visit = 0;
      earthside.enter(!lit.has('turn'));
      dress();
      return;
    }
    dress();
    welcome();
  };
  const welcome = () => {
    visit = 0; idle = 0;
    if (!focus) {
      mapVisits++;
      show(mapVisits === 1 ? 'Look at all the worlds! They all turn, just like Earth.' : 'So many worlds!', '', 'Tap one to fly there.');
      return;
    }
    seen.add(focus.id);
    const painted = focus.painted ? 'Nobody has a photo of it yet, so this picture is a guess!' : '';
    show(focus.fact, focus.name, painted, focus.land ? ask() : morningLine(focus), focus.parent || !focus.orbit ? '' : yearLine(focus));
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
    diving = to;
    looks.yaw = looks.pitch = 0;
    grip.clear();
    if (to) {
      renderer.compile(groundOf(focus!).scene, camera);
      landTurn = turnAt(BEFORE_DAWN);
      morning = false;
    }
    show(to ? 'Down we go!' : 'Up, up, up!');
    dress();
    if (calm.matches) cut(() => { if (diving === to) { dive = to; touched(); } });
  };
  const touched = () => {
    idle = 0;
    dress();
    if (!diving) goTo(null, !isNear(focus!)); // straight back to the map
    else show(LANDINGS[focus!.id]!.words.dark, focus!.name, `${focus!.name} is turning, just like Earth. Soon it will be morning here!`);
  };
  /** The world has turned us into the light, or out of it. */
  const landCrossed = (day: boolean) => {
    const { name } = focus!, { words } = LANDINGS[focus!.id]!;
    sound.chime(day);
    if (!day) { show(words.sunset, name); return; }
    morning = true;
    show(`Good morning! ${name} has turned us round to the Sun.`, name, words.sunrise);
  };
  const turnLand = (dt: number) => {
    const h = hourAngle(landTurn), was = isDay(landTurn), { noon } = LANDINGS[focus!.id]!.words;
    landTurn += dt * (was || h > -1.5 && h < 0 && morning ? WORLD_TURNS.day : morning ? WORLD_TURNS.night : WORLD_TURNS.dawn);
    if (isDay(landTurn) !== was) landCrossed(!was);
    else if (noon && h < 0 && hourAngle(landTurn) >= 0 && was) show(noon, focus!.name);
  };

  const goBack = () => {
    if (!started) return;
    if (place === 'garden') stop();
    else if (place === 'earth') goHome();
    else if (place !== 'space') return;
    else if (landed()) dropTo(0);
    else if (focus) goTo(null, !isNear(focus));
    else if (far) goTo(null);
    else goTo(worldOf(HOME));
  };
  const press = () => {
    if (!started) return;
    if (place === 'garden') launch();
    else if (landed()) dropTo(0);
    else if (focus?.land) dropTo(1);
  };
  fly.addEventListener('click', press);
  back.addEventListener('click', goBack);
  speaker.addEventListener('click', () => {
    sound.wake();
    const on = sound.toggle();
    speaker.setAttribute('aria-pressed', String(on));
    if (on && started) repeat();
  });

  /* --- Fingers --------------------------------------------------------------------------------- */
  const ray = new THREE.Raycaster();
  const point = new THREE.Vector2();
  /** Whoever was touched last hops twice, so that touching them is answered. Added only while drawing. */
  let hop: (Friend & { at: number }) | null = null;
  const reach = new THREE.Box3();
  const hopping = (scene: THREE.Scene) => {
    const k = hop ? (time - hop.at) / 0.38 : 2, up = k < 2 ? Math.abs(Math.sin(Math.PI * k)) * (k < 1 ? 0.55 : 0.3) : 0;
    if (hop) hop.group.position.y += up;
    renderer.render(scene, camera);
    if (hop) hop.group.position.y -= up;
  };
  const grip = new Map<number, { x: number; y: number; at: number; moved: number }>();
  let pinch = 0, tapping = false;
  const onGround = () => place === 'garden' || landed();
  const spread = () => { const [a, b] = [...grip.values()]; return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0; };
  const zoomBy = (factor: number) => {
    if (!free() || landed() || flight) return;
    idle = 0;
    // Zooming right out of a world is another way back to the map.
    if (focus && look.zoom * factor > FARTHEST) { grip.clear(); goBack(); return; }
    // On the map it goes out to every world, or in again.
    if (!focus && (far ? look.zoom * factor < MAP_IN : look.zoom * factor > MAP_OUT)) { grip.clear(); goTo(null, !far); return; }
    look.zoom *= factor;
    clampLook(look, !focus);
  };

  canvas.addEventListener('pointerdown', (e) => {
    sound.wake();
    quiet = 0; reminders = 0; idle = 0;
    if (place === 'blast' || place === 'leave') { hurry(); return; }
    if (place === 'earth') { if (!toMap) earthside.down(e); return; }
    if (dive !== diving) return;
    grip.set(e.pointerId, { x: e.clientX, y: e.clientY, at: e.timeStamp, moved: 0 });
    tapping = grip.size === 1;
    pinch = spread();
    looks.yaw = looks.pitch = 0;
    try { canvas.setPointerCapture(e.pointerId); } catch { /* a synthetic pointer */ }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (place === 'earth') { earthside.move(e); return; }
    const g = grip.get(e.pointerId);
    if (!g) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y, dt = Math.max(0.004, (e.timeStamp - g.at) / 1000);
    g.x = e.clientX; g.y = e.clientY; g.at = e.timeStamp;
    g.moved += Math.abs(dx) + Math.abs(dy);
    if (g.moved > 12) tapping = false;
    if (onGround()) return; // nothing in the sky is moved by a finger
    if (grip.size > 1) {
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
    sound.wake(); // a touch only counts as permission to play sound once it lifts
    quiet = 0;
    if (place === 'earth') { earthside.up(e); return; }
    const g = grip.get(e.pointerId);
    if (!g) return;
    grip.delete(e.pointerId);
    hint.replay();
    pinch = spread();
    if (e.timeStamp - g.at > 90 || grip.size) looks.yaw = looks.pitch = 0;
    if (e.type !== 'pointerup' || !tapping && !onGround()) return;
    looks.yaw = looks.pitch = 0;
    ray.setFromCamera(point.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2), camera);
    if (onGround()) {
      const { rocket, friends } = place === 'space' ? groundOf(focus!) : garden;
      const friend = friends.find(({ group }) => group.visible && ray.ray.intersectsBox(reach.setFromObject(group)));
      const sun = nearby.sun;
      if (tapping && ray.intersectObject(rocket.group, true).length) press();
      else if (friend) { hop = { ...friend, at: time }; sound.hello(friend.voice); }
      // Pulled or touched, the Sun answers, and stays where it is.
      else if (place === 'garden' && Math.hypot(e.clientX - sun.x, e.clientY - sun.y) < sun.r * 1.6) { wobble = 0; if (!busy()) show('Hello, Sun! Nobody can move it. Press the rocket, and see!'); }
      else remind();
      return;
    }
    if (flight) return;
    // The camera is left in the garden's frame after drawing; worlds are found in their own.
    seeSystem(shot());
    ray.setFromCamera(point, camera);
    const id = system.pick(ray.ray, camera);
    if (id) goTo(worldOf(id)); else if (next && !focus) remind();
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  addEventListener('wheel', (e) => {
    e.preventDefault();
    zoomBy(Math.exp(clamp(e.deltaY, -120, 120) * 0.0016));
  }, { passive: false });
  addEventListener('keydown', (e) => {
    const x = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0, y = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0;
    if (e.key === 'Escape') goBack();
    if (!started || (!x && !y)) return;
    if (place === 'earth' && !toMap) earthside.key(x > 0 || y > 0);
    else if (free() && !landed()) { looks.yaw = x * 60; looks.pitch = y * 40; looked = true; }
    else return;
    sound.wake();
    e.preventDefault();
    idle = quiet = reminders = 0;
  });
  document.addEventListener('visibilitychange', () => sound.pause(document.hidden));

  /* --- Pointing --------------------------------------------------------------------------------- */
  const spot = new THREE.Vector3();
  /** What to point at now, if anything: the next thing to touch once it has been asked for, or after a wait an idea. */
  const pointing = (): Pointing['at'] | 'friend' | null => {
    if (!started) return 'start';
    if (!next || queue.length) return null;
    if (next.touch === 'picture') return idle > 5 && quiet > 5 ? 'picture' : null; // it glows already
    if (next.touch === 'path') return earthside.pointing() && 'path'; // not while one picture turns into the next
    if (!next.soft) return next.touch;
    if (place === 'space' && focus && !landed() && !looked && idle > IDEA.look && idle < IDEA.go) return 'look';
    if (next.touch === 'map' && quiet < 5) return null; // the hand comes where the words were
    return idle > (landed() && !morning ? 1 : IDEA.go) ? next.touch : null;
  };
  let worldSpot = { x: 0, y: 0, r: 0 };
  const updateHint = () => {
    const at = pointing(), held = grip.size > 0;
    document.body.classList.toggle('above', at === 'picture' || at === 'map');
    fly.classList.toggle('next', at === 'button');
    if (at === 'path') hint.point(earthside.pointing());
    else if (at === 'world') hint.point({ at, held, ...worldSpot });
    else if (at === 'friend') {
      const friends = groundOf(focus!).friends.filter((f) => f.group.visible), who = friends.find((f) => f.voice === 'rover') ?? friends.find((f) => f.voice === 'child');
      if (!who) { hint.point(null); return; }
      reach.setFromObject(who.group).getCenter(spot).project(camera);
      hint.point({ at: 'world', held, x: ((spot.x + 1) / 2) * innerWidth, y: ((1 - spot.y) / 2) * innerHeight, r: 26 });
    } else if (at === 'look') hint.point({ at, held, x: innerWidth / 2, y: innerHeight / 2 - room.raise, wide: innerWidth * 0.28 });
    else if (at) {
      const box = ({ start: $('play'), button: fly, picture: pictures.buttons[next?.picture ?? 'turn'], map: pictures.map, more, back })[at].getBoundingClientRect();
      hint.point({ at, held, x: box.left + box.width / 2, y: box.top + box.height / 2, r: box.width / 2 });
    } else hint.point(null);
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
    if (next?.world) { const b = system.bodies.get(next.world)!, at = place(b.position); worldSpot = { x: at.x, y: at.y, r: (b.radius / at.depth) * pixels }; }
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
      const spots = !focus && !far && world.id === 'sun' ? [{ x: Math.max(x, half + 90), y: Math.max(y, 60) }] // on the Sun, which runs off the picture
        : tall && !focus && far && world.id !== 'sun' ? (x > sunAt.x ? [1, -1] : [-1, 1]).map((d) => ({ x: x + d * (r + half), y }))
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

  /* --- Every frame --------------------------------------------------------------------------------- */
  let slow = 0;
  const advance = (dt: number) => {
    time += dt; wobble += dt;
    hint.tick(dt);
    if (!started) return;
    idle += dt; quiet += dt; visit += dt;
    guide();
    if (queue.length && !sound.talking && time - told > (sound.heard ? 1 : lineSeconds(body.textContent!))) {
      const [line, ...rest] = queue;
      show(line!, title.textContent!, ...rest);
    }
    if (next && !busy() && !grip.size && quiet > 11 && (next.soft ? reminders < 1 && idle > IDEA.go : reminders < 3)) { reminders++; remind(); }

    if (place === 'garden') {
      if (rocketDown > 0) { rocketDown -= dt; if (rocketDown <= 0) dress(); }
      return;
    }
    if (place === 'blast') {
      if (calm.matches) return;
      gone += dt;
      if (run.late) { if (gone > 4.4) hurry(); return; }
      const { from, by, seconds } = run;
      earthside.turn = from + by * smoothstep(gone / seconds, 0, 1);
      if (gone >= seconds) letGoNow();
      return;
    }
    if (place === 'leave') {
      gone += dt;
      if (calm.matches) { if (gone > 3.2 && gone - dt <= 3.2) cut(arrive); return; }
      if (gone >= LEAVE_SECONDS) arrive();
      return;
    }
    if (place === 'earth') {
      if (toMap) {
        earthside.advance(dt);
        if (!earthside.settle(dt)) return;
        toMap = false;
        place = 'space';
        focus = worldOf(HOME);
        far = false; farness = 0; shown = 0; flight = null; dive = diving = 0;
        goTo(null);
        return;
      }
      earthside.advance(dt);
      return;
    }

    if (dive !== diving && !calm.matches) {
      dive = clamp(dive + (diving ? dt : -dt) / DIVE_SECONDS, 0, 1);
      if (dive === diving) touched();
    }
    if (landed()) turnLand(dt);
    farness = calm.matches || !flight ? Number(far) : lerp(farness, Number(far), smoothstep(flight.k, 0.2, 1));
    if (!calm.matches) moons += dt;
    // Where Earth is met it turns no faster than it does there.
    earthside.turn += (TAU / EARTH_DAY) * dt * lerp(1, 0.13, earthness());
    if (flight && !calm.matches) {
      flight.k = Math.min(1, flight.k + dt / flight.seconds);
      // Beside Earth there is only Earth and the Sun.
      if (focus?.id === HOME) shown = Math.min(shown, 1 - smoothstep(flight.k, 0.45, 0.9)); else shown = Math.min(1, shown + dt / 1.6);
      if (flight.k >= 1) land();
    } else shown = Math.min(1, shown + dt / 1.6);
    if (!grip.size && !dive) {
      look.yaw += looks.yaw * dt; look.pitch += looks.pitch * dt;
      clampLook(look, !focus);
      looks.yaw *= Math.exp(-dt * 2.4); looks.pitch *= Math.exp(-dt * 2.4);
    }
  };

  const lens = (fov: number, near: number, far: number, x: number, y: number) => {
    camera.fov = fov; camera.aspect = size.x / size.y; camera.near = near; camera.far = far;
    camera.setViewOffset(size.x, size.y, x, y, size.x, size.y); // also updates the projection
    camera.updateMatrixWorld();
  };
  const seeSystem = (s: Shot) => {
    eyeOf(s, camera.position);
    // A flight across the middle goes round the Sun, not through it.
    if (camera.position.length() < 12 * EARTH_R) camera.position.setLength(12 * EARTH_R);
    // Nor through Earth, on the way back from a Moon that has gone round behind it.
    if (flight) { const out = spot.copy(camera.position).sub(earth.position); if (out.length() < earth.radius * 1.25) camera.position.copy(earth.position).add(out.setLength(earth.radius * 1.25)); }
    camera.quaternion.copy(s.quaternion);
    const { x, y } = shift();
    lens(FOV, s.distance * 0.03, 1.2e6, x, y);
  };

  /* Carrying a pose from the solar system into the garden's frame. */
  const toGarden = new THREE.Matrix4(), carry = new THREE.Quaternion(), frame = new THREE.Quaternion();
  const intoGarden = () => { spaceToGarden(earthside.turn, home.lat, toGarden); carry.setFromRotationMatrix(toGarden).multiply(system.earthFrame(frame).invert()); };
  const carried = (p: THREE.Vector3) => p.clone().sub(earth.position).applyQuaternion(carry).add(EARTH_CENTRE);
  const Z = new THREE.Vector3(0, 0, 1);

  /** Falling towards a world: closer, and then round to its morning side. A moon's planet is too near to turn sooner. */
  const falling = (): Shot => {
    const k = smoothstep(dive / AIR, 0, 1), body = system.bodies.get(focus!.id)!;
    const yaw = look.yaw + (euclideanModulo(-84 - look.yaw + 180, 360) - 180) * smoothstep(dive / AIR, 0.45, 1);
    return worldShot(body, { yaw, pitch: lerp(look.pitch, 4, k), zoom: look.zoom * Math.pow(0.27 / look.zoom, k) }, room);
  };
  const drawLanding = () => {
    const still = calm.matches, moving = dive !== diving, down = clamp((dive - AIR) / (1 - AIR), 0, 1);
    const thrust = !moving ? 0 : diving ? 1 - smoothstep(down, 0.9, 1) : 1;
    const ground = groundOf(focus!);
    camera.aspect = size.x / size.y;
    const { sunHeight } = ground.update({ camera, framing, turn: landTurn, side, homeTurn: earthside.turn, down, thrust, time, still, ratio });
    lens(framing.groundFov, 0.3, 2600, 0, 0);
    hopping(ground.scene);
    sound.update(smoothstep(sunHeight, -0.1, 0.1), 0, thrust * 0.8);
  };

  /** The garden from the lawn, or left behind. */
  const drawGarden = () => {
    const turn = earthside.turn, day = Number(isDay(turn)), up = gone - IGNITION;
    const rise = place === 'blast' ? (up <= 0 ? Math.sin(time * 70) * 0.012 : 4.6 * up * up) : place === 'leave' ? 1e4 : rocketDown > 0 ? 17 * (rocketDown / TOUCHDOWN) ** 1.7 : 0;
    // The roar goes on after the rocket is out of sight, and dies away as the Sun sinks.
    const thrust = place === 'blast' ? (up <= 0 ? 0.35 + 0.65 * (gone / IGNITION) : 1 - smoothstep(up, 2.4, 5)) : rocketDown > 0 ? smoothstep(rocketDown, 0, 0.3) : 0;
    const o = { turn, time, rocket: rise > 90 ? null : rise, thrust, shake: place === 'blast' ? 1 - smoothstep(rise, 5, 45) : 0, wobble, moon: !made && moonHeight(clock(), home) < 0 ? null : { phase: moonPhase(clock()), big: false } }; // one that has really set is not there
    if (place === 'leave') nearby.leaving(calm.matches ? 0 : Math.min(1, gone / LEAVE_SECONDS), o, earthside.stage);
    else nearby.ground(size.x, size.y, o, () => hopping(garden.scene));
    const near = place === 'leave' ? 1 - smoothstep(gone / LEAVE_SECONDS, 0.05, 0.4) : 1;
    sound.update(day, near, thrust);
  };

  const drawSpace = (dt: number) => {
    const still = calm.matches, turn = earthside.turn;
    intoGarden();
    renderer.setViewport(0, 0, size.x, size.y);
    renderer.clear();
    const s = dive > 0 ? falling() : shot(), map = mapness(), go = dive > 0 ? smoothstep(dive, 0, AIR * 0.6) : flying(), e = earthness();
    seeSystem(s);
    const stage = earthside.stage, true_ = shownSize(worldOf('sun')) * EARTH_R;
    // Beside Earth the Sun is drawn much too near, or it would not be in the picture. On the way out it goes to its place.
    const sunAt = e > 0 ? { position: earth.position.clone().multiplyScalar(e * (1 - stage.apart / earth.position.length())), radius: lerp(true_, stage.sunRadius, e) } : null;
    system.update({ camera, turn, map, few: !focus && !far && !flight, farness, shown, time: still ? 0 : time, moons, dt: still ? 0 : dt, ratio, size, focus: focus?.id ?? null, leaving: flight && flight.k < 0.75 ? flight.from?.id ?? null : null, sunAt });
    renderer.render(system.scene, camera);
    updateNames();

    // The same view again from the garden's side, for the rocket and the little houses on Earth.
    // Always between us and the world, however close that is.
    const gap = focus && !flight ? s.distance - system.bodies.get(focus.id)!.radius : Infinity;
    const spotted = rocketSpot(room, Math.min(s.distance, gap / 0.45), go, flight?.heading ?? 0, map, farness);
    // It comes into the picture as we leave Earth, and goes out of it again as we come.
    spotted.position.x += side * smoothstep(e, 0.45, 1) * -spotted.position.z * 0.9;
    const toSun = earth.position.clone().negate().normalize().applyQuaternion(carry);
    camera.position.copy(carried(camera.position));
    camera.quaternion.premultiply(carry);
    camera.updateMatrixWorld();
    const rocket = garden.rocket.group;
    rocket.visible = true;
    rocket.position.copy(spotted.position).applyQuaternion(camera.quaternion).add(camera.position);
    rocket.quaternion.copy(camera.quaternion).multiply(new THREE.Quaternion().setFromAxisAngle(Z, spotted.tilt));
    rocket.scale.setScalar(spotted.scale);
    if (!still) rocket.rotateZ(Math.sin(time * 0.9) * 0.05);
    nearby.bare();
    const grow = growAt(s.distance) * (e > 0 ? 1 - smoothstep(map, 0, 0.4) : 0), close = grow > 0.5;
    garden.update({ sunDir: close ? toSun : sunDirection(turn, home.lat, framing.sky, 1), lift: 1, altitude: close ? camera.position.distanceTo(EARTH_CENTRE) - EARTH_R : 1e6, time, grow: Math.max(1, grow), thrust: go, still, rocketOnly: !close, side });
    sound.update(1, 0, go * 0.6);
    renderer.render(garden.scene, camera);
    if (close && earthside.other > 0) nearby.houses(grow * earthside.other, toSun, turn);
  };

  const draw = (dt = 0, fresh = false) => {
    haze.style.opacity = String(calm.matches ? 0 : smoothstep(dive, AIR - 0.17, AIR) * (1 - smoothstep(dive, AIR, AIR + 0.22)));
    renderer.setViewport(0, 0, size.x, size.y);
    if (place === 'space' && dive > AIR) { renderer.clear(); drawLanding(); }
    else if (place === 'space') drawSpace(dt);
    else if (place === 'earth') {
      earthside.draw(time, fresh);
      sound.update(Number(isDay(earthside.turn)), 0.45, earthside.held * 0.5);
    } else drawGarden();
    if (place !== 'earth') pane.place(null, spot, 0, 0, 0);
    cake.place(place === 'earth' ? earthside.cake() : null);
    updateHint();
  };

  let last = 0;
  const tick = (now: number) => {
    const gap = (now - last) / 1000;
    last = now;
    const dt = Math.min(gap, 0.05);
    advance(dt);
    draw(dt);
    // On a slow device, trade sharpness for smoothness.
    slow = gap > 0.028 && gap < 0.3 ? slow + 1 : Math.max(0, slow - 1);
    if (slow > 50 && ratio > 0.8) { ratio = Math.max(0.8, ratio * 0.8); slow = 0; resize(); }
  };

  resize();
  stop();
  ready.then(() => {
    // Everything beside Earth once behind the cover, so that nothing has to be made ready in the middle of letting go.
    nearby.leaving(0.5, { turn: LET_GO, time: 0, rocket: null, thrust: 0 }, earthside.stage);
    draw();
    cover.classList.add('away');
    last = performance.now();
    renderer.setAnimationLoop(tick);
    // The one-file build has no manifest and no files beside it. A new version may only take over
    // before the child has done anything.
    if (document.querySelector('link[rel=manifest]')) registerOffline(() => !started);
  });

  if (testing) {
    (window as unknown as { garden: unknown }).garden = {
      draw: () => draw(),
      /** Let time pass without waiting for it. */
      run(seconds: number) {
        renderer.setAnimationLoop(null);
        for (let t = 0; t < seconds - 1e-6; t += 1 / 30) advance(1 / 30);
        draw(Math.min(seconds, 4), true); // sizes ease in as they are drawn
      },
      state: () => ({
        started, place, next: next && { ...next }, points: pointing(), hop: hop?.voice ?? null, turn: earthside.turn, hour: hourOf(earthside.turn), day: isDay(earthside.turn),
        /** Which way the Sun is seen to face, as last drawn beside Earth. */ sunFace: camera.quaternion.clone().invert().multiply(sky.sun.children[0]!.quaternion).toArray(),
        focus: focus?.id ?? null, flying: !!flight || toMap, dive, landTurn, morning, lit: [...lit], far, look: { ...look }, words: body.textContent, name: title.textContent,
        rocketDown, ...earthside.state(),
      }),
      /** The dotted path the hand is on, for a test's finger. */
      path: () => { draw(); const p = earthside.pointing(); return p && 'path' in p ? p.path.map(({ x, y }) => [x, y]) : null; },
      /** Where somebody is on the screen, for a test's finger. */
      friend(who: Friend['voice']) {
        reach.setFromObject((place === 'space' ? groundOf(focus!) : garden).friends.find((f) => f.voice === who)!.group).getCenter(spot).project(camera);
        return [((spot.x + 1) / 2) * innerWidth, ((1 - spot.y) / 2) * innerHeight];
      },
      /** The way the house goes over the picture as Earth is turned this much from where it is. */
      turning: (by: number) => { draw(); return Array.from({ length: 13 }, (_, i) => { const p = nearby.house(earthside.turn + (by * i) / 12); return [p.x, p.y]; }); },
      box: () => { draw(); return nearby.houseBox(); },
      houses: () => { draw(); const a = nearby.house(earthside.turn), b = nearby.farHouse(); return { home: [a.x, a.y], far: [b.x, b.y] }; },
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
