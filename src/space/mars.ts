/**
 * Standing on Mars: the garden's idea again, somewhere else. The Sun crosses the sky by the same maths
 * (garden/turning.ts), but it is smaller, the sky is dusty, and near the horizon its glow is blue.
 *
 * True: the Sun is about two thirds as wide as from Earth; dust makes the daytime sky butterscotch and
 * the light round a low Sun blue; Earth can be a bright morning star. Squeezed: the Sun's path, as in
 * the garden, and the Sun's size against life, by the same amount as in the garden.
 */
import * as THREE from 'three';
import { HELMET_LIGHT, makeRover, randomiser } from '../garden/models';
import { createStars, type SkyMaps } from '../garden/sky';
import { gardenSun } from '../garden/turning';
import { grit, landingPose, makeCrew, makeLand, makeSunlight, rough, scatterRocks, type Ground } from './ground';

const { smoothstep, lerp } = THREE.MathUtils;

/** The garden draws the Sun 3.3 degrees in radius. From Mars it looks two thirds of that. */
const SUN_RADIUS = 3.3 * 0.66 * THREE.MathUtils.DEG2RAD;

/** A little north, or south, of the middle of Mars: the child's own side, so the Sun crosses the way it does at home. */
const LAT = 18;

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

export function createMars(maps: SkyMaps): Ground {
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
  const grain = grit(SIZE, (x, y) => {
    // Tiles because the noise is read round two circles.
    const a = (x / SIZE) * Math.PI * 2, b = (y / SIZE) * Math.PI * 2;
    const n = rough(Math.cos(a) * 5 + Math.sin(b) * 4 + 20, Math.sin(a) * 5 + Math.cos(b) * 4 + 20) * 0.5 + rand() * 0.22 + (rand() > 0.985 ? -0.25 : 0);
    return 168 + n * 110;
  });
  const sand = new THREE.Color(0xc4713f), pale = new THREE.Color(0xd99a66), basalt = new THREE.Color(0x6e3a28);
  scene.add(makeLand(height, (c, x, y, z) => {
    c.copy(sand).lerp(pale, smoothstep(rough(x * 0.08 + 3, z * 0.08), 0.42, 0.68));
    c.lerp(basalt, smoothstep(rough(x * 0.045, z * 0.045 + 8), 0.55, 0.72) * 0.75);
    if (y > 4) c.lerp(pale, 0.35 + 0.35 * Math.sin(y * 1.9)).lerp(basalt, 0.22);
  }, new THREE.MeshStandardMaterial({ vertexColors: true, map: grain, bumpMap: grain, bumpScale: 1.6, roughness: 1 })));
  scene.add(...scatterRocks({
    rand, height, each: 150, material: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 }),
    tint: (c, r) => c.set(0x9c5638).offsetHSL((r() - 0.5) * 0.02, -r() * 0.25, (r() - 0.5) * 0.14),
  }));

  /* --- Who is here ------------------------------------------------------------------------------ */
  const rover = makeRover();
  rover.group.position.set(-3.1, height(-3.1, -0.8), -0.8);
  rover.group.rotation.y = -0.38;
  rover.group.scale.setScalar(1.12);
  scene.add(rover.group);
  const crew = makeCrew(scene, height, rand, new THREE.Color(0xd99a66), 1);

  /* --- Light ------------------------------------------------------------------------------------ */
  const sunlight = makeSunlight(scene);
  const ambient = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
  const fill = new THREE.DirectionalLight(0xffe2c8, 0);
  fill.position.set(-4, 7, 14);
  scene.add(ambient, fill);
  const night = { sky: new THREE.Color(0x4a4f86), ground: new THREE.Color(0x3a2024), fog: new THREE.Color(0x0d090c) };
  const dawnTint = { sky: new THREE.Color(0x9a94b8), ground: new THREE.Color(0x7a4632), fog: new THREE.Color(0x5a3226) };
  const dayTint = { sky: new THREE.Color(0xf0c8a0), ground: new THREE.Color(0xb06a42), fog: new THREE.Color(0xd99a68) };
  const lowSun = new THREE.Color(0xd8e4ff), highSun = new THREE.Color(0xffe9cf);
  const sunDir = skyUniforms.sunDir.value, aim = new THREE.Vector3();

  return {
    scene, rocket: crew.rocket, friends: [...crew.friends, { group: rover.group, voice: 'rover' }],
    sunAt: (turn, side, framing, out) => gardenSun(turn, LAT * side, framing.sky, out),
    update(o) {
      const { camera, framing, turn, side, time, still, ratio } = o, lat = LAT * side;
      const p = landingPose(o.down, framing);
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
      stars.group.rotation.z = -turn * side * 0.5;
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

      crew.update(o, p.rocketY, lightness, 1 - direct);
      // The rover looks round to the Sun, or at its visitors in the dark.
      const look = Math.atan2(-sunDir.z, sunDir.x) - rover.group.rotation.y;
      const visitors = -0.75;
      rover.head.rotation.y = lerp(visitors, THREE.MathUtils.clamp(look, 0.1, 2.9), smoothstep(h, -0.05, 0.12));
      return { sunHeight: h };
    },
  };
}
