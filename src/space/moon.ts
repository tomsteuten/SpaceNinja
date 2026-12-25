/**
 * Standing on the Moon: the same Sun as at home, but no air for it to light. The sky stays black in
 * full sunshine, light arrives all at once, shadows are hard and Earth hangs in one place all day.
 *
 * True: the Sun is as wide as from Earth. Earth never crosses the sky, because the Moon keeps one face
 * to it; it grows and shrinks from full to thin through the Moon's day, always lit from the Sun's side,
 * and turns while you watch. In the dark it lights the dust. In sunshine the stars are lost in the
 * glare. Squeezed: the Sun's path, as in the garden; the Moon's day, which really lasts a month; and
 * Earth, which should be nearly four times as wide as this Sun and is a little over twice, to fit.
 */
import * as THREE from 'three';
import type { Home } from '../garden/homes';
import type { Framing } from '../garden/journey';
import { HELMET_LIGHT, makeLander, randomiser } from '../garden/models';
import { createEarth, createStars, homeUp, type SkyMaps } from '../garden/sky';
import { gardenSun, hourAngle, spaceToGarden } from '../garden/turning';
import { grit, landingPose, makeCrew, makeLand, makeSunlight, rough, scatterRocks, type Ground } from './ground';

const { smoothstep, lerp, DEG2RAD } = THREE.MathUtils;

/** As wide as in the garden. */
export const SUN_RADIUS = 3.3 * DEG2RAD;
export const EARTH_RADIUS = 7 * DEG2RAD;
const LAT = 20;
/** The child stands further left than on Mars, clear of the big button now that the view is tipped up. */
const CREW = -2.05;

/** The garden's view tipped up a little, for more sky, with the Sun's path kept below Earth. */
export function moonView(f: Framing): Framing & { earth: { az: number; el: number } } {
  // On a short wide screen the words reach further across, so Earth goes out past them.
  const tall = (f.groundFov - 48) / 14, wide = smoothstep(f.sky.side / DEG2RAD, 25, 32);
  return {
    ...f, pitch: 6.5 * DEG2RAD,
    sky: { side: f.sky.side, top: lerp(9.2, 13, tall) * DEG2RAD },
    earth: { az: f.sky.side * lerp(lerp(0.76, 0.95, wide), 0.48, tall), el: lerp(lerp(15, 12, wide), 24.5, tall) * DEG2RAD },
  };
}

/** Where Earth hangs: on the evening side of the sky, always. */
export function earthAt(side: 1 | -1, f: Framing, out = new THREE.Vector3()): THREE.Vector3 {
  const { az, el } = moonView(f).earth;
  return out.set(side * Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
}

/** How far round the sky the Sun really is from Earth: 0 beside it (Earth is dark), π opposite (Earth is full). */
export function sunFromEarth(turn: number, f: Framing): number {
  const v = moonView(f);
  return Math.abs(hourAngle(turn - ((v.earth.az / v.sky.side) * Math.PI) / 2));
}

/**
 * The direction from Earth to the Sun, for lighting Earth. How much of it is lit goes by the real
 * angle; which edge is lit goes by where the Sun is drawn, so the two always agree in the picture.
 */
export function earthLight(turn: number, side: 1 | -1, f: Framing, out = new THREE.Vector3()): THREE.Vector3 {
  const earth = earthAt(side, f), apart = Math.max(0.12, sunFromEarth(turn, f));
  gardenSun(turn, LAT * side, moonView(f).sky, out);
  out.addScaledVector(earth, -out.dot(earth)).normalize();
  return out.multiplyScalar(Math.sin(apart)).addScaledVector(earth, Math.cos(apart)).normalize();
}

/* --- Land: craters on craters, and hills worn round. ------------------------------------------- */
interface Crater { x: number; z: number; r: number; deep: number }
const craters: Crater[] = [{ x: -10, z: -19, r: 7.5, deep: 0.2 }, { x: 15, z: -30, r: 10, deep: 0.2 }, { x: -34, z: -52, r: 17, deep: 0.17 }, { x: 5.5, z: -11.5, r: 2.6, deep: 0.24 }, { x: -7.2, z: 3.4, r: 1.7, deep: 0.22 }];
{
  const rand = randomiser(1969);
  while (craters.length < 90) {
    const r = 0.7 + rand() ** 4 * 13, t = rand() * 6.283, d = 7 + r * 1.5 + rand() ** 1.5 * 130;
    craters.push({ x: Math.cos(t) * d, z: Math.sin(t) * d, r, deep: 0.1 + rand() * 0.14 });
  }
}
function height(x: number, z: number): number {
  const far = Math.hypot(x, z), out = smoothstep(far, 8, 40);
  let y = (rough(x * 0.03 + 5, z * 0.03) - 0.5) * 3.4 * out - (far * far) / 26000;
  for (const c of craters) {
    const d = Math.hypot(x - c.x, z - c.z) / c.r;
    if (d < 2.6) y += c.r * (d < 1 ? (c.deep + 0.055) * d ** 2.4 - c.deep : 0.055 * Math.exp((1 - d) * 3.2) * (1 - smoothstep(d, 2, 2.6)));
  }
  const hill = (cx: number, cz: number, w: number, tall: number) => tall * Math.exp(-(((x - cx) / w) ** 2 + ((z - cz) / (w * 0.6)) ** 2) * 1.6) * (0.86 + 0.28 * rough(x * 0.03, z * 0.03));
  return y + hill(-12, -215, 58, 19) + hill(42, -225, 48, 13) + hill(-62, -230, 40, 8);
}

/** Moon dust sends light back whichever way it falls, so low sunshine still looks bright on it. */
function dusty(material: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment
      .replace('vec3 irradiance = dotNL * directLight.color;', 'dotNL = 1.25 * dotNL / (dotNL + 0.25); vec3 irradiance = dotNL * directLight.color;'));
  };
  return material;
}

export function createMoon(maps: SkyMaps, home: Home): Ground {
  const scene = new THREE.Scene();
  const rand = randomiser(11);

  /* --- Sky: nothing but the stars, the Sun and home. ------------------------------------------- */
  const stars = createStars(maps, 1000);
  stars.group.traverse((o) => { o.renderOrder = -2; });
  scene.add(stars.group);

  const sunUniforms = { bright: { value: 1 } };
  const sun = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: sunUniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 p; void main() { p = position.xy * 5.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    // A hard white disc. The glow is in our eyes, not the sky, so there is none until the Sun shows.
    fragmentShader: /* glsl */ `
      uniform float bright; varying vec2 p;
      void main() {
        float d = length(p), soft = fwidth(d);
        float glare = exp(-(d - 1.0) * 4.5) * 0.5 * smoothstep(3.0, 1.6, d) * bright;
        gl_FragColor = vec4(mix(vec3(1.0, 0.97, 0.9) * glare, vec3(1.0, 0.995, 0.97), smoothstep(1.0 + soft, 1.0 - soft, d)), 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  scene.add(sun);

  const earth = createEarth(maps), homeTurned = homeUp(home), AWAY = 900;
  (earth.air.material as THREE.Material).depthTest = true;
  earth.globe.scale.setScalar(AWAY * Math.sin(EARTH_RADIUS));
  earth.air.scale.copy(earth.globe.scale);
  Object.assign(earth.airUniforms.radius, { value: earth.globe.scale.x });
  Object.assign(earth.airUniforms.deep, { value: earth.globe.scale.x * 0.009 });
  Object.assign(earth.airUniforms.power, { value: 5.5 });
  Object.assign(earth.airUniforms.nightBlue, { value: 0.1 });
  scene.add(earth.globe, earth.air);

  /* --- Ground ----------------------------------------------------------------------------------- */
  const SIZE = 512;
  // Fine dust pitted all over, repeating without a seam. Heights are in pixels, about a centimetre each.
  const pits = new Float32Array(SIZE * SIZE);
  for (let n = 0; n < 420; n++) {
    const cx = rand() * SIZE, cy = rand() * SIZE, r = 3 + rand() ** 5 * 34, deep = r * (0.1 + rand() * 0.16);
    for (let y = Math.floor(cy - r * 1.6); y < cy + r * 1.6; y++) for (let x = Math.floor(cx - r * 1.6); x < cx + r * 1.6; x++) {
      const d = Math.hypot(x - cx, y - cy) / r;
      pits[((y + SIZE) % SIZE) * SIZE + ((x + SIZE) % SIZE)]! += deep * (d < 1 ? 1.2 * (d * d * (3 - 2 * d)) - 1 : d < 1.6 ? 0.2 * ((1.6 - d) / 0.6) ** 2 : 0);
    }
  }
  const pit = (x: number, y: number) => pits[((y + SIZE) % SIZE) * SIZE + ((x + SIZE) % SIZE)]!;
  const slopes = grit(SIZE, () => 255), n = new THREE.Vector3(), texels = slopes.image.data as Uint8Array;
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    n.set(pit(x - 1, y) - pit(x + 1, y) + (rand() - 0.5) * 0.12, pit(x, y - 1) - pit(x, y + 1) + (rand() - 0.5) * 0.12, 2).normalize();
    texels.set([n.x * 127 + 128, n.y * 127 + 128, n.z * 127 + 128], (y * SIZE + x) * 4);
  }
  const grain = grit(SIZE, () => 212 + (rand() - 0.5) * 50);
  const dust = new THREE.Color(0x8d8b88), pale = new THREE.Color(0xa8a6a1), dark = new THREE.Color(0x6a6968);
  const land = makeLand(height, (c, x, _y, z) => {
    c.copy(dust).lerp(pale, smoothstep(rough(x * 0.07 + 3, z * 0.07), 0.45, 0.7)).lerp(dark, smoothstep(rough(x * 0.03, z * 0.03 + 8), 0.5, 0.72) * 0.6);
    // Fresh craters are paler, where newer dust was thrown out.
    for (const k of craters) if (k.deep > 0.19) c.lerp(pale, 0.5 * (1 - smoothstep(Math.hypot(x - k.x, z - k.z) / k.r, 0.8, 1.9)));
  }, dusty(new THREE.MeshStandardMaterial({ vertexColors: true, map: grain, normalMap: slopes, normalScale: new THREE.Vector2(0.6, 0.6), roughness: 1 })), 170, 240);
  land.castShadow = true;
  scene.add(land, ...scatterRocks({
    rand, height, crewX: CREW, each: 110, material: dusty(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 })),
    tint: (c, r) => c.setHSL(0.1, 0.03, 0.42 + r() * 0.16),
  }));

  /* --- Who is here ------------------------------------------------------------------------------ */
  // Left behind by earlier visitors. The real ones stand nearer the middle of the Moon's face.
  const lander = makeLander();
  lander.position.set(-3.3, height(-3.3, -1.2) + 0.02, -1.2);
  lander.rotation.y = 0.5;
  scene.add(lander);
  // With no air to hold it up, dust flies off low and flat instead of billowing.
  const crew = makeCrew(scene, height, rand, new THREE.Color(0xa8a6a1), 0.25, CREW);

  /* --- Light ------------------------------------------------------------------------------------ */
  const sunlight = makeSunlight(scene);
  sunlight.shadow.radius = 0.6;
  sunlight.color.set(0xfffaf0);
  const earthshine = new THREE.DirectionalLight(0xa9c6ff, 0);
  const ambient = new THREE.HemisphereLight(0x8fa4d8, 0x8c8a88, 0);
  // Sunshine thrown back up by the ground: low, so it finds faces but not shadows on the dust.
  const bounce = new THREE.DirectionalLight(0xffffff, 0);
  bounce.position.set(-5, 0.9, 14);
  scene.add(earthshine, ambient, bounce);
  const nightBounce = new THREE.Color(0xa9c0f0), dayBounce = new THREE.Color(0xfff6ea);
  const sunDir = new THREE.Vector3(), light = new THREE.Vector3(), up = new THREE.Vector3(), across = new THREE.Vector3(), m = new THREE.Matrix4(), q = new THREE.Quaternion();

  return {
    scene, rocket: crew.rocket,
    sunAt: (turn, side, framing, out) => gardenSun(turn, LAT * side, moonView(framing).sky, out),
    update(o) {
      const { camera, framing, turn, side, time, still, ratio } = o, view = moonView(framing);
      const p = landingPose(o.down, view);
      camera.position.copy(p.position);
      camera.quaternion.copy(p.quaternion);
      gardenSun(turn, LAT * side, view.sky, sunDir);
      const h = sunDir.y;
      // Dark until the edge of the Sun is up, then day at once.
      const direct = smoothstep(h, -0.055, 0.005);

      sun.position.copy(camera.position).addScaledVector(sunDir, 950);
      sun.scale.setScalar(950 * Math.tan(SUN_RADIUS) * 5);
      sun.lookAt(camera.position);
      sunUniforms.bright.value = direct;
      stars.group.position.copy(camera.position);
      stars.group.rotation.z = -turn * side * 0.5;
      stars.set(1 - smoothstep(direct, 0.05, 0.8), still ? 0 : time, ratio);

      earthAt(side, framing, across);
      earthshine.position.copy(across).multiplyScalar(45);
      earth.globe.position.copy(camera.position).addScaledVector(across, AWAY);
      earth.air.position.copy(earth.globe.position);
      earthLight(turn, side, framing, light);
      earth.uniforms.sunDir.value.copy(light);
      earth.airUniforms.sunDir.value.copy(light);
      earth.airUniforms.centre.value.copy(earth.globe.position);
      // Turned as it really is at this moment at home, its north up from the Moon's north and down from its south.
      up.set(0, side, 0).addScaledVector(light, -side * light.y).normalize();
      m.makeBasis(light, up, across.crossVectors(light, up));
      earth.globe.quaternion.setFromRotationMatrix(m);
      earth.globe.quaternion.multiply(q.setFromRotationMatrix(spaceToGarden(o.homeTurn, home.lat, m).transpose())).multiply(homeTurned);

      const full = (1 - Math.cos(sunFromEarth(turn, framing))) / 2;
      earthshine.intensity = 0.55 * full * (1 - direct);
      ambient.intensity = lerp(0.35 + 0.25 * full, 0.42, direct);
      bounce.color.copy(nightBounce).lerp(dayBounce, direct);
      bounce.intensity = lerp(0.35 + 0.3 * full, 1.5, direct);
      sunlight.intensity = direct * 4.2;
      sunlight.position.copy(sunDir).multiplyScalar(45);
      HELMET_LIGHT.value = lerp(0.4, 1, direct);
      crew.update(o, p.rocketY, lerp(-0.15, 1, direct), 1 - direct);
      return { sunHeight: h };
    },
  };
}
