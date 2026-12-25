/**
 * What every landing shares: the way down, land and rocks made in code, the rocket, and the child and
 * dog who step out of it. Each world (`mars.ts`, `moon.ts`) brings its own sky, light, land and scenery.
 */
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ROCKET_SPOT } from '../garden/garden';
import type { Framing } from '../garden/journey';
import { makeChild, makeDog, makeRocket, type Friend, type RocketModel } from '../garden/models';

const { smoothstep, lerp } = THREE.MathUtils;

export interface GroundMoment {
  camera: THREE.PerspectiveCamera; framing: Framing;
  /** This world's own turn since its noon; `side` is 1 north of the equator and -1 south, as at home. */
  turn: number; side: 1 | -1;
  /** Earth's turn, for a world that can see home. */
  homeTurn: number;
  /** 0 is high above the ground, 1 is landed. */
  down: number;
  /** Landing or leaving: rocket engine 0 to 1. */
  thrust: number;
  time: number; still: boolean; ratio: number;
}
export interface Ground {
  scene: THREE.Scene;
  rocket: RocketModel;
  friends: Friend[];
  /** Poses the camera and everything else, and returns the sine of the Sun's height. */
  update(o: GroundMoment): { sunHeight: number };
  /** Which way the Sun is drawn at a turn. */
  sunAt(turn: number, side: 1 | -1, framing: Framing, out: THREE.Vector3): THREE.Vector3;
}

/** Where the camera and rocket are on the way down. */
export function landingPose(down: number, f: Framing) {
  const k = 1 - (1 - down) ** 3;
  const position = f.eye.clone().add(new THREE.Vector3(0, lerp(30, 0, k), lerp(16, 0, k)));
  const quaternion = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), lerp(-0.62, f.pitch, smoothstep(k, 0.1, 1)));
  return { position, quaternion, rocketY: 34 * (1 - smoothstep(down, 0, 0.92)) ** 1.6 };
}

const hash = (x: number, z: number) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
function noise(x: number, z: number): number {
  const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j;
  const a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return lerp(lerp(hash(i, j), hash(i + 1, j), a), lerp(hash(i, j + 1), hash(i + 1, j + 1), a), b);
}
export const rough = (x: number, z: number) => noise(x, z) * 0.55 + noise(x * 2.1 + 9, z * 2.1) * 0.28 + noise(x * 4.3, z * 4.3 + 5) * 0.17;

type Height = (x: number, z: number) => number;

/** A repeating grey picture from a function of the pixel, for the grain of the ground. */
export function grit(size: number, shade: (x: number, y: number) => number): THREE.DataTexture {
  const grain = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const k = shade(i % size, Math.floor(i / size));
    grain.set([k, k, k, 255], i * 4);
  }
  const map = new THREE.DataTexture(grain, size, size);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter; map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true; map.anisotropy = 8; map.needsUpdate = true;
  return map;
}

/** Land out to 300 m, finest where people stand. */
export function makeLand(height: Height, colour: (c: THREE.Color, x: number, y: number, z: number) => void, material: THREE.Material, rings = 110, spokes = 168): THREE.Mesh {
  const pos: number[] = [], col: number[] = [], uv: number[] = [], index: number[] = [];
  const c = new THREE.Color();
  for (let i = 0; i <= rings; i++) {
    const r = 300 * Math.pow(i / rings, 1.8);
    for (let j = 0; j <= spokes; j++) {
      const t = (j / spokes) * Math.PI * 2, x = Math.cos(t) * r, z = Math.sin(t) * r, y = height(x, z);
      pos.push(x, y, z);
      uv.push(x / 5, z / 5);
      colour(c, x, y, z);
      col.push(c.r, c.g, c.b);
      if (i < rings && j < spokes) {
        const p = i * (spokes + 1) + j, q = p + spokes + 1;
        index.push(p, p + 1, q, q, p + 1, q + 1);
      }
    }
  }
  const land = new THREE.BufferGeometry();
  land.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  land.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  land.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  land.setIndex(index);
  land.computeVertexNormals();
  const ground = new THREE.Mesh(land, material);
  ground.receiveShadow = true;
  return ground;
}

/** Rocks: a few shapes, many places, none where people or the rocket stand. */
export function scatterRocks(o: { rand: () => number; height: Height; each: number; tint: (c: THREE.Color, rand: () => number) => void; material: THREE.Material; crewX?: number }): THREE.InstancedMesh[] {
  const { rand, height, crewX = 0 } = o;
  const q = new THREE.Quaternion(), m = new THREE.Matrix4(), v = new THREE.Vector3(), s = new THREE.Vector3(), e = new THREE.Euler(), c = new THREE.Color();
  const clear = (x: number, z: number, r: number) => Math.hypot(x - ROCKET_SPOT.x, z - ROCKET_SPOT.z) > 2 + r && Math.hypot((x + 3) / 1.5, z + 0.6) > 1.9 + r && Math.hypot(x - 1.4 - crewX, z - 2.6) > 1.3 + r;
  return [0, 1, 2].map((kind) => {
    let rock: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, 4);
    rock.deleteAttribute('uv');
    rock.deleteAttribute('normal');
    rock = mergeVertices(rock, 1e-4);
    const p = rock.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const k = 0.72 + rough(v.x * 1.5 + kind * 7 + 4, v.z * 1.5 + v.y * 1.9 + 4) * 0.62;
      // Sliced flat in places, as broken and wind-cut rocks are.
      p.setXYZ(i, Math.max(-0.8, Math.min(0.78, v.x * k)), Math.min(0.55, v.y * k * 0.82), Math.max(-0.72, v.z * k));
    }
    rock.computeVertexNormals();
    const rocks = new THREE.InstancedMesh(rock, o.material, o.each);
    for (let i = 0; i < o.each; i++) {
      const size = 0.06 + rand() ** 5 * (i % 9 ? 0.55 : 1.5);
      let x = 0, z = 0;
      do { const t = rand() * 6.283, r = 2 + rand() ** 1.6 * 75; x = Math.cos(t) * r; z = Math.sin(t) * r; } while (!clear(x, z, size) || (z > 6 && size > 0.3));
      rocks.setMatrixAt(i, m.compose(v.set(x, height(x, z) + size * 0.12, z), q.setFromEuler(e.set(rand() * 0.5, rand() * 6.3, rand() * 0.4)), s.set(size * (0.9 + rand() * 0.5), size, size)));
      o.tint(c, rand);
      rocks.setColorAt(i, c);
    }
    rocks.castShadow = rocks.receiveShadow = true;
    rocks.frustumCulled = false;
    return rocks;
  });
}

/** The rocket, whoever steps out of it, and the dust its engine throws out. `rise` is how high the dust billows, `x` how far aside the child stands. */
export function makeCrew(scene: THREE.Scene, height: Height, rand: () => number, dustColour: THREE.Color, rise: number, x = 0) {
  const child = makeChild(true);
  child.group.position.set(1.15 + x, height(1.15 + x, 2.4), 2.4);
  const dog = makeDog(true);
  dog.group.position.set(2.15 + x, height(2.15 + x, 3), 3);
  dog.group.rotation.y = 0.35;
  const rocket = makeRocket();
  scene.add(child.group, dog.group, rocket.group);

  const soft = document.createElement('canvas');
  soft.width = soft.height = 64;
  const g = soft.getContext('2d')!, cloud = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  cloud.addColorStop(0, 'rgba(255,255,255,.8)'); cloud.addColorStop(0.5, 'rgba(255,255,255,.35)'); cloud.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = cloud;
  g.fillRect(0, 0, 64, 64);
  const softMap = new THREE.CanvasTexture(soft);
  const dust: { puff: THREE.Sprite; angle: number; pace: number }[] = [];
  for (let i = 0; i < 40; i++) {
    const puff = new THREE.Sprite(new THREE.SpriteMaterial({ map: softMap, transparent: true, opacity: 0, depthWrite: false, rotation: rand() * 6 }));
    dust.push({ puff, angle: (i / 40) * 6.283 * 7 + rand() * 0.4, pace: 0.7 + rand() * 0.6 });
    scene.add(puff);
  }

  return {
    rocket, child: child.group, dog: dog.group,
    friends: [{ group: dog.group, voice: 'dog' }, { group: child.group, voice: 'child' }] satisfies Friend[] as Friend[],
    /** `light`, about 0 to 1, is how bright the dust looks; the rocket's windows glow by `lamps`. */
    update({ down, thrust, time, still }: GroundMoment, rocketY: number, light: number, lamps: number) {
      rocket.group.position.copy(ROCKET_SPOT).setY(height(ROCKET_SPOT.x, ROCKET_SPOT.z) + rocketY);
      rocket.glass.emissiveIntensity = lamps * 1.2;
      rocket.flame.visible = thrust > 0.01;
      const flicker = still ? 1 : 0.88 + 0.12 * Math.sin(time * 47) + 0.08 * Math.sin(time * 31);
      rocket.flame.scale.set(0.8 + 0.2 * thrust, thrust * flicker * 1.15 + 0.001, 0.8 + 0.2 * thrust);

      // Out of the rocket once it has landed.
      const out = smoothstep(down, 0.97, 1);
      child.group.visible = dog.group.visible = out > 0.02;
      child.group.scale.setScalar(1.22 * Math.max(out, 0.02));
      dog.group.scale.setScalar(1.15 * Math.max(out, 0.02));
      child.wave.rotation.z = 2.55 + (still ? 0 : Math.sin(time * 5) * 0.28 * (0.5 + 0.5 * Math.sin(time * 0.8)));
      child.head.rotation.z = still ? 0 : Math.sin(time * 1.1) * 0.06;
      dog.tail.rotation.x = still ? 0 : Math.sin(time * 11) * 0.55;

      const blown = thrust * (1 - smoothstep(rocketY, 1, 9));
      dust.forEach(({ puff, angle, pace }, i) => {
        const k = ((still ? 0.4 : time * pace * 0.6) + i / 40) % 1, r = 0.5 + k * 6.5;
        puff.position.set(ROCKET_SPOT.x + Math.cos(angle) * r, 0.3 + k * 1.3 * rise, ROCKET_SPOT.z + Math.sin(angle) * r);
        puff.scale.set(1.6 + k * 4.5, 1 + k * 2.6 * rise, 1);
        puff.material.color.copy(dustColour).multiplyScalar(0.3 + 0.7 * light);
        puff.material.opacity = blown * 0.75 * Math.sin(Math.PI * Math.sqrt(k));
        puff.visible = blown > 0.01;
      });
    },
  };
}

/** Sunlight with shadows where people stand. */
export function makeSunlight(scene: THREE.Scene): THREE.DirectionalLight {
  const sunlight = new THREE.DirectionalLight(0xffffff, 3);
  sunlight.castShadow = true;
  sunlight.shadow.mapSize.set(2048, 2048);
  Object.assign(sunlight.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 90 });
  sunlight.shadow.bias = -0.0004;
  sunlight.shadow.normalBias = 0.035;
  scene.add(sunlight, sunlight.target);
  return sunlight;
}
