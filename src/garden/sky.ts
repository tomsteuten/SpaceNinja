/**
 * Everything beyond the garden: the stars, the Earth, its air and the Sun.
 *
 * All of it is in the garden's frame (see turning.ts): Earth's centre is straight below the origin
 * and Earth never moves; the stars and the Sun's direction do.
 */
import * as THREE from 'three';
import { EARTH_R } from './turning';
import type { Home } from './homes';

export const EARTH_CENTRE = new THREE.Vector3(0, -EARTH_R, 0);

const VERTEX_WORLD = /* glsl */ `
  varying vec3 vWorld; varying vec3 vNormalW; varying vec2 vUv;
  void main() {
    vUv = uv;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;

function texture(url: string, onLoad: () => void, colour = true): THREE.Texture {
  const t = new THREE.TextureLoader().load(url, onLoad, undefined, onLoad);
  if (colour) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

export interface SkyTextures { day: string; night: string; clouds: string; stars: string; sun: string }
export type SkyMaps = Record<keyof SkyTextures, THREE.Texture>;

/** Loads the shared maps. `ready` resolves when all have loaded (or failed, which leaves plain colours). */
export function loadMaps(urls: SkyTextures): { maps: SkyMaps; ready: Promise<void> } {
  let waiting = Object.keys(urls).length;
  let done!: () => void;
  const ready = new Promise<void>((resolve) => { done = resolve; });
  const loaded = () => { if (--waiting === 0) done(); };
  const maps = Object.fromEntries(Object.entries(urls).map(([k, url]) => [k, texture(url, loaded, k !== 'clouds')])) as SkyMaps;
  return { maps, ready };
}

export interface EarthModel {
  /** The turning globe, radius 1 at scale 1. */
  globe: THREE.Mesh;
  air: THREE.Mesh;
  uniforms: { sunDir: THREE.IUniform<THREE.Vector3>; cloudAmount: THREE.IUniform<number>; fill: THREE.IUniform<number> };
  airUniforms: Record<'sunDir' | 'centre', THREE.IUniform<THREE.Vector3>> & Record<'radius' | 'deep' | 'power' | 'thick' | 'nightBlue' | 'ember', THREE.IUniform<number>>;
}

/** Rotation that puts a place on the map straight up, with the camera's side towards its own pole. */
export function homeUp(home: Home): THREE.Quaternion {
  const lat = home.lat * THREE.MathUtils.DEG2RAD, lon = home.lon * THREE.MathUtils.DEG2RAD;
  const side = home.lat >= 0 ? 1 : -1;
  const up = new THREE.Vector3(Math.cos(lat) * Math.cos(lon), Math.sin(lat), -Math.cos(lat) * Math.sin(lon));
  const east = new THREE.Vector3(-Math.sin(lon), 0, -Math.cos(lon));
  const north = new THREE.Vector3().crossVectors(up, east);
  return new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(east.multiplyScalar(-side), up, north.multiplyScalar(side)).transpose(),
  );
}

export function createEarth(maps: SkyMaps): EarthModel {
  const earthUniforms = {
    day: { value: maps.day },
    night: { value: maps.night },
    clouds: { value: maps.clouds },
    sunDir: { value: new THREE.Vector3() },
    cloudAmount: { value: 1 },
    /** Lights the night side a little, for a map where every world should be seen. */
    fill: { value: 0 },
  };
  const globe = new THREE.Mesh(
    new THREE.SphereGeometry(1, 192, 128),
    new THREE.ShaderMaterial({
      uniforms: earthUniforms,
      vertexShader: VERTEX_WORLD,
      fragmentShader: /* glsl */ `
        uniform sampler2D day, night, clouds; uniform vec3 sunDir; uniform float cloudAmount, fill;
        varying vec3 vWorld; varying vec3 vNormalW; varying vec2 vUv;
        void main() {
          vec3 n = normalize(vNormalW);
          vec3 v = normalize(cameraPosition - vWorld);
          float mu = dot(n, sunDir);
          vec3 ground = texture2D(day, vUv).rgb;
          float sea = smoothstep(0.0, 0.10, ground.b - max(ground.r, ground.g) * 0.95);
          ground = mix(ground * 1.25, vec3(0.012, 0.075, 0.19), sea * 0.7);
          float cloud = smoothstep(0.12, 0.95, texture2D(clouds, vUv).r) * 0.9 * cloudAmount;
          float shade = texture2D(clouds, vUv + vec2(0.0018, 0.0012)).r * cloudAmount;
          float light = smoothstep(-0.07, 0.10, mu) * (0.25 + 0.75 * max(mu, 0.0));
          vec3 warm = mix(vec3(1.0, 0.56, 0.32), vec3(1.0, 0.97, 0.92), smoothstep(0.0, 0.28, mu));
          vec3 lit = ground * (1.0 - 0.45 * shade);
          vec3 h = normalize(v + sunDir);
          lit += sea * (1.0 - cloud) * vec3(1.0, 0.9, 0.7) * pow(max(dot(n, h), 0.0), 90.0) * 0.3;
          lit = mix(lit, vec3(0.92, 0.95, 1.0), cloud * 0.92);
          vec3 lamps = pow(texture2D(night, vUv).rgb, vec3(1.25)) * vec3(1.0, 0.76, 0.42) * 7.0;
          float dark = 1.0 - smoothstep(-0.16, 0.02, mu);
          vec3 colour = lit * (warm * light * 2.3 + fill);
          colour += dark * (lamps * (1.0 - 0.7 * cloud) + ground * vec3(0.05, 0.08, 0.17) + cloud * vec3(0.008, 0.012, 0.024));
          gl_FragColor = vec4(colour, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  );
  /* --- Air ---------------------------------------------------------------------------------
   * One scattering model from the lawn to space: the blue of noon, the orange of sunset and the thin
   * blue rim round Earth are the same sunlight in the same air. The air is much deeper than life
   * near the ground (this Earth is small) and thins to a rim as the camera climbs.
   */
  const airUniforms = {
    sunDir: { value: new THREE.Vector3() },
    centre: { value: new THREE.Vector3() },
    radius: { value: EARTH_R },
    deep: { value: 25 },
    power: { value: 11 },
    thick: { value: 1 },
    nightBlue: { value: 1 },
    ember: { value: 0 },
    time: { value: 0 },
  };
  const air = new THREE.Mesh(
    new THREE.SphereGeometry(1.17, 64, 48),
    new THREE.ShaderMaterial({
      uniforms: airUniforms, side: THREE.BackSide, transparent: true, depthWrite: false, depthTest: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: VERTEX_WORLD,
      fragmentShader: /* glsl */ `
        uniform vec3 sunDir, centre; uniform float radius, deep, power, thick, nightBlue, ember;
        varying vec3 vWorld;
        const vec3 RAY = vec3(0.058, 0.135, 0.331);
        const vec3 OZONE = vec3(0.020, 0.056, 0.003);
        const float MIE = 0.016;
        vec2 hit(vec3 o, vec3 d, float r) {
          float b = dot(o, d); float disc = b * b - dot(o, o) + r * r;
          if (disc < 0.0) return vec2(1e9, -1e9);
          disc = sqrt(disc); return vec2(-b - disc, -b + disc);
        }
        // Air between p and the Sun, in vertical thicknesses.
        float toSun(vec3 p, float top) {
          float R = radius;
          float len = hit(p, sunDir, top).y; float sum = 0.0;
          for (int i = 0; i < 5; i++) {
            float x = (float(i) + 0.5) / 5.0;
            vec3 q = p + sunDir * len * x * x;
            sum += exp(-max(length(q) - R, 0.0) / deep) * 2.0 * x;
          }
          return sum * len / 5.0 / deep;
        }
        void main() {
          float R = radius;
          vec3 o = cameraPosition - centre;
          vec3 d = normalize(vWorld - cameraPosition);
          float top = R + deep * 6.0;
          vec2 shell = hit(o, d, top);
          if (shell.y < 0.0 || shell.x > shell.y) discard;
          float t0 = max(shell.x, 0.0), t1 = shell.y;
          vec2 rock = hit(o, d, R * 0.9988);
          bool ground = rock.x > 0.0 && rock.x < 1e8;
          if (ground) t1 = min(t1, rock.x);
          float inside = shell.x < 0.0 ? 2.0 : 1.0;
          float mu = dot(d, sunDir);
          float rayPhase = 0.0597 * (1.0 + mu * mu);
          float g = 0.78;
          float miePhase = 0.119 * (1.0 - g * g) * (1.0 + mu * mu) / ((2.0 + g * g) * pow(1.0 + g * g - 2.0 * g * mu, 1.5));
          vec3 sumR = vec3(0.0), sumM = vec3(0.0), glow = vec3(0.0); float depth = 0.0;
          float jitter = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
          for (int i = 0; i < 14; i++) {
            float a = (float(i)) / 14.0, b = (float(i) + 1.0) / 14.0;
            float ta = pow(a, inside), tb = pow(b, inside);
            float t = mix(t0, t1, mix(ta, tb, 0.35 + 0.3 * jitter));
            float seg = (t1 - t0) * (tb - ta) / deep;
            vec3 p = o + d * t; float r = length(p);
            float dens = exp(-max(r - R, 0.0) / deep) * seg;
            float before = depth + dens * 0.5; depth += dens;
            // Earth's own shadow, softened to a twilight.
            float along = dot(p, sunDir);
            float low = along < 0.0 ? sqrt(max(r * r - along * along, 0.0)) - R : 1e3;
            float sunny = smoothstep(-0.9 * deep, 0.5 * deep, low);
            vec3 T = exp(-(RAY + OZONE + MIE * 1.1) * (before + min(toSun(p, top) * thick, 16.0)));
            vec3 seen = exp(-(RAY + OZONE + MIE) * before);
            sumR += dens * T * sunny; sumM += dens * T * sunny;
            float up = dot(p / r, sunDir);
            glow += dens * seen * smoothstep(-0.32, 0.25, up);
          }
          vec3 colour = power * (sumR * RAY * rayPhase + sumM * MIE * miePhase * 0.10);
          colour += glow * RAY * vec3(0.20, 0.30, 0.42) + min(depth, 3.0) * RAY * vec3(0.05, 0.075, 0.10) * nightBlue;
          // Embers along the horizon round a low Sun.
          float toward = pow(max(dot(normalize(d.xz + 1e-5), normalize(sunDir.xz + 1e-5)), 0.0), 5.0);
          float band = exp(-abs(d.y - 0.01) * 7.5);
          colour = mix(colour, vec3(1.15, 0.33, 0.07), ember * band * (0.25 + 0.75 * toward) * 0.8);
          colour = mix(colour, vec3(0.62, 0.20, 0.26), ember * exp(-abs(d.y - 0.22) * 6.0) * (0.3 + 0.7 * toward) * 0.32);
          vec3 through = exp(-(RAY + OZONE + MIE) * depth);
          float alpha = 1.0 - dot(through, vec3(0.3333));
          gl_FragColor = vec4(colour, alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          gl_FragColor.rgb += (jitter - 0.5) / 255.0;
        }`,
    }),
  );
  air.renderOrder = 2;
  air.frustumCulled = false;

  return { globe, air, uniforms: earthUniforms, airUniforms };
}

/** Stars and the Milky Way, fixed in space. `reach` must sit inside the camera's far plane. */
export interface Stars { group: THREE.Group; set(bright: number, time: number, ratio: number): void }

export function createStars(maps: SkyMaps, reach = 28000, glow = 1): Stars {
  const stars = new THREE.Group();
  const milky = new THREE.Mesh(
    new THREE.SphereGeometry(reach * 1.05, 48, 24),
    new THREE.MeshBasicMaterial({
      map: maps.stars, side: THREE.BackSide, transparent: true, depthWrite: false,
      color: new THREE.Color(0x8fa2d8).multiplyScalar(glow), blending: THREE.AdditiveBlending, fog: false,
    }),
  );
  milky.rotation.set(1.05, 0.4, 0.3);
  stars.add(milky);

  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const COUNT = 2600;
  const pos = new Float32Array(COUNT * 3), size = new Float32Array(COUNT), tint = new Float32Array(COUNT * 3);
  const tints = [[1, 0.86, 0.7], [1, 1, 1], [0.75, 0.85, 1], [1, 0.95, 0.85]];
  for (let i = 0; i < COUNT; i++) {
    const z = rand() * 2 - 1, a = rand() * Math.PI * 2, r = Math.sqrt(1 - z * z);
    pos.set([r * Math.cos(a) * reach, z * reach, r * Math.sin(a) * reach], i * 3);
    size[i] = 1.5 + Math.pow(rand(), 8) * 6 + rand() * 1.1;
    tint.set(tints[Math.floor(rand() * 4)]!, i * 3);
  }
  const points = new THREE.BufferGeometry();
  points.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  points.setAttribute('size', new THREE.BufferAttribute(size, 1));
  points.setAttribute('tint', new THREE.BufferAttribute(tint, 3));
  const starUniforms = { bright: { value: 0 }, time: { value: 0 }, ratio: { value: 1 } };
  const starPoints = new THREE.Points(points, new THREE.ShaderMaterial({
    uniforms: starUniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute float size; attribute vec3 tint; uniform float ratio, time; varying vec3 vTint;
      void main() {
        vTint = tint * (0.82 + 0.18 * sin(time * (1.0 + fract(size * 7.3) * 2.0) + position.x));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = size * ratio * 1.6;
      }`,
    fragmentShader: /* glsl */ `
      uniform float bright; varying vec3 vTint;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        gl_FragColor = vec4(vTint * bright * (exp(-d * d * 5.0)) * step(d, 1.0), 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  starPoints.frustumCulled = false;
  stars.add(starPoints);
  return {
    group: stars,
    set(bright, time, ratio) {
      starUniforms.bright.value = bright;
      starUniforms.time.value = time;
      starUniforms.ratio.value = ratio;
      milky.material.opacity = bright * 0.75;
      stars.visible = bright > 0.01;
    },
  };
}

/**
 * Which side of the Sun is seen, kept between the two scenes it is drawn in. Beside Earth it is fixed to the camera, because
 * that scene is carried round with Earth and the Sun's spots would go round with it. Out in the solar system it is fixed in space.
 * It never turns by itself: whatever moves on it is looked at, and it is there to be what stays still.
 */
const seen = new THREE.Quaternion();
let beside = true;
/** The way the Sun faces in the solar system, so that it goes on from what was last seen beside Earth. */
export function sunInSpace(camera: THREE.Camera, faces: THREE.Quaternion): THREE.Quaternion {
  if (beside) faces.copy(camera.quaternion).multiply(seen);
  beside = false;
  seen.copy(camera.quaternion).invert().multiply(faces);
  return faces;
}

/** A round, friendly, burning ball, radius 1 at scale 1, with a glow behind it. */
export interface SunModel {
  group: THREE.Group;
  /** `low` 0 to 1 reddens it at the horizon; `space` 0 is the plain disc seen from a garden, 1 the burning star. */
  set(o: { camera: THREE.Camera; /** Which way it faces. */ faces: THREE.Quaternion; low: number; space: number; glow: number }): void;
}

export function createSun(maps: SkyMaps): SunModel {
  const sun = new THREE.Group();
  const sunUniforms = { low: { value: 0 }, space: { value: 0 }, map: { value: maps.sun } };
  const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({
    uniforms: sunUniforms, vertexShader: /* glsl */ `
      varying vec3 vObj; varying vec3 vN; varying vec3 vV; varying vec2 vUv;
      void main() {
        vUv = uv; vObj = position; vN = normalize(normalMatrix * normal);
        vec4 m = modelViewMatrix * vec4(position, 1.0); vV = normalize(-m.xyz);
        gl_Position = projectionMatrix * m;
      }`,
    fragmentShader: /* glsl */ `
      uniform float low, space; uniform sampler2D map; varying vec2 vUv; varying vec3 vObj; varying vec3 vN; varying vec3 vV;
      float hash(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float noise(vec3 x) {
        vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
      }
      void main() {
        float rim = max(dot(vN, vV), 0.0);
        vec3 q = vObj * 5.0 + 9.0;
        // The real map, a little ragged, like fire. Nothing in it moves.
        vec2 stir = vec2(noise(q * 1.6), noise(q * 1.6 + 40.0)) - 0.5;
        vec3 fire = texture2D(map, vUv + stir * 0.012).rgb;
        fire = fire * 1.25 + vec3(0.30, 0.10, 0.0) * noise(q * 3.0);
        fire = mix(vec3(1.0, 0.42, 0.05), fire, smoothstep(0.0, 0.6, rim));
        vec3 sky = mix(vec3(1.0, 0.97, 0.74), vec3(1.0, 0.47, 0.13), low);
        gl_FragColor = vec4(mix(sky, fire * 1.05, space), 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  sun.add(ball);
  const glowUniforms = { strength: { value: 1 }, wide: { value: 0.1 }, tint: { value: new THREE.Color() } };
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: glowUniforms, transparent: true, depthWrite: false,
    // Screen blending: brightens a bright sky without burning it out to a white plate.
    blending: THREE.CustomBlending, blendSrc: THREE.OneMinusDstColorFactor, blendDst: THREE.OneFactor,
    vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform float strength, wide; uniform vec3 tint; varying vec2 vP;
      void main() {
        float d = length(vP) * 5.0;
        float g = exp(-max(d - 1.0, 0.0) * 2.2) * 0.6 + wide * exp(-max(d - 1.0, 0.0) * 0.9);
        g *= smoothstep(5.0, 3.0, d);
        gl_FragColor = vec4(tint * g * strength, 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  halo.scale.setScalar(5);
  sun.add(halo);

  const at = new THREE.Vector3(), away = new THREE.Vector3();
  return {
    group: sun,
    set({ camera, faces, low, space, glow }) {
      ball.quaternion.copy(faces);
      sunUniforms.low.value = low;
      sunUniforms.space.value = space;
      // Just behind the ball as seen from here, so the glow only ever shows round the edge.
      sun.getWorldPosition(at);
      away.copy(at).sub(camera.position);
      const range = away.length() / sun.scale.x;
      halo.position.copy(away.normalize());
      halo.scale.setScalar((5 * (range + 1)) / range);
      halo.lookAt(camera.position);
      const red = Math.max(low, space * 0.75);
      glowUniforms.tint.value.setRGB(1, THREE.MathUtils.lerp(0.62, 0.32, red), THREE.MathUtils.lerp(0.26, 0.07, Math.max(low, space)));
      glowUniforms.wide.value = THREE.MathUtils.lerp(0.16, 0.04, space);
      glowUniforms.strength.value = glow;
    },
  };
}

/** What is seen beyond the garden, in the garden's own frame. */
export interface Sky {
  scene: THREE.Scene;
  sun: THREE.Group;
  update(o: {
    camera: THREE.PerspectiveCamera;
    sunDir: THREE.Vector3;
    stars: THREE.Matrix4;
    /** 0 in the garden, 1 in space. */
    lift: number;
    altitude: number;
    sunPosition: THREE.Vector3;
    sunRadius: number;
    time: number;
    pixelRatio: number;
  }): void;
}

export function createSky(home: Home, maps: SkyMaps): Sky {
  const scene = new THREE.Scene();
  const earth = createEarth(maps);
  const { uniforms: earthUniforms, airUniforms } = earth;
  earth.globe.scale.setScalar(EARTH_R - 1.2);
  earth.globe.quaternion.copy(homeUp(home));
  earth.globe.position.copy(EARTH_CENTRE);
  earth.air.scale.setScalar(EARTH_R);
  earth.air.position.copy(EARTH_CENTRE);
  airUniforms.centre.value.copy(EARTH_CENTRE);
  const stars = createStars(maps);
  stars.group.matrixAutoUpdate = false;
  scene.add(earth.globe, earth.air, stars.group);
  // Added to the garden's scene, not this one, so hills, trees and Earth's edge hide it properly.
  const sun = createSun(maps), wide = new THREE.Vector3(), faces = new THREE.Quaternion();

  return {
    scene, sun: sun.group,
    update({ camera, sunDir, stars: turn, lift, altitude, sunPosition, sunRadius, time, pixelRatio }) {
      earthUniforms.sunDir.value.copy(sunDir);
      earthUniforms.cloudAmount.value = THREE.MathUtils.smoothstep(altitude, 60, 500);
      airUniforms.deep.value = THREE.MathUtils.lerp(25, 9, THREE.MathUtils.smoothstep(Math.log(altitude), Math.log(60), Math.log(1800)));
      // This deep air would hold on to a sunset for hours, so near the ground let night fall faster.
      const drop = sunDir.y < 0 ? THREE.MathUtils.lerp(2.4, 1, THREE.MathUtils.smoothstep(altitude, 60, 600)) : 1;
      airUniforms.sunDir.value.set(sunDir.x, sunDir.y * drop, sunDir.z).normalize();
      airUniforms.power.value = THREE.MathUtils.lerp(13 + 9 * (1 - THREE.MathUtils.smoothstep(sunDir.y, 0.03, 0.3)), 5.5, THREE.MathUtils.smoothstep(altitude, 60, 900));
      // More air in the way of a low Sun: that is what paints a sunset.
      const sunset = 1 - THREE.MathUtils.smoothstep(sunDir.y, 0.03, 0.3);
      airUniforms.thick.value = THREE.MathUtils.lerp(1.5 + 2.1 * sunset, 1, THREE.MathUtils.smoothstep(altitude, 60, 900));
      airUniforms.nightBlue.value = 1 - THREE.MathUtils.smoothstep(altitude, 60, 900) * 0.9;
      airUniforms.ember.value = THREE.MathUtils.smoothstep(sunDir.y, -0.17, 0) * (1 - THREE.MathUtils.smoothstep(sunDir.y, 0.05, 0.3)) * (1 - THREE.MathUtils.smoothstep(altitude, 12, 90));
      const dark = 1 - THREE.MathUtils.smoothstep(sunDir.y, -0.22, 0.02);
      const high = THREE.MathUtils.smoothstep(altitude, 90, 500);
      stars.set(Math.max(dark, high), time, pixelRatio);
      // Always behind everything, however far off the camera is.
      stars.group.matrix.copy(turn).scale(wide.setScalar(Math.max(1, altitude / 9000))).setPosition(camera.position);

      sun.group.position.copy(sunPosition);
      sun.group.scale.setScalar(sunRadius);
      beside = true;
      sun.set({
        camera, faces: faces.copy(camera.quaternion).multiply(seen),
        low: (1 - THREE.MathUtils.smoothstep(sunDir.y, 0.02, 0.32)) * (1 - high),
        space: THREE.MathUtils.smoothstep(lift, 0.3, 0.8),
        glow: Math.max(high, THREE.MathUtils.smoothstep(sunDir.y, -0.12, 0.05)) * THREE.MathUtils.lerp(0.75, 0.9, high),
      });
    },
  };
}
