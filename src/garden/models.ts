/**
 * The garden and everything in it, modelled in code. One unit is about a metre and +z faces the
 * camera. Nothing here knows about time or space: `garden.ts` decides what the light is doing.
 */
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export function randomiser(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

const paint = (color: THREE.ColorRepresentation, roughness = 0.85, metalness = 0) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness });

function mesh(geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  return m;
}
const box = (w: number, h: number, d: number, r = 0.04) => new RoundedBoxGeometry(w, h, d, 2, r);

/** A flat shape pushed out along z, with softened edges. */
function slab(shape: THREE.Shape, depth: number, bevel = 0.03) {
  return new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 20,
  });
}

/** A lumpy ball of leaves or cloud, darker underneath. */
function puff(radius: number, seed: number, top: THREE.Color, bottom: THREE.Color, lump = 0.16, detail = 3) {
  let g: THREE.BufferGeometry = new THREE.IcosahedronGeometry(radius, detail);
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  g = mergeVertices(g, 1e-4);
  const p = g.attributes.position as THREE.BufferAttribute;
  const colours = new Float32Array(p.count * 3);
  const v = new THREE.Vector3(), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).divideScalar(radius);
    const n = Math.sin(v.x * 5.1 + seed) * Math.sin(v.y * 4.7 + seed * 2.1) * Math.sin(v.z * 5.3 + seed * 0.7)
      + 0.5 * Math.sin(v.x * 11 + seed * 3) * Math.sin(v.y * 12.3) * Math.sin(v.z * 10.7 + seed);
    c.copy(bottom).lerp(top, THREE.MathUtils.smoothstep(v.y + n * 0.5, -0.8, 0.8));
    colours.set([c.r, c.g, c.b], i * 3);
    v.multiplyScalar(radius * (1 + n * lump));
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  g.computeVertexNormals();
  return g;
}

const LEAF = new THREE.Color(0x86c441), LEAF_DARK = new THREE.Color(0x2f7335);

export function makeTree(seed: number, height = 5): THREE.Group {
  const rand = randomiser(seed);
  const tree = new THREE.Group();
  const bark = paint(0x7a5236, 0.95);
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.2, 0), new THREE.Vector3(0.1, height * 0.25, 0.05), new THREE.Vector3(-0.08, height * 0.6, 0),
  ]);
  const trunk = new THREE.TubeGeometry(curve, 14, 0.26, 10);
  const p = trunk.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const k = 0.62 + 0.9 * Math.exp(-Math.max(y, 0) * 2.4);
    p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k);
  }
  trunk.computeVertexNormals();
  tree.add(mesh(trunk, bark));
  for (const [angle, y] of [[0.7, 0.42], [-0.75, 0.48]] as const) {
    const branch = mesh(new THREE.CylinderGeometry(0.06, 0.13, height * 0.36, 8).translate(0, height * 0.18, 0), bark, 0, height * y, 0);
    branch.rotation.z = angle;
    tree.add(branch);
  }
  const parts: THREE.BufferGeometry[] = [];
  const crown = height * 0.72;
  const lumps: [number, number, number, number][] = [[0, crown + 0.5, 0, 1.45], [-1.15, crown - 0.1, 0.2, 1.05], [1.15, crown, -0.1, 1.1], [0.35, crown - 0.15, 0.95, 0.95], [-0.3, crown + 0.1, -0.95, 1], [0.1, crown + 1.35, 0.1, 0.95]];
  for (const [x, y, z, r] of lumps) {
    parts.push(puff(r * (0.92 + rand() * 0.16) * height / 5, seed + parts.length * 3, LEAF, LEAF_DARK).translate(x * height / 5, y, z * height / 5));
  }
  tree.add(mesh(mergeGeometries(parts)!, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })));
  return tree;
}

export function makeBush(seed: number, r: number): THREE.Mesh {
  return mesh(mergeGeometries([
    puff(r, seed, LEAF, LEAF_DARK).translate(0, r * 0.6, 0),
    puff(r * 0.75, seed + 4, LEAF, LEAF_DARK).translate(r * 0.95, r * 0.4, 0.1),
    puff(r * 0.7, seed + 9, LEAF, LEAF_DARK).translate(-r * 0.9, r * 0.4, 0.05),
  ])!, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }));
}

export function makeCloud(seed: number): THREE.Mesh {
  const rand = randomiser(seed);
  const top = new THREE.Color(0xffffff), low = new THREE.Color(0xdfe7f5);
  const parts: THREE.BufferGeometry[] = [];
  const n = 6 + Math.floor(rand() * 3);
  for (let i = 0; i < n; i++) {
    const u = (i / (n - 1)) * 2 - 1;
    const r = (1.7 - Math.abs(u) * 0.95) * (0.8 + rand() * 0.4);
    parts.push(puff(r, seed + i * 5, top, low, 0.1).scale(1.15, 0.82, 1).translate(u * 2.9, r * 0.5, (rand() - 0.5) * 1.2));
  }
  const cloud = new THREE.Mesh(mergeGeometries(parts)!, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, transparent: true, emissive: 0xffffff, emissiveIntensity: 0 }));
  return cloud;
}

export interface HouseModel { group: THREE.Group; glass: THREE.MeshStandardMaterial; /** The roof's colours. */ roof: THREE.MeshStandardMaterial[]; smokeAt: THREE.Vector3 }

export function makeHouse(): HouseModel {
  const group = new THREE.Group();
  const wall = paint(0xfff1d6), trim = paint(0xffffff, 0.7), brick = paint(0xb9573f, 0.95), stone = paint(0xa9a49b, 0.95);
  const glass = new THREE.MeshStandardMaterial({ color: 0x9fd0ea, roughness: 0.15, metalness: 0.1, emissive: 0xffb545, emissiveIntensity: 0 });
  const W = 4.8, H = 2.5, D = 3.6, RISE = 1.95, OVER = 0.42;

  group.add(mesh(box(W + 0.2, 0.36, D + 0.2, 0.05), stone, 0, 0.14, 0));
  group.add(mesh(box(W, H, D, 0.05), wall, 0, H / 2 + 0.2, 0));
  const eaves = H + 0.2;

  // The two gable ends.
  const tri = new THREE.Shape([new THREE.Vector2(-D / 2, 0), new THREE.Vector2(D / 2, 0), new THREE.Vector2(0, RISE)]);
  const gable = mesh(slab(tri, W - 0.1, 0.02), wall, -W / 2 + 0.05, eaves - 0.03, 0);
  gable.rotation.y = Math.PI / 2;
  gable.position.z = 0;
  group.add(gable);

  // Overlapping rows of tiles, alternating shade.
  const slope = Math.atan2(RISE, D / 2);
  const run = Math.hypot(RISE, D / 2) + OVER;
  const rows = 8;
  const shades = [paint(0xd9573c, 0.8), paint(0xc94a34, 0.8)];
  const tileRow = (width: number, depth: number, seed: number) => {
    const rand = randomiser(seed);
    const parts: THREE.BufferGeometry[] = [];
    const n = Math.round(width / 0.34);
    for (let i = 0; i < n; i++) {
      parts.push(box(width / n - 0.015, 0.09, depth, 0.03).translate((i + 0.5) * (width / n) - width / 2, rand() * 0.018, 0));
    }
    return mergeGeometries(parts)!;
  };
  for (const s of [1, -1]) {
    const face = new THREE.Group();
    face.position.set(0, eaves + RISE + 0.07, 0);
    face.rotation.x = s * slope;
    for (let i = 0; i < rows; i++) {
      const row = mesh(tileRow(W + 0.7, run / rows + 0.1, i * 7 + 3 + s), shades[i % 2]!, 0, 0.05, s * ((i + 0.5) * (run / rows)));
      row.rotation.x = s * 0.09;
      face.add(row);
    }
    group.add(face);
  }
  const top = paint(0xb5412d, 0.8);
  const ridge = mesh(new THREE.CapsuleGeometry(0.11, W + 0.5, 6, 12), top, 0, eaves + RISE + 0.13, 0);
  ridge.rotation.z = Math.PI / 2;
  group.add(ridge);

  // The chimney.
  group.add(mesh(box(0.55, 1.5, 0.55, 0.03), brick, 1.45, eaves + RISE - 0.05, -0.55));
  group.add(mesh(box(0.7, 0.14, 0.7, 0.04), stone, 1.45, eaves + RISE + 0.72, -0.55));
  group.add(mesh(new THREE.CylinderGeometry(0.13, 0.17, 0.3, 14), paint(0xc96a45), 1.45, eaves + RISE + 0.92, -0.55));

  const window = (w: number, h: number, x: number, y: number, z: number, sill = true) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.add(mesh(box(w + 0.2, h + 0.2, 0.1, 0.03), trim));
    const pane = mesh(box(w, h, 0.1, 0.01), glass, 0, 0, 0.02);
    pane.castShadow = false;
    g.add(pane, mesh(box(0.055, h, 0.05, 0.01), trim, 0, 0, 0.07), mesh(box(w, 0.055, 0.05, 0.01), trim, 0, 0, 0.07));
    if (sill) {
      g.add(mesh(box(w + 0.36, 0.09, 0.24, 0.03), trim, 0, -h / 2 - 0.12, 0.07));
      // A window box in flower.
      g.add(mesh(box(w + 0.1, 0.2, 0.22, 0.04), paint(0x4f8fbd), 0, -h / 2 - 0.26, 0.17));
      const rand = randomiser(Math.round(x * 100) + 997);
      for (let i = 0; i < 9; i++) {
        g.add(mesh(new THREE.IcosahedronGeometry(0.07 + rand() * 0.03, 1), i % 3 === 0 ? paint(0xffd84a) : i % 3 === 1 ? paint(0xff6f91) : paint(0x5da843), (i / 8 - 0.5) * w, -h / 2 - 0.12 + rand() * 0.06, 0.18 + (rand() - 0.5) * 0.1));
      }
    }
    return g;
  };
  const front = D / 2 + 0.03;
  group.add(window(0.95, 0.95, -1.5, 1.62, front), window(0.95, 0.95, 1.5, 1.62, front));

  // The front door: an arch, a round window, a brass knob and two steps.
  const arch = (w: number, h: number) => {
    const s = new THREE.Shape();
    s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h - w / 2);
    s.absarc(0, h - w / 2, w / 2, 0, Math.PI, false); s.lineTo(-w / 2, 0);
    return s;
  };
  group.add(mesh(slab(arch(1.16, 2.06), 0.08), trim, 0, 0.3, front - 0.03));
  group.add(mesh(slab(arch(0.92, 1.9), 0.08), paint(0x2f8f9d, 0.6), 0, 0.32, front + 0.03));
  const porthole = mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 24), glass, 0, 1.72, front + 0.15);
  porthole.rotation.x = Math.PI / 2;
  group.add(porthole, mesh(new THREE.TorusGeometry(0.18, 0.03, 8, 24), trim, 0, 1.72, front + 0.16));
  group.add(mesh(new THREE.SphereGeometry(0.055, 12, 10), paint(0xf2c14e, 0.3, 0.7), 0.31, 1.15, front + 0.19));
  group.add(mesh(box(1.5, 0.16, 0.6, 0.04), stone, 0, 0.22, front + 0.3), mesh(box(1.8, 0.14, 1, 0.04), stone, 0, 0.08, front + 0.45));

  // The bedroom: a little gable in the front roof with its own window.
  const dormer = new THREE.Group();
  dormer.position.set(0, eaves + 0.42, 1.12);
  const dw = 1.35, dh = 0.95, dr = 0.72, dd = 1.3;
  dormer.add(mesh(box(dw, dh, dd, 0.03), wall, 0, dh / 2, -dd / 2 + 0.35));
  const peak = new THREE.Shape([new THREE.Vector2(-dw / 2, 0), new THREE.Vector2(dw / 2, 0), new THREE.Vector2(0, dr)]);
  dormer.add(mesh(slab(peak, dd - 0.05, 0.01), wall, 0, dh - 0.02, -dd + 0.37));
  const ds = Math.atan2(dr, dw / 2), dl = Math.hypot(dr, dw / 2) + 0.2;
  for (const s of [1, -1]) {
    const flap = mesh(box(dl, 0.1, dd + 0.32, 0.03).translate(s * dl / 2, 0.06, 0), shades[1]!, 0, dh + dr, -dd / 2 + 0.44);
    flap.rotation.z = -s * ds;
    dormer.add(flap);
  }
  dormer.add(window(0.66, 0.72, 0, 0.56, 0.38, false));
  group.add(dormer);
  return { group, glass, roof: [...shades, top], smokeAt: new THREE.Vector3(1.45, eaves + RISE + 1.1, -0.55) };
}

export interface ChildModel { group: THREE.Group; wave: THREE.Group; head: THREE.Group }

/** The same child, in play clothes or dressed for a walk on another world. */
export function makeChild(suited = false): ChildModel {
  const group = new THREE.Group();
  const skin = paint(0xe0a477, 0.75), top = paint(suited ? 0xf6f4ee : 0xffc531, suited ? 0.6 : 0.9), trousers = paint(suited ? 0xf6f4ee : 0x3d6bb3, suited ? 0.6 : 0.9), boots = paint(0xe0503c, 0.6), hair = paint(0x4a2d1c, 0.95);
  for (const s of [-1, 1]) {
    group.add(mesh(new THREE.CapsuleGeometry(0.085, 0.24, 6, 12), trousers, s * 0.105, 0.3, 0));
    const boot = mesh(new THREE.CapsuleGeometry(0.095, 0.1, 6, 12), boots, s * 0.11, 0.1, 0.04);
    boot.rotation.x = Math.PI / 2;
    group.add(boot, mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.16, 14), boots, s * 0.105, 0.17, 0));
  }
  const body = mesh(new THREE.LatheGeometry([[0, 0], [0.21, 0], [0.235, 0.06], [0.215, 0.26], [0.15, 0.42], [0, 0.46]].map(([x, y]) => new THREE.Vector2(x, y)), 24), top, 0, 0.45, 0);
  group.add(body, mesh(new THREE.TorusGeometry(0.125, 0.045, 10, 24).rotateX(Math.PI / 2), top, 0, 0.88, 0));
  const arm = (s: number) => {
    const a = new THREE.Group();
    a.position.set(s * 0.17, 0.82, 0);
    a.add(mesh(new THREE.CapsuleGeometry(0.06, 0.24, 6, 12).translate(0, -0.15, 0), top), mesh(new THREE.SphereGeometry(0.065, 14, 12), suited ? boots : skin, 0, -0.34, 0));
    group.add(a);
    return a;
  };
  arm(-1).rotation.z = -0.35;
  const wave = arm(1);
  const head = new THREE.Group();
  head.position.set(0, 1.12, 0);
  head.add(mesh(new THREE.SphereGeometry(0.235, 28, 22).scale(1, 0.98, 0.95), skin));
  const cap = mesh(new THREE.SphereGeometry(0.255, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.56).scale(1, 1, 0.98), hair, 0, 0.025, -0.02);
  cap.rotation.x = -0.42;
  head.add(cap);
  for (const [x, y, z] of [[0, 0.27, 0.02], [-0.12, 0.24, 0.05], [0.1, 0.25, -0.05]] as const) head.add(mesh(new THREE.IcosahedronGeometry(0.075, 2), hair, x, y, z));
  const dark = paint(0x2a1b14, 0.3), pink = paint(0xe98a78, 0.9);
  for (const s of [-1, 1]) {
    head.add(mesh(new THREE.SphereGeometry(0.029, 12, 10).scale(1, 1.25, 0.6), dark, s * 0.085, 0.0, 0.212));
    head.add(mesh(new THREE.SphereGeometry(0.04, 12, 10).scale(1, 0.7, 0.35), pink, s * 0.135, -0.07, 0.182));
    head.add(mesh(new THREE.SphereGeometry(0.05, 12, 10), skin, s * 0.235, -0.01, 0));
  }
  head.add(mesh(new THREE.SphereGeometry(0.024, 10, 8), skin, 0, -0.035, 0.228));
  const smile = mesh(new THREE.TorusGeometry(0.055, 0.011, 6, 16, Math.PI), dark, 0, -0.075, 0.207);
  smile.rotation.z = Math.PI;
  head.add(smile);
  group.add(head);
  if (suited) {
    const steel = paint(0xb9c0ca, 0.35, 0.5), blue = paint(0x3d6bb3, 0.6);
    head.add(bubble(0.36));
    group.add(mesh(new THREE.TorusGeometry(0.2, 0.045, 12, 30).rotateX(Math.PI / 2), steel, 0, 0.87, 0));
    group.add(mesh(box(0.34, 0.42, 0.17, 0.05), top, 0, 0.7, -0.24), mesh(box(0.17, 0.11, 0.05, 0.02), blue, 0, 0.7, 0.2));
    for (const [x, color] of [[-0.045, 0xe0503c], [0.0, 0xffc531], [0.045, 0x7fd17a]] as const) group.add(mesh(new THREE.SphereGeometry(0.014, 8, 6), paint(color, 0.4), x, 0.715, 0.23));
    group.add(mesh(new THREE.TorusGeometry(0.225, 0.02, 8, 28).rotateX(Math.PI / 2), boots, 0, 0.53, 0));
  }
  return { group, wave, head };
}

/** A clear helmet: just the shine and the rim of the glass. */
function bubble(r: number): THREE.Mesh {
  const glass = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 24), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: 'varying vec3 n; varying vec3 v; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); n = normalize(normalMatrix * normal); v = normalize(-p.xyz); gl_Position = projectionMatrix * p; }',
    fragmentShader: `varying vec3 n; varying vec3 v; uniform float light;
      void main() {
        float rim = pow(1.0 - max(dot(normalize(n), normalize(v)), 0.0), 2.4);
        float shine = smoothstep(0.965, 0.985, dot(normalize(n), normalize(vec3(-0.45, 0.6, 0.66))));
        gl_FragColor = vec4(vec3(0.86, 0.94, 1.0) * light, rim * 0.62 + shine * 0.75 + 0.03);
      }`,
    uniforms: { light: HELMET_LIGHT },
  }));
  glass.renderOrder = 4;
  return glass;
}
/** How bright the glass of every helmet looks: 1 by day. */
export const HELMET_LIGHT = { value: 1 };

/** Somebody who answers a touch with a hop and a sound. */
export interface Friend { group: THREE.Group; voice: 'dog' | 'child' | 'rover' }
export interface DogModel { group: THREE.Group; tail: THREE.Group }

export function makeDog(suited = false): DogModel {
  const group = new THREE.Group();
  const coat = paint(0xf4ead9, 0.95), patch = paint(0xa8673a, 0.95), dark = paint(0x2a1b14, 0.4);
  const body = mesh(new THREE.CapsuleGeometry(0.15, 0.3, 8, 16), coat, 0, 0.33, 0);
  body.rotation.z = Math.PI / 2;
  group.add(body, mesh(new THREE.SphereGeometry(0.155, 16, 12).scale(0.9, 0.7, 1.03), patch, -0.06, 0.38, 0));
  for (const x of [-0.17, 0.17]) for (const z of [-0.08, 0.08]) group.add(mesh(new THREE.CapsuleGeometry(0.045, 0.14, 5, 10), coat, x, 0.12, z));
  group.add(mesh(new THREE.SphereGeometry(0.155, 20, 16), coat, 0.3, 0.55, 0.02), mesh(new THREE.SphereGeometry(0.08, 14, 12).scale(1.25, 0.8, 1), coat, 0.42, 0.51, 0.04));
  group.add(mesh(new THREE.SphereGeometry(0.032, 10, 8), dark, 0.515, 0.535, 0.045));
  for (const s of [-1, 1]) {
    group.add(mesh(new THREE.SphereGeometry(0.021, 8, 8), dark, 0.415, 0.605, 0.02 + s * 0.075));
    const ear = mesh(new THREE.SphereGeometry(0.075, 12, 10).scale(0.6, 1.3, 0.4), patch, 0.25, 0.575, 0.02 + s * 0.15);
    group.add(ear);
  }
  if (suited) {
    const white = paint(0xf6f4ee, 0.6), red = paint(0xe0503c, 0.6);
    const jacket = mesh(new THREE.CapsuleGeometry(0.175, 0.26, 8, 18), white, -0.02, 0.335, 0);
    jacket.rotation.z = Math.PI / 2;
    group.add(jacket, mesh(box(0.2, 0.1, 0.16, 0.03), red, -0.04, 0.54, 0));
    for (const x of [-0.17, 0.17]) for (const z of [-0.08, 0.08]) group.add(mesh(new THREE.CapsuleGeometry(0.056, 0.06, 5, 10), red, x, 0.07, z));
    const helmet = bubble(0.26);
    helmet.position.set(0.33, 0.56, 0.02);
    group.add(helmet);
  }
  const tail = new THREE.Group();
  tail.position.set(-0.3, 0.42, 0);
  tail.add(mesh(new THREE.CapsuleGeometry(0.032, 0.2, 5, 8).translate(0, 0.1, 0), patch));
  tail.rotation.z = 0.7;
  group.add(tail);
  return { group, tail };
}

export interface RocketModel { group: THREE.Group; flame: THREE.Group; glass: THREE.MeshStandardMaterial }

/** Stands on its fins with its nose along +y; its feet are at y = 0. About five units tall. */
export function makeRocket(): RocketModel {
  const group = new THREE.Group();
  const white = paint(0xf7f5ef, 0.35, 0.05), red = paint(0xe8483a, 0.4, 0.05), steel = paint(0x8d97a3, 0.35, 0.75);
  const lathe = (points: [number, number][]) => new THREE.LatheGeometry(new THREE.SplineCurve(points.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(40), 40);
  group.add(mesh(lathe([[0.46, 0.75], [0.62, 1.3], [0.72, 2.1], [0.68, 2.9], [0.52, 3.55]]), white));
  group.add(mesh(lathe([[0.52, 3.55], [0.39, 3.95], [0.2, 4.4], [0.015, 4.72]]), red));
  group.add(mesh(new THREE.SphereGeometry(0.07, 14, 12), steel, 0, 4.77, 0));
  const band = (y: number, r: number, m: THREE.Material, t = 0.045) => group.add(mesh(new THREE.TorusGeometry(r, t, 10, 48).rotateX(Math.PI / 2), m, 0, y, 0));
  band(3.55, 0.525, steel); band(1.12, 0.575, red, 0.06); band(0.76, 0.46, steel);
  group.add(mesh(new THREE.LatheGeometry([[0.24, 0.78], [0.3, 0.6], [0.4, 0.42], [0.37, 0.42], [0.26, 0.62], [0.18, 0.78]].map(([x, y]) => new THREE.Vector2(x, y)), 32), steel));

  const fin = new THREE.Shape();
  fin.moveTo(0.4, 1.65); fin.bezierCurveTo(0.95, 1.5, 1.3, 0.95, 1.26, 0.0);
  fin.lineTo(1.08, 0.0); fin.bezierCurveTo(1.0, 0.5, 0.8, 0.72, 0.38, 0.8); fin.closePath();
  const finShape = slab(fin, 0.09, 0.04).translate(0, 0, -0.045);
  for (let i = 0; i < 3; i++) {
    const f = mesh(finShape, red);
    f.rotation.y = -Math.PI / 2 + (i * Math.PI * 2) / 3 + Math.PI;
    group.add(f);
  }
  const glass = new THREE.MeshStandardMaterial({ color: 0x7cc7ee, roughness: 0.12, metalness: 0.2, emissive: 0xffc766, emissiveIntensity: 0 });
  for (const [y, r, z] of [[2.62, 0.27, 0.68], [1.86, 0.17, 0.7]] as const) {
    const pane = mesh(new THREE.SphereGeometry(r, 24, 16).scale(1, 1, 0.3), glass, 0, y, z);
    group.add(pane, mesh(new THREE.TorusGeometry(r + 0.02, 0.055, 10, 32), steel, 0, y, z));
  }
  const flame = new THREE.Group();
  flame.position.y = 0.45;
  for (const [r, l, c, o] of [[0.36, 2.3, 0xff7a1a, 0.55], [0.25, 1.6, 0xffc23d, 0.8], [0.14, 0.95, 0xffffff, 0.95]] as const) {
    const g = new THREE.LatheGeometry(new THREE.SplineCurve([[0.6 * r, 0], [r, -0.16 * l], [0.62 * r, -0.55 * l], [0.001, -l]].map(([x, y]) => new THREE.Vector2(x, y))).getPoints(18), 20);
    const f = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    flame.add(f);
  }
  flame.visible = false;
  group.add(flame);
  return { group, flame, glass };
}

/** A picket fence along `path`, skipping gaps where `keep` is false. */
export function makeFence(radius: number, from: number, to: number): THREE.Group {
  const g = new THREE.Group();
  const white = paint(0xfffaf0, 0.8);
  const picketShape = new THREE.Shape([[-0.085, 0], [0.085, 0], [0.085, 0.72], [0, 0.86], [-0.085, 0.72]].map(([x, y]) => new THREE.Vector2(x, y)));
  const n = Math.round(((to - from) * radius) / 0.3);
  const pickets = new THREE.InstancedMesh(slab(picketShape, 0.035, 0.008), white, n + 1);
  const m = new THREE.Matrix4();
  for (let i = 0; i <= n; i++) {
    const a = from + ((to - from) * i) / n;
    m.makeRotationY(a).setPosition(Math.sin(a) * radius, 0.05, Math.cos(a) * radius);
    pickets.setMatrixAt(i, m);
  }
  pickets.castShadow = pickets.receiveShadow = true;
  pickets.frustumCulled = false;
  g.add(pickets);
  for (const y of [0.28, 0.6]) {
    const pts = Array.from({ length: 40 }, (_, i) => { const a = from + ((to - from) * i) / 39; return new THREE.Vector3(Math.sin(a) * (radius - 0.04), y, Math.cos(a) * (radius - 0.04)); });
    g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.035, 6), white));
  }
  return g;
}

export interface RoverModel { group: THREE.Group; head: THREE.Group }

/** A Mars rover like Curiosity: six wheels, a body full of instruments and a camera on a mast. Faces +x. */
export function makeRover(): RoverModel {
  const group = new THREE.Group();
  const white = paint(0xe9e5dc, 0.55), dark = paint(0x33363c, 0.7, 0.2), metal = paint(0x9aa0a8, 0.4, 0.6), gold = paint(0xc79a45, 0.4, 0.5), black = paint(0x17191d, 0.25, 0.2);
  const strut = (a: [number, number, number], b: [number, number, number], r: number, m: THREE.Material) => {
    const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b), d = to.clone().sub(from);
    const bar = mesh(new THREE.CylinderGeometry(r, r, d.length(), 12), m);
    bar.position.copy(from).addScaledVector(d, 0.5);
    bar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    group.add(bar, mesh(new THREE.SphereGeometry(r * 1.25, 12, 10), m, ...b));
  };

  // Wheels with raised treads, on the bent legs that let a rover climb over rocks.
  const treads: THREE.BufferGeometry[] = [new THREE.CylinderGeometry(0.33, 0.33, 0.34, 32, 1, true).rotateX(Math.PI / 2)];
  for (let i = 0; i < 20; i++) treads.push(new THREE.BoxGeometry(0.05, 0.035, 0.35).translate(0, 0.345, 0).rotateZ((i / 20) * Math.PI * 2));
  const tyre = mergeGeometries(treads.map((g) => g.toNonIndexed()))!;
  const rubber = paint(0x4a4d54, 0.5, 0.55);
  rubber.side = THREE.DoubleSide;
  for (const z of [-1.02, 1.02]) {
    for (const x of [-1.2, -0.05, 1.2]) {
      const wheel = mesh(tyre, rubber, x, 0.36, z);
      wheel.rotation.z = x * 2;
      group.add(wheel, mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.3, 16).rotateX(Math.PI / 2), metal, x, 0.36, z));
      for (let i = 0; i < 3; i++) group.add(mesh(new THREE.BoxGeometry(0.62, 0.045, 0.06).rotateZ((i * Math.PI) / 3 + x), metal, x, 0.36, z));
    }
    const y = Math.sign(z) * 0.72;
    strut([0.35, 1.02, y], [1.2, 0.86, z * 0.98], 0.05, dark);
    strut([1.2, 0.86, z * 0.98], [1.2, 0.42, z], 0.05, dark);
    strut([0.35, 1.02, y], [-0.62, 0.78, z * 0.98], 0.05, dark);
    strut([-0.62, 0.78, z * 0.98], [-0.05, 0.42, z], 0.045, dark);
    strut([-0.62, 0.78, z * 0.98], [-1.2, 0.42, z], 0.045, dark);
  }

  group.add(mesh(box(2.0, 0.5, 1.2, 0.05), white, 0, 1.02, 0), mesh(box(2.1, 0.06, 1.3, 0.02), dark, 0, 1.3, 0));
  group.add(mesh(box(0.5, 0.2, 0.42, 0.03), gold, -0.35, 1.42, 0.3), mesh(box(0.36, 0.14, 0.5, 0.03), white, 0.1, 1.4, -0.28), mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.22, 16), metal, 0.38, 1.43, 0.35));
  for (let i = 0; i < 4; i++) group.add(mesh(box(0.3, 0.2, 0.02, 0.008), i % 2 ? metal : gold, -0.66 + i * 0.42, 1.03, 0.61));

  // The power pack with its cooling fins, at the back.
  const pack = new THREE.Group();
  pack.position.set(-1.18, 1.32, 0);
  pack.rotation.z = 0.5;
  pack.add(mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.72, 20), dark));
  for (let i = 0; i < 8; i++) pack.add(mesh(new THREE.BoxGeometry(0.62, 0.68, 0.02).rotateY((i / 8) * Math.PI), dark));
  group.add(pack);

  // A dish for talking to Earth.
  const dish = mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.035, 6), white, -0.62, 1.86, -0.3);
  dish.rotation.set(0.5, 0, 0.35);
  group.add(dish);
  strut([-0.62, 1.32, -0.3], [-0.62, 1.8, -0.3], 0.03, metal);

  // The arm, folded in front.
  strut([1.02, 1.0, 0.28], [1.5, 1.32, 0.28], 0.055, white);
  strut([1.5, 1.32, 0.28], [1.72, 0.82, 0.05], 0.05, white);
  group.add(mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.2, 18), metal, 1.74, 0.72, 0.03), mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.16, 12), dark, 1.74, 0.56, 0.03));

  // Mast and camera head: one big round eye and two small ones.
  strut([0.72, 1.3, -0.34], [0.72, 2.2, -0.34], 0.065, white);
  const head = new THREE.Group();
  head.position.set(0.72, 2.36, -0.34);
  head.add(mesh(box(0.34, 0.34, 0.62, 0.07), white));
  const eye = (r: number, y: number, z: number) => {
    head.add(mesh(new THREE.CylinderGeometry(r * 1.25, r * 1.25, 0.06, 28).rotateZ(Math.PI / 2), metal, 0.18, y, z), mesh(new THREE.SphereGeometry(r, 24, 18).scale(0.45, 1, 1), black, 0.2, y, z));
    head.add(mesh(new THREE.SphereGeometry(r * 0.22, 10, 8), paint(0xffffff, 0.2), 0.2 + r * 0.38, y + r * 0.4, z + r * 0.35));
  };
  eye(0.105, 0.03, 0.13);
  eye(0.105, 0.03, -0.13);
  group.add(head);
  return { group, head };
}

/** Like the Apollo landers: gold foil and four legs below, a grey cabin with two sad windows above. Its ladder faces +z. */
export function makeLander(): THREE.Group {
  const group = new THREE.Group();
  const foil = paint(0xd9a13c, 0.38, 0.55), grey = paint(0xb4b8bf, 0.6, 0.25), dark = paint(0x2b2e34, 0.5, 0.2), pale = paint(0xe4e4e0, 0.6), metal = paint(0x9aa0a8, 0.4, 0.6);
  foil.flatShading = grey.flatShading = true;
  const strut = (a: [number, number, number], b: [number, number, number], r: number, m: THREE.Material) => {
    const from = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(from);
    const bar = mesh(new THREE.CylinderGeometry(r, r, d.length(), 10), m);
    bar.position.copy(from).addScaledVector(d, 0.5);
    bar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    group.add(bar);
  };
  const eighth = Math.PI / 8;
  group.add(mesh(new THREE.CylinderGeometry(1.06, 1.06, 0.72, 8).rotateY(eighth), foil, 0, 1.0, 0));
  group.add(mesh(new THREE.CylinderGeometry(1.09, 1.09, 0.05, 8).rotateY(eighth), dark, 0, 1.38, 0));
  group.add(mesh(new THREE.CylinderGeometry(0.18, 0.4, 0.36, 24, 1, true), dark, 0, 0.5, 0));
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2, at = (r: number, y: number, off = 0): [number, number, number] => [Math.sin(a) * r + Math.cos(a) * off, y, Math.cos(a) * r - Math.sin(a) * off];
    strut(at(1.0, 1.25), at(1.72, 0.12), 0.05, foil);
    for (const off of [-0.38, 0.38]) strut(at(0.98, 0.72, off), at(1.5, 0.45), 0.032, foil);
    group.add(mesh(new THREE.CylinderGeometry(0.27, 0.2, 0.09, 24), foil, ...at(1.72, 0.06)));
  }
  // The ladder down the front leg.
  for (const x of [-0.13, 0.13]) strut([x, 1.24, 1.1], [x, 0.34, 1.68], 0.018, pale);
  for (let i = 0; i < 6; i++) strut([-0.13, 1.16 - i * 0.15, 1.15 + i * 0.097], [0.13, 1.16 - i * 0.15, 1.15 + i * 0.097], 0.016, pale);

  // The cabin.
  const cabin = mesh(new THREE.CylinderGeometry(0.62, 0.7, 0.95, 10).rotateX(Math.PI / 2), grey, 0, 1.98, 0.12);
  group.add(cabin, mesh(box(1.7, 0.62, 0.78, 0.12), grey, 0, 1.86, -0.2), mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.2, 16), dark, 0, 2.62, -0.1));
  for (const s of [-1, 1]) {
    const pane = new THREE.Shape([[0, 0], [0.24 * s, 0.05], [0.2 * s, 0.26], [0.02 * s, 0.24]].map(([x, y]) => new THREE.Vector2(x, y)));
    const glass = mesh(slab(pane, 0.02, 0.01), dark, s * 0.14, 2.06, 0.6);
    group.add(glass);
    group.add(mesh(new THREE.SphereGeometry(0.2, 16, 12), pale, s * 0.92, 1.8, -0.2));
    strut([s * 0.75, 2.0, 0.2], [s * 1.12, 2.0, 0.2], 0.03, metal);
    for (const y of [1.86, 2.14]) group.add(mesh(new THREE.ConeGeometry(0.07, 0.13, 12), metal, s * 1.12, y, 0.2));
  }
  group.add(mesh(box(0.42, 0.42, 0.04, 0.02), pale, 0, 1.72, 0.6));
  // A dish for talking to Earth.
  strut([0.45, 2.3, -0.3], [0.62, 2.86, -0.3], 0.02, metal);
  const dish = mesh(new THREE.SphereGeometry(0.26, 20, 10, 0, Math.PI * 2, 0, 0.9), pale, 0.62, 2.72, -0.3);
  dish.material.side = THREE.DoubleSide;
  dish.rotation.x = Math.PI - 0.8;
  dish.position.y = 3.02;
  group.add(dish);
  return group;
}
