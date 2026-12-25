/**
 * Where the camera is in the solar system: beside a world, over the whole map, or between the two.
 *
 * A shot is a centre to look at, a direction and a distance. Flights blend two shots by zooming out,
 * sliding across and zooming in, so the child always sees where they have been and are going.
 */
import * as THREE from 'three';
import { EARTH_R as UNIT } from '../garden/turning';
import { isNear, mapSize, moonsOf, shownSize, WORLDS, type World } from './worlds';
import type { Body } from './system';

const { DEG2RAD, lerp, smoothstep, clamp } = THREE.MathUtils;
export const FOV = 38;
const TAN = Math.tan((FOV / 2) * DEG2RAD);

/** The part of the screen worlds should fill, and how far its middle is above the screen's, in pixels. */
export interface Room { width: number; height: number; clearHeight: number; raise: number }

export interface Shot { centre: THREE.Vector3; quaternion: THREE.Quaternion; distance: number }
/** What the child has done to a view: turned it, tipped it, zoomed it. */
export interface Look { yaw: number; pitch: number; zoom: number }

/** From the morning side: the world turns towards you out of the dark, the Sun off to the right. */
export const FIRST: Look = { yaw: -62, pitch: 14, zoom: 1 };
/** Zooming out further than this goes back to the map. */
export const FARTHEST = 1.7;
/** On the map, zooming past these goes out to all the worlds, or back in to the near ones. */
export const MAP_OUT = 1.18, MAP_IN = 0.62;
export const MAP_LOOK: Look = { yaw: 0, pitch: 0, zoom: 1 };
export const isTall = (room: Room) => room.width < room.height * 0.95;

const m = new THREE.Matrix4(), v = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), O = new THREE.Vector3();
const X = new THREE.Vector3(1, 0, 0);

/** Beside a world, with all its moons in the picture: `yaw` 0 has the Sun behind you, 90 shows it half lit. */
export function worldShot(body: Body, look: Look, room: Room): Shot {
  const yaw = look.yaw * DEG2RAD, pitch = look.pitch * DEG2RAD;
  // From the world towards the Sun. The Sun itself has no such direction, so any will do.
  const sunward = body.world.orbit ? body.position.clone().negate().setY(0).normalize() : X.clone();
  const out = sunward.applyAxisAngle(Y, yaw).multiplyScalar(Math.cos(pitch)).setY(Math.sin(pitch));
  const quaternion = new THREE.Quaternion().setFromRotationMatrix(m.lookAt(out, O, Y));
  const tanX = (TAN * room.width) / room.height, tanY = (TAN * room.clearHeight) / room.height;
  const size = shownSize(body.world) * UNIT;
  let distance = body.viewRadius / (Math.min(tanX, tanY) * (isTall(room) ? 0.64 : 0.68)) + size * 0.35;
  for (const moon of moonsOf(body.world.id)) {
    // Its orbit is a circle that leans with the planet (ours nearly does not).
    const r = (moon.orbit + 0.1) * size, lean = (moon.id === 'moon' ? 0 : body.world.lean) + FIRST.pitch;
    const tip = Math.min(90, lean) * DEG2RAD;
    distance = Math.max(distance, r / (tanX * 0.9) + r * 0.3, (r * Math.sin(tip)) / (tanY * 0.92) + r * Math.cos(tip) * 0.5);
  }
  return { centre: body.position.clone(), quaternion, distance: distance * look.zoom };
}

/** Whether the camera beside a moon would be clear of the planet it goes round, and not inside or behind it. */
export function clearOf(planet: Body, shot: Shot): boolean {
  const eye = eyeOf(shot).sub(shot.centre), to = planet.position.clone().sub(shot.centre), length = eye.length();
  eye.divideScalar(length);
  return to.distanceTo(eye.multiplyScalar(clamp(to.dot(eye), 0, length))) > shownSize(planet.world) * UNIT * 1.15;
}
/**
 * The first look at a world: from its morning side. A moon is met from the side we are on already (`from`),
 * so that the flight does not swing round its planet, unless the planet would then be in the way.
 */
export function firstView(body: Body, planet: Body | undefined, room: Room, from = FIRST.yaw): Look {
  const look = { ...FIRST, yaw: planet && from > 0 ? -FIRST.yaw : FIRST.yaw, pitch: body.world.from ?? FIRST.pitch };
  return !planet || clearOf(planet, worldShot(body, look, room)) ? look : { ...look, yaw: -look.yaw };
}

/**
 * Looking down on the planets, with the Sun at the left of a wide screen and at the top of a tall one:
 * `far` is all of them, otherwise only the Sun and the four nearest, close enough to be big.
 */
export function mapShot(look: Look, room: Room, far: boolean): Shot {
  const tall = isTall(room);
  const tip = (tall ? 58 : 40) * DEG2RAD;
  const from = tall ? new THREE.Vector3(Math.cos(tip), Math.sin(tip), 0) : new THREE.Vector3(0, Math.sin(tip), Math.cos(tip));
  const base = new THREE.Quaternion().setFromRotationMatrix(m.lookAt(from, O, Y));
  const inverse = base.clone().invert();
  const points: [THREE.Vector3, number][] = [];
  for (const w of WORLDS) {
    if (w.parent || !(far || isNear(w))) continue;
    const a = w.at * DEG2RAD;
    points.push([new THREE.Vector3(Math.cos(a), 0, -Math.sin(a)).multiplyScalar(w.orbit), w.id === 'sun' ? (far ? 8.4 : 4) : far ? 6 : mapSize(w) + 1.6]);
  }
  // Room past Mars for the way out to the rest. The Sun is so big that half of it is enough.
  if (!far) points.push([new THREE.Vector3(39, 0, 0), 0.5]);
  for (const [p] of points) p.applyQuaternion(inverse);
  const tanX = (TAN * room.width) / room.height, tanY = (TAN * room.clearHeight) / room.height;
  const middle = new THREE.Vector3(...(tall ? [0, -45, 0] : [45, 0, 0]) as [number, number, number]);
  let distance = far ? 200 : 80;
  for (let i = 0; i < 24; i++) {
    let l = Infinity, r = -Infinity, b = Infinity, t = -Infinity, need = 0;
    for (const [p, pad] of points) {
      const x = p.x - middle.x, y = p.y - middle.y, z = p.z - middle.z, depth = distance - z;
      l = Math.min(l, (x - pad) / depth / tanX); r = Math.max(r, (x + pad) / depth / tanX);
      b = Math.min(b, (y - pad) / depth / tanY); t = Math.max(t, (y + pad) / depth / tanY);
      need = Math.max(need, (Math.abs(x) + pad) / tanX + z, (Math.abs(y) + pad) / tanY + z);
    }
    middle.x += ((l + r) / 2) * tanX * distance * 0.7;
    middle.y += ((b + t) / 2) * tanY * distance * 0.7;
    distance = need;
  }
  const centre = middle.applyQuaternion(base).multiplyScalar(UNIT);
  const quaternion = new THREE.Quaternion().setFromAxisAngle(Y, look.yaw * DEG2RAD).multiply(base)
    .multiply(new THREE.Quaternion().setFromAxisAngle(X, -look.pitch * DEG2RAD));
  return { centre, quaternion, distance: distance * UNIT * look.zoom };
}

export const clampLook = (look: Look, map: boolean) => {
  look.pitch = map ? clamp(look.pitch, -14, 14) : clamp(look.pitch, -78, 78);
  if (map) look.yaw = clamp(look.yaw, -20, 20);
  look.zoom = map ? clamp(look.zoom, 0.6, 1.2) : clamp(look.zoom, 0.4, FARTHEST);
};

/** Between two shots, `k` 0 to 1. */
export function between(a: Shot, b: Shot, k: number): Shot {
  if (k <= 0) return a;
  if (k >= 1) return b;
  const apart = a.centre.distanceTo(b.centre);
  // High enough in the middle to have both ends in the picture.
  const top = Math.max(a.distance, b.distance, apart * 1.15);
  const la = Math.log(a.distance), lb = Math.log(b.distance);
  const straight = lerp(la, lb, smoothstep(k, 0, 1));
  const middle = Math.max(0, Math.log(top) - (la + lb) / 2);
  const distance = Math.exp(straight + middle * Math.pow(Math.sin(Math.PI * k), 1.5) * (top > a.distance * 1.01 && top > b.distance * 1.01 ? 1 : 0));
  // Slide mostly while far away. When only zooming, move in step with the zoom so the target stays put.
  let slide = smoothstep(k, 0.18, 0.82);
  if (top <= Math.max(a.distance, b.distance) * 1.01 && Math.abs(a.distance / b.distance - 1) > 0.05) slide = clamp((distance - a.distance) / (b.distance - a.distance), 0, 1);
  return {
    centre: a.centre.clone().lerp(b.centre, slide),
    quaternion: a.quaternion.clone().slerp(b.quaternion, smoothstep(k, 0.08, 0.92)),
    distance,
  };
}

/**
 * Between two shots in one family, a planet and its moons. The camera goes round the planet at a height
 * between the two ends, so it is never inside, and looks from the one world across to the other.
 */
export function round(a: Shot, b: Shot, k: number, planet: THREE.Vector3): Shot {
  if (k <= 0) return a;
  if (k >= 1) return b;
  const from = eyeOf(a).sub(planet), to = eyeOf(b).sub(planet), e = smoothstep(k, 0, 1);
  const height = Math.exp(lerp(Math.log(from.length()), Math.log(to.length()), e));
  const turn = new THREE.Quaternion().setFromUnitVectors(from.normalize(), to.normalize());
  const eye = from.applyQuaternion(new THREE.Quaternion().slerp(turn, e)).multiplyScalar(height).add(planet);
  const centre = a.centre.clone().lerp(b.centre, smoothstep(k, 0, 0.8));
  return { centre, quaternion: new THREE.Quaternion().setFromRotationMatrix(m.lookAt(eye, centre, Y)), distance: eye.distanceTo(centre) };
}

export const eyeOf = (s: Shot, out = new THREE.Vector3()) => out.copy(v.set(0, 0, s.distance).applyQuaternion(s.quaternion)).add(s.centre);

/** Seconds for a flight: a hop to a moon is quick, a trip across the system takes its time. */
export function flightSeconds(from: World | null, to: World | null): number {
  if (!from && !to) return 2.6;
  if (!from || !to) return 3.4;
  const family = (w: World) => w.parent ?? w.id;
  return family(from) === family(to) ? 2.4 : 4.4;
}

/**
 * The rocket in the camera's own frame. `flying` 0 parks it in the corner; 1 puts it in front, small
 * and pointing the way it goes. On a wide map it waits where there are no worlds: a corner, or below them on the near one. Kept close to the camera so no world ever comes between.
 */
export function rocketSpot(room: Room, distance: number, flying: number, heading: number, map = 0, far = 1): { position: THREE.Vector3; tilt: number; scale: number } {
  const depth = distance * 0.3;
  const halfH = depth * TAN, halfW = (halfH * room.width) / room.height;
  const tall = isTall(room);
  const parkX = tall ? 0.7 : lerp(0.72, lerp(0.2, -0.76, far), map), parkY = tall ? 0.36 : lerp(0.3, lerp(-0.7, -0.62, far), map);
  const x = lerp(parkX * halfW, 0, flying), y = lerp(parkY, -0.16, flying) * halfH;
  return {
    position: new THREE.Vector3(x, y, -depth),
    tilt: lerp(0.42, heading, flying),
    scale: ((Math.min(halfH, halfW * 1.25) * lerp(0.26, 0.2, flying)) / 4.8),
  };
}
