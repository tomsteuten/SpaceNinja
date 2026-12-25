/**
 * Where the camera is when Earth is watched from beside it, and how it gets there, as pure functions.
 *
 * On the lawn the camera is carried round with Earth, so the Sun seems to sink. In the central moment it stops
 * being carried: from then on it faces the way it faced at sunset, whatever Earth does, so the Sun stays put
 * in the picture and the garden is what tips away.
 *
 * Beside Earth there are three pictures: turning Earth, the Moon going round it, and Earth going round the Sun.
 * They are one scene seen from nearer or further, and the camera only ever tips about the line from Earth to
 * the Sun, so the Sun is always on the side it set on: right in the north, left in the south.
 *
 * Poses are worked out in space's frame (north +y, the Sun towards +x, see turning.ts), where standing
 * still really is standing still, and carried into the garden's frame to be drawn.
 */
import * as THREE from 'three';
import { frameFor, type Framing } from './journey';
import { EARTH_CENTRE } from './sky';
import { EARTH_R as R, gardenSun, spaceToGarden, turnAt } from './turning';

const { smoothstep, lerp, clamp, DEG2RAD } = THREE.MathUtils;
export const SPACE_FOV = 38;
export const SUNSET = turnAt(18);
/** The turn at which the camera lets go: just before the Sun touches the ground, so that it can be seen to stop. */
export const LET_GO = SUNSET - 9 * DEG2RAD;
/** How wide the Sun looks from the garden, as a radius. */
export const SUN_WIDE = 3.3 * DEG2RAD;
/** How far Earth leans. The Moon and the year go round on this plane, seen from the child's own end of Earth. */
const LEAN = 23.4 * DEG2RAD;
/** The Moon's ring is tipped more than the real five degrees, so that a full Moon is plainly clear of Earth's shadow. */
const RING_TIP = 18 * DEG2RAD;

export type Mode = 'turn' | 'moon' | 'year';
export interface Box { x: number; y: number; w: number; h: number }
interface Disc { x: number; y: number; r: number }
/** Where things are in the finished picture, in pixels. */
export interface Layout { earth: Disc; sun: Disc; /** How far out the Moon goes, or Earth in its year. */ ring: number; ball: number; pane: Box }
/** The same as a camera and a scene. */
export interface Stage {
  /** Of the camera, and of the Sun, from Earth; and the Sun's radius. */
  distance: number; apart: number; sunRadius: number;
  /** How far the camera is tipped from straight over the pole, and how far the picture is rolled. */
  tip: number; roll: number;
  /** What stays at (`x`, `y`) of the picture: 0 is Earth, 1 the Sun. */
  on: number; x: number; y: number;
  /** The Moon's path and size, in Earth radii. */
  ring: number; ball: number;
}

const focal = (fov: number, h: number) => h / 2 / Math.tan((fov * DEG2RAD) / 2);
const isTall = (w: number, h: number) => w < h * 0.95;

/** Where the Sun is in the garden's picture when the camera lets go. */
export function sunsetSpot(w: number, h: number, lat: number): Disc {
  const f = frameFor(w / h), lens = new THREE.PerspectiveCamera(f.groundFov, w / h, 0.3, 45000);
  lens.rotation.x = f.pitch;
  lens.updateMatrixWorld();
  const p = gardenSun(LET_GO, lat, f.sky).multiplyScalar(1000).project(lens);
  return { x: ((p.x + 1) / 2) * w, y: ((1 - p.y) / 2) * h, r: Math.tan(SUN_WIDE) * focal(f.groundFov, h) };
}

/**
 * The picture for each of the three. The Sun ends exactly where it set, or it would be seen to slide, and stays
 * there for the Moon too. Earth gets all the room there is between the Sun, the window and the words.
 */
export function layoutFor(mode: Mode, w: number, h: number, lat: number): Layout {
  const side = lat >= 0 ? 1 : -1, tall = isTall(w, h), short = h < 480;
  const seen = sunsetSpot(w, h, lat), sun = { x: side > 0 ? seen.x : w - seen.x, y: seen.y, r: Math.max(seen.r, w * (tall ? 0.115 : 0.07)) };
  // Everything here is for the north; the south is the same picture the other way round.
  const top = tall ? 98 : short ? 56 : 84, floor = h - (tall ? 176 : short ? 58 : 84);
  const pane = tall ? { x: w * 0.09, y: top, w: w * 0.82, h: h * 0.235 } : { x: 24, y: sun.y - Math.min(h * 0.27, w * 0.12), w: w * 0.24, h: Math.min(h * 0.54, w * 0.24) };
  const l: Layout = { earth: { x: 0, y: 0, r: 0 }, sun, ring: 0, ball: 0, pane };
  if (mode === 'year') {
    const a = tall ? w / 2 - 36 : Math.min(w * 0.38, (floor - top) * 0.6);
    l.sun = { x: w / 2, y: (top + floor) / 2, r: tall ? w * 0.12 : short ? 40 : 74 };
    Object.assign(l, { ring: a, ball: 0, earth: { x: l.sun.x - a, y: l.sun.y, r: tall ? 21 : short ? 20 : 34 } });
  } else {
    // How much there is round Earth's middle: the house standing on it, or the Moon on its way round.
    const round = mode !== 'turn' ? 1 : tall ? 1.42 : 1.13;
    let out: number;
    if (tall) {
      // Down to the left of the Sun: a narrow screen has no room beside it. And below the window.
      for (out = Math.min(w / 2, (floor - pane.y - pane.h - 10) / 2); out > 40; out--) { l.earth.x = out + 24; l.earth.y = floor - out; if (Math.hypot(sun.x - l.earth.x, sun.y - l.earth.y) > out / round + sun.r + 12) break; }
    } else {
      const left = pane.x + pane.w + 16, right = sun.x - sun.r - 14;
      out = Math.min((right - left) / (1 + 1 / round) , (h * (mode === 'turn' ? (short ? 0.275 : 0.33) : short ? 0.42 : 0.36)) * round);
      l.earth.x = Math.max(left + out, (left + right) / 2); l.earth.y = sun.y;
    }
    if (mode === 'turn') l.earth.r = out / round;
    else { l.ball = out * (tall ? 0.19 : short ? 0.18 : 0.13); l.ring = out - l.ball - 3; l.earth.r = out * (tall ? 0.33 : 0.3); }
  }
  if (side < 0) { l.earth.x = w - l.earth.x; l.sun.x = w - l.sun.x; l.pane.x = w - l.pane.x - l.pane.w; }
  return l;
}

/**
 * How far above "straight back from the garden" the camera ends, so that the house is in sight all the way
 * round. Near the equator that is hardly at all, or sunrise would be hidden behind Earth.
 */
const above = (lat: number) => clamp(Math.abs(lat), 8, 24) * DEG2RAD;

export function stageFor(mode: Mode, w: number, h: number, lat: number): Stage {
  const l = layoutFor(mode, w, h, lat), scale = l.earth.r / R, tall = isTall(w, h), turn = layoutFor('turn', w, h, lat);
  const tip = mode === 'turn' ? Math.abs(lat) * DEG2RAD - above(lat) : LEAN + (mode === 'moon' ? (tall ? 24 : 38) : tall ? 26 : h < 480 ? 56 : 44) * DEG2RAD;
  return {
    distance: focal(SPACE_FOV, h) / scale, apart: mode === 'year' ? l.ring / scale : Math.hypot(l.sun.x - l.earth.x, l.sun.y - l.earth.y) / scale, sunRadius: l.sun.r / scale,
    tip, roll: Math.atan2(turn.earth.y - turn.sun.y, Math.abs(turn.sun.x - turn.earth.x)),
    on: mode === 'year' ? 1 : 0, x: mode === 'year' ? l.sun.x : l.earth.x, y: mode === 'year' ? l.sun.y : l.earth.y,
    ring: l.ring / l.earth.r || 2.6, ball: l.ball / l.earth.r || 0.27,
  };
}

/** Between two pictures. Sizes change in proportion, so that coming nearer looks even all the way. */
export function mixStage(a: Stage, b: Stage, k: number): Stage {
  const even = (p: number, q: number) => p * Math.pow(q / p, k);
  return {
    distance: even(a.distance, b.distance), apart: even(a.apart, b.apart), sunRadius: even(a.sunRadius, b.sunRadius),
    tip: lerp(a.tip, b.tip, k), roll: lerp(a.roll, b.roll, k), on: lerp(a.on, b.on, k), x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k),
    ring: lerp(a.ring, b.ring, k), ball: lerp(a.ball, b.ball, k),
  };
}

const m = new THREE.Matrix4();
/** Straight up from the plane the Moon and Earth go round on, on the child's own side of it, in space's frame. */
export const upFrom = (side: number) => new THREE.Vector3(0, side * Math.cos(LEAN), Math.sin(LEAN));
/** The way to the Sun when Earth is this far round its year. Everything goes round anticlockwise seen from the north. */
export const sunFrom = (year: number, side: number) => new THREE.Vector3(1, 0, 0).applyAxisAngle(upFrom(side).multiplyScalar(side), year);
/** Where the Moon is from Earth, so far on from new. It passes over Earth's shadow, not through it. */
export function moonAt(phase: number, side: number, ring: number): THREE.Vector3 {
  const up = upFrom(side), p = new THREE.Vector3(1, 0, 0).applyAxisAngle(up.clone().multiplyScalar(side), phase);
  return p.addScaledVector(up, -Math.cos(phase) * Math.tan(RING_TIP)).normalize().multiplyScalar(ring * R);
}

/** The camera, in space's frame with Earth in the middle. Nothing about it depends on how Earth has turned. */
export function stageCamera(s: Stage, side: number, year = 0): { position: THREE.Vector3; quaternion: THREE.Quaternion } {
  const back = new THREE.Vector3(0, side * Math.cos(s.tip), Math.sin(s.tip)), right = new THREE.Vector3(side, 0, 0);
  const quaternion = new THREE.Quaternion().setFromRotationMatrix(m.makeBasis(right, new THREE.Vector3().crossVectors(back, right), back))
    .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -side * s.roll));
  return { position: back.multiplyScalar(s.distance).addScaledVector(sunFrom(year, side), s.apart * s.on), quaternion };
}

export interface View { position: THREE.Vector3; quaternion: THREE.Quaternion; fov: number; away: number }

/** The camera `k` of the way from the lawn (0) to beside Earth (1), in the garden's frame. */
export function letGo(k: number, turn: number, lat: number, f: Framing, s: Stage): View {
  const out = new THREE.Quaternion().setFromRotationMatrix(spaceToGarden(turn, lat, m)).invert(), into = out.clone().invert();
  const end = stageCamera(s, lat >= 0 ? 1 : -1), house = new THREE.Vector3(0, R, 0).applyQuaternion(out);
  const ground = out.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), f.pitch));

  // Away from the house, always in proportion, so that leaving it looks even from first to last.
  const from = f.eye.clone().applyQuaternion(out), to = end.position.clone().sub(house);
  const away = from.length() * Math.pow(to.length() / from.length(), smoothstep(k, 0, 1));
  const a = from.normalize(), b = to.normalize();
  const way = new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(a, b), smoothstep(k, 0, 1));
  const lift = Math.sin(Math.PI * smoothstep(k, 0, 0.9)) * 0.18; // over the hills, not through them
  const position = house.clone().add(a.applyQuaternion(way).addScaledVector(house.clone().normalize(), lift).normalize().multiplyScalar(away));
  // The turning of the ground is let go of early, while the house is still big.
  const quaternion = ground.slerp(end.quaternion, smoothstep(k, 0, 0.45 + 0.4 * smoothstep(s.roll, 0, 0.5)));
  if (k >= 1) { position.copy(end.position); quaternion.copy(end.quaternion); }
  return {
    position: position.applyQuaternion(into).add(EARTH_CENTRE), quaternion: quaternion.premultiply(into),
    fov: lerp(f.groundFov, SPACE_FOV, smoothstep(k, 0.1, 0.9)), away,
  };
}

/**
 * Looks up just enough for the Sun, at this point of the picture, to be clear of Earth's edge. Near the
 * ground a camera that has let go would otherwise see the ground roll up over the Sun, which is the very
 * thing it is there to stop looking like the Sun going down. `wide` is the Sun's radius as it looks, and a little more.
 */
export function clearSun(camera: THREE.PerspectiveCamera, x: number, y: number, k: number, lat: number, wide: number): void {
  const still = camera.quaternion.clone(), right = new THREE.Vector3(1, 0, 0), down = EARTH_CENTRE.clone().sub(camera.position);
  // From as high as it was, to clear of the hills as well: seen low over the ground they stand well above Earth's edge.
  const high = Math.asin(gardenSun(LET_GO, lat, frameFor(camera.aspect).sky).y), clear = lerp(high, Math.max(high, 7.5 * DEG2RAD), smoothstep(k, 0, 0.14));
  const edge = Math.asin(Math.min(1, R / down.length())) + lerp(clear, wide, smoothstep(k, 0.16, 0.45));
  down.normalize();
  const look = (up: number) => {
    camera.quaternion.copy(still).multiply(new THREE.Quaternion().setFromAxisAngle(right, up));
    camera.updateMatrixWorld();
    return new THREE.Vector3(x, y, 0.5).unproject(camera).sub(camera.position).angleTo(down) >= edge;
  };
  if (look(0)) return;
  let lo = 0, hi = 1.2;
  for (let i = 0; i < 18; i++) { const mid = (lo + hi) / 2; if (look(mid)) hi = mid; else lo = mid; }
  look(hi);
}

/** Which way round Earth a point of the picture is, on the plane the house rides round in, as a turn. `ray` is in space's frame. */
export function turnUnder(ray: THREE.Ray, lat: number): number | null {
  const y = R * Math.sin(lat * DEG2RAD);
  if (Math.abs(ray.direction.y) < 1e-4) return null;
  const t = (y - ray.origin.y) / ray.direction.y;
  if (t < 0) return null;
  const x = ray.origin.x + ray.direction.x * t, z = ray.origin.z + ray.direction.z * t;
  return Math.hypot(x, z) < R * 0.12 ? null : Math.atan2(-z, x); // too near the pole to mean anything
}
/** How far round from the Sun's side a point of the picture is, on the plane the Moon and Earth go round on. `middle` is what they go round. */
export function roundUnder(ray: THREE.Ray, side: number, middle: THREE.Vector3): number | null {
  const north = upFrom(side).multiplyScalar(side), across = ray.direction.dot(north);
  if (Math.abs(across) < 1e-3) return null;
  const t = middle.clone().sub(ray.origin).dot(north) / across;
  if (t < 0) return null;
  const p = ray.origin.clone().addScaledVector(ray.direction, t).sub(middle), x = new THREE.Vector3(1, 0, 0);
  return p.length() < R * 0.3 ? null : Math.atan2(p.dot(new THREE.Vector3().crossVectors(north, x)), p.dot(x));
}
