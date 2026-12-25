/**
 * A second house, exactly on the other side of Earth: when it is day at one it is night at the other. It has a scene
 * of its own, because the light at the two houses is never the same. Its place is made up, and often in the sea.
 */
import * as THREE from 'three';
import { makeHouse, makeTree } from './models';
import { EARTH_CENTRE } from './sky';
import { EARTH_R as R } from './turning';

/** The colour of its roof, so that the window can say whose garden it shows. */
export const FAR_ROOF = 0x3f7fd6;

export interface FarHouse {
  scene: THREE.Scene;
  /** `axis` is Earth's, in the garden's frame. */
  update(o: { axis: THREE.Vector3; sunDir: THREE.Vector3; grow: number }): void;
  /** The middle of the house, in the garden's frame, or how high above its ground. */
  at(axis: THREE.Vector3, height: number, out?: THREE.Vector3): THREE.Vector3;
}

export function createFarHouse(): FarHouse {
  const scene = new THREE.Scene(), plot = new THREE.Group(), house = makeHouse();
  for (const m of house.roof) m.color.set(FAR_ROOF);
  const lawn = new THREE.Mesh(new THREE.CylinderGeometry(9.5, 9.7, 3, 48).translate(0, -1.45, 0), new THREE.MeshStandardMaterial({ color: 0x6fb040, roughness: 1 }));
  house.group.scale.setScalar(1.75);
  house.group.position.set(-0.8, 0, -1.2);
  const tree = makeTree(41, 6);
  tree.position.set(5.6, 0, -2.4);
  plot.add(lawn, house.group, tree);
  scene.add(plot);
  const sunlight = new THREE.DirectionalLight(0xfff3dc, 3.3), sky = new THREE.HemisphereLight(0x9cc8ff, 0x7d9a5a, 1);
  scene.add(sunlight, sunlight.target, sky);
  const day = new THREE.Color(0x9cc8ff), night = new THREE.Color(0x3a55a8), up = new THREE.Vector3(), half = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);

  const at: FarHouse['at'] = (axis, height, out = new THREE.Vector3()) => out.set(0, R + height, 0).applyQuaternion(half.setFromAxisAngle(axis, Math.PI)).add(EARTH_CENTRE);
  return {
    scene, at,
    update({ axis, sunDir, grow }) {
      at(axis, 0, plot.position);
      plot.quaternion.copy(half);
      plot.scale.setScalar(grow);
      const high = up.copy(Y).applyQuaternion(half).dot(sunDir), lit = THREE.MathUtils.smoothstep(high, -0.02, 0.09);
      sunlight.position.copy(sunDir).multiplyScalar(45);
      sunlight.intensity = 3.3 * lit;
      sky.color.copy(night).lerp(day, lit);
      sky.intensity = 2.2;
      house.glass.emissiveIntensity = (1 - lit) * 5;
    },
  };
}
