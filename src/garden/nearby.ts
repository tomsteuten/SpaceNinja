/**
 * Draws everything near home: the garden from the lawn, the camera letting go of it, and Earth from beside it with
 * the Sun, the Moon and the year. All in the garden's own frame, by the maths in letgo.ts. What is happening, and
 * what a finger does, is in beside.ts.
 */
import * as THREE from 'three';
import { Line2 } from 'three/examples/jsm/lines/Line2.js';
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { createFarHouse } from './farHouse';
import { ROCKET_SPOT, type Garden } from './garden';
import type { Home } from './homes';
import { frameFor, type Framing } from './journey';
import { clearSun, letGo, moonAt, SPACE_FOV, stageCamera, sunFrom, sunsetSpot, SUN_WIDE, upFrom, type Stage } from './letgo';
import { createMoonBall } from './moonBall';
import { EARTH_CENTRE, type Sky } from './sky';
import { EARTH_R as R, gardenSun, hourAngle, spaceToGarden, sunDirection } from './turning';

const { smoothstep, lerp, clamp, DEG2RAD } = THREE.MathUtils;
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);
const focal = (fov: number, h: number) => h / 2 / Math.tan((fov * DEG2RAD) / 2);

/** The Moon in the garden's sky, so far on from new; `big` is how the window shows it, large and in the middle. */
export interface SkyMoon { phase: number; big: boolean }
export interface Ground {
  turn: number; time: number;
  /** The garden of the other house. */
  far?: boolean;
  moon?: SkyMoon | null;
  /** How high the rocket is off its pad, or null when it is away. */
  rocket: number | null; thrust: number; shake?: number; shadows?: boolean;
  /** The Sun has been touched: it wobbles, and stays where it is. */
  wobble?: number;
}
export interface Beside {
  /** How much of the house on the other side of Earth there is. */
  other: number;
  turn: number; time: number; stage: Stage;
  /** How far round the year, and the Moon, and how much of each picture is showing. */
  year: number; phase: number; moonness: number; yearness: number;
  /** How far round of this year has been done, 0 to 1. */
  trail: number;
  wobble: number;
}
type Point = { x: number; y: number };

export interface Nearby {
  size(w: number, h: number, ratio: number): void;
  ground(w: number, h: number, o: Ground, draw?: () => void): Framing;
  leaving(k: number, o: Ground, end: Stage): void;
  beside(o: Beside): void;
  /** On the screen, after `beside`. Heights are above the ground, in the garden's units. */
  house(turn: number, height?: number): Point;
  /** The edges of the child's own house in the picture, as last drawn. */
  houseBox(): { l: number; t: number; r: number; b: number };
  farHouse(): Point;
  moonSpot(phase: number): Point & { r: number };
  yearSpot(year: number): Point;
  readonly sun: Point & { r: number };
  /** Set the camera for a finger: the ray under it, in space's frame. */
  ray(x: number, y: number, o: Beside): THREE.Ray;
  houses(grow: number, sunDir: THREE.Vector3, turn: number): void;
  /** Nothing of ours in the garden's scene but the garden, for when the solar system draws the rest. */
  bare(): void;
}
export const growAt = (away: number) => Math.min(40, Math.max(1, Math.pow(away / 24, 0.6)));

function circle(at: (a: number) => THREE.Vector3): LineGeometry {
  const pts: number[] = [];
  for (let i = 0; i <= 180; i++) pts.push(...at((i / 180) * Math.PI * 2).toArray());
  return new LineGeometry().setPositions(pts);
}

export function createNearby(o: { renderer: THREE.WebGLRenderer; camera: THREE.PerspectiveCamera; sky: Sky; garden: Garden; home: Home; calm: () => boolean }): Nearby {
  const { renderer, camera, sky, garden, home, calm } = o, side: 1 | -1 = home.lat >= 0 ? 1 : -1;
  const far = createFarHouse(), skyMoon = createMoonBall(), ball = createMoonBall(), scene = garden.scene;
  scene.add(skyMoon.mesh, ball.mesh);
  const path = (at: (a: number) => THREE.Vector3, colour: number, width: number) => {
    const line = new Line2(circle(at), new LineMaterial({ color: colour, linewidth: width, transparent: true, depthWrite: false, fog: false, toneMapped: false }));
    line.frustumCulled = false; line.renderOrder = 1;
    scene.add(line);
    return line;
  };
  const moonPath = path((a) => moonAt(a, side, 1 / R), 0x7f93e0, 3), yearAt = (a: number) => sunFrom(a, side).negate();
  const yearPath = path(yearAt, 0x7f93e0, 3), trail = path(yearAt, 0xffd24a, 7);
  trail.renderOrder = 2;

  let full = { w: 1, h: 1 }, ratio = 1;
  const toGarden = new THREE.Matrix4(), carry = new THREE.Quaternion(), v = new THREE.Vector3(), axis = new THREE.Vector3();
  const sun = { x: 0, y: 0, r: 0 };
  const frameAt = (turn: number) => carry.setFromRotationMatrix(spaceToGarden(turn, home.lat, toGarden));
  const onScreen = (p: THREE.Vector3): Point => { p.project(camera); return { x: ((p.x + 1) / 2) * full.w, y: ((1 - p.y) / 2) * full.h }; };
  const lens = (fov: number, aspect: number, near: number, farther = 45000) => { camera.fov = fov; camera.aspect = aspect; camera.near = near; camera.far = farther; };
  const showOnly = (o: { moon?: boolean; ball?: boolean; paths?: boolean; sun?: boolean }) => {
    skyMoon.mesh.visible = !!o.moon; ball.mesh.visible = !!o.ball; sky.sun.visible = o.sun !== false;
    moonPath.visible = yearPath.visible = trail.visible = !!o.paths;
  };
  const rocketAt = (rise: number | null, grow = 1) => {
    const g = garden.rocket.group;
    g.visible = rise !== null;
    g.position.set(ROCKET_SPOT.x * side, ROCKET_SPOT.y + (rise ?? 0), ROCKET_SPOT.z).multiplyScalar(grow);
    g.quaternion.identity();
    g.scale.setScalar(grow);
  };
  const wobbling = (t: number | undefined) => (t === undefined ? 1 : 1 + 0.1 * Math.sin(t * 16) * Math.exp(-t * 3));

  /** The Moon where it really is in the garden's sky, or large in the window. Its lit side comes from its shape alone. */
  const placeMoon = (f: Framing, turn: number, moon: SkyMoon, high: number) => {
    const at = hourAngle(turn - moon.phase), d = new THREE.Vector3(), west = new THREE.Vector3();
    if (moon.big) {
      const az = side * f.sky.side * 0.5 * clamp(at / (Math.PI / 2), -1, 1), el = f.sky.top * 0.7;
      d.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
      west.crossVectors(d, Y).multiplyScalar(side).normalize();
    } else {
      gardenSun(at, home.lat, f.sky, d);
      gardenSun(at + 0.02, home.lat, f.sky, west).sub(d).addScaledVector(d, -west.dot(d)).normalize();
      if (d.y < -0.06) { skyMoon.mesh.visible = false; return; }
    }
    // New, the Sun is behind it; full, behind us. In between its sunny side is towards the Sun, wherever that is in the sky.
    const light = d.clone().multiplyScalar(Math.cos(moon.phase)), sunny = west.clone().multiplyScalar(Math.sin(moon.phase));
    if (!moon.big) {
      const way = gardenSun(turn, home.lat, f.sky);
      way.addScaledVector(d, -way.dot(d));
      if (way.length() > 0.05) sunny.copy(way.setLength(Math.abs(Math.sin(moon.phase))));
    }
    light.add(sunny);
    const reach = 19000, up = moon.big ? Y.clone() : new THREE.Vector3().crossVectors(d, west).multiplyScalar(-side);
    skyMoon.set({
      position: camera.position.clone().addScaledVector(d, reach), radius: reach * Math.tan(SUN_WIDE * (moon.big ? 2.7 : 1.15)),
      sun: light, towards: d.clone().negate(), up: up.multiplyScalar(side), day: smoothstep(high, -0.12, 0.05),
    });
    skyMoon.mesh.visible = true;
  };

  const ground: Nearby['ground'] = (w, h, g, draw) => {
    const f = frameFor(w / h), turn = g.turn + (g.far ? Math.PI : 0), still = calm();
    renderer.setViewport(0, 0, w, h); renderer.setScissor(0, 0, w, h); renderer.setScissorTest(true);
    renderer.clear();
    lens(f.groundFov, w / h, 0.3);
    camera.clearViewOffset();
    camera.position.copy(f.eye);
    if (g.shake && !still) camera.position.add(v.set(Math.sin(g.time * 71) * 0.03, Math.sin(g.time * 57) * 0.045, 0).multiplyScalar(g.shake));
    camera.quaternion.setFromAxisAngle(X, f.pitch);
    camera.updateMatrixWorld();
    const sunDir = sunDirection(turn, home.lat, f.sky, 0);
    showOnly({});
    if (g.moon) placeMoon(f, turn, g.moon, sunDir.y);
    spaceToGarden(turn, home.lat, toGarden);
    const sunPosition = camera.position.clone().addScaledVector(sunDir, 20000);
    sky.update({ camera, sunDir, stars: toGarden, lift: 0, altitude: 2, sunPosition, sunRadius: 20000 * Math.tan(SUN_WIDE) * wobbling(g.wobble), time: still ? 0 : g.time, pixelRatio: ratio });
    rocketAt(g.rocket);
    garden.update({ sunDir, lift: 0, altitude: 2, time: g.time, grow: 1, thrust: g.thrust, still, side, shadows: g.shadows ?? true, far: !!g.far, rise: g.rocket ?? 1e3 });
    renderer.render(sky.scene, camera);
    if (draw) draw(); else renderer.render(scene, camera);
    renderer.setScissorTest(false);
    if (w === full.w) Object.assign(sun, onScreen(sunPosition), { r: Math.tan(SUN_WIDE) * focal(f.groundFov, h) });
    return f;
  };

  const whole = () => { renderer.setViewport(0, 0, full.w, full.h); renderer.clear(); };
  const houses: Nearby['houses'] = (grow, sunDir, turn) => {
    if (grow < 0.5) return;
    frameAt(turn);
    far.update({ axis: axis.copy(Y).applyQuaternion(carry), sunDir, grow });
    renderer.render(far.scene, camera);
  };

  const leaving: Nearby['leaving'] = (k, g, end) => {
    const { w, h } = full, f = frameFor(w / h), p = letGo(k, g.turn, home.lat, f, end), still = calm();
    whole();
    lens(p.fov, w / h, clamp(p.away * 0.03, 0.3, 200));
    camera.position.copy(p.position);
    camera.quaternion.copy(p.quaternion);
    const slide = smoothstep(k, 0.15, 1);
    camera.setViewOffset(w, h, (w / 2 - end.x) * slide, (h / 2 - end.y) * slide, w, h);
    camera.updateMatrixWorld();
    // The Sun stays where it was in the picture when the camera let go, whatever Earth and the camera do.
    const seen = sunsetSpot(w, h, home.lat), j = smoothstep(k, 0, 1), x = (seen.x / w) * 2 - 1, y = 1 - (seen.y / h) * 2;
    // Earth never comes between us and it on the way: seeing it stay is the point.
    const scale = focal(SPACE_FOV, h) / end.distance, wide = lerp(seen.r, end.sunRadius * scale, j);
    if (k < 1) clearSun(camera, x, y, k, home.lat, Math.atan((wide + 6) / focal(camera.fov, h)));
    const ahead = v.set(x, y, 0.5).unproject(camera).sub(camera.position).normalize().clone();
    const depth = ahead.dot(new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion));
    const deep = 20000 * Math.pow(end.distance / 20000, j);
    const sunPosition = camera.position.clone().addScaledVector(ahead, deep / depth), sunRadius = (wide * deep) / focal(camera.fov, h);
    const altitude = Math.max(2, camera.position.distanceTo(EARTH_CENTRE) - R), sunDir = sunDirection(g.turn, home.lat, f.sky, smoothstep(k, 0.1, 0.7));
    showOnly({});
    spaceToGarden(g.turn, home.lat, toGarden);
    sky.update({ camera, sunDir, stars: toGarden, lift: k, altitude, sunPosition, sunRadius, time: still ? 0 : g.time, pixelRatio: ratio });
    const grow = growAt(p.away);
    rocketAt(g.rocket, grow);
    garden.update({ sunDir, lift: k, altitude, time: g.time, grow, thrust: g.thrust, still, side, rise: g.rocket ?? 1e3 });
    renderer.render(sky.scene, camera);
    renderer.render(scene, camera);
    // The other house is not drawn: this is about one house, and the other would come round in bright sunshine as it goes into the dark.
    Object.assign(sun, onScreen(sunPosition.clone()), { r: sunRadius / deep * focal(camera.fov, h) });
  };

  /** Puts the camera beside Earth, in the garden's frame. */
  const stand = (b: Beside) => {
    const { w, h } = full, s = b.stage, at = stageCamera(s, side, b.year);
    frameAt(b.turn);
    lens(SPACE_FOV, w / h, clamp(s.distance * 0.03, 100, 2000), Math.max(45000, s.distance * 6));
    camera.position.copy(at.position).applyQuaternion(carry).add(EARTH_CENTRE);
    camera.quaternion.copy(at.quaternion).premultiply(carry);
    camera.setViewOffset(w, h, w / 2 - s.x, h / 2 - s.y, w, h);
    camera.updateMatrixWorld();
  };
  const inGarden = (p: THREE.Vector3) => p.applyQuaternion(carry).add(EARTH_CENTRE);
  let now: Beside | null = null;

  const beside: Nearby['beside'] = (b) => {
    now = b;
    whole();
    stand(b);
    const s = b.stage, still = calm(), sunDir = sunFrom(b.year, side).applyQuaternion(carry);
    const sunPosition = EARTH_CENTRE.clone().addScaledVector(sunDir, s.apart), sunRadius = s.sunRadius * wobbling(b.wobble);
    const altitude = camera.position.distanceTo(EARTH_CENTRE) - R;
    showOnly({ ball: b.moonness > 0.01, paths: true });
    const up = upFrom(side).applyQuaternion(carry);
    if (b.moonness > 0.01) {
      const at = moonAt(b.phase, side, s.ring).applyQuaternion(carry);
      ball.set({ position: at.clone().add(EARTH_CENTRE), radius: s.ball * R * Math.max(0.01, b.moonness), sun: sunDir, towards: at.negate(), up: up.clone().multiplyScalar(side) });
    }
    for (const [line, show, where, size] of [[moonPath, b.moonness * 0.75, EARTH_CENTRE, s.ring * R], [yearPath, b.yearness * 0.6, sunPosition, s.apart], [trail, b.yearness, sunPosition, s.apart]] as const) {
      line.position.copy(where); line.quaternion.copy(carry); line.scale.setScalar(size);
      line.material.opacity = show; line.visible = show > 0.01;
      line.material.resolution.set(full.w, full.h);
    }
    trail.geometry.instanceCount = Math.round(clamp(b.trail, 0, 1) * 180);
    trail.visible &&= trail.geometry.instanceCount > 0;
    sky.update({ camera, sunDir, stars: toGarden, lift: 1, altitude, sunPosition, sunRadius, time: still ? 0 : b.time, pixelRatio: ratio });
    const grow = growAt(s.distance) * (1 - smoothstep(b.yearness, 0.1, 0.7));
    rocketAt(null);
    garden.update({ sunDir, lift: 1, altitude, time: b.time, grow: Math.max(grow, 0.01), thrust: 0, still, side });
    garden.plot.visible = grow > 0.5;
    renderer.render(sky.scene, camera);
    renderer.render(scene, camera);
    if (b.other > 0) houses(grow * b.other, sunDir, b.turn);
    Object.assign(sun, onScreen(sunPosition.clone()), { r: (s.sunRadius / s.distance) * focal(SPACE_FOV, full.h) });
  };

  return {
    size(w, h, r) { full = { w, h }; ratio = r; },
    ground, leaving, beside, houses, sun, bare: () => showOnly({ sun: false }),
    // Its place in space then, seen from the garden's frame now.
    house: (turn, height = 40) => onScreen(inGarden(new THREE.Vector3(0, R + height, 0).applyMatrix4(spaceToGarden(turn, home.lat, new THREE.Matrix4()).invert()))),
    houseBox() {
      const box = { l: Infinity, t: Infinity, r: -Infinity, b: -Infinity };
      for (const x of [-2.8, 2.8]) for (const y of [0, 5.2]) for (const z of [-2.1, 2.1]) {
        const p = onScreen(garden.house.localToWorld(new THREE.Vector3(x, y, z)));
        box.l = Math.min(box.l, p.x); box.r = Math.max(box.r, p.x); box.t = Math.min(box.t, p.y); box.b = Math.max(box.b, p.y);
      }
      return box;
    },
    farHouse: () => onScreen(far.at(axis.copy(Y).applyQuaternion(carry), 40)),
    moonSpot: (phase) => {
      const p = inGarden(moonAt(phase, side, now!.stage.ring)), r = (now!.stage.ball * R * focal(SPACE_FOV, full.h)) / camera.position.distanceTo(p);
      return { ...onScreen(p), r };
    },
    // Where Earth will be: the Sun stays, so this is from the Sun as it is seen now.
    yearSpot: (year) => { const b = now!; return onScreen(inGarden(sunFrom(b.year, side).sub(sunFrom(year, side)).multiplyScalar(b.stage.apart))); },
    ray(x, y, b) {
      stand(b);
      const caster = new THREE.Raycaster();
      caster.setFromCamera(new THREE.Vector2((x / full.w) * 2 - 1, 1 - (y / full.h) * 2), camera);
      const back = carry.clone().invert();
      caster.ray.origin.sub(EARTH_CENTRE).applyQuaternion(back);
      caster.ray.direction.applyQuaternion(back);
      return caster.ray;
    },
  };
}
