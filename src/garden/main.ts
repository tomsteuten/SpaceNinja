/**
 * "Why does the Sun go down?" A garden, a rocket and the whole solar system.
 *
 * In the garden the Sun crosses the sky, always the way it really goes. The rocket climbs without a
 * cut until Earth is a ball, still turning by the same number, and the house is seen riding round into
 * the dark. Then the map is the middle of everything: tap a world to go to it, land where the rocket can,
 * bring the morning there, and come back to the map. When every window on it is lit (goal.ts) the last
 * flight is home, always just before dawn.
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
import speakerPicture from '../pictures/speaker.svg?raw';
import astronautPicture from '../pictures/astronaut.svg?raw';
import planetPicture from '../pictures/planet.svg?raw';
import { deviceHome } from './homes';
import { createGarden } from './garden';
import { createSky, EARTH_CENTRE, loadMaps } from './sky';
import { createSound } from './sound';
import type { Friend } from './models';
import { createHint, type Pointing } from './hint';
import { allLit, askFor, HOME, isReady, GOALS, loadMornings, nextAt, onMap, saveMornings, type Next, type Where } from './goal';
import { createWindows, windowPicture } from './windows';
import { lineSeconds } from './voice';
import { frameFor, pose, RIDE_SECONDS, rideRate, rideReach, rideYaw, type Arrival } from './journey';
import { EARTH_R, hourAngle, isDay, spaceToGarden, sunDirection, turnAt } from './turning';
import { registerOffline } from '../session/offline';
import { createSystem, mapUrl } from '../space/system';
import { between, clampLook, eyeOf, FARTHEST, FIRST, firstView, flightSeconds, FOV, isTall, MAP_IN, MAP_LOOK, MAP_OUT, mapShot, rocketSpot, round, worldShot, type Look, type Room, type Shot } from '../space/view';
import type { Ground } from '../space/ground';
import { LANDINGS } from '../space/landings';
import { called, EARTH_DAY, isNear, MOON_MET, moonSeconds, morningLine, WORLDS, worldOf, yearLine, type World } from '../space/worlds';

const { smoothstep, lerp, clamp } = THREE.MathUtils;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('view'), words = $('words'), fly = $<HTMLButtonElement>('fly'), speaker = $<HTMLButtonElement>('sound'), cover = $('cover');
const back = $('back'), homePin = $('homepin'), names = $('names'), haze = $('haze'), gate = $('start'), again = $('again');
speaker.innerHTML = speakerPicture;
homePin.innerHTML = housePicture;
again.innerHTML = `${rocketPicture}<svg viewBox="0 0 32 32" fill="none" stroke="#2d5fd0" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M27.5 19A12 12 0 1 1 25 8.2M25.8 2.5V9h-6.5"/></svg>`;
back.innerHTML = '<svg viewBox="0 0 32 32" fill="none" stroke="#2d5fd0" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M27 16H6M15 6 5 16l10 10"/></svg>';

const UP_SECONDS = 8, DOWN_SECONDS = 6.5, IGNITION = 0.9;
/** The garden's day when nobody touches it, in seconds. */
const GARDEN_DAY = 100;
/** A landing or take-off, in seconds, and how much of it is spent in space before the ground. */
const DIVE_SECONDS = 6, AIR = 0.4;
/** The hand's show, in seconds, and how far it pulls the Sun each time, in hours. Before dawn there is no Sun to see it move. */
const PULL = { every: 7, from: 0.6, to: 2.6, day: 1.3, dark: 0.26 };
/** The first evening begins with the Sun a little past its highest, so there is a long way to pull it. */
const FIRST_HOUR = 12.8, LATER_HOUR = 15.4;
/** The hours the first night, a morning brought and the morning at home wait at while there are words about them. */
const NIGHT_HOLDS = 19.3, MORNING_HOLDS = 10.6, HOME_HOLDS = 9;
/** Seconds of doing nothing before the hand has an idea: a look round, then where to go. */
const IDEA = { look: 6, go: 12 };
/** Where the Moon is on its way round when the rocket comes out, in its own seconds: beside Earth, and all in the picture. */
const MOON_WAITS = 5;
/** Landings and homecomings are at this hour: dark, with the Sun about to rise. */
const BEFORE_DAWN = 5.1;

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
  const lit = loadMornings(); // the worlds with their morning, kept between visits
  const seen = new Set<string>(); // the worlds flown to since the page opened

  let started = false; // nothing happens, and nothing can be heard, before the first touch
  let wants: Where['wants'] = null; // what the Sun is to be pulled for, until it has happened
  let next: Next | null = null, reminders = 0; // what there is to touch now (goal.ts), and how often it has been asked for
  let quiet = 0; // seconds since the last touch or line
  let turn = turnAt(isReady(lit) ? BEFORE_DAWN : lit.size ? LATER_HOUR : FIRST_HOUR);
  let spin = 0; // radians a second, left over from a drag
  let travel = 0; // 0 garden, 1 space
  let heading: 0 | 1 = 0;
  let ignition = 0;
  let shown = 0; // the rest of the solar system fades in once Earth is a ball
  let framing = frameFor(1);
  const size = new THREE.Vector2();
  // Room for the picture beside a world and on the map, which has no big button.
  const room: Room = { width: 1, height: 1, clearHeight: 1, raise: 0 }, mapRoom: Room = { ...room };
  let time = 0, idle = 0, visit = 0, moons = 0;
  let nights = 0, looked = false;
  /** On the way up, after the climb: watching the house go round, then on to the map by itself. */
  let ride: { t: number; rate: number } | null = null;
  let homing = false; // on the way home from somewhere else than Earth
  let mapVisits = 0, asked = false; // whether the second thing to say on this visit has been said
  let landTurn = 0, dive = 0, diving: 0 | 1 = 0; // 1 is standing on the world in `focus`
  let news = ''; // the world whose window lights on the next look at the map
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
  let far = false; // the map of every world, not only the near ones
  let farness = 0; // the same, eased, for the rocket's place on it
  let look: Look = { ...FIRST };
  interface Flight { from: World | null; shot: Shot; k: number; seconds: number; map: number; heading: number }
  let flight: Flight | null = null;
  const looks = { yaw: 0, pitch: 0 }; // drifting on after a drag
  const landed = () => dive === 1 && diving === 1;
  /** Nothing is under way, so a tap may start something. */
  const free = () => travel === 1 && heading === 1 && dive === diving && !dawn && !ride;

  /** A world where it will be when we get there. */
  const there = (id: string) => ({ ...system.bodies.get(id)!, position: system.placeOf(id, moons) });
  /** Earth is met on the side the garden is on, half in day and half in night. */
  const firstLook = (w: World, from?: number): Look => (w.id === 'earth' ? { yaw: hourAngle(turn) >= 0 ? 72 : -72, pitch: 20 * side, zoom: 1 } : firstView(there(w.id), w.parent ? there(w.parent) : undefined, room, from));
  const target = (): Shot => (focus ? worldShot(system.bodies.get(focus.id)!, look, room) : mapShot(look, mapRoom, far));
  const shot = (): Shot => {
    if (!flight) return target();
    const family = (w: World | null) => w && (w.parent ?? w.id), home = family(focus);
    return home && home === family(flight.from) ? round(flight.shot, target(), flight.k, system.bodies.get(home)!.position) : between(flight.shot, target(), flight.k);
  };
  const mapness = () => {
    const to = focus ? 0 : 1;
    return flight ? lerp(flight.map, to, smoothstep(flight.k, 0.1, 0.9)) : to;
  };
  const raise = () => lerp(room.raise, mapRoom.raise, mapness());
  const flying = () => (flight ? Math.sin(Math.PI * clamp(flight.k * 1.04 - 0.02, 0, 1)) ** 0.6 : 0);

  /* --- Words and buttons ------------------------------------------------------------------------ */
  const title = words.querySelector('b')!, body = words.querySelector('span')!, wheel = words.querySelector('i')!;
  let queue: string[] = [], told = 0;
  /** Say a line, then the others after it. The name is only read when it is new. */
  const show = (text: string, name = '', ...then: string[]) => {
    queue = then.filter(Boolean);
    if (body.textContent === text && title.textContent === name) return;
    const fresh = name && name !== title.textContent;
    title.textContent = name;
    body.textContent = text;
    wheel.hidden = !focus?.orbit || text !== yearLine(focus);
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
  /** Where the child is, for what to touch next. */
  const where = (): Where => ({ place: landed() ? 'ground' : travel === 0 ? 'garden' : focus ? 'beside' : 'map', world: focus?.id, wants, far, lit, seen });
  /** "It is still dark on the Moon and on Mars." */
  const darkNow = () => {
    const dark = GOALS.filter((id) => !lit.has(id)).map((id) => `on ${called(worldOf(id))}`);
    return dark.length > 2 ? 'Some worlds are still in the dark.' : `It is dark ${dark.join(' and ')}.`;
  };
  const ask = () => { const at = where(); return askFor(nextAt(at), at); };
  /** Ask for it again, after a wait or a touch somewhere else. */
  const remind = () => {
    hint.replay();
    if (!next || sound.talking || queue.length) return;
    const line = ask();
    if (body.textContent === line) repeat(); else show(line, title.textContent!);
  };
  const labels = WORLDS.map((w) => {
    const button = names.appendChild(document.createElement('button'));
    button.type = 'button';
    button.textContent = w.name;
    if (w.id === 'earth') button.insertAdjacentHTML('beforeend', housePicture);
    if (w.land) button.insertAdjacentHTML('beforeend', windowPicture(w.id));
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
  const windows = createWindows($('windows'), (id) => goTo(worldOf(id)), () => goHome());
  const light = () => {
    windows.light(lit);
    for (const { button, world } of labels) button.classList.toggle('lit', lit.has(world.id));
  };
  /** Everything on the screen that depends on where we are. */
  const dress = () => {
    const garden = travel === 0 && heading === 0, space = free(), ground = landed();
    const still = space && !flight;
    // From beside Earth home is the little house on it; the big one is only for the last flight.
    const landing = still && !ground && (focus?.id === HOME ? isReady(lit) : !!focus?.land);
    const set = (name: string, on: boolean) => document.body.classList.toggle(name, on);
    set('waiting', !started);
    set('go', garden && !(wants === 'night' || isReady(lit)) || ground && !wants || landing);
    set('canback', started && !homing && (garden || space && (!!focus || far)));
    set('named', still && !ground);
    set('map', still && !focus);
    set('riding', !!ride);
    fly.innerHTML = landing ? (focus!.id === HOME ? housePicture : astronautPicture) : rocketPicture;
    fly.setAttribute('aria-label', !landing ? 'Fly up to space' : focus!.id === HOME ? 'Fly home to the garden' : `Land on ${called(focus!)}`);
    for (const { button, world } of labels) button.hidden = focus ? world.parent !== focus.id : !onMap(world.id, far);
    more.hidden = !!focus || far;
  };
  const nudge = (yes: boolean) => fly.classList.toggle('next', yes);

  /** A morning has been brought. Its window lights when the child is back at the map to see it. */
  const sawMorning = (id: string) => { lit.add(id); saveMornings(lit); };

  const cut = (then: () => void) => {
    cover.classList.add('cut');
    setTimeout(() => { then(); cover.classList.remove('cut'); }, 320);
  };

  /** Work out what there is to touch now, and start pointing afresh if it has changed. */
  const guide = () => {
    const now = started && travel === heading && dive === diving && !flight && !dawn && !ride ? nextAt(where()) : null;
    if (now?.touch === next?.touch && now?.world === next?.world && now?.soft === next?.soft) return;
    next = now;
    reminders = 0;
    hint.replay();
  };
  /** The first touch: it also lets the voice speak, so the first line is said from inside it. */
  const begin = (afresh: boolean) => {
    if (started) return;
    started = true;
    gate.hidden = true;
    sound.wake();
    idle = 0; spin = 0;
    if (afresh) {
      // Night again on every world, and on to the next afternoon here, never back.
      lit.clear(); seen.clear(); saveMornings(lit); light();
      mapVisits = 0;
      turn += THREE.MathUtils.euclideanModulo(turnAt(FIRST_HOUR) - turn, Math.PI * 2);
    }
    wants = isReady(lit) ? 'morning' : !lit.size && !mapVisits && isDay(turn) ? 'night' : wants === 'morning' ? wants : null;
    dress();
    if (wants === 'night') show('Look, there is the Sun! Can you pull it down?');
    else if (wants) show('Your garden is still waiting for its morning. Can you pull the Sun up?');
    else if (!allLit(lit)) show('Some worlds are still in the dark. Let’s fly up! Press the rocket.');
    else show('You brought all the mornings! Press the rocket to fly anywhere.');
  };
  /** Back to the big play button. When every world has its morning, it can all be played again from there. */
  const stop = () => {
    started = false;
    sound.hush();
    queue = [];
    title.textContent = body.textContent = '';
    nudge(false);
    gate.hidden = false;
    again.hidden = !allLit(lit);
    light();
    dress();
  };
  gate.addEventListener('click', () => begin(false));
  again.addEventListener('click', (e) => { e.stopPropagation(); begin(true); });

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
    homing = false;
    wants = to ? null : 'morning';
    document.body.classList.remove('finale');
    if (to && travel === 0) {
      // Come out over the side the garden is on, with day on one half and night on the other.
      focus = worldOf('earth');
      look = firstLook(focus);
      moons = MOON_WAITS;
      flight = null;
      shown = 0;
    }
    show(to ? 'Up, up, up!' : 'Home in time for morning!');
    dress();
    if (calm.matches) cut(() => { if (heading === to) { ignition = 0; travel = to; arrived(); } });
  };

  /** To a world, or to the map: the near one unless `out`. */
  const goTo = (to: World | null, out = false) => {
    if (!started || !free() || landed()) return;
    sound.wake();
    homing = false;
    nudge(false);
    if (to === focus && (to || out === far)) { if (!flight) welcome(); return; }
    // On the map our Moon is not where its orbit has it, so nobody sees it moved to where it is best met.
    if (!focus && !flight && to?.id === HOME) moons = MOON_WAITS;
    if (!focus && !flight && to?.id === 'moon') moons = moonSeconds(to.year) * THREE.MathUtils.euclideanModulo((MOON_MET - to.at) / 360, 1);
    const from = focus, before = shot(), map = mapness(), yaw = look.yaw;
    looks.yaw = looks.pitch = 0;
    focus = to;
    if (!to) far = out;
    look = to ? firstLook(to, from && to.parent === from.id ? THREE.MathUtils.euclideanModulo(yaw + 180, 360) - 180 : undefined) : { ...MAP_LOOK };
    // Which way the rocket's nose points: the way the target lies on the screen now.
    const way = (to ? system.placeOf(to.id, moons) : new THREE.Vector3()).clone().sub(before.centre).applyQuaternion(before.quaternion.clone().invert());
    flight = { from, shot: before, k: 0, seconds: flightSeconds(from, to), map, heading: Math.hypot(way.x, way.y) > 1 ? clamp(Math.atan2(-way.x, way.y), -1.9, 1.9) : 0 };
    if (to) LANDINGS[to.id]?.fetch?.();
    if (to) { if (to.parent) system.sharpen(to.parent); system.sharpen(to.id); system.face(to.id, look.yaw, flight.seconds + 2); }
    visit = 0;
    show(to ? `Off to ${called(to)}!` : out ? 'Look at all the worlds!' : 'Let’s look at the map!');
    dress();
    if (calm.matches) { const f = flight; cut(() => { if (flight === f) land(); }); }
  };
  /** The end of a flight. */
  const land = () => {
    flight = null;
    dress();
    if (homing) turnHome(); else welcome();
  };
  const welcome = () => {
    visit = 0; idle = 0; asked = false;
    if (focus) seen.add(focus.id);
    if (!focus) {
      mapVisits++;
      const lines = [ask()];
      const ready = isReady(lit), left = nextAt(where());
      light();
      if (news) { sound.chime(true); lines.unshift(`You brought morning to ${called(worldOf(news))}! Look, its window is shining.`); }
      if (ready) lines.splice(-1, 1, 'You brought all the mornings! Only your garden is still waiting.', 'Let’s go home. Press the little house!');
      else if (allLit(lit)) lines.splice(-1, 1, far ? 'So many worlds! Tap one to fly there.' : 'You can fly anywhere! Tap a world.');
      else if (left.soft) lines.splice(-1, 1, 'So many worlds! Tap one to fly there.');
      else if (mapVisits === 1) lines.splice(-1, 0, 'Look at all the worlds! You can fly to any of them.', `${darkNow()} Let’s bring a morning!`);
      else if (left.world) lines.splice(-1, 1, `It is still dark on ${called(worldOf(left.world))}. ${ask()}`);
      if (!ready && !allLit(lit) && !left.soft) windows.wave();
      news = '';
      show(lines[0]!, '', ...lines.slice(1));
      return;
    }
    const painted = focus.painted ? 'Nobody has a photo of it yet, so this picture is a guess!' : '';
    if (nextAt(where()).touch === 'button') show(focus.fact, focus.name, ask()); // one fact, and down we go
    else show(focus.fact, focus.name, painted, morningLine(focus), focus.parent || !focus.orbit ? '' : yearLine(focus));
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
      wants = 'morning';
    }
    show(to ? 'Down we go!' : 'Up, up, up!');
    dress();
    if (calm.matches) cut(() => { if (diving === to) { dive = to; touched(); } });
  };
  const touched = () => {
    idle = 0;
    dress();
    if (!diving) goTo(null, !isNear(focus!)); // straight back to the map
    else show(LANDINGS[focus!.id]!.words.dark, focus!.name, 'Can you pull the Sun up?');
  };
  /** The Sun has crossed the horizon where we have landed. */
  const landCrossed = (day: boolean) => {
    const { id, name } = focus!, { words } = LANDINGS[id]!;
    sound.chime(day);
    if (!day) { show(words.sunset, name); return; }
    if (!lit.has(id)) news = id;
    sawMorning(id);
    wants = null;
    dress();
    show(`Good morning, ${called(focus!).replace(/^the /, '')}! It turned round, and brought us back to the Sun.`, name, words.sunrise, 'Back to the map! Press the rocket.');
  };

  /** Home, always in time for the Sun to come up: Earth turns on to the end of the night first. */
  const goHome = () => {
    if (!started || !free() || landed() || homing) return;
    if (focus?.id !== HOME || flight) { goTo(worldOf(HOME)); homing = true; show('Off home!'); dress(); return; }
    turnHome();
  };
  const turnHome = () => {
    sound.wake();
    homing = false;
    nudge(false);
    looks.yaw = looks.pitch = 0;
    const ahead = THREE.MathUtils.euclideanModulo(turnAt(BEFORE_DAWN) - turn, Math.PI * 2);
    if (calm.matches) { turn += ahead; look = firstLook(focus!); launch(0); return; }
    dawn = { turn, look: { ...look }, k: 0 };
    show('Earth is turning your house to the morning!');
    dress();
  };
  const goBack = () => {
    if (!started) return;
    if (landed()) dropTo(0);
    else if (travel === 0 && heading === 0) stop();
    else if (focus) goTo(null, !isNear(focus));
    else if (far) goTo(null);
  };

  const press = () => {
    if (!started) return;
    if (travel === 0) launch(1);
    else if (landed()) dropTo(0);
    else if (focus?.land) dropTo(1);
    else if (focus?.id === HOME) goHome();
  };
  fly.addEventListener('click', press);
  homePin.addEventListener('click', goHome);
  back.addEventListener('click', goBack);
  speaker.addEventListener('click', () => {
    sound.wake();
    const on = sound.toggle();
    speaker.setAttribute('aria-pressed', String(on));
    if (on && started) repeat();
  });

  const arrived = () => {
    idle = 0;
    if (heading) {
      const day = isDay(turn), h = hourAngle(turn);
      ride = { t: 0, rate: rideRate(turn) };
      shown = 0;
      if (!day) show('There is your house! Earth has turned it into the dark.', '', 'The Sun is still shining, on the other side!');
      else if (h > -0.4) show('There is your house, in the sunshine! Watch Earth turn.', '');
      else show('There is your house, in the sunshine! Earth is always turning.', '');
    } else show('Home again! It is nearly morning. Can you pull the Sun up?');
    dress();
  };

  /** The garden has just been carried across the line between day and night. */
  const crossed = (day: boolean) => {
    if (travel === 0 && heading === 0) {
      sound.chime(day);
      const last = day && isReady(lit);
      if (last) { sawMorning(HOME); light(); windows.wave(); document.body.classList.add('finale'); }
      if (day === (wants === 'morning')) wants = null;
      dress();
      if (last) show('Good morning! Now your garden has its morning too!', '', 'The Sun stayed still. Every world turns round to meet it.', 'Now you can fly anywhere! Press the rocket.');
      else if (day) show('Good morning! The Sun did not move. Earth turned us back to it.', '', allLit(lit) ? ask() : 'Other worlds are still dark. Press the rocket!');
      else show('Night time! Where did the Sun go?', '', 'Let’s fly up and see! Press the rocket.');
    } else if (ride) {
      if (!day) show('Now your house is in the dark. The Sun is still shining, on the other side!');
    } else if (travel === 1 && heading === 1 && focus?.id === HOME && !flight && !dawn && asked && visit > 9) {
      nights++;
      if (nights < 5) sound.chime(day);
      show(day ? 'Good morning, house! Earth has turned you back to the Sun.' : 'Night time at your house. The Sun is still shining on the other side.', 'Earth');
    }
  };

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
  /** Where the Sun crosses the sky, a drag pulls it along. */
  const underSky = () => travel === 0 || landed();
  /** How far time may go on: only forwards, and not past what the words are about. */
  const allow = (from: number, delta: number, until: number | null) => Math.max(0, until === null ? delta : Math.min(delta, turnAt(until) - hourAngle(from)));
  const turnBy = (delta: number) => {
    const was = isDay(turn);
    turn += allow(turn, delta, travel || wants === 'morning' ? null : !mapVisits && !lit.size ? NIGHT_HOLDS : queue.length && isDay(turn) && hourAngle(turn) < 0 ? HOME_HOLDS : null);
    if (isDay(turn) !== was) crossed(!was);
  };
  const landTurnBy = (delta: number) => {
    const was = hourAngle(landTurn), { noon } = LANDINGS[focus!.id]!.words;
    landTurn += allow(landTurn, delta, queue.length && isDay(landTurn) ? MORNING_HOLDS : null);
    if (isDay(landTurn) !== Math.abs(was) < Math.PI / 2) landCrossed(isDay(landTurn));
    else if (noon && !wants && was < 0 && hourAngle(landTurn) >= 0 && isDay(landTurn)) show(noon, focus!.name);
  };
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
    // Once it has been seen, the ride past Earth can be cut short.
    if (ride && (mapVisits || lit.size)) { ride = null; goTo(null); return; }
    if (travel !== heading || dive !== diving || dawn || ride) return;
    quiet = 0; reminders = 0;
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
      // Pulling it down in the afternoon or up before dawn works as well as along: that is what we ask for.
      const along = Math.max(0, dx * side + Math.max(0, hourAngle(travel ? landTurn : turn) > 0 ? dy : -dy));
      const delta = (along / (innerWidth * (framing.sky.side / half))) * Math.PI;
      spin = clamp(spin * 0.6 + (delta / dt) * 0.4, 0, 3);
      if (g.moved > 12 && delta > 0) idle = 0;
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
    quiet = 0;
    hint.replay();
    pinch = spread();
    if (e.timeStamp - g.at > 90 || grip.size) spin = looks.yaw = looks.pitch = 0;
    if (!tapping || e.type !== 'pointerup') return;
    spin = looks.yaw = looks.pitch = 0;
    ray.setFromCamera(point.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2), camera);
    if (underSky()) {
      const { rocket, friends } = travel ? groundOf(focus!) : garden;
      const friend = friends.find(({ group }) => group.visible && ray.ray.intersectsBox(reach.setFromObject(group)));
      if (ray.intersectObject(rocket.group, true).length) press();
      else if (friend) { hop = { ...friend, at: time }; sound.hello(friend.voice); }
      else remind();
      return;
    }
    // The camera is left in the garden's frame after drawing; worlds are found in their own.
    seeSystem(shot());
    ray.setFromCamera(point, camera);
    const id = system.pick(ray.ray, camera);
    if (id) goTo(worldOf(id)); else if (next && !next.soft) remind();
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
    if (!started || (!x && !y) || travel !== heading || dive !== diving || dawn || ride) return;
    sound.wake();
    e.preventDefault();
    idle = quiet = reminders = 0;
    if (!underSky()) { looks.yaw = x * 60; looks.pitch = y * 40; looked = true; }
    else if (x) spin = 0.9; // either arrow hurries the Sun along
  });
  document.addEventListener('visibilitychange', () => sound.pause(document.hidden));

  /* --- Things pinned to the picture ------------------------------------------------------------- */
  const spot = new THREE.Vector3();
  const pinAt = (el: HTMLElement, x: number, y: number) => { el.style.transform = `translate(${x}px, ${y}px)`; };
  const hint = createHint(PULL);
  const nowThere = () => (travel ? landTurn : turn);
  /** Where on the screen the Sun is, or will be, from where the child stands. Uses the camera on the ground. */
  const sunSpot = (at: number) => {
    (travel ? groundOf(focus!).sunAt(at, side, framing, spot) : spot.copy(sunDirection(at, home.lat, framing.sky, 0))).multiplyScalar(1000).add(camera.position).project(camera);
    return { x: ((spot.x + 1) / 2) * innerWidth, y: ((1 - spot.y) / 2) * innerHeight };
  };
  /** Away from the edge, where a phone takes a drag to mean "go back". */
  const clear = ({ x, y }: { x: number; y: number }) => ({ x: clamp(x, 52, innerWidth - 52), y });
  /** What to point at now, if anything: the next thing to touch once it has been asked for, or after a wait an idea. */
  const pointing = (): Pointing['at'] | null => {
    if (!started) return 'start';
    if (!next || queue.length) return null;
    if (!next.soft) return next.touch;
    if (focus && !looked && idle > IDEA.look && idle < IDEA.go) return 'look';
    return idle > IDEA.go ? next.touch : null;
  };
  let worldSpot = { x: 0, y: 0, r: 0 };
  const updateHint = () => {
    const at = pointing(), held = grip.size > 0;
    nudge(at === 'button' && !next?.soft);
    if (at === 'sun') {
      const now = nowThere(), day = isDay(now), h = hourAngle(now), base = now - h;
      // Down to where it sets, or up from where it will rise.
      const from = day ? now : base + (h > 0 ? Math.PI * 2 : 0) + turnAt(6), to = day ? base + turnAt(18) : from + turnAt(9.6) - turnAt(6);
      hint.point({ at, held, day, path: Array.from({ length: 25 }, (_, i) => clear(sunSpot(lerp(from, to, i / 24)))) });
    } else if (at === 'world') hint.point({ at, held, ...worldSpot });
    else if (at === 'look') hint.point({ at, held, x: innerWidth / 2, y: innerHeight / 2 - room.raise, wide: innerWidth * 0.28 });
    else if (at) {
      const box = ({ start: $('play'), button: fly, house: windows.house, more, back })[at].getBoundingClientRect();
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
  /** Uses the garden's camera, with the garden at the origin. */
  const updateHomePin = () => {
    let on = travel === 1 && heading === 1 && focus?.id === HOME && !flight && !dawn;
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
  const advance = (dt: number) => {
    time += dt;
    hint.tick(dt);
    if (!started) return;
    idle += dt; quiet += dt;
    guide();
    if (queue.length && !sound.talking && time - told > (sound.heard ? 1.2 : lineSeconds(body.textContent!))) {
      const [next, ...rest] = queue;
      show(next!, title.textContent!, ...rest);
    }
    if (next && !queue.length && !grip.size && !sound.talking && quiet > 11 && (next.soft ? reminders < 1 && idle > IDEA.go : reminders < 4)) { reminders++; remind(); }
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
    // The hand really pulls the Sun along, so a child who only watches gets there too.
    const pulled = pointing() === 'sun' && !grip.size ? hint.pull(isDay(nowThere())) * (Math.PI / 12) : 0;
    if (!travel) {
      if (!grip.size) {
        turnBy(pulled);
        // After the last morning the Sun waits where it can be seen, clear of the row of windows.
        const waits = document.body.classList.contains('finale') && hourAngle(turn) >= turnAt(HOME_HOLDS) && hourAngle(turn) < 0;
        const drift = wants !== 'morning' && idle > 3 && !waits ? (Math.PI * 2) / GARDEN_DAY : 0;
        spin = drift + (spin - drift) * Math.exp(-dt * 2.2);
        turnBy(spin * dt);
      }
      return;
    }
    if (landed() && !grip.size) {
      landTurnBy(pulled);
      const drift = !wants && hourAngle(landTurn) < turnAt(MORNING_HOLDS) ? (Math.PI * 2) / GARDEN_DAY : 0;
      spin = drift + (spin - drift) * Math.exp(-dt * 2.2);
      landTurnBy(spin * dt);
    }
    visit += dt;
    shown = Math.min(1, shown + dt / 1.6);
    if (ride) {
      ride.t += dt;
      turnBy(ride.rate * smoothstep(ride.t, 0, 1.2) * dt);
      look.yaw = rideYaw(look.yaw, turn, rideReach(ride.t, !isDay(turn), isTall(room)));
      const said = !queue.length && !sound.talking && time - told > (sound.heard ? 0.8 : lineSeconds(body.textContent!));
      if (ride.t > RIDE_SECONDS && said) { ride = null; goTo(null); }
      return;
    }
    farness = calm.matches || !flight ? Number(far) : lerp(farness, Number(far), smoothstep(flight.k, 0.2, 1));
    if (!calm.matches) moons += dt;
    const turned = ((Math.PI * 2) / EARTH_DAY) * dt * smoothstep(shown, 0, 1);
    turnBy(turned);
    if (flight && !calm.matches) {
      flight.k = Math.min(1, flight.k + dt / flight.seconds);
      if (flight.k >= 1) land();
    }
    if (!grip.size && !dive) {
      look.yaw += looks.yaw * dt; look.pitch += looks.pitch * dt;
      clampLook(look, !focus);
      looks.yaw *= Math.exp(-dt * 2.4); looks.pitch *= Math.exp(-dt * 2.4);
    }
    if (focus?.id === HOME && !flight && visit > 6 && !asked && !queue.length && !sound.talking && time - told > 5) {
      asked = true;
      show('Watch. Earth is turning. That is day, and that is night.', 'Earth');
    }
    // Now and then a question, which `crossed` answers a few seconds later: by turns night and day.
    const ahead = THREE.MathUtils.euclideanModulo(Math.PI / 2 - turn, Math.PI), lead = (Math.PI * 2 * 5) / EARTH_DAY;
    if (focus?.id === 'earth' && !flight && asked && visit > 9 && nights % 3 === 1 && ahead <= lead && ahead + turned > lead) show('Earth is still turning. Will it be day or night at your house next?', 'Earth');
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
    // Nor through Earth, on the way back from a Moon that has gone round behind it.
    if (flight) { const out = spot.copy(camera.position).sub(earth.position); if (out.length() < earth.radius * 1.25) camera.position.copy(earth.position).add(out.setLength(earth.radius * 1.25)); }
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

  /** Falling towards a world: closer, and then round to its morning side. A moon's planet is too near to turn sooner. */
  const falling = (): Shot => {
    const k = smoothstep(dive / AIR, 0, 1), body = system.bodies.get(focus!.id)!;
    const yaw = look.yaw + (THREE.MathUtils.euclideanModulo(-84 - look.yaw + 180, 360) - 180) * smoothstep(dive / AIR, 0.45, 1);
    return worldShot(body, { yaw, pitch: lerp(look.pitch, 4, k), zoom: look.zoom * Math.pow(0.27 / look.zoom, k) }, room);
  };
  const drawLanding = () => {
    const still = calm.matches, moving = dive !== diving, down = clamp((dive - AIR) / (1 - AIR), 0, 1);
    const thrust = !moving ? 0 : diving ? 1 - smoothstep(down, 0.9, 1) : 1;
    const ground = groundOf(focus!);
    const { sunHeight } = ground.update({ camera, framing, turn: landTurn, side, homeTurn: turn, down, thrust, time, still, ratio });
    lens(framing.groundFov, 0.3, 2600, 0);
    hopping(ground.scene);
    sound.update(smoothstep(sunHeight, -0.1, 0.1), 0, thrust * 0.8);
    homePin.hidden = true;
    updateHint();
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
      hopping(garden.scene);
    } else {
      const s = dive > 0 ? falling() : shot(), map = mapness(), go = dive > 0 ? smoothstep(dive, 0, AIR * 0.6) : flying();
      seeSystem(s);
      system.update({ camera, turn, map, few: !focus && !far && !flight, farness, shown, time: still ? 0 : time, moons, dt: still ? 0 : dt, ratio, size, focus: focus?.id ?? null, leaving: flight && flight.k < 0.75 ? flight.from?.id ?? null : null });
      renderer.render(system.scene, camera);
      updateNames();

      // The same view again from the garden's side, for the rocket and the little house on Earth.
      // Always between us and the world, however close that is.
      const gap = focus && !flight ? s.distance - system.bodies.get(focus.id)!.radius : Infinity;
      const spotted = rocketSpot(room, Math.min(s.distance, gap / 0.45), go, flight?.heading ?? 0, map, farness);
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

  stop();
  ready.then(() => {
    draw();
    cover.classList.add('away');
    last = performance.now();
    renderer.setAnimationLoop(tick);
    // The one-file build has no manifest and no files beside it. A new version may only take over
    // before the child has done anything.
    if (document.querySelector('link[rel=manifest]')) registerOffline(() => !started);
  });

  if (import.meta.env.DEV || import.meta.env.VITE_PLAYTEST) {
    (window as unknown as { garden: unknown }).garden = {
      /** Hold one moment still, for pictures and checks. */
      hold(hour: number, lift: number, world?: string | null, landHour?: number, down = 1) {
        renderer.setAnimationLoop(null);
        started = true; ride = null; homing = false; wants = landHour === undefined ? null : 'morning'; gate.hidden = true; moons = MOON_WAITS;
        turn = turnAt(hour); travel = lift; heading = lift > 0 ? 1 : 0; spin = 0; time = 2; shown = 1; flight = null;
        far = false; farness = 0;
        focus = world === null ? null : worldOf(world ?? 'earth');
        look = focus ? firstLook(focus) : { ...MAP_LOOK };
        if (focus) { system.sharpen(focus.id); system.face(focus.id, look.yaw, 0); }
        dive = diving = 0; dawn = null;
        if (landHour !== undefined) { landTurn = turnAt(landHour); dive = down; diving = 1; }
        dress();
        if (lift === 1) { if (dive) touched(); else welcome(); }
        draw();
      },
      draw: () => draw(),
      /** Let time pass without waiting for it. */
      run(seconds: number) {
        renderer.setAnimationLoop(null);
        for (let t = 0; t < seconds; t += 1 / 30) advance(1 / 30);
        draw(Math.min(seconds, 4)); // sizes ease in as they are drawn
      },
      state: () => ({ started, wants, next: next && { ...next }, points: pointing(), hop: hop?.voice ?? null, ride: !!ride, turn, travel, heading, day: isDay(turn), focus: focus?.id ?? null, flying: !!flight, dive, landTurn, mornings: [...lit], far, look: { ...look }, words: body.textContent, name: title.textContent }),
      /** Where somebody is on the screen, for a test's finger. */
      friend(who: Friend['voice']) {
        reach.setFromObject((travel ? groundOf(focus!) : garden).friends.find((f) => f.voice === who)!.group).getCenter(spot).project(camera);
        return [((spot.x + 1) / 2) * innerWidth, ((1 - spot.y) / 2) * innerHeight];
      },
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
