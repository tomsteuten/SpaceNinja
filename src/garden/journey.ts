/**
 * The unbroken trip from the lawn to space: where the camera, rocket and Sun are at any point of it.
 *
 * Every pose is a pure function of `lift` (0 garden, 1 space), the turn, the screen shape and the
 * view of Earth it ends at, so the trip can run either way, pause or be resized without drifting. At
 * `lift` 1 it is exactly that view, and the solar system (src/space) takes over from there.
 */
import * as THREE from 'three';
import { EARTH_CENTRE } from './sky';
import { ROCKET_SPOT } from './garden';
import { EARTH_R as R, hourAngle, type SkyWindow } from './turning';

const { smoothstep, lerp, DEG2RAD } = THREE.MathUtils;

export interface Framing {
  groundFov: number; spaceFov: number;
  eye: THREE.Vector3; pitch: number;
  sky: SkyWindow;
}

export function frameFor(aspect: number): Framing {
  const tall = 1 - smoothstep(aspect, 0.8, 1.15);
  const groundFov = lerp(48, 62, tall);
  const half = Math.atan(Math.tan((groundFov / 2) * DEG2RAD) * aspect);
  // On a tall screen the ground is higher in the picture, which leaves room for Earth under the Sun later (letgo.ts).
  const pitch = lerp(4.5, 1, tall) * DEG2RAD;
  // Step back on a narrow screen until the house and rocket both fit.
  const back = Math.max(16.5, lerp(7.4, 8.3, tall) / Math.tan(half));
  return {
    groundFov, spaceFov: 38, eye: new THREE.Vector3(0.9, 3.1, back), pitch,
    sky: { side: half * lerp(0.76, 0.72, tall), top: Math.min(0.62, ((groundFov / 2) * DEG2RAD + pitch) * 0.72) },
  };
}

export interface Pose {
  position: THREE.Vector3; quaternion: THREE.Quaternion; fov: number; near: number; altitude: number;
  grow: number;
  rocketPosition: THREE.Vector3; rocketQuaternion: THREE.Quaternion; rocketScale: number;
  sunPosition: THREE.Vector3; sunRadius: number;
}

/** The view the trip ends at, in the garden's frame; the rocket is in the camera's. */
export interface Arrival {
  position: THREE.Vector3; quaternion: THREE.Quaternion;
  sunPosition: THREE.Vector3; sunRadius: number;
  rocket: { position: THREE.Vector3; tilt: number; scale: number };
}

const matrix = new THREE.Matrix4();
function looking(from: THREE.Vector3, to: THREE.Vector3, up: THREE.Vector3): THREE.Quaternion {
  return new THREE.Quaternion().setFromRotationMatrix(matrix.lookAt(from, to, up));
}

export function pose(lift: number, f: Framing, sunDir: THREE.Vector3, end: Arrival): Pose {
  /* Leaving: straight up and back, always looking down at the house. */
  const k = smoothstep(lift, 0, 1);
  const distance = 17 * Math.pow((3.1 * R) / 17, k);
  const lean = lerp(76, 24, smoothstep(lift, 0, 0.6)) * DEG2RAD;
  const climb = new THREE.Vector3(0.5, Math.cos(lean) * distance, Math.sin(lean) * distance);
  const climbQ = looking(climb, new THREE.Vector3(0.5, lerp(2.5, 0, k), 0), new THREE.Vector3(0, 1, 0));

  const groundQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), f.pitch);
  const leave = smoothstep(lift, 0, 0.3);
  const arrive = smoothstep(lift, 0.5, 1);
  const position = f.eye.clone().lerp(climb, leave);
  const quaternion = groundQ.slerp(climbQ, leave);
  if (arrive > 0) {
    // Swing round Earth rather than through it.
    const a = position.clone().sub(EARTH_CENTRE), b = end.position.clone().sub(EARTH_CENTRE);
    const la = a.length(), lb = b.length();
    const q = new THREE.Quaternion().setFromUnitVectors(a.divideScalar(la), b.divideScalar(lb));
    // The camera turns with the swing, so Earth stays in the picture.
    const swing = new THREE.Quaternion().slerp(q, arrive);
    quaternion.premultiply(swing);
    position.copy(a.applyQuaternion(swing)).multiplyScalar(la * Math.pow(lb / la, arrive)).add(EARTH_CENTRE);
    quaternion.slerp(end.quaternion, arrive);
  }
  if (lift >= 1) { position.copy(end.position); quaternion.copy(end.quaternion); }

  const altitude = position.distanceTo(EARTH_CENTRE) - R;
  const grow = lift <= 0 ? 1 : Math.max(1, Math.pow(distance / 24, 0.5));

  /* The rocket: up off its pad beside the camera's path, then parked in the corner of the picture. */
  const rocketScaleUp = grow * lerp(1, 1.5, smoothstep(lift, 0.1, 0.6));
  const hop = Math.max(0, distance - 17) * 0.4;
  const rocketPosition = ROCKET_SPOT.clone().multiplyScalar(grow).add(new THREE.Vector3(0, hop, hop * 0.12));
  const rocketQuaternion = new THREE.Quaternion();
  let rocketScale = rocketScaleUp;
  if (arrive > 0) {
    // Slide across the picture, not through the world, so it is never lost on the way.
    const aside = rocketPosition.clone().sub(climb).applyQuaternion(climbQ.clone().invert());
    const there = end.rocket.position;
    const z = -Math.pow(-aside.z, 1 - arrive) * Math.pow(-there.z, arrive);
    rocketPosition.set(lerp(aside.x / -aside.z, there.x / -there.z, arrive) * -z, lerp(aside.y / -aside.z, there.y / -there.z, arrive) * -z, z)
      .applyQuaternion(quaternion).add(position);
const tilted = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), end.rocket.tilt);
    rocketQuaternion.copy(quaternion).multiply(climbQ.clone().invert().slerp(tilted, arrive));
    rocketScale = rocketScaleUp * Math.pow(end.rocket.scale / rocketScaleUp, arrive);
  }

  /* The Sun: endlessly far from the garden, then where it is in the solar system. */
  const sunPosition = position.clone().addScaledVector(sunDir, 20000);
  const sunRadius = lerp(20000 * Math.tan(3.3 * DEG2RAD), end.sunRadius, arrive);
  if (arrive > 0) sunPosition.lerp(end.sunPosition, arrive);

  return {
    position, quaternion, altitude, grow, rocketPosition, rocketQuaternion, rocketScale, sunPosition, sunRadius,
    fov: lerp(f.groundFov, f.spaceFov, smoothstep(lift, 0.2, 0.9)),
    near: Math.max(0.3, Math.min(altitude * 0.12, 200)),
  };
}

/** The least time spent beside Earth on the way up, in seconds. */
export const RIDE_SECONDS = 8;
const RIDE_REACH = 55;
/**
 * On the way up the child sees why it got dark: beside Earth, the house is carried round into the night
 * while the Sun stays where it is. How fast Earth turns for that, in radians a second: enough to get the
 * house well into the dark if evening is near, and otherwise as fast as is still easy to follow.
 */
export function rideRate(turn: number): number {
  const left = 165 * DEG2RAD - hourAngle(turn);
  return left < 0 ? 12 * DEG2RAD : Math.min(17 * DEG2RAD, Math.max(4.5 * DEG2RAD, left / RIDE_SECONDS));
}
/** Which side to watch from, in degrees, so that the house is in the picture as it goes round. */
export function rideYaw(yaw: number, turn: number, reach = RIDE_REACH): number {
  const off = THREE.MathUtils.euclideanModulo(hourAngle(turn) / DEG2RAD - yaw + 180, 360) - 180;
  return yaw + off - THREE.MathUtils.clamp(off, -reach, reach);
}
/**
 * How far behind the house the camera may fall, `t` seconds into the ride. In the dark it draws in, which
 * brings us right round the night side until the Sun shows past Earth's edge: "still shining, on the other
 * side" is then something to see. A tall screen is narrow, so there it has to come nearly behind.
 */
export const rideReach = (t: number, night: boolean, tall: boolean) =>
  night ? THREE.MathUtils.lerp(RIDE_REACH, tall ? 0 : 12, THREE.MathUtils.smoothstep(t, 1, RIDE_SECONDS - 1)) : RIDE_REACH;
