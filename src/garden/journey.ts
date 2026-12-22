/**
 * The unbroken trip from the lawn to space: where the camera, rocket and Sun are at any point of it.
 *
 * Every pose is a pure function of `lift` (0 garden, 1 space), the turn and the screen shape, so the
 * trip can run either way, pause or be resized without drifting.
 */
import * as THREE from 'three';
import { EARTH_CENTRE } from './sky';
import { ROCKET_SPOT } from './garden';
import { EARTH_R as R, spaceToGarden, type SkyWindow } from './turning';

const { smoothstep, lerp, DEG2RAD } = THREE.MathUtils;

export interface Framing {
  groundFov: number; spaceFov: number;
  eye: THREE.Vector3; pitch: number;
  sky: SkyWindow;
  /** 0 puts the Sun at the left of the space picture (wide screens), 1 at the top (tall ones). */
  tall: number;
  halfW: number; halfH: number;
}

export function frameFor(aspect: number): Framing {
  const tall = 1 - smoothstep(aspect, 0.8, 1.15);
  const groundFov = lerp(48, 62, tall);
  const half = Math.atan(Math.tan((groundFov / 2) * DEG2RAD) * aspect);
  const pitch = lerp(4.5, 6, tall) * DEG2RAD;
  // Step back on a narrow screen until the house and rocket both fit.
  const back = Math.max(16.5, lerp(7.4, 8.3, tall) / Math.tan(half));
  const halfH = Math.max(1.75 * R, (1.36 * R) / aspect);
  return {
    groundFov, spaceFov: 38, eye: new THREE.Vector3(0.9, 3.1, back), pitch, tall,
    sky: { side: half * lerp(0.76, 0.9, tall), top: Math.min(0.62, ((groundFov / 2) * DEG2RAD + pitch) * 0.72) },
    halfH, halfW: halfH * aspect,
  };
}

export interface Pose {
  position: THREE.Vector3; quaternion: THREE.Quaternion; fov: number; near: number; altitude: number;
  grow: number;
  rocketPosition: THREE.Vector3; rocketQuaternion: THREE.Quaternion; rocketScale: number;
  sunPosition: THREE.Vector3; sunRadius: number;
}

const matrix = new THREE.Matrix4();
function looking(from: THREE.Vector3, to: THREE.Vector3, up: THREE.Vector3): THREE.Quaternion {
  return new THREE.Quaternion().setFromRotationMatrix(matrix.lookAt(from, to, up));
}

export function pose(lift: number, turn: number, lat: number, f: Framing, sunDir: THREE.Vector3): Pose {
  const toGarden = spaceToGarden(turn, lat);
  const side = lat >= 0 ? 1 : -1;

  /* In space: high enough over the garden's own pole that the garden is in view all the way round. */
  const tilt = THREE.MathUtils.clamp(Math.abs(lat) + 34, 80, 87) * DEG2RAD * side;
  const D = new THREE.Vector3(0, Math.sin(tilt), -Math.cos(tilt));
  const S = new THREE.Vector3(1, 0, 0);
  const pole = new THREE.Vector3(0, 1, 0).addScaledVector(D, -D.y).normalize();
  const roll = (f.tall * Math.PI) / 2;
  const up = pole.clone().multiplyScalar(Math.cos(roll)).addScaledVector(S, Math.sin(roll));
  const right = new THREE.Vector3().crossVectors(D, up).negate();
  const far = f.halfH / Math.tan((f.spaceFov / 2) * DEG2RAD);
  const shift = lerp(Math.min(0.75, (f.halfW / R - 1.75) * 0.6 + 0.12), 0.5, f.tall) * R;
  const spaceEye = D.clone().multiplyScalar(far).addScaledVector(S, shift);
  const spaceQ = looking(spaceEye, spaceEye.clone().sub(D), up);

  // The same, in the garden's frame.
  const frameQ = new THREE.Quaternion().setFromRotationMatrix(toGarden);
  const place = (v: THREE.Vector3) => v.applyMatrix4(toGarden).add(EARTH_CENTRE);
  const spacePosition = place(spaceEye.clone());
  spaceQ.premultiply(frameQ);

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
    const a = position.clone().sub(EARTH_CENTRE), b = spacePosition.clone().sub(EARTH_CENTRE);
    const la = a.length(), lb = b.length();
    const q = new THREE.Quaternion().setFromUnitVectors(a.divideScalar(la), b.divideScalar(lb));
    position.copy(a.applyQuaternion(new THREE.Quaternion().slerp(q, arrive))).multiplyScalar(la * Math.pow(lb / la, arrive)).add(EARTH_CENTRE);
    quaternion.slerp(spaceQ, arrive);
  }
  if (lift >= 1) { position.copy(spacePosition); quaternion.copy(spaceQ); }

  const altitude = position.distanceTo(EARTH_CENTRE) - R;
  const grow = lift <= 0 ? 1 : Math.max(1, Math.pow(distance / 24, 0.68));

  /* The rocket: up off its pad beside the camera's path, then parked in the corner of the picture. */
  const rocketScaleUp = grow * lerp(1, 1.5, smoothstep(lift, 0.1, 0.6));
  const hop = Math.max(0, distance - 17) * 0.4;
  const rocketPosition = ROCKET_SPOT.clone().multiplyScalar(grow).add(new THREE.Vector3(0, hop, hop * 0.12));
  const rocketQuaternion = new THREE.Quaternion();
  let rocketScale = rocketScaleUp;
  if (arrive > 0) {
    const depth = far * 0.8;
    const x = lerp(0.84, 0.66, f.tall) * f.halfW * 0.8, y = lerp(0.44, 0.27, f.tall) * f.halfH * 0.8;
    const parked = spaceEye.clone().addScaledVector(D, -depth).addScaledVector(right, x).addScaledVector(up, y);
    const nose = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), 0.42);
    const parkedQ = spaceQ.clone().multiply(nose);
    // Slide across the picture, not through the world, so it is never lost on the way.
    const aside = rocketPosition.clone().sub(climb).applyQuaternion(climbQ.clone().invert());
    const there = parked.sub(spaceEye).applyMatrix4(toGarden).applyQuaternion(spaceQ.clone().invert());
    const z = -Math.pow(-aside.z, 1 - arrive) * Math.pow(-there.z, arrive);
    rocketPosition.set(lerp(aside.x / -aside.z, there.x / -there.z, arrive) * -z, lerp(aside.y / -aside.z, there.y / -there.z, arrive) * -z, z)
      .applyQuaternion(quaternion).add(position);
    rocketQuaternion.slerp(parkedQ, arrive);
    const size = (Math.min(f.halfH, f.halfW * 1.25) * 0.3) / 4.8;
    rocketScale = rocketScaleUp * Math.pow(size / rocketScaleUp, arrive);
  }

  /* The Sun: endlessly far from the garden, a pretend size and distance in the space picture. */
  const inSpace = smoothstep(lift, 0.5, 0.95);
  const edge = lerp(f.halfW, f.halfH, f.tall);
  const sunPosition = position.clone().addScaledVector(sunDir, 20000);
  let sunRadius = 20000 * Math.tan(lerp(3.1, 3.6, f.tall) * DEG2RAD);
  if (inSpace > 0) {
    sunPosition.lerp(place(S.clone().multiplyScalar(shift + edge * lerp(0.98, 0.94, f.tall))), Math.pow(inSpace, 0.3));
    sunRadius = lerp(sunRadius, 0.95 * R, Math.pow(inSpace, 0.3));
  }

  return {
    position, quaternion, altitude, grow, rocketPosition, rocketQuaternion, rocketScale, sunPosition, sunRadius,
    fov: lerp(f.groundFov, f.spaceFov, smoothstep(lift, 0.2, 0.9)),
    near: Math.max(0.3, Math.min(altitude * 0.12, 200)),
  };
}

