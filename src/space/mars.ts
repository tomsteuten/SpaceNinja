/**
 * Standing on Mars: the garden's idea again, somewhere else. The Sun crosses the sky by the same maths
 * (garden/turning.ts), but it is smaller, the sky is dusty, and near the horizon its glow is blue.
 *
 * True: the Sun is about two thirds as wide as from Earth; dust makes the daytime sky butterscotch and
 * the light round a low Sun blue; Earth can be a bright morning star. Squeezed: the Sun's path, as in
 * the garden, and the Sun's size against life, by the same amount as in the garden.
 */
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ROCKET_SPOT } from '../garden/garden';
import type { Framing } from '../garden/journey';
import { HELMET_LIGHT, makeChild, makeDog, makeRocket, makeRover, randomiser, type RocketModel } from '../garden/models';
import { createStars, type SkyMaps } from '../garden/sky';
import { gardenSun } from '../garden/turning';

const { smoothstep, lerp } = THREE.MathUtils;

/** The garden draws the Sun 3.3 degrees in radius. From Mars it looks two thirds of that. */
const SUN_RADIUS = 3.3 * 0.66 * THREE.MathUtils.DEG2RAD;

export interface MarsGround {
  scene: THREE.Scene;
  rocket: RocketModel;
  /** `down` 0 is high above the ground, 1 is landed. Poses the camera and returns the Sun's height. */
  update(o: {
    camera: THREE.PerspectiveCamera; framing: Framing; turn: number; lat: number; down: number;
    /** Landing or leaving: rocket engine 0 to 1. */
    thrust: number; time: number; still: boolean; ratio: number;
  }): { sunHeight: number };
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
const rough = (x: number, z: number) => noise(x, z) * 0.55 + noise(x * 2.1 + 9, z * 2.1) * 0.28 + noise(x * 4.3, z * 4.3 + 5) * 0.17;

/** Flat where people stand, dunes further out, and a mountain ahead, clear of both horizons. */
function height(x: number, z: number): number {
  const r = Math.hypot(x, z), out = smoothstep(r, 8, 34);
  const ripples = Math.sin(z * 0.55 + rough(x * 0.05, z * 0.05) * 9) * 0.16 * smoothstep(r, 7, 16);
  const dunes = (rough(x * 0.035, z * 0.035) - 0.5) * 6 * out + ripples;
  const mount = (cx: number, cz: number, w: number, tall: number) => {
    const d = Math.hypot((x - cx) / w, (z - cz) / (w * 0.7));
    const steep = Math.max(0, 1 - d);
    // Worn into terraces, like the layered hills in Gale crater.
    const h = steep ** 1.25 * tall * (0.72 + 0.56 * rough(x * 0.06, z * 0.06));
    const step = tall / 9;
    return h + Math.sin((h / step) * 6.28) * step * 0.13;
  };
  return dunes - r * r / 9000 + mount(18, -190, 62, 26) + mount(-34, -205, 44, 15) + mount(62, -200, 40, 12);
}

export function createMars(maps: SkyMaps): MarsGround {
  const scene = new THREE.Scene();
  const fog = new THREE.Fog(0xffffff, 30, 420);
  scene.fog = fog;
  const rand = randomiser(77);

  /* --- Sky -------------------------------------------------------------------------------------- */
  const skyUniforms = { sunDir: { value: new THREE.Vector3() }, light: { value: 1 }, dawn: { value: 0 }, wide: { value: SUN_RADIUS } };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 32), new THREE.ShaderMaterial({
    uniforms: skyUniforms, side: THREE.BackSide, depthWrite: false, transparent: true, fog: false,
    vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform vec3 sunDir; uniform float light, dawn, wide; varying vec3 d;
      void main() {
        vec3 v = normalize(d);
        float up = max(v.y, 0.0), angle = acos(clamp(dot(v, sunDir), -1.0, 1.0));
        vec3 dayColour = mix(vec3(0.80, 0.50, 0.29), vec3(0.42, 0.24, 0.14), pow(up, 0.55));
        vec3 dawnColour = mix(vec3(0.34, 0.17, 0.12), vec3(0.045, 0.032, 0.045), pow(up, 0.42));
        vec3 colour = mix(dayColour, dawnColour, dawn) * light;
        // Fine dust sends blue light forwards, so the sky is blue only close round a low Sun.
        float near = exp(-angle * 4.2) * 0.75 + exp(-angle * 13.0) * 0.8;
        colour = mix(colour, vec3(0.30, 0.58, 1.0) * (0.35 + 1.1 * near), clamp(near * dawn, 0.0, 0.94) * light);
        colour += vec3(1.0, 0.86, 0.68) * exp(-angle * 9.0) * 0.55 * (1.0 - dawn) * light;
        float disc = smoothstep(wide * 1.04, wide * 0.96, angle);
        colour = mix(colour, mix(vec3(3.2, 2.9, 2.4), vec3(2.3, 2.7, 3.3), dawn), disc);
        float alpha = clamp(max(light * 1.2, disc), 0.0, 1.0);
        gl_FragColor = vec4(colour, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  dome.renderOrder = -1;
  dome.frustumCulled = false;
  const stars = createStars(maps, 1000);
  stars.group.renderOrder = -2;
  stars.group.traverse((o) => { o.renderOrder = -2; });
  scene.add(stars.group, dome);

  // Home, seen from here: the brightest star before sunrise.
  const glow = document.createElement('canvas');
  glow.width = glow.height = 64;
  const g = glow.getContext('2d')!, fade = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  fade.addColorStop(0, '#fff'); fade.addColorStop(0.16, 'rgba(190,220,255,.9)'); fade.addColorStop(0.4, 'rgba(90,150,255,.25)'); fade.addColorStop(1, 'rgba(60,120,255,0)');
  g.fillStyle = fade;
  g.fillRect(0, 0, 64, 64);
  const earthMaterial = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(glow), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const earth = new THREE.Sprite(earthMaterial);
  earth.scale.setScalar(44);
  scene.add(earth);

  /* --- Ground ----------------------------------------------------------------------------------- */
  const SIZE = 256;
  const grain = new Uint8Array(SIZE * SIZE * 4);
  for (let i = 0; i < SIZE * SIZE; i++) {
    const x = i % SIZE, y = Math.floor(i / SIZE);
    // Tiles because the noise is read round two circles.
    const a = (x / SIZE) * Math.PI * 2, b = (y / SIZE) * Math.PI * 2;
    const n = rough(Math.cos(a) * 5 + Math.sin(b) * 4 + 20, Math.sin(a) * 5 + Math.cos(b) * 4 + 20) * 0.5 + rand() * 0.22 + (rand() > 0.985 ? -0.25 : 0);
    const k = 168 + n * 110;
    grain.set([k, k, k, 255], i * 4);
  }
  const grit = new THREE.DataTexture(grain, SIZE, SIZE);
  grit.wrapS = grit.wrapT = THREE.RepeatWrapping;
  grit.magFilter = THREE.LinearFilter; grit.minFilter = THREE.LinearMipmapLinearFilter;
  grit.generateMipmaps = true; grit.anisotropy = 8; grit.needsUpdate = true;

  const rings = 110, spokes = 168;
  const pos: number[] = [], col: number[] = [], uv: number[] = [], index: number[] = [];
  const c = new THREE.Color(), sand = new THREE.Color(0xc4713f), pale = new THREE.Color(0xd99a66), basalt = new THREE.Color(0x6e3a28);
  for (let i = 0; i <= rings; i++) {
    const r = 300 * Math.pow(i / rings, 1.8);
    for (let j = 0; j <= spokes; j++) {
      const t = (j / spokes) * Math.PI * 2, x = Math.cos(t) * r, z = Math.sin(t) * r, y = height(x, z);
      pos.push(x, y, z);
      uv.push(x / 5, z / 5);
      c.copy(sand).lerp(pale, smoothstep(rough(x * 0.08 + 3, z * 0.08), 0.42, 0.68));
      c.lerp(basalt, smoothstep(rough(x * 0.045, z * 0.045 + 8), 0.55, 0.72) * 0.75);
      if (y > 4) c.lerp(pale, 0.35 + 0.35 * Math.sin(y * 1.9)).lerp(basalt, 0.22);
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
  const ground = new THREE.Mesh(land, new THREE.MeshStandardMaterial({ vertexColors: true, map: grit, bumpMap: grit, bumpScale: 1.6, roughness: 1 }));
  ground.receiveShadow = true;
  scene.add(ground);

  // Rocks: a few shapes, many places, none where people or the rocket stand.
  const q = new THREE.Quaternion(), m = new THREE.Matrix4(), v = new THREE.Vector3(), s = new THREE.Vector3(), e = new THREE.Euler();
  const clear = (x: number, z: number, r: number) => Math.hypot(x - ROCKET_SPOT.x, z - ROCKET_SPOT.z) > 2 + r && Math.hypot((x + 3) / 1.5, z + 0.6) > 1.9 + r && Math.hypot(x - 1.4, z - 2.6) > 1.3 + r;
  for (let kind = 0; kind < 3; kind++) {
    let rock: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, 4);
    rock.deleteAttribute('uv');
    rock.deleteAttribute('normal');
    rock = mergeVertices(rock, 1e-4);
    const p = rock.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const k = 0.72 + rough(v.x * 1.5 + kind * 7 + 4, v.z * 1.5 + v.y * 1.9 + 4) * 0.62;
      // Sliced flat in places, as wind-cut rocks are.
      p.setXYZ(i, Math.max(-0.8, Math.min(0.78, v.x * k)), Math.min(0.55, v.y * k * 0.82), Math.max(-0.72, v.z * k));
    }
    rock.computeVertexNormals();
    const COUNT = 150;
    const rocks = new THREE.InstancedMesh(rock, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 }), COUNT);
    for (let i = 0; i < COUNT; i++) {
      const size = 0.06 + rand() ** 5 * (i % 9 ? 0.55 : 1.5);
      let x = 0, z = 0;
      do { const t = rand() * 6.283, r = 2 + rand() ** 1.6 * 75; x = Math.cos(t) * r; z = Math.sin(t) * r; } while (!clear(x, z, size) || (z > 6 && size > 0.3));
      rocks.setMatrixAt(i, m.compose(v.set(x, height(x, z) + size * 0.12, z), q.setFromEuler(e.set(rand() * 0.5, rand() * 6.3, rand() * 0.4)), s.set(size * (0.9 + rand() * 0.5), size, size)));
      rocks.setColorAt(i, c.set(0x9c5638).offsetHSL((rand() - 0.5) * 0.02, -rand() * 0.25, (rand() - 0.5) * 0.14));
    }
    rocks.castShadow = rocks.receiveShadow = true;
    rocks.frustumCulled = false;
    scene.add(rocks);
  }

  /* --- Who is here ------------------------------------------------------------------------------ */
  const rover = makeRover();
  rover.group.position.set(-3.1, height(-3.1, -0.8), -0.8);
  rover.group.rotation.y = -0.38;
  rover.group.scale.setScalar(1.12);
  const child = makeChild(true);
  child.group.position.set(1.15, height(1.15, 2.4), 2.4);
  child.group.scale.setScalar(1.22);
  const dog = makeDog(true);
  dog.group.position.set(2.15, height(2.15, 3), 3);
  dog.group.scale.setScalar(1.15);
  dog.group.rotation.y = 0.35;
  const rocket = makeRocket();
  scene.add(rover.group, child.group, dog.group, rocket.group);

  // Dust thrown out by the engine.
  const soft = document.createElement('canvas');
  soft.width = soft.height = 64;
  const sg = soft.getContext('2d')!, cloud = sg.createRadialGradient(32, 32, 0, 32, 32, 32);
  cloud.addColorStop(0, 'rgba(255,255,255,.8)'); cloud.addColorStop(0.5, 'rgba(255,255,255,.35)'); cloud.addColorStop(1, 'rgba(255,255,255,0)');
  sg.fillStyle = cloud;
  sg.fillRect(0, 0, 64, 64);
  const softMap = new THREE.CanvasTexture(soft);
  const dust: { puff: THREE.Sprite; angle: number; pace: number }[] = [];
  for (let i = 0; i < 40; i++) {
    const puff = new THREE.Sprite(new THREE.SpriteMaterial({ map: softMap, transparent: true, opacity: 0, depthWrite: false, rotation: rand() * 6 }));
    dust.push({ puff, angle: (i / 40) * 6.283 * 7 + rand() * 0.4, pace: 0.7 + rand() * 0.6 });
    scene.add(puff);
  }

  /* --- Light ------------------------------------------------------------------------------------ */
  const sunlight = new THREE.DirectionalLight(0xffffff, 3);
  sunlight.castShadow = true;
  sunlight.shadow.mapSize.set(2048, 2048);
  Object.assign(sunlight.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 90 });
  sunlight.shadow.bias = -0.0004;
  sunlight.shadow.normalBias = 0.035;
  const ambient = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
  const fill = new THREE.DirectionalLight(0xffe2c8, 0);
  fill.position.set(-4, 7, 14);
  scene.add(sunlight, sunlight.target, ambient, fill);
  const night = { sky: new THREE.Color(0x4a4f86), ground: new THREE.Color(0x3a2024), fog: new THREE.Color(0x0d090c) };
  const dawnTint = { sky: new THREE.Color(0x9a94b8), ground: new THREE.Color(0x7a4632), fog: new THREE.Color(0x5a3226) };
  const dayTint = { sky: new THREE.Color(0xf0c8a0), ground: new THREE.Color(0xb06a42), fog: new THREE.Color(0xd99a68) };
  const lowSun = new THREE.Color(0xd8e4ff), highSun = new THREE.Color(0xffe9cf);
  const dustColour = new THREE.Color(0xd99a66), sunDir = skyUniforms.sunDir.value, aim = new THREE.Vector3();

  return {
    scene, rocket,
    update({ camera, framing, turn, lat, down, thrust, time, still, ratio }) {
      const p = landingPose(down, framing);
      camera.position.copy(p.position);
      camera.quaternion.copy(p.quaternion);
      gardenSun(turn, lat, framing.sky, sunDir);
      const h = sunDir.y;
      const lightness = smoothstep(h, -0.24, 0.03), dayness = smoothstep(h, 0.04, 0.34), direct = smoothstep(h, -0.015, 0.09);

      skyUniforms.light.value = lightness;
      skyUniforms.dawn.value = 1 - dayness;
      dome.position.copy(camera.position);
      stars.group.position.copy(camera.position);
      // The sky turns with the Sun, so the stars set as they should.
      stars.group.rotation.z = -turn * (lat >= 0 ? 1 : -1) * 0.5;
      stars.set(1 - smoothstep(h, -0.2, -0.01), still ? 0 : time, ratio);
      gardenSun(turn + 0.42, lat, framing.sky, aim);
      earth.position.copy(camera.position).addScaledVector(aim, 800);
      earthMaterial.opacity = smoothstep(aim.y, 0, 0.04) * (1 - smoothstep(h, -0.07, 0.02)) * (still ? 1 : 0.88 + 0.12 * Math.sin(time * 5));

      const blend = (key: 'sky' | 'ground' | 'fog', out: THREE.Color) => out.copy(night[key]).lerp(dawnTint[key], lightness).lerp(dayTint[key], dayness);
      blend('sky', ambient.color); blend('ground', ambient.groundColor); blend('fog', fog.color);
      ambient.intensity = 2.5 - 0.45 * lightness;
      fill.intensity = 0.7 + 0.15 * lightness + 0.5 * dayness;
      sunlight.color.copy(lowSun).lerp(highSun, dayness);
      sunlight.intensity = direct * lerp(1.7, 2.7, dayness);
      sunlight.position.copy(sunDir).multiplyScalar(45);
      HELMET_LIGHT.value = 0.35 + 0.65 * lightness;

      rocket.group.position.copy(ROCKET_SPOT).setY(height(ROCKET_SPOT.x, ROCKET_SPOT.z) + p.rocketY);
      rocket.glass.emissiveIntensity = (1 - direct) * 1.2;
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
      // The rover looks round to the Sun, or at its visitors in the dark.
      const look = Math.atan2(-sunDir.z, sunDir.x) - rover.group.rotation.y;
      const visitors = -0.75;
      rover.head.rotation.y = lerp(visitors, THREE.MathUtils.clamp(look, 0.1, 2.9), smoothstep(h, -0.05, 0.12));

      const blown = thrust * (1 - smoothstep(p.rocketY, 1, 9));
      dust.forEach(({ puff, angle, pace }, i) => {
        const k = ((still ? 0.4 : time * pace * 0.6) + i / 40) % 1, r = 0.5 + k * 6.5;
        puff.position.set(ROCKET_SPOT.x + Math.cos(angle) * r, 0.3 + k * 1.3, ROCKET_SPOT.z + Math.sin(angle) * r);
        puff.scale.set(1.6 + k * 4.5, 1 + k * 2.6, 1);
        puff.material.color.copy(dustColour).multiplyScalar(0.3 + 0.7 * lightness);
        puff.material.opacity = blown * 0.75 * Math.sin(Math.PI * Math.sqrt(k));
        puff.visible = blown > 0.01;
      });
      return { sunHeight: h };
    },
  };
}
