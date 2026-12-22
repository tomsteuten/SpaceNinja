/**
 * The one fact the game is about, as maths: Earth turns, the Sun does not.
 *
 * Everything is driven by a single number, `turn`: how far the garden has been carried round
 * Earth's axis since noon, in radians, growing eastward. In the garden the Sun seems to cross the
 * sky; from space the garden rides round. Both are this number seen from two places, so they
 * cannot disagree.
 *
 * The scene is built in the garden's own frame (garden at the origin, +y up, camera on +z looking
 * towards the equator), so the ground never moves and the sky does.
 */
import { MathUtils, Matrix4, Quaternion, Vector3 } from 'three';

export const EARTH_R = 1000;
const TAU = Math.PI * 2;

/** Turn wrapped to -π (midnight) .. 0 (noon) .. π (midnight). */
export function hourAngle(turn: number): number {
  return MathUtils.euclideanModulo(turn + Math.PI, TAU) - Math.PI;
}
export const hourOf = (turn: number) => 12 + (hourAngle(turn) * 12) / Math.PI;
export const turnAt = (hour: number) => ((hour - 12) * Math.PI) / 12;

export const isDay = (turn: number) => Math.cos(turn) > 0;

/** Sine of the Sun's real height at the garden, at an equinox: positive exactly while it is day. */
export function sunHeight(turn: number, latDeg: number): number {
  return Math.cos(latDeg * MathUtils.DEG2RAD) * Math.cos(turn);
}

/**
 * Rotation from space (north is +y, the Sun is always towards +x) into the garden's frame.
 * South of the equator the garden faces north, so there the Sun crosses from right to left.
 */
export function spaceToGarden(turn: number, latDeg: number, out = new Matrix4()): Matrix4 {
  const lat = latDeg * MathUtils.DEG2RAD;
  const side = latDeg >= 0 ? 1 : -1;
  const c = Math.cos(turn), s = Math.sin(turn);
  const up = new Vector3(Math.cos(lat) * c, Math.sin(lat), -Math.cos(lat) * s);
  const east = new Vector3(-s, 0, -c);
  const north = new Vector3().crossVectors(up, east);
  return out.makeBasis(east.multiplyScalar(-side), up, north.multiplyScalar(side)).transpose();
}

/** How much of the sky the Sun's path may use, so it stays on this screen all day. */
export interface SkyWindow { side: number; top: number }

/**
 * Where the Sun is drawn from the garden. The real path runs from due east to due west, wider than
 * any screen, so its sideways sweep and height are squeezed to fit. Its height keeps its sign: it
 * touches the horizon at exactly the moment Earth's shadow line reaches the garden.
 */
export function gardenSun(turn: number, latDeg: number, sky: SkyWindow, out = new Vector3()): Vector3 {
  const h = hourAngle(turn);
  const real = Math.asin(sunHeight(turn, latDeg));
  const noon = Math.max(0.15, Math.PI / 2 - Math.abs(latDeg) * MathUtils.DEG2RAD);
  const el = real > 0 ? (real * sky.top) / noon : real;
  const az = (latDeg >= 0 ? 1 : -1) * sky.side * (h / (Math.PI / 2));
  return out.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
}

/** The Sun's direction as seen between the garden (`lift` 0) and space (`lift` 1). */
export function sunDirection(turn: number, latDeg: number, sky: SkyWindow, lift: number): Vector3 {
  const near = gardenSun(turn, latDeg, sky);
  if (lift <= 0) return near;
  const real = new Vector3(1, 0, 0).applyMatrix4(spaceToGarden(turn, latDeg));
  if (lift >= 1) return real;
  const q = new Quaternion().setFromUnitVectors(near, real);
  return near.applyQuaternion(new Quaternion().slerp(q, lift)).normalize();
}

/** Longitude of a point on Earth, in space's frame, measured eastward from the Sun's side. */
export const longitudeOf = (p: Vector3) => Math.atan2(-p.z, p.x);

/** Shortest signed way round from one angle to another. */
export const angleBetween = (from: number, to: number) => hourAngle(to - from);
