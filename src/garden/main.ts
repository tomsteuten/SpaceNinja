/**
 * "Why does the Sun go down?" One garden, one drag, one rocket.
 *
 * In the garden a drag moves the Sun across the sky. The rocket carries the same moment up into
 * space, where the Sun stands still and the same drag turns Earth, house and all.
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
import { deviceHome } from './homes';
import { createGarden } from './garden';
import { createSky, EARTH_CENTRE } from './sky';
import { createSound, type Line } from './sound';
import { frameFor, pose, type Pose } from './journey';
import { angleBetween, EARTH_R, isDay, longitudeOf, spaceToGarden, sunDirection, turnAt } from './turning';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('view'), words = $('words'), fly = $<HTMLButtonElement>('fly'), speaker = $<HTMLButtonElement>('sound'), hand = $('hand'), cover = $('cover');
speaker.innerHTML = speakerPicture;
hand.innerHTML = handPicture;

const UP_SECONDS = 8, DOWN_SECONDS = 6.5, IGNITION = 0.9;
/** One unprompted turn of Earth, in seconds: Earth never stops. */
const DAY_SECONDS = 48;

function start() {
  const home = deviceHome();
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.autoClear = false;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  let ratio = Math.min(devicePixelRatio || 1, 2);

  const camera = new THREE.PerspectiveCamera(50, 1, 0.3, 40000);
  const sky = createSky(home, { day: dayUrl, night: nightUrl, clouds: cloudsUrl, stars: starsUrl });
  const garden = createGarden();
  garden.scene.add(sky.sun);
  const sound = createSound();

  let turn = turnAt(15.4);
  let spin = 0; // radians a second, left over from a drag
  let travel = 0; // 0 garden, 1 space
  let heading: 0 | 1 = 0;
  let ignition = 0;
  let framing = frameFor(1);
  let current!: Pose;
  let sunDir = new THREE.Vector3(0, 1, 0);
  let time = 0, idle = 0, sinceArrival = 0;
  const tried = { garden: false, space: false };

  const resize = () => {
    const w = innerWidth, h = innerHeight;
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    framing = frameFor(w / h);
  };
  addEventListener('resize', resize);
  resize();

  /* --- Words and buttons ------------------------------------------------------------------------ */
  const show = (text: string) => {
    if (words.textContent === text) return;
    words.textContent = text;
    words.classList.remove('pop');
    void words.offsetWidth;
    words.classList.add('pop');
  };
  const tell = (text: string, line?: Line) => { show(text); if (line) sound.say(line); };
  const setButton = () => {
    fly.innerHTML = heading ? housePicture : rocketPicture;
    fly.setAttribute('aria-label', heading ? 'Go back to the garden' : 'Fly up to space');
  };
  const nudge = (yes: boolean) => fly.classList.toggle('next', yes);
  setButton();
  show('Drag the Sun across the sky');

  const go = () => {
    sound.wake();
    sound.hush();
    heading = heading ? 0 : 1;
    ignition = heading && travel === 0 ? IGNITION : 0;
    spin = 0;
    grip = null;
    nudge(false);
    setButton();
    show(heading ? 'Up, up, up!' : 'Back down to the garden');
    if (calm.matches) {
      // No swoop: a soft cut.
      cover.classList.add('cut');
      const to = heading;
      setTimeout(() => { if (heading === to) { ignition = 0; travel = to; arrived(); } cover.classList.remove('cut'); }, 320);
    }
  };
  fly.addEventListener('click', go);
  speaker.addEventListener('click', () => {
    sound.wake();
    speaker.setAttribute('aria-pressed', String(sound.toggle()));
  });

  const arrived = () => {
    idle = 0; sinceArrival = 0;
    if (heading) {
      if (isDay(turn)) tell('Turn Earth. Take your house into night.', 'turn');
      else tell('Night time! Can you bring back morning?', 'night');
    } else show(isDay(turn) ? 'Daytime in the garden' : 'Night time in the garden');
  };

  /** The house has just been carried across the line between day and night. */
  const crossed = (day: boolean) => {
    sound.chime(day);
    if (travel !== 0 && travel !== 1) return;
    if (travel === 1) {
      if (day) { tell('Morning! The Sun stayed still. Earth turned!', 'morning'); nudge(true); }
      else tell('Night time! Can you bring back morning?', 'night');
    } else if (day) { show('Good morning! Fly up and see where the Sun was.'); nudge(true); }
    else { tell('Night time! Can you bring back morning?', 'night'); nudge(false); }
  };

  /* --- Turning --------------------------------------------------------------------------------- */
  const ray = new THREE.Raycaster();
  const point = new THREE.Vector2();
  const aim = (e: PointerEvent) => ray.setFromCamera(point.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2), camera);
  const globe = new THREE.Sphere(EARTH_CENTRE.clone(), EARTH_R);
  /** The point of Earth under the finger (or the nearest edge of it), in space's frame. */
  const touched = (e: PointerEvent) => {
    aim(e);
    const p = ray.ray.intersectSphere(globe, new THREE.Vector3()) ?? ray.ray.closestPointToPoint(EARTH_CENTRE, new THREE.Vector3());
    return p.sub(EARTH_CENTRE).normalize().applyMatrix4(spaceToGarden(turn, home.lat).transpose());
  };

  interface Grip { id: number; x: number; y: number; lon: number; at: number; moved: number }
  let grip: Grip | null = null;
  const turnBy = (delta: number) => {
    const was = isDay(turn);
    turn += delta;
    if (isDay(turn) !== was) crossed(!was);
  };

  canvas.addEventListener('pointerdown', (e) => {
    sound.wake();
    if (grip || travel !== heading) return;
    grip = { id: e.pointerId, x: e.clientX, y: e.clientY, lon: travel ? longitudeOf(touched(e)) : 0, at: e.timeStamp, moved: 0 };
    spin = 0;
    try { canvas.setPointerCapture(e.pointerId); } catch { /* a synthetic pointer */ }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!grip || e.pointerId !== grip.id) return;
    let delta: number;
    if (travel) {
      const p = touched(e), lon = longitudeOf(p);
      // Close to the pole a small slide is a huge angle, so ease off there.
      delta = angleBetween(grip.lon, lon) * THREE.MathUtils.smoothstep(Math.hypot(p.x, p.z), 0.08, 0.4);
      grip.lon = lon;
    } else {
      // The Sun keeps up with the finger: its whole daytime path is twice `sky.side` wide.
      const half = Math.atan(Math.tan((framing.groundFov * Math.PI) / 360) * (innerWidth / innerHeight));
      const path = innerWidth * (framing.sky.side / half);
      delta = ((e.clientX - grip.x) / path) * Math.PI * (home.lat >= 0 ? 1 : -1);
    }
    grip.moved += Math.abs(e.clientX - grip.x) + Math.abs(e.clientY - grip.y);
    const dt = Math.max(0.004, (e.timeStamp - grip.at) / 1000);
    spin = THREE.MathUtils.clamp(spin * 0.6 + (delta / dt) * 0.4, -3, 3);
    grip.x = e.clientX; grip.y = e.clientY; grip.at = e.timeStamp;
    if (grip.moved > 12) { idle = 0; tried[travel ? 'space' : 'garden'] = true; }
    turnBy(delta);
  });
  const release = (e: PointerEvent) => {
    if (!grip || e.pointerId !== grip.id) return;
    sound.wake(); // a touch only counts as permission to play sound once it lifts
    const tap = grip.moved < 12;
    if (e.timeStamp - grip.at > 90) spin = 0;
    grip = null;
    if (tap && e.type === 'pointerup') {
      spin = 0;
      aim(e);
      const target = travel ? garden.plot : garden.rocket.group;
      if (ray.intersectObject(target, true).length || (travel && ray.intersectObject(garden.rocket.group, true).length)) go();
    }
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  addEventListener('keydown', (e) => {
    const way = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!way || travel !== heading) return;
    sound.wake();
    e.preventDefault();
    idle = 0;
    tried[travel ? 'space' : 'garden'] = true;
    spin = way * 0.9 * (travel || home.lat >= 0 ? 1 : -1);
  });
  document.addEventListener('visibilitychange', () => sound.pause(document.hidden));

  /* --- The hand that shows the drag --------------------------------------------------------------- */
  const spot = new THREE.Vector3();
  const updateHand = () => {
    const wanted = travel === heading && !grip && Math.abs(spin) < 0.02 && idle > (tried[travel ? 'space' : 'garden'] ? 14 : 2.2);
    hand.classList.toggle('on', wanted);
    if (!wanted) return;
    const k = calm.matches ? 0.5 : (time * 0.42) % 1;
    const slide = THREE.MathUtils.smoothstep(k, 0.12, 0.8);
    if (travel) {
      // Along the front of Earth, the way it turns.
      spot.set(0, 0, 0).setFromSphericalCoords(EARTH_R, Math.PI / 2 - (home.lat >= 0 ? 0.5 : -0.5), 0);
      const a = 0.9 + slide * 1.3;
      const c = Math.cos(0.5);
      spot.set(c * Math.cos(a), Math.sin(0.5) * (home.lat >= 0 ? 1 : -1), -c * Math.sin(a)).multiplyScalar(EARTH_R).applyMatrix4(spaceToGarden(turn, home.lat)).add(EARTH_CENTRE);
    } else {
      const ahead = isDay(turn) ? turn : turnAt(12);
      spot.copy(sunDirection(ahead + slide * 0.75, home.lat, framing.sky, 0)).multiplyScalar(1000).add(camera.position);
    }
    spot.project(camera);
    hand.style.transform = `translate(${((spot.x + 1) / 2) * innerWidth}px, ${((1 - spot.y) / 2) * innerHeight}px)`;
    hand.style.opacity = String(calm.matches ? 1 : Math.min(1, k * 8, (1 - k) * 6));
  };

  /* --- Every frame --------------------------------------------------------------------------------- */
  let slow = 0;
  const step = (dt: number) => {
    time += dt; idle += dt; sinceArrival += dt;
    if (travel !== heading && !calm.matches) {
      if (ignition > 0) ignition -= dt;
      else {
        travel = THREE.MathUtils.clamp(travel + (heading ? dt / UP_SECONDS : -dt / DOWN_SECONDS), 0, 1);
        if (travel === heading) arrived();
      }
    }
    if (!grip && travel === heading) {
      const drift = travel && sinceArrival > 2 && !calm.matches ? (Math.PI * 2) / DAY_SECONDS : 0;
      spin = drift + (spin - drift) * Math.exp(-dt * 2.2);
      if (Math.abs(spin) > 0.0005) turnBy(spin * dt);
    }
  };

  const draw = () => {
    sunDir = sunDirection(turn, home.lat, framing.sky, THREE.MathUtils.smoothstep(travel, 0.12, 0.6));
    current = pose(travel, turn, home.lat, framing, sunDir);
    camera.position.copy(current.position);
    camera.quaternion.copy(current.quaternion);
    camera.fov = current.fov;
    camera.near = current.near;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    const moving = travel !== heading;
    const thrust = !moving ? 0 : ignition > 0 ? 0.35 + 0.65 * (1 - ignition / IGNITION) : heading ? 1 - THREE.MathUtils.smoothstep(travel, 0.8, 1) : THREE.MathUtils.lerp(0.75, 0.35, travel);
    const rocket = garden.rocket.group;
    rocket.position.copy(current.rocketPosition);
    rocket.quaternion.copy(current.rocketQuaternion);
    rocket.scale.setScalar(current.rocketScale);
    if (!calm.matches && travel > 0.9) rocket.rotateZ(Math.sin(time * 0.9) * 0.05 * travel);
    if (!calm.matches && ignition > 0) rocket.position.x += Math.sin(time * 70) * 0.018;

    sky.update({
      camera, sunDir, stars: spaceToGarden(turn, home.lat), lift: travel, altitude: current.altitude,
      sunPosition: current.sunPosition, sunRadius: current.sunRadius, time: calm.matches ? 0 : time, pixelRatio: ratio,
    });
    garden.update({ sunDir, lift: travel, altitude: current.altitude, time, grow: current.grow, thrust, still: calm.matches });
    sound.update(THREE.MathUtils.smoothstep(sunDir.y, -0.1, 0.1), 1 - THREE.MathUtils.smoothstep(travel, 0.05, 0.4), thrust);

    renderer.clear();
    renderer.render(sky.scene, camera);
    renderer.render(garden.scene, camera);
    updateHand();
  };

  let last = 0;
  const frame = (now: number) => {
    const gap = (now - last) / 1000;
    last = now;
    step(Math.min(gap, 0.05));
    draw();
    // On a slow device, trade sharpness for smoothness.
    slow = gap > 0.028 && gap < 0.3 ? slow + 1 : Math.max(0, slow - 1);
    if (slow > 50 && ratio > 0.8) { ratio = Math.max(0.8, ratio * 0.8); slow = 0; resize(); }
  };

  sky.ready.then(() => {
    draw();
    cover.classList.add('away');
    last = performance.now();
    renderer.setAnimationLoop(frame);
  });

  if (import.meta.env.DEV || import.meta.env.VITE_PLAYTEST) {
    (window as unknown as { garden: unknown }).garden = {
      /** Hold one moment still, for pictures and checks. */
      hold(hour: number, lift: number) {
        renderer.setAnimationLoop(null);
        turn = turnAt(hour); travel = lift; heading = lift > 0 ? 1 : 0; spin = 0; time = 2;
        setButton();
        draw();
      },
      state: () => ({ turn, travel, heading, day: isDay(turn), sunHeight: sunDir.y, words: words.textContent }),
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
