/**
 * The Moon landing's real ground: Taurus-Littrow, where Apollo 17 landed, measured from orbit.
 *
 * `moon-land/height.bin` is the shape of the land and `tone.jpg` how bright it is by itself, both on a
 * fan that is finest near the camera; `dust.jpg` is the ground close up, from an Apollo 17 photo. They
 * are made by `scripts/prepare-moon-land.py`, whose grid must match the one here. The files hold no
 * sunlight: every shadow here is worked out from the shape and where the game's Sun is.
 */
import * as THREE from 'three';
import type { Framing } from '../garden/journey';
import { randomiser } from '../garden/models';
import heightUrl from './moon-land/height.bin?url';
import toneUrl from './moon-land/tone.jpg';
import dustUrl from './moon-land/dust.jpg';
import { ROCKET_SPOT } from '../garden/garden';

const { smoothstep, lerp, clamp, DEG2RAD } = THREE.MathUtils;

/* --- The measured land, as the script laid it out. ---------------------------------------------- */
export const COLS = 1024, ROWS = 512;
const APEX = 50, NEAR = 4, FAR = 42000, SOFT = 64;
const GROW = Math.log((FAR - NEAR) / SOFT + 1);
const halfAt = (r: number) => (52 + 28 * Math.exp(-r / 120)) * DEG2RAD;

/** Heights in metres, from the file: how big each row's step is, then every point as steps from its neighbours. */
export function unpack(file: ArrayBuffer): Float32Array {
  if (file.byteLength !== ROWS * 4 + COLS * ROWS) throw new Error('The Moon\'s land is the wrong size');
  const steps = new Float32Array(file, 0, ROWS), bytes = new Int8Array(file, ROWS * 4);
  const h = new Float32Array(COLS * ROWS);
  for (let i = 0; i < ROWS; i++) {
    const step = steps[i]!, row = i * COLS;
    let across = 0;
    for (let j = 0; j < COLS; j++) {
      across += bytes[row + j]! * step;
      h[row + j] = (i ? h[row - COLS + j]! : 0) + across;
    }
  }
  return h;
}

/** Where a spot in the scene falls on the fan, 0 to 1 across and outward. */
function onFan(x: number, z: number, out: { u: number; v: number }) {
  const r = Math.hypot(x, APEX - z), a = Math.atan2(x, APEX - z);
  out.u = clamp((a / halfAt(r) + 1) / 2, 0, 1);
  out.v = clamp(Math.log(Math.max(r - NEAR, 0) / SOFT + 1) / GROW, 0, 1);
  return out;
}

const fan = { u: 0, v: 0 };
/** Measured height, smoothly between the points of the fan so no edge of the grid shows close up. */
export function measured(h: Float32Array, x: number, z: number): number {
  const { u, v } = onFan(x, z, fan), c = u * (COLS - 1), r = v * (ROWS - 1);
  const j = Math.min(Math.floor(c), COLS - 2), i = Math.min(Math.floor(r), ROWS - 2), s = c - j, t = r - i;
  const spline = (a: number, b: number, d: number, e: number, k: number) => b + 0.5 * k * (d - a + k * (2 * a - 5 * b + 4 * d - e + k * (3 * (b - d) + e - a)));
  const along = (row: number) => {
    const o = clamp(row, 0, ROWS - 1) * COLS;
    return spline(h[o + Math.max(j - 1, 0)]!, h[o + j]!, h[o + j + 1]!, h[o + Math.min(j + 2, COLS - 1)]!, s);
  };
  return spline(along(i - 1), along(i), along(i + 1), along(i + 2), t);
}

/**
 * How far-off land is drawn: true size on a wide screen. On a narrow one it is drawn smaller all
 * round, as through a wider lens, so that the low skyline still falls where the Sun rises and sets.
 */
export const farSize = (f: Framing) => clamp(f.sky.side / (23.5 * DEG2RAD), 0.6, 1);

/* --- Drawing it --------------------------------------------------------------------------------- */
/** The mesh is a fan too, from just behind the camera, so its points are where the screen needs them. */
const SPOKES = 448, RINGS = 320, BACK = 14, START = 10, FINE = 10.4, REACH = 40000;
const STRETCH = Math.log((REACH - START) / FINE + 1);

const SHADE = /* glsl */ `
  uniform highp sampler2D landHeight; uniform vec3 landSun; uniform vec3 landFan; // x, z, half angle
  varying float vMargin;
  float landAt(vec2 p) {
    vec2 d = vec2(p.x - landFan.x, landFan.y - p.y);
    float r = length(d), a = atan(d.x, d.y) / (landFan.z + (1.4 - landFan.z) * exp(-max(r - ${START.toFixed(1)}, 0.0) / 25.0));
    vec2 at = vec2((a + 1.0) * 0.5, log(max(r - ${START.toFixed(1)}, 0.0) / ${FINE.toFixed(1)} + 1.0) / ${STRETCH.toFixed(6)});
    vec2 size = vec2(${(SPOKES + 1).toFixed(1)}, ${(RINGS + 1).toFixed(1)});
    return textureLod(landHeight, (clamp(at, 0.0, 1.0) * (size - 1.0) + 0.5) / size, 0.0).r;
  }
  // How far, in degrees, the Sun stands above the land between here and it.
  float sunMargin(vec3 p) {
    vec2 way = normalize(landSun.xz);
    float far = length(p.xz - landFan.xy), t = 0.7 + far * 0.022, top = -1.0;
    for (int i = 0; i < 30; i++) {
      top = max(top, (landAt(p.xz + way * t) - p.y - 0.02 - t * 0.004) / t);
      t *= 1.34;
    }
    return degrees(asin(clamp(landSun.y, -1.0, 1.0)) - atan(top));
  }`;

/** The landing's camera sees 2.6 km. Far land is drawn straight in towards it, which looks the same: 40 km out is at 1.8. */
const NEARER = /* glsl */ `
  float away = length(mvPosition.xyz);
  if (away > 300.0) { mvPosition.xyz *= 300.0 * (1.0 + log(away / 300.0)) / away; gl_Position = projectionMatrix * mvPosition; }`;

export interface MoonLand {
  group: THREE.Group;
  /** The height of the ground in the scene, for whoever stands on it. */
  height(x: number, z: number): number;
  /** Fits the land to the screen; does nothing if it already does. */
  frame(f: Framing, aspect: number): void;
  sun: THREE.Vector3;
  /** How bright the dust is drawn: our eyes open wider for earthlight than for the Sun. */
  eyes: { value: number };
}

const grey = (k: number): THREE.Texture => {
  const map = new THREE.DataTexture(new Uint8Array([k, k, k, 255]), 1, 1);
  map.needsUpdate = true;
  return map;
};

/** Bytes of a file, also when it is inside the page itself, where a strict page may not `fetch` it. */
async function bytesOf(url: string): Promise<ArrayBuffer> {
  if (!url.startsWith('data:')) {
    const reply = await fetch(url);
    if (!reply.ok) throw new Error(`${reply.status} for the Moon's land`);
    return reply.arrayBuffer();
  }
  const text = atob(url.slice(url.indexOf(',') + 1)), bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
  return bytes.buffer;
}

let asked: Promise<ArrayBuffer> | undefined;
const landBytes = () => (asked ??= bytesOf(heightUrl).catch((error: unknown) => { asked = undefined; throw error; }));
/** Sends for the land on the way to the Moon, so that it is there before the child is. */
export function fetchLand(): void {
  landBytes().catch(() => undefined); // asked again on the way down
  for (const url of [toneUrl, dustUrl]) new Image().src = url;
}

/** `soften` is the Moon's own way of taking light; `crewX` keeps rocks off the child. `onShape` runs when the ground moves. */
export function createMoonLand(o: { soften(shader: { fragmentShader: string }): void; pits: THREE.Texture; crewX: number; onShape(): void }): MoonLand {
  const group = new THREE.Group();
  let shape: Float32Array = new Float32Array(COLS * ROWS), framing: Framing | undefined, aspect = 1, fitted = '';

  const heights = new THREE.DataTexture(new Uint16Array((SPOKES + 1) * (RINGS + 1)), SPOKES + 1, RINGS + 1, THREE.RedFormat, THREE.HalfFloatType);
  heights.magFilter = heights.minFilter = THREE.LinearFilter;
  const sun = new THREE.Vector3(0, 0, -1), place = new THREE.Vector3(0, 0, 1);
  const uniforms = { landHeight: { value: heights }, landSun: { value: sun }, landFan: { value: place }, tone: { value: grey(45) }, dust: { value: grey(128) }, pits: { value: o.pits }, eyes: { value: 1 } };

  /** A picture of the ground, plain grey until it comes, so the ground is never black. */
  const picture = (to: 'tone' | 'dust', url: string) => {
    new THREE.TextureLoader().load(url, (map) => {
      map.flipY = false;
      map.anisotropy = 8;
      if (to === 'dust') map.wrapS = map.wrapT = THREE.RepeatWrapping;
      uniforms[to].value = map;
    });
  };
  picture('tone', toneUrl);
  picture('dust', dustUrl);

  /** Both the land and its rocks lie in the shadow of whatever land stands between them and the Sun. */
  const shaded = (shader: THREE.WebGLProgramParametersWithUniforms, spot: string) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${SHADE}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n${NEARER}\n${spot}`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vMargin;')
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace(
        'directionalLightShadow = directionalLightShadows[ i ];',
        'directionalLightShadow = directionalLightShadows[ i ]; directLight.color *= smoothstep( -2.4, -1.0, vMargin );'));
    // Dust has no shine, however low the Sun.
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular = reflectedLight.indirectSpecular = vec3( 0.0 );');
    o.soften(shader);
  };

  const ground = new THREE.MeshStandardMaterial({ roughness: 1 });
  ground.onBeforeCompile = (shader) => {
    shaded(shader, 'vSpot = position; vFan = fan; vMargin = sunMargin(position);');
    shader.vertexShader = `attribute vec2 fan; varying vec2 vFan; varying vec3 vSpot;\n${shader.vertexShader}`;
    shader.fragmentShader = `uniform sampler2D tone, dust, pits; uniform float eyes; varying vec2 vFan; varying vec3 vSpot;\n${shader.fragmentShader}`
      .replace('#include <map_fragment>', /* glsl */ `
        // The photo of the dust twice, the second larger, turned two ways and fading out before either is seen to repeat.
        float off = length(vViewPosition);
        const mat2 one = mat2(0.913, 0.408, -0.408, 0.913), two = mat2(0.515, -0.857, 0.857, 0.515);
        vec3 close = (texture2D(dust, one * vSpot.xz / 2.3).rgb - 0.502) * exp(-off / 30.0);
        vec3 broad = (texture2D(dust, two * vSpot.xz / 9.7).rgb - 0.502) * exp(-off / 140.0);
        vec3 holes = texture2D(pits, mat2(0.96, 0.28, -0.28, 0.96) * vSpot.xz / 23.0).rgb - 0.502;
        float own = texture2D(tone, vFan).r;
        diffuseColor.rgb = mix(vec3(0.115, 0.112, 0.108), vec3(0.46, 0.45, 0.435), smoothstep(0.09, 0.44, own));
        diffuseColor.rgb *= eyes * (1.0 + close.b * 0.9 + broad.b * 0.7);`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        vec2 lean = (close.rg * one) * 1.0 + (broad.rg * two) * 0.75 + (holes.rg * mat2(0.96, 0.28, -0.28, 0.96)) * 0.8;
        lean /= 1.0 + off / 90.0; // too fine to see far off, where it would only glitter
        normal = normalize(normal - (viewMatrix * vec4(lean.x, 0.0, lean.y, 0.0)).xyz);`);
  };

  const count = (SPOKES + 1) * (RINGS + 1), geometry = new THREE.BufferGeometry();
  const spots = new THREE.BufferAttribute(new Float32Array(count * 3), 3), fans = new THREE.BufferAttribute(new Float32Array(count * 2), 2);
  const index = new Uint32Array(SPOKES * RINGS * 6);
  for (let i = 0, n = 0; i < RINGS; i++) for (let j = 0; j < SPOKES; j++) {
    const p = i * (SPOKES + 1) + j, q = p + SPOKES + 1;
    index.set([p, p + 1, q, q, p + 1, q + 1], n);
    n += 6;
  }
  geometry.setAttribute('position', spots);
  geometry.setAttribute('fan', fans);
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  const land = new THREE.Mesh(geometry, ground);
  land.receiveShadow = true;
  land.frustumCulled = false;
  group.add(land);

  /** From the scene to the measured land and its scale there: far things drawn smaller sit further round. */
  const real = { x: 0, z: 0, size: 1 };
  const toReal = (x: number, z: number) => {
    const small = framing ? farSize(framing) : 1;
    if (small === 1) return Object.assign(real, { x, z, size: 1 });
    const { x: ex, z: ez } = framing!.eye, d = Math.hypot(x - ex, ez - z), size = lerp(1, small, smoothstep(Math.log(d), Math.log(45), Math.log(700)));
    const a = Math.atan2(x - ex, ez - z) / size;
    return Object.assign(real, { x: ex + Math.sin(a) * d, z: ez - Math.cos(a) * d, size });
  };
  const height = (x: number, z: number) => { const at = toReal(x, z); return measured(shape, at.x, at.z) * at.size; };

  /* Rocks: broken, sharp ones, a great many small and a few large, as the crew's photos show. */
  const stone = new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true });
  stone.onBeforeCompile = (shader) => {
    shaded(shader, 'vMargin = sunMargin((instanceMatrix * vec4(position, 1.0)).xyz);');
  };
  const cut = randomiser(1972);
  const rocks = [0, 1, 2].map(() => {
    const rock = new THREE.IcosahedronGeometry(1, 3), p = rock.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3();
    // Sliced by flat breaks from every side.
    const breaks = Array.from({ length: 13 }, () => ({ way: new THREE.Vector3(cut() - 0.5, cut() - 0.5, cut() - 0.5).normalize(), out: 0.5 + cut() * 0.38 }));
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      let r = 1;
      for (const { way, out } of breaks) { const c = v.dot(way); if (c > 0.01) r = Math.min(r, out / c); }
      p.setXYZ(i, v.x * r, v.y * r * 0.75, v.z * r);
    }
    rock.computeVertexNormals();
    const many = new THREE.InstancedMesh(rock, stone, 170);
    many.castShadow = many.receiveShadow = true;
    many.frustumCulled = false;
    group.add(many);
    return many;
  });
  const scatter = () => {
    const rand = randomiser(17), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
    const clear = (x: number, z: number, r: number) => Math.hypot(x - ROCKET_SPOT.x, z - ROCKET_SPOT.z) > 2 + r && Math.hypot((x + 3) / 1.5, z + 0.6) > 1.9 + r && Math.hypot(x - 1.4 - o.crewX, z - 2.6) > 1.3 + r;
    for (const many of rocks) {
      for (let i = 0; i < many.count; i++) {
        const size = Math.min(1.1, 0.045 / (rand() + 0.03) ** 0.8);
        let x = 0, z = 0;
        do { const t = rand() * 6.283, r = 2 + rand() ** 1.5 * (size > 0.2 ? 110 : 34); x = Math.cos(t) * r; z = Math.sin(t) * r; } while (!clear(x, z, size) || (z > 6 && size > 0.2) || z > 14);
        many.setMatrixAt(i, m.compose(v.set(x, height(x, z) + size * 0.1, z), q.setFromEuler(e.set(rand() * 0.7, rand() * 6.3, rand() * 0.6)), s.set(size * (0.9 + rand() * 0.6), size * (0.7 + rand() * 0.5), size)));
        many.setColorAt(i, c.setHSL(0.09, 0.03, 0.3 + rand() * 0.16));
      }
      many.instanceMatrix.needsUpdate = true;
      many.instanceColor!.needsUpdate = true;
    }
  };

  const build = () => {
    const f = framing!, half = Math.atan(Math.tan((f.groundFov / 2) * DEG2RAD) * aspect) + 5 * DEG2RAD;
    const ax = f.eye.x, az = f.eye.z + BACK, lift = heights.image.data as Uint16Array;
    place.set(ax, az, half);
    for (let i = 0, n = 0; i <= RINGS; i++) {
      const r = START + FINE * (Math.exp((i / RINGS) * STRETCH) - 1), side = half + (1.4 - half) * Math.exp(-(r - START) / 25);
      for (let j = 0; j <= SPOKES; j++, n++) {
        const a = ((j / SPOKES) * 2 - 1) * side, x = ax + Math.sin(a) * r, z = az - Math.cos(a) * r, y = height(x, z);
        spots.setXYZ(n, x, y, z);
        onFan(real.x, real.z, fan);
        fans.setXY(n, (fan.u * (COLS - 1) + 0.5) / COLS, (fan.v * (ROWS - 1) + 0.5) / ROWS);
        lift[n] = THREE.DataUtils.toHalfFloat(y);
      }
    }
    spots.needsUpdate = fans.needsUpdate = heights.needsUpdate = true;
    geometry.computeVertexNormals();
    scatter();
    o.onShape();
  };

  void landBytes().then((bytes) => {
    shape = unpack(bytes);
    if (framing) build();
  // Without it the ground is a flat plain: still a morning on the Moon.
  }).catch((error: unknown) => console.warn('No land for the Moon', error));

  return {
    group, height, sun, eyes: uniforms.eyes,
    frame(f, wide) {
      const key = wide.toFixed(4);
      if (key === fitted) return;
      fitted = key;
      framing = f;
      aspect = wide;
      build();
    },
  };
}
