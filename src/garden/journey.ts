/**
 * What the camera sees from the lawn on any shape of screen, and how much of the sky the Sun may use there, so that
 * the whole of its day is in the picture. How the camera leaves is in letgo.ts.
 */
import * as THREE from 'three';
import type { SkyWindow } from './turning';

const { smoothstep, lerp, DEG2RAD } = THREE.MathUtils;

export interface Framing {
  groundFov: number;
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
    groundFov, eye: new THREE.Vector3(0.9, 3.1, back), pitch,
    sky: { side: half * lerp(0.76, 0.72, tall), top: Math.min(0.62, ((groundFov / 2) * DEG2RAD + pitch) * 0.72) },
  };
}
