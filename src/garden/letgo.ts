/**
 * The central moment, as pure functions: the camera lets go of the ground.
 *
 * On the lawn the camera is carried round with Earth, so the Sun seems to sink. Here it stops being
 * carried. From then on it keeps facing the way it faced at sunset, whatever Earth does, so the Sun
 * stays put in the picture and the garden is what tips away. It ends beside Earth in that same
 * direction, so the Sun is on the same side of the picture before, during and after.
 *
 * Poses are worked out in space's frame (north +y, the Sun towards +x, see turning.ts), where standing
 * still really is standing still, and carried into the garden's frame to be drawn.
 */
import * as THREE from 'three';
import type { Framing } from './journey';
import { EARTH_CENTRE } from './sky';
import { EARTH_R as R, spaceToGarden, turnAt } from './turning';

const { smoothstep, lerp, clamp, DEG2RAD } = THREE.MathUtils;
export const SPACE_FOV = 38;
export const SUNSET = turnAt(18);
/**
 * How far above "straight back from the garden" the camera ends, so that the house is in sight all the way
 * round. Near the equator that is hardly at all, or sunrise would be hidden behind Earth.
 */
const above = (lat: number) => clamp(Math.abs(lat), 8, 24) * DEG2RAD;

export interface Box { x: number; y: number; w: number; h: number }
/** Where things are in the finished picture, in pixels. The Sun is on the side it set on: right in the north, left in the south. */
export interface Layout { earth: { x: number; y: number; r: number }; sun: { x: number; y: number; r: number }; pane: Box }

export function layoutFor(w: number, h: number, side: 1 | -1): Layout {
  const tall = w < h * 0.95, short = h < 480;
  // The Sun ends where it stood in the garden when the camera let go, or it would be seen to slide.
  const y = h * (tall ? 0.55 : short ? 0.57 : 0.56);
  const l: Layout = tall
    ? { earth: { x: w * 0.385, y, r: Math.min(w * 0.28, h * 0.19) }, sun: { x: w * 0.915, y, r: w * 0.13 }, pane: { x: w * 0.13, y: 84, w: w * 0.74, h: h * 0.235 } }
    : { earth: { x: w * 0.5, y, r: Math.min(h * 0.32, w * 0.17) }, sun: { x: w * 0.81, y, r: w * 0.072 }, pane: { x: 24, y: h * (short ? 0.32 : 0.38), w: w * 0.24, h: Math.min(h * 0.54, w * 0.23) } };
  if (side < 0) { l.earth.x = w - l.earth.x; l.sun.x = w - l.sun.x; l.pane.x = w - l.pane.x - l.pane.w; }
  return l;
}

const m = new THREE.Matrix4();
/** From the garden's frame into space's, at this turn. */
const outOf = (turn: number, lat: number) => new THREE.Quaternion().setFromRotationMatrix(spaceToGarden(turn, lat, m)).invert();

/** The camera beside Earth, in space's frame. It does not depend on the turn: nothing about it moves. */
export function besideEarth(lat: number, distance: number): { position: THREE.Vector3; quaternion: THREE.Quaternion } {
  const out = outOf(SUNSET, lat), up = above(lat);
  return {
    position: new THREE.Vector3(0, Math.sin(up), Math.cos(up)).multiplyScalar(distance).applyQuaternion(out),
    quaternion: out.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -up)),
  };
}

export interface View { position: THREE.Vector3; quaternion: THREE.Quaternion; fov: number; away: number }

/** The camera `k` of the way from the lawn (0) to beside Earth (1), in the garden's frame. */
export function letGo(k: number, turn: number, lat: number, f: Framing, distance: number): View {
  const out = outOf(turn, lat), into = out.clone().invert();
  const end = besideEarth(lat, distance), house = new THREE.Vector3(0, R, 0).applyQuaternion(out);
  const ground = out.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), f.pitch));

  // Away from the house, always in proportion, so that leaving it looks even from first to last.
  const from = f.eye.clone().applyQuaternion(out), to = end.position.clone().sub(house);
  const away = from.length() * Math.pow(to.length() / from.length(), smoothstep(k, 0, 1));
  const a = from.normalize(), b = to.normalize();
  const way = new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(a, b), smoothstep(k, 0, 1));
  const lift = Math.sin(Math.PI * smoothstep(k, 0, 0.9)) * 0.18; // over the hills, not through them
  const position = house.clone().add(a.applyQuaternion(way).addScaledVector(house.clone().normalize(), lift).normalize().multiplyScalar(away));
  // The turning of the ground is let go of early, while the house is still big.
  const quaternion = ground.slerp(end.quaternion, smoothstep(k, 0, 0.45));
  if (k >= 1) { position.copy(end.position); quaternion.copy(end.quaternion); }
  return {
    position: position.applyQuaternion(into).add(EARTH_CENTRE), quaternion: quaternion.premultiply(into),
    fov: lerp(f.groundFov, SPACE_FOV, smoothstep(k, 0.1, 0.9)), away,
  };
}

/**
 * Looks up just enough for the Sun, at this point of the picture, to be clear of Earth's edge. Near the
 * ground a camera that has let go would otherwise see the ground roll up over the Sun, which is the very
 * thing it is there to stop looking like the Sun going down.
 */
export function clearSun(camera: THREE.PerspectiveCamera, x: number, y: number, k: number): void {
  const still = camera.quaternion.clone(), right = new THREE.Vector3(1, 0, 0), down = EARTH_CENTRE.clone().sub(camera.position);
  const edge = Math.asin(Math.min(1, R / down.length())) + smoothstep(k, 0, 0.35) * 4 * DEG2RAD;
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
