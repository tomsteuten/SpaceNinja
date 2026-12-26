/**
 * The garden scene: the lawn and its people, the hills round it and the light on them.
 *
 * `plot` is the garden itself, on its own round of earth. As the camera leaves, the plot grows (see
 * `journey.ts`) so a five-year-old can still see their house from space, and the hills fade away.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FAR_ROOF } from './farHouse';
import { EARTH_R } from './turning';
import {
  makeBush, makeChild, makeCloud, makeDog, makeFence, makeHouse, makeRocket, makeTree, randomiser, type Friend,
  type RocketModel,
} from './models';

export const PLOT_R = 9.5;
export const ROCKET_SPOT = new THREE.Vector3(4.6, 0.12, 0.4);

/** Gentle hills: flat near the garden, following Earth's curve. */
function groundHeight(x: number, z: number): number {
  const r = Math.hypot(x, z);
  const hills = Math.sin(x * 0.055 + 1.3) * Math.cos(z * 0.047 + 0.4) * 2.6 + Math.sin(x * 0.021 - z * 0.03 + 2) * 3.4 + Math.sin(x * 0.12 + z * 0.09) * 0.5;
  const far = THREE.MathUtils.smoothstep(r, PLOT_R + 3, 60);
  return far * (Math.max(hills, -3.5) * 0.62 + 3) - (r * r) / (2 * EARTH_R) - 0.06;
}

export interface GardenLight {
  /** The Sun's direction in the garden's frame. */
  sunDir: THREE.Vector3;
  lift: number;
  altitude: number;
  time: number;
  /** Size of the plot against life. */
  grow: number;
  /** Rocket engine, 0 to 1. */
  thrust: number;
  still: boolean;
  /** Away from Earth only the rocket is drawn, always in sunshine. */
  rocketOnly?: boolean;
  /** 1 in the north; -1 has the garden the other way round, so that the house never stands in front of the sunset. */
  side: 1 | -1;
  /** Shadows cost a second drawing of everything, so the little window does without. */
  shadows?: boolean;
  /** The garden of the house on the other side of Earth. */
  far?: boolean;
  /** Height of the rocket off its pad, for the smoke under it. */
  rise?: number;
}

export interface Garden {
  house: THREE.Group;
  scene: THREE.Scene;
  plot: THREE.Group;
  rocket: RocketModel;
  friends: Friend[];
  update(light: GardenLight): void;
}

export function createGarden(): Garden {
  const scene = new THREE.Scene();
  const fog = new THREE.Fog(0xffffff, 40, 260);
  scene.fog = fog;
  const rand = randomiser(4242);

  /* --- Hills -------------------------------------------------------------------------------- */
  const rings = 70, spokes = 120, reach = 190;
  const pos: number[] = [], col: number[] = [], index: number[] = [];
  const c = new THREE.Color(), a = new THREE.Color(0x7cb547), b = new THREE.Color(0x4f9440), hay = new THREE.Color(0xd3bf5f), dark = new THREE.Color(0x3c7a3f);
  for (let i = 0; i <= rings; i++) {
    const r = reach * Math.pow(i / rings, 1.7);
    for (let j = 0; j <= spokes; j++) {
      const t = (j / spokes) * Math.PI * 2;
      const x = Math.cos(t) * r, z = Math.sin(t) * r;
      pos.push(x, groundHeight(x, z), z);
      c.copy(a).lerp(b, 0.5 + 0.5 * Math.sin(x * 0.09 + Math.sin(z * 0.07) * 2));
      // A patchwork of fields on the hills.
      const field = Math.sin(x * 0.11 + Math.sin(z * 0.05) * 1.7) * Math.sin(z * 0.13 + Math.sin(x * 0.04) * 1.9);
      const out = THREE.MathUtils.smoothstep(r, 24, 42);
      c.lerp(hay, THREE.MathUtils.smoothstep(field, 0.3, 0.5) * 0.7 * out).lerp(dark, THREE.MathUtils.smoothstep(-field, 0.3, 0.5) * 0.55 * out);
      col.push(c.r, c.g, c.b, 1 - THREE.MathUtils.smoothstep(r, reach * 0.62, reach * 0.98));
      if (i < rings && j < spokes) {
        const p = i * (spokes + 1) + j, q = p + spokes + 1;
        index.push(p, p + 1, q, q, p + 1, q + 1);
      }
    }
  }
  const landGeometry = new THREE.BufferGeometry();
  landGeometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  landGeometry.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  landGeometry.setIndex(index);
  landGeometry.computeVertexNormals();
  const landMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, transparent: true });
  const land = new THREE.Mesh(landGeometry, landMaterial);
  land.receiveShadow = true;
  land.renderOrder = -2;
  scene.add(land);

  // Woods and hedgerows.
  const small = makeTree(5, 3.4);
  const crown = (small.children[small.children.length - 1] as THREE.Mesh).geometry;
  const woodMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, transparent: true });
  const COUNT = 230;
  const woods = new THREE.InstancedMesh(crown, woodMaterial, COUNT);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), v = new THREE.Vector3();
  const Y = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < COUNT; i++) {
    const clump = Math.floor(i / 5);
    const cr = randomiser(clump * 7919 + 1013);
    cr(); cr();
    const angle = cr() * Math.PI * 2, r = 20 + Math.pow(cr(), 0.8) * 90;
    const x = Math.cos(angle) * r + (rand() - 0.5) * 11, z = Math.sin(angle) * r + (rand() - 0.5) * 11;
    const front = z > 8 && Math.abs(x) < 26; // keep the camera's own spot clear
    // ...and the two places where the Sun meets the horizon.
    const aside = Math.abs(Math.atan2(x, -z));
    const sunset = z < 0 && aside > 0.12 && aside < 0.9;
    const k = front || sunset || Math.hypot(x, z) < 15 ? 0 : 0.75 + rand() * 0.75;
    v.set(x, groundHeight(x, z) - 1.1 * k, z);
    woods.setMatrixAt(i, m.compose(v, q.setFromAxisAngle(Y, rand() * 6), s.setScalar(k)));
    woods.setColorAt(i, c.setHSL(0.27 + rand() * 0.09, 0.35, 0.62 + rand() * 0.25));
  }
  woods.frustumCulled = false;
  scene.add(woods);

  /* --- The plot ------------------------------------------------------------------------------ */
  const plot = new THREE.Group();
  scene.add(plot);
  const lawnMaterial = new THREE.MeshStandardMaterial({ color: 0x6fb040, roughness: 1 });
  const lawn = new THREE.Mesh(new THREE.LatheGeometry([[PLOT_R * 1.02, -0.4], [PLOT_R, -0.12], [PLOT_R - 0.25, 0.02], [PLOT_R - 1.2, 0.05], [0, 0.05]].map(([x, y]) => new THREE.Vector2(x, y)), 72), lawnMaterial);
  lawn.receiveShadow = true;
  const soil = new THREE.Mesh(new THREE.CylinderGeometry(PLOT_R * 1.02, PLOT_R * 0.98, 3, 72, 1, true).translate(0, -1.85, 0), new THREE.MeshStandardMaterial({ color: 0x8a5a36, roughness: 1 }));
  plot.add(lawn, soil);

  // The Sun rises on one side and sets on the other: nothing tall may stand at either edge.
  const house = makeHouse();
  house.group.position.set(-2.7, 0, -1.6);
  house.group.rotation.y = 0.16;
  plot.add(house.group);

  const bigTree = makeTree(17, 5.4);
  bigTree.position.set(-4, 0, -6); // behind the house, so both horizons stay open
  const backTree = makeTree(29, 4.4);
  backTree.position.set(1.4, 0, -6.2);
  plot.add(bigTree, backTree);
  for (const [x, z, r, seed] of [[-5.6, 0.7, 0.5, 3], [0.55, 0.15, 0.42, 8], [7.6, -2.4, 0.6, 12], [-4.4, -5.8, 0.7, 21]] as const) {
    const bush = makeBush(seed, r);
    bush.position.set(x, 0, z);
    plot.add(bush);
  }
  plot.add(makeFence(PLOT_R - 0.7, Math.PI * 0.46, Math.PI * 1.54));

  // Stepping stones from the door to the rocket.
  const stone = new THREE.MeshStandardMaterial({ color: 0xc9c2b4, roughness: 0.95 });
  const path = new THREE.CatmullRomCurve3([new THREE.Vector3(-2.25, 0, 1.1), new THREE.Vector3(-1.5, 0, 2.7), new THREE.Vector3(0.7, 0, 3), new THREE.Vector3(2.9, 0, 1.6)]);
  for (let i = 0; i < 9; i++) {
    const p = path.getPointAt(i / 8);
    const step = new THREE.Mesh(new THREE.CylinderGeometry(0.33 + rand() * 0.06, 0.38, 0.1, 9), stone);
    step.position.set(p.x + (rand() - 0.5) * 0.12, 0.07, p.z);
    step.rotation.y = rand() * 3;
    step.scale.z = 0.78;
    step.castShadow = step.receiveShadow = true;
    plot.add(step);
  }

  // Launch pad.
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.72, 0.14, 48), new THREE.MeshStandardMaterial({ color: 0xb9bec5, roughness: 0.8 }));
  pad.position.set(ROCKET_SPOT.x, 0.06, ROCKET_SPOT.z);
  pad.receiveShadow = true;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.32, 0.05, 6, 48).rotateX(Math.PI / 2).scale(1, 0.5, 1), new THREE.MeshStandardMaterial({ color: 0xffc531 }));
  ring.position.set(ROCKET_SPOT.x, 0.13, ROCKET_SPOT.z);
  plot.add(pad, ring);

  const rocket = makeRocket();
  scene.add(rocket.group);
  // Parked in space the rocket keeps a little light of its own while the garden is in the dark.
  const hull = new Set<THREE.MeshStandardMaterial>();
  rocket.group.traverse((o) => {
    const material = (o as THREE.Mesh).material;
    if (material instanceof THREE.MeshStandardMaterial && material !== rocket.glass) { material.emissive.copy(material.color); hull.add(material); }
  });

  const child = makeChild();
  child.group.position.set(1.25, 0.05, 3.3);
  child.group.scale.setScalar(1.22);
  child.group.rotation.y = 0.2;
  const dog = makeDog();
  dog.group.position.set(-0.05, 0.05, 3.75);
  dog.group.rotation.y = -0.5;
  dog.group.scale.setScalar(1.15);
  plot.add(child.group, dog.group);

  /* --- Grass and flowers ---------------------------------------------------------------------- */
  const clear = (x: number, z: number) => {
    if (Math.hypot(x, z) > PLOT_R - 0.45 || Math.hypot(x - ROCKET_SPOT.x, z - ROCKET_SPOT.z) < 1.8) return false;
    if (Math.abs(x + 2.7) < 2.8 && Math.abs(z + 1.4) < 2.5) return false;
    for (let i = 0; i <= 8; i++) { const p = path.getPointAt(i / 8); if (Math.hypot(x - p.x, z - p.z) < 0.42) return false; }
    return true;
  };
  const time = { value: 0 };
  const sway = (material: THREE.MeshStandardMaterial) => {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.time = time;
      shader.vertexShader = 'uniform float time;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vec2 root = instanceMatrix[3].xz;
        float bend = position.y * position.y;
        transformed.x += bend * (0.5 * sin(time * 1.6 + root.x * 0.9 + root.y * 0.6) + 0.25 * sin(time * 3.1 + root.y * 2.0));`);
    };
    return material;
  };
  const blade = new THREE.BufferGeometry();
  blade.setAttribute('position', new THREE.Float32BufferAttribute([-0.035, 0, 0, 0.035, 0, 0, -0.022, 0.16, 0.015, 0.022, 0.16, 0.015, 0, 0.32, 0.06], 3));
  blade.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0.2, 0, 1, 0.2, 0, 1, 0.2, 0, 1, 0.2, 0, 1, 0.2], 3));
  blade.setAttribute('color', new THREE.Float32BufferAttribute([0.5, 0.62, 0.45, 0.5, 0.62, 0.45, 0.8, 0.9, 0.7, 0.8, 0.9, 0.7, 1.1, 1.1, 0.9], 3));
  blade.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4]);
  const BLADES = 5200;
  const grass = new THREE.InstancedMesh(blade, sway(new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, side: THREE.DoubleSide, roughness: 1 })), BLADES);
  for (let i = 0; i < BLADES; i++) {
    let x = 0, z = 0;
    do { const t = rand() * 6.283, r = Math.sqrt(rand()) * PLOT_R; x = Math.cos(t) * r; z = Math.sin(t) * r; } while (!clear(x, z));
    const k = 0.5 + rand() * 0.75;
    grass.setMatrixAt(i, m.compose(v.set(x, 0.03, z), q.setFromAxisAngle(Y, rand() * 6.3), s.set(k, k, k)));
    grass.setColorAt(i, c.setHSL(0.24 + rand() * 0.06, 0.55, 0.42 + rand() * 0.14));
  }
  grass.receiveShadow = true;
  plot.add(grass);

  const petals: THREE.BufferGeometry[] = [];
  const tinted = (g: THREE.BufferGeometry, r: number, gr: number, bl: number) => {
    const n = g.attributes.position!.count;
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [r, gr, bl]).flat(), 3));
    g.deleteAttribute('uv');
    return g;
  };
  for (let i = 0; i < 5; i++) {
    const t = (i / 5) * Math.PI * 2;
    petals.push(tinted(new THREE.SphereGeometry(0.055, 8, 6).scale(1, 0.45, 1), 1, 1, 1).translate(Math.cos(t) * 0.075, 0.36, Math.sin(t) * 0.075));
  }
  petals.push(tinted(new THREE.SphereGeometry(0.045, 8, 6), 1, 0.75, 0.15).translate(0, 0.375, 0), tinted(new THREE.CylinderGeometry(0.012, 0.014, 0.36, 5).translate(0, 0.18, 0), 0.3, 0.6, 0.25));
  const FLOWERS = 90;
  const flowers = new THREE.InstancedMesh(mergeGeometries(petals)!, sway(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 })), FLOWERS);
  const blooms = [0xffffff, 0xff8fb0, 0xffd34d, 0xb99bff, 0xff7a5c];
  for (let i = 0; i < FLOWERS; i++) {
    let x = 0, z = 0;
    do { const t = rand() * 6.283, r = Math.sqrt(0.12 + rand() * 0.88) * PLOT_R; x = Math.cos(t) * r; z = Math.sin(t) * r; } while (!clear(x, z));
    const k = 0.75 + rand() * 0.5;
    flowers.setMatrixAt(i, m.compose(v.set(x, 0.03, z), q.setFromAxisAngle(Y, rand() * 6.3), s.setScalar(k)));
    flowers.setColorAt(i, c.set(blooms[Math.floor(rand() * blooms.length)]!));
  }
  flowers.castShadow = true;
  plot.add(flowers);

  // Chimney smoke, drifting.
  const smoke: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const p = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 2), new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, roughness: 1, depthWrite: false }));
    house.group.add(p);
    smoke.push(p);
  }

  /* --- Clouds the rocket climbs through -------------------------------------------------------- */
  const clouds = new THREE.Group();
  for (const [x, y, z, k, seed] of [[-40, 27, -84, 3, 3], [-88, 34, -120, 4, 14], [46, 70, -124, 3.6, 27], [100, 60, -118, 4.4, 41], [120, 30, -84, 3.4, 52], [-15, 48, -34, 2.3, 63], [21, 60, -12, 2.8, 77], [-30, 66, 8, 3, 88]] as const) {
    const cloud = makeCloud(seed);
    cloud.position.set(x, y, z);
    cloud.scale.setScalar(k);
    clouds.add(cloud);
  }
  scene.add(clouds);

  /* --- Light ------------------------------------------------------------------------------------ */
  const sunlight = new THREE.DirectionalLight(0xffffff, 3);
  sunlight.castShadow = true;
  sunlight.shadow.mapSize.set(2048, 2048);
  const cam = sunlight.shadow.camera;
  cam.left = -13; cam.right = 13; cam.top = 13; cam.bottom = -13; cam.near = 1; cam.far = 90;
  sunlight.shadow.bias = -0.0004;
  sunlight.shadow.normalBias = 0.035;
  scene.add(sunlight, sunlight.target);
  const sky = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
  scene.add(sky);
  // The Sun is usually behind the house, so a soft light from the camera's side keeps faces and colours readable.
  const fill = new THREE.DirectionalLight(0xfff4e4, 0);
  fill.position.set(-4, 7, 14);
  scene.add(fill);
  const lamp = new THREE.PointLight(0xffb35a, 0, 9, 1.6);
  lamp.position.set(-2.2, 1.7, 1.6);
  plot.add(lamp);
  // Seen from far away, the lit house is a warm dot in the dark.
  const beaconMaterial = new THREE.SpriteMaterial({ map: glowMap(), color: 0xffb650, transparent: true, opacity: 0, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, fog: false });
  const beacon = new THREE.Sprite(beaconMaterial);
  beacon.position.set(-2.5, 2.4, 1);
  beacon.scale.setScalar(11);
  plot.add(beacon);

  const roofs = house.roof.map((m) => m.color.clone()), blue = new THREE.Color(FAR_ROOF);
  // What the rocket leaves behind when it goes.
  const puffs = Array.from({ length: 34 }, (_, i) => {
    const puff = new THREE.Sprite(new THREE.SpriteMaterial({ map: softMap(), transparent: true, opacity: 0, depthWrite: false, rotation: i, fog: false }));
    scene.add(puff);
    return { puff, angle: i * 2.4, pace: 0.55 + ((i * 7) % 10) * 0.05 };
  });

  const day = { sky: new THREE.Color(0x9cc8ff), ground: new THREE.Color(0x7d9a5a), fog: new THREE.Color(0xa9cbe8) };
  const dusk = { sky: new THREE.Color(0x9a83c9), ground: new THREE.Color(0x7a5a4e), fog: new THREE.Color(0xe39a6e) };
  const night = { sky: new THREE.Color(0x3a55a8), ground: new THREE.Color(0x1c2a4a), fog: new THREE.Color(0x0a1230) };
  const mixed = new THREE.Color();
  const blend = (key: 'sky' | 'ground' | 'fog', dayness: number, lightness: number) =>
    mixed.copy(night[key]).lerp(dusk[key], lightness).lerp(day[key], dayness);
  const low = new THREE.Color(0xff8a3c), high = new THREE.Color(0xfff3dc);

  return {
    scene, plot, rocket,
    house: house.group,
    friends: [{ group: dog.group, voice: 'dog' }, { group: child.group, voice: 'child' }],
    update({ sunDir, lift, altitude, time: now, grow, thrust, still, rocketOnly = false, side, shadows: cast = true, far = false, rise = 0 }) {
      const e = rocketOnly ? 0.5 : sunDir.y;
      plot.visible = !rocketOnly;
      const smooth = THREE.MathUtils.smoothstep;
      const lightness = smooth(e, -0.2, 0.02), dayness = smooth(e, 0.02, 0.3), direct = smooth(e, -0.02, 0.09);
      sunlight.color.copy(low).lerp(high, smooth(e, 0.02, 0.32));
      sunlight.intensity = direct * 3.3;
      sunlight.position.copy(sunDir).multiplyScalar(45);
      const shadows = 1 - smooth(lift, 0.12, 0.3);
      sunlight.castShadow = cast && shadows > 0 && direct > 0;
      sunlight.shadow.intensity = shadows;
      sky.color.copy(blend('sky', dayness, lightness));
      sky.groundColor.copy(blend('ground', dayness, lightness));
      sky.intensity = 1 + 1.1 * lightness + 1.4 * (1 - lightness) * smooth(lift, 0.4, 0.9);
      fill.intensity = 0.25 + 0.5 * lightness + 0.85 * dayness;
      fog.color.copy(blend('fog', dayness, lightness));
      fog.near = 40 + altitude * 1.5; fog.far = 260 + altitude * 9;

      const lit = 1 - smooth(e, -0.02, 0.1);
      house.glass.emissiveIntensity = lit * (2.6 + 2.4 * smooth(lift, 0.4, 0.9));
      rocket.glass.emissiveIntensity = lit * 1.2;
      // In space everything is `grow` times bigger, so the lamp has to be too.
      lamp.distance = 9 * grow;
      lamp.intensity = lit * 14 * Math.pow(grow, 1.6);
      beaconMaterial.opacity = lit * smooth(lift, 0.45, 0.9) * 0.75;

      const near = 1 - smooth(altitude, 70, 320);
      land.visible = woods.visible = near > 0.002;
      landMaterial.opacity = woodMaterial.opacity = near;
      const cloudy = 1 - smooth(altitude, 130, 420);
      clouds.visible = cloudy > 0.002;
      for (const cloud of clouds.children) {
        const material = (cloud as THREE.Mesh).material as THREE.MeshStandardMaterial;
        material.opacity = cloudy;
        material.emissive.copy(sunlight.color);
        material.emissiveIntensity = 0.42 * dayness + 0.12 * lightness;
        if (!still) cloud.position.x += 0.004 * cloud.scale.x * 0.4;
        if (cloud.position.x > 110) cloud.position.x = -110;
      }

      // From space the house is the point of the picture, so it stands taller and fills its lawn.
      const away = smooth(lift, 0.4, 0.95);
      plot.scale.set(grow * side, grow * (1 + 0.25 * away), grow);
      house.roof.forEach((m, i) => { m.color.copy(roofs[i]!); if (far) m.color.lerp(blue, 0.9); });
      house.group.scale.setScalar(1 + 0.75 * away);
      house.group.position.x = -2.7 + 1.9 * away;
      for (const m of hull) m.emissiveIntensity = 0.5 * away * (1 - direct);
      time.value = still ? 0 : now;
      // The child is out by day and in bed at night.
      const up = smooth(e, -0.09, -0.02) * (1 - smooth(lift, 0, 0.03));
      child.group.visible = up > 0.01;
      child.group.scale.setScalar(1.22 * Math.max(up, 0.01));
      dog.group.visible = e > -0.12;
      child.wave.rotation.z = 2.55 + (still ? 0 : Math.sin(now * 5) * 0.28 * (0.5 + 0.5 * Math.sin(now * 0.8)));
      child.head.rotation.z = still ? 0 : Math.sin(now * 1.1) * 0.06;
      dog.tail.rotation.x = still ? 0 : Math.sin(now * 11) * 0.55;
      smoke.forEach((p, i) => {
        const k = ((still ? 0 : now * 0.16) + i / smoke.length) % 1;
        p.position.copy(house.smokeAt).add(v.set(k * k * 1.6 + Math.sin(k * 7 + i) * 0.1, k * 2.4, 0));
        p.scale.setScalar(0.5 + k * 1.9);
        (p.material as THREE.MeshStandardMaterial).opacity = 0.42 * Math.sin(Math.PI * Math.min(1, k * 1.05)) * (1 - smooth(lift, 0.2, 0.5));
      });

      const blown = thrust * (1 - smooth(rise, 14, 40)) * (1 - smooth(lift, 0, 0.05));
      puffs.forEach(({ puff, angle, pace }, i) => {
        puff.visible = blown > 0.01;
        if (!puff.visible) return;
        const k = ((still ? 0.4 : now * pace) + i / puffs.length) % 1, r = 0.4 + k * 5.5;
        puff.position.set(ROCKET_SPOT.x * side + Math.cos(angle) * r, 0.35 + k * 2.2, ROCKET_SPOT.z + Math.sin(angle) * r);
        puff.scale.setScalar(1.3 + k * 4);
        puff.material.color.setRGB(1, 0.94, 0.88).multiplyScalar(0.45 + 0.55 * lightness);
        puff.material.opacity = blown * 0.85 * Math.sin(Math.PI * Math.sqrt(k));
      });
      rocket.flame.visible = thrust > 0.01;
      const flicker = still ? 1 : 0.88 + 0.12 * Math.sin(now * 47) + 0.08 * Math.sin(now * 31);
      rocket.flame.scale.set(0.8 + 0.2 * thrust, thrust * flicker * 1.15 + 0.001, 0.8 + 0.2 * thrust);
    },
  };
}

let soft: THREE.Texture | undefined;
const softMap = () => (soft ??= glowMap([[0, 0.8], [0.5, 0.35], [1, 0]]));
function glowMap(stops = [[0, 0.9], [0.25, 0.35], [1, 0]]): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const g = canvas.getContext('2d')!;
  const fade = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [at, light] of stops) fade.addColorStop(at!, `rgba(255,255,255,${light})`);
  g.fillStyle = fade;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}
