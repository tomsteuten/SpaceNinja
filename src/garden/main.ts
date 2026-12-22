/**
 * "Why does the Sun go down?" A garden, a rocket and the whole solar system.
 *
 * In the garden the Sun crosses the sky, always the way it really goes. The rocket climbs without a
 * cut until Earth is a ball, still turning by the same number, and from there the child can fly to
 * any world. Two scenes meet at the top of the climb: the garden's (its own frame, see turning.ts)
 * and the solar system's (src/space). The camera is worked out in one and carried into the other.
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
import planetPicture from '../pictures/planet.svg?raw';
import sunPicture from '../pictures/sun.svg?raw';
import { deviceHome } from './homes';
import { createGarden } from './garden';
import { createSky, EARTH_CENTRE, loadMaps } from './sky';
import { createSound, type Line } from './sound';
import { frameFor, pose, type Arrival } from './journey';
import { EARTH_R, hourAngle, isDay, spaceToGarden, sunDirection, turnAt } from './turning';
import { createSystem, mapUrl } from '../space/system';
import { between, clampLook, eyeOf, FIRST, flightSeconds, FOV, isTall, MAP_LOOK, mapShot, rocketSpot, worldShot, type Look, type Room, type Shot } from '../space/view';
import { createRibbon } from '../space/ribbon';
import { EARTH_DAY, PLANETS, worldOf, type World } from '../space/worlds';

const { smoothstep, lerp, clamp } = THREE.MathUtils;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('view'), words = $('words'), fly = $<HTMLButtonElement>('fly'), speaker = $<HTMLButtonElement>('sound'), hand = $('hand'), cover = $('cover');
const homeButton = $('home'), mapButton = $('map'), homePin = $('homepin'), sunPin = $('sunpin'), names = $('names'), worldsBar = $('worlds');
fly.innerHTML = rocketPicture;
speaker.innerHTML = speakerPicture;
hand.innerHTML = handPicture;
homeButton.innerHTML = homePin.innerHTML = housePicture;
mapButton.innerHTML = planetPicture;
sunPin.innerHTML = sunPicture;

const UP_SECONDS = 8, DOWN_SECONDS = 6.5, IGNITION = 0.9;
/** The garden's day when nobody touches it, and the map's year, in seconds. */
const GARDEN_DAY = 100, MAP_YEAR = 12;

function start() {
  const home = deviceHome();
  const side = home.lat >= 0 ? 1 : -1;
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

  let turn = turnAt(15.4);
  let spin = 0; // radians a second, left over from a drag
  let travel = 0; // 0 garden, 1 space
  let heading: 0 | 1 = 0;
  let ignition = 0;
  let year = 0;
  let shown = 0; // the rest of the solar system fades in once Earth is a ball
  let framing = frameFor(1);
  const size = new THREE.Vector2();
  const room: Room = { width: 1, height: 1, clearHeight: 1, raise: 0 };
  let time = 0, idle = 0, visit = 0;
  let nights = 0, tried = false, looked = false;

  const resize = () => {
    const w = innerWidth, h = innerHeight;
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    size.set(w, h);
    camera.aspect = w / h;
    framing = frameFor(w / h);
    // What the words and the row of worlds leave free.
    const tall = w < h, short = h < 480;
    const below = tall ? 200 : short ? 64 : 84, above = tall ? 20 : short ? 44 : 84;
    room.width = w; room.height = h; room.clearHeight = h - below - above; room.raise = (below - above) / 2;
  };
  addEventListener('resize', resize);
  resize();

  /* --- Where we are in space ------------------------------------------------------------------- */
  // `focus` null is the map. A flight goes from the shot left behind to the live view of the target.
  let focus: World | null = worldOf('earth');
  let look: Look = { ...FIRST };
  interface Flight { from: World | null; shot: Shot; k: number; seconds: number; map: number; heading: number }
  let flight: Flight | null = null;
  let descend = false; // go down to the garden as soon as Earth is reached
  const looks = { yaw: 0, pitch: 0 }; // drifting on after a drag

  /** Earth is met on the side the garden is on, half in day and half in night. */
  const firstLook = (w: World): Look => (w.id === 'earth' ? { yaw: hourAngle(turn) >= 0 ? 72 : -72, pitch: 20 * side, zoom: 1 } : { ...FIRST, pitch: w.from ?? FIRST.pitch });
  const target = (): Shot => (focus ? worldShot(system.bodies.get(focus.id)!, look, room) : mapShot(look, room));
  const shot = (): Shot => (flight ? between(flight.shot, target(), flight.k) : target());
  const mapness = () => {
    const to = focus ? 0 : 1;
    return flight ? lerp(flight.map, to, smoothstep(flight.k, 0.1, 0.9)) : to;
  };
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
  const ribbon = createRibbon(worldsBar, (w) => goTo(w));
  const labels = PLANETS.map((w) => {
    const span = names.appendChild(document.createElement('span'));
    span.textContent = w.name;
    return { span, body: system.bodies.get(w.id)! };
  });
  const dress = () => {
    const settled = travel === heading;
    document.body.classList.toggle('ground', settled && !heading);
    document.body.classList.toggle('space', settled && !!heading);
    document.body.classList.toggle('mapped', !focus && !flight);
    mapButton.setAttribute('aria-pressed', String(!focus));
    ribbon.show(focus);
  };
  const nudge = (yes: boolean) => fly.classList.toggle('next', yes);
  show('Watch the Sun. Drag it to make the day go faster.');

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
    descend = false;
    nudge(false);
    if (to && travel === 0) {
      // Come out over the side the garden is on, with day on one half and night on the other.
      focus = worldOf('earth');
      look = firstLook(focus);
      flight = null;
      shown = 0;
    }
    show(to ? 'Up, up, up!' : 'Back down to the garden');
    dress();
    if (calm.matches) cut(() => { if (heading === to) { ignition = 0; travel = to; arrived(); } });
  };

  const goTo = (to: World | null) => {
    if (travel !== 1 || heading !== 1) return;
    sound.wake();
    if (to === focus) { if (!flight) welcome(); return; }
    const from = focus, before = shot(), map = mapness();
    descend = false;
    looks.yaw = looks.pitch = 0;
    focus = to;
    look = to ? firstLook(to) : { ...MAP_LOOK };
    // Which way the rocket's nose points: the way the target lies on the screen now.
    const way = (to ? system.bodies.get(to.id)!.position : new THREE.Vector3()).clone().sub(before.centre).applyQuaternion(before.quaternion.clone().invert());
    flight = { from, shot: before, k: 0, seconds: flightSeconds(from, to), map, heading: Math.hypot(way.x, way.y) > 1 ? clamp(Math.atan2(-way.x, way.y), -1.9, 1.9) : 0 };
    if (to) { if (to.parent) system.sharpen(to.parent); system.sharpen(to.id); system.face(to.id, look.yaw, flight.seconds + 2); }
    visit = 0;
    show(to ? `Off to ${to.name.replace('The ', 'the ')}!` : 'Look at all the worlds!');
    dress();
    if (calm.matches) { const f = flight; cut(() => { if (flight === f) land(); }); }
  };
  /** The end of a flight. */
  const land = () => {
    flight = null;
    dress();
    if (descend) launch(0); else welcome();
  };
  const welcome = () => {
    visit = 0; idle = 0;
    if (!focus) show('Every world goes round the Sun. Once round is one year.', undefined, 'The solar system');
    else show(focus.painted ? `${focus.fact} This picture is a guess!` : focus.fact, focus.line, focus.name);
  };
  const goHome = () => {
    if (travel !== 1 || heading !== 1) return;
    if (focus?.id === 'earth' && !flight) launch(0);
    else { if (focus?.id !== 'earth') goTo(worldOf('earth')); descend = true; }
  };

  fly.addEventListener('click', () => launch(1));
  homeButton.addEventListener('click', goHome);
  homePin.addEventListener('click', goHome);
  sunPin.addEventListener('click', () => goTo(worldOf('sun')));
  mapButton.addEventListener('click', () => goTo(null));
  speaker.addEventListener('click', () => {
    sound.wake();
    speaker.setAttribute('aria-pressed', String(sound.toggle()));
  });

  const arrived = () => {
    idle = 0;
    dress();
    if (heading) welcome();
    else show(isDay(turn) ? 'Daytime in the garden' : 'Night time in the garden');
  };

  /** The garden has just been carried across the line between day and night. */
  const crossed = (day: boolean) => {
    if (travel === 0 && heading === 0) {
      sound.chime(day);
      if (day) { show('Good morning! The Sun is back.'); nudge(true); }
      else { show('Night time! Where did the Sun go? Fly up and see!'); nudge(true); }
    } else if (travel === 1 && heading === 1 && focus?.id === 'earth' && !flight && visit > 9) {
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
  const turnBy = (delta: number) => {
    const was = isDay(turn);
    turn += Math.max(0, delta); // time only goes one way
    if (isDay(turn) !== was) crossed(!was);
  };
  const spread = () => { const [a, b] = [...grip.values()]; return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0; };
  const zoomBy = (factor: number) => { look.zoom *= factor; clampLook(look, !focus); idle = 0; };

  canvas.addEventListener('pointerdown', (e) => {
    sound.wake();
    if (travel !== heading) return;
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
    if (!travel) {
      // The Sun keeps up with the finger: its whole daytime path is twice `sky.side` wide.
      const half = Math.atan(Math.tan((framing.groundFov * Math.PI) / 360) * (innerWidth / innerHeight));
      const delta = Math.max(0, (dx / (innerWidth * (framing.sky.side / half))) * Math.PI * side);
      spin = clamp(spin * 0.6 + (delta / dt) * 0.4, 0, 3);
      if (g.moved > 12 && delta > 0) { idle = 0; tried = true; }
      turnBy(delta);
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
    if (travel === 1 && heading === 1) zoomBy(Math.exp(clamp(e.deltaY, -120, 120) * 0.0016));
  }, { passive: false });
  addEventListener('keydown', (e) => {
    const x = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0, y = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0;
    if ((!x && !y) || travel !== heading) return;
    sound.wake();
    e.preventDefault();
    idle = 0;
    if (travel) { looks.yaw = x * 60; looks.pitch = y * 40; looked = true; }
    else if (x) { spin = 0.9; tried = true; } // either arrow hurries the Sun along
  });
  document.addEventListener('visibilitychange', () => sound.pause(document.hidden));

  /* --- Things pinned to the picture ------------------------------------------------------------- */
  const spot = new THREE.Vector3();
  const pinAt = (el: HTMLElement, x: number, y: number) => { el.style.transform = `translate(${x}px, ${y}px)`; };
  const updateHand = () => {
    const wanted = travel === heading && !flight && !grip.size && (travel ? focus && !looked && idle > 7 : idle > (tried ? 20 : 3));
    hand.classList.toggle('on', !!wanted);
    if (!wanted) return;
    const k = calm.matches ? 0.5 : (time * 0.42) % 1, slide = smoothstep(k, 0.12, 0.8);
    let x: number, y: number;
    if (travel) { x = innerWidth * (0.36 + slide * 0.28); y = room.clearHeight * 0.5 + (innerHeight - room.clearHeight) / 2 - room.raise; }
    else {
      const ahead = isDay(turn) ? turn : turnAt(12);
      spot.copy(sunDirection(ahead + slide * 0.75, home.lat, framing.sky, 0)).multiplyScalar(1000).add(camera.position).project(camera);
      x = ((spot.x + 1) / 2) * innerWidth; y = ((1 - spot.y) / 2) * innerHeight;
    }
    pinAt(hand, x, y);
    hand.style.opacity = String(calm.matches ? 1 : Math.min(1, k * 8, (1 - k) * 6));
  };
  /** Names on the map, the Sun's direction, and the house on Earth. Uses the system's camera. */
  const updatePins = () => {
    const inSpace = travel === 1 && heading === 1;
    if (inSpace && !focus && !flight) {
      const tall = isTall(room);
      const pixels = innerHeight / 2 / Math.tan((FOV * Math.PI) / 360);
      for (const { span, body: b } of labels) {
        const depth = spot.copy(b.position).applyMatrix4(camera.matrixWorldInverse).z;
        spot.copy(b.position).project(camera);
        const x = ((spot.x + 1) / 2) * innerWidth, y = ((1 - spot.y) / 2) * innerHeight, r = (b.viewRadius / b.radius > 1.5 ? 1.5 : 1) * (b.radius / -depth) * pixels + 5;
        // Neighbours lie to alternate sides of the line, so names go outwards and stay apart.
        const over = b.world.at > 0;
        span.style.transform = tall
          ? `translate(${over ? x + r : x - r}px, ${y}px) translate(${over ? 0 : -100}%, -50%)`
          : `translate(${x}px, ${over ? y - r : y + r}px) translate(-50%, ${over ? -100 : 0}%)`;
      }
    }
    const sunShows = inSpace && !!focus && !flight && focus.id !== 'sun';
    let hidden = true;
    if (sunShows) {
      spot.set(0, 0, 0).applyMatrix4(camera.matrixWorldInverse);
      const behind = spot.z > 0;
      const flat = spot.clone();
      spot.applyMatrix4(camera.projectionMatrix);
      if (behind || Math.abs(spot.x) > 1 || Math.abs(spot.y) > 1) {
        hidden = false;
        const l = Math.hypot(flat.x, flat.y) || 1, dx = flat.x / l, dy = -flat.y / l;
        const cx = innerWidth / 2, cy = innerHeight / 2 - room.raise, hx = cx - (innerHeight < 480 ? 105 : 40), hy = room.clearHeight / 2 - 30;
        const reach = Math.min(hx / Math.max(Math.abs(dx), 1e-3), hy / Math.max(Math.abs(dy), 1e-3));
        pinAt(sunPin, cx + dx * reach, cy + dy * reach);
      }
    }
    sunPin.hidden = hidden;
  };
  /** Uses the garden's camera, with the garden at the origin. */
  const updateHomePin = () => {
    let on = travel === 1 && heading === 1 && focus?.id === 'earth' && !flight;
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
    if (!travel) {
      if (!grip.size) {
        const drift = idle > 3 || tried ? (Math.PI * 2) / GARDEN_DAY : 0;
        spin = drift + (spin - drift) * Math.exp(-dt * 2.2);
        turnBy(spin * dt);
      }
      return;
    }
    visit += dt;
    shown = Math.min(1, shown + dt / 1.6);
    turnBy(((Math.PI * 2) / EARTH_DAY) * dt * smoothstep(shown, 0, 1));
    if (flight && !calm.matches) {
      flight.k = Math.min(1, flight.k + dt / flight.seconds);
      if (flight.k >= 1) land();
    }
    if (!focus && !flight) year += dt / MAP_YEAR;
    if (!grip.size) {
      look.yaw += looks.yaw * dt; look.pitch += looks.pitch * dt;
      clampLook(look, !focus);
      looks.yaw *= Math.exp(-dt * 2.4); looks.pitch *= Math.exp(-dt * 2.4);
    }
    if (focus?.id === 'earth' && !flight && visit > 6 && visit - dt <= 6) show('Watch. Earth is turning. That is day, and that is night.', 'turning', 'Earth');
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
    lens(FOV, s.distance * 0.03, 1.2e6, room.raise);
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

  const draw = (dt = 0) => {
    const still = calm.matches;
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
      updatePins();
    } else {
      const s = shot(), map = mapness(), go = flying();
      seeSystem(s);
      system.update({ camera, turn, year, map, shown, time: still ? 0 : time, dt: still ? 0 : dt, ratio, size, focus: focus?.id ?? null, leaving: flight && flight.k < 0.75 ? flight.from?.id ?? null : null });
      renderer.render(system.scene, camera);
      updatePins();

      // The same view again from the garden's side, for the rocket and the little house on Earth.
      const spotted = rocketSpot(room, s.distance, go, flight?.heading ?? 0);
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
  });

  if (import.meta.env.DEV || import.meta.env.VITE_PLAYTEST) {
    (window as unknown as { garden: unknown }).garden = {
      /** Hold one moment still, for pictures and checks. */
      hold(hour: number, lift: number, world?: string | null) {
        renderer.setAnimationLoop(null);
        turn = turnAt(hour); travel = lift; heading = lift > 0 ? 1 : 0; spin = 0; time = 2; shown = 1; flight = null;
        focus = world === null ? null : worldOf(world ?? 'earth');
        look = focus ? firstLook(focus) : { ...MAP_LOOK };
        if (focus) { system.sharpen(focus.id); system.face(focus.id, look.yaw, 0); }
        dress();
        if (lift === 1) welcome();
        draw();
      },
      draw: () => draw(),
      /** Let time pass without waiting for it. */
      run(seconds: number) {
        renderer.setAnimationLoop(null);
        for (let t = 0; t < seconds; t += 1 / 30) step(1 / 30);
        draw(1 / 30);
      },
      state: () => ({ turn, travel, heading, day: isDay(turn), focus: focus?.id ?? null, flying: !!flight, year, look: { ...look }, words: body.textContent, name: title.textContent }),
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
