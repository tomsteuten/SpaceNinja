/**
 * The solar system scene: worlds, moons, rings, orbits, the Sun and the stars.
 *
 * The Sun is at the origin and the planets go round in the x-z plane, anticlockwise seen from the
 * north (+y), as they really do; here they stay still, or a child could not tap them. One Earth radius is `UNIT` long, the same as in the garden, so the
 * launch can hand over from one scene to the other without anything moving.
 */
import * as THREE from 'three';
import { Line2 } from 'three/examples/jsm/lines/Line2.js';
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import type { Home } from '../garden/homes';
import { createEarth, createStars, createSun, homeUp, sunInSpace, type SkyMaps } from '../garden/sky';
import { EARTH_R as UNIT, spaceToGarden } from '../garden/turning';
import { daySeconds, isNear, mapSize, MOON_ON_MAP, moonSeconds, reach, RINGS, shownSize, WORLDS, worldOf, type World } from './worlds';
import ringUrl from './maps/saturn-rings.png';

const { DEG2RAD, lerp, smoothstep } = THREE.MathUtils;
const TAU = Math.PI * 2;
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);

const files = import.meta.glob('./maps/*.jpg', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
export const mapUrl = (id: string, small = false) => files[`./maps/${id}${small ? '-small' : ''}.jpg`];

const SURFACE_VERTEX = /* glsl */ `
  varying vec3 vWorld; varying vec3 vN; varying vec2 vUv;
  void main() {
    vUv = uv;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    // Correct for squashed worlds too: the inverse transpose of the model matrix.
    vN = normalize(transpose(inverse(mat3(modelMatrix))) * normal);
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;

export interface Body {
  world: World;
  /** Moves and grows; its children lean and spin. */
  group: THREE.Group;
  /** Current radius, in scene units. */
  radius: number;
  /** Radius including rings, when seen up close. */
  viewRadius: number;
  position: THREE.Vector3;
}

export interface System {
  scene: THREE.Scene;
  bodies: Map<string, Body>;
  /** From space's Earth frame (north +y, Sun +x; see turning.ts) into this scene. */
  earthFrame(out?: THREE.Quaternion): THREE.Quaternion;
  /** Fetch the sharp map for a world, and let go of any not used lately. */
  sharpen(id: string): void;
  /** Turn a world's best side to where the camera will be in a few seconds. */
  face(id: string, yaw: number, seconds: number): void;
  /** Where a world is when we are beside it. On the map our Moon stands further from Earth, and still. */
  placeOf(id: string, moons: number): THREE.Vector3;
  /** The world under a ray, allowing generous fingers. */
  pick(ray: THREE.Ray, camera: THREE.PerspectiveCamera): string | null;
  update(o: {
    camera: THREE.PerspectiveCamera;
    /** The garden's turn: drives Earth. */
    turn: number;
    /** 0 beside a world, 1 looking at the whole map. */
    map: number;
    /** Only the near planets are on the map, so half a stranger does not show at its edge. */
    few: boolean;
    /** 0 on the close map, 1 on the one of every world, which has no room for our Moon. */
    farness: number;
    /** 0 to 1: how much of everything but Earth has appeared since the launch. */
    shown: number;
    time: number;
    /** Seconds the moons have been going round. */
    moons: number;
    dt: number; ratio: number; size: THREE.Vector2;
    /** The world visited, and the one being left. Every other planet is just a dot in the sky. */
    focus: string | null; leaving: string | null;
    /** Where the Sun is drawn on the way to or from Earth, where it is shown nearer than it is on the map. */
    sunAt?: { position: THREE.Vector3; radius: number } | null;
  }): void;
}

export function createSystem(home: Home, maps: SkyMaps): System {
  const scene = new THREE.Scene();
  const bodies = new Map<string, Body>();
  const loader = new THREE.TextureLoader();
  const fetchMap = (url: string, then?: (t: THREE.Texture) => void) => {
    const t = loader.load(url, then);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.anisotropy = 8;
    return t;
  };

  /* --- Worlds --------------------------------------------------------------------------------- */
  const sphere = new THREE.SphereGeometry(1, 96, 64);
  interface Made extends Body { axis: THREE.Group; globe: THREE.Object3D; near: number; small?: THREE.Texture; sharp?: THREE.Texture | undefined; uniforms?: Record<string, THREE.IUniform>; ring?: THREE.Mesh; used: number }
  const made = new Map<string, Made>();
  const earth = createEarth(maps);
  const sun = createSun(maps), sunFaces = new THREE.Quaternion();

  const surface = (w: World) => {
    const uniforms = {
      map: { value: fetchMap(mapUrl(w.id, true)!) as THREE.Texture },
      sun: { value: new THREE.Vector3() }, fill: { value: 0 },
      air: { value: new THREE.Color(w.air ?? 0) }, haze: { value: w.haze ?? 0 },
      ringNormal: { value: new THREE.Vector3(0, 1, 0) }, ringSize: { value: new THREE.Vector2() },
      centre: { value: new THREE.Vector3() }, ringMap: { value: null as THREE.Texture | null },
    };
    const material = new THREE.ShaderMaterial({
      uniforms, vertexShader: SURFACE_VERTEX, defines: w.rings === 'saturn' ? { RINGED: '' } : {},
      fragmentShader: /* glsl */ `
        uniform sampler2D map; uniform vec3 sun, air; uniform float fill, haze;
        uniform vec3 ringNormal, centre; uniform vec2 ringSize;
        #ifdef RINGED
        uniform sampler2D ringMap;
        #endif
        varying vec3 vWorld; varying vec3 vN; varying vec2 vUv;
        void main() {
          vec3 n = normalize(vN), v = normalize(cameraPosition - vWorld), l = normalize(sun - vWorld);
          float mu = dot(n, l);
          // Air carries a little light past the edge of day; bare rock goes dark at once.
          float soft = 0.03 + haze * 0.30;
          float day = smoothstep(-soft, soft + 0.06, mu) * (0.30 + 0.70 * max(mu, 0.0));
          #ifdef RINGED
          float t = dot(centre - vWorld, ringNormal) / dot(l, ringNormal);
          if (t > 0.0) {
            float r = length(vWorld + l * t - centre);
            float u = (r - ringSize.x) / (ringSize.y - ringSize.x);
            if (u > 0.0 && u < 1.0) day *= 1.0 - 0.72 * texture2D(ringMap, vec2(u, 0.5)).a;
          }
          #endif
          vec3 ground = texture2D(map, vUv).rgb;
          float edge = 1.0 - max(dot(n, v), 0.0);
          ground = mix(ground, air, haze * (0.12 + 0.75 * pow(edge, 2.2)));
          vec3 warm = mix(vec3(1.0, 0.72, 0.5), vec3(1.0), smoothstep(0.0, 0.25 + haze, mu + haze * 0.2));
          vec3 colour = ground * (day * mix(vec3(1.0), warm, step(0.001, haze)) * 1.8 + vec3(0.016, 0.02, 0.034) + fill);
          colour += air * haze * pow(edge, 4.0) * smoothstep(-0.25, 0.35, mu) * 0.7;
          gl_FragColor = vec4(colour, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    return { material, uniforms };
  };

  const ringTexture = loader.load(ringUrl);
  ringTexture.colorSpace = THREE.SRGBColorSpace;
  const ringUniforms: Record<string, THREE.IUniform>[] = [];
  const makeRing = (kind: NonNullable<World['rings']>) => {
    const { inner, outer } = RINGS[kind];
    const g = new THREE.RingGeometry(inner, outer, 160, 1);
    const p = g.attributes.position as THREE.BufferAttribute, uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (Math.hypot(p.getX(i), p.getY(i)) - inner) / (outer - inner), 0.5);
    g.rotateX(-Math.PI / 2);
    const uniforms = { map: { value: ringTexture }, sun: { value: new THREE.Vector3() }, centre: { value: new THREE.Vector3() }, ball: { value: 1 }, fill: { value: 0 }, alpha: { value: 1 } };
    ringUniforms.push(uniforms);
    const thin = kind !== 'saturn';
    const ring = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms, transparent: true, side: THREE.DoubleSide, depthWrite: false, vertexShader: SURFACE_VERTEX,
      defines: thin ? { THIN: '' } : {},
      fragmentShader: /* glsl */ `
        uniform sampler2D map; uniform vec3 sun, centre; uniform float ball, fill, alpha;
        varying vec3 vWorld; varying vec3 vN; varying vec2 vUv;
        void main() {
          #ifdef THIN
          float soft = fwidth(vUv.x) * 1.5;
          float lines = max(smoothstep(0.05 + soft, 0.0, abs(vUv.x - 0.9)), 0.5 * max(smoothstep(0.03 + soft, 0.0, abs(vUv.x - 0.55)), smoothstep(0.03 + soft, 0.0, abs(vUv.x - 0.25)))) / (1.0 + soft * 12.0);
          vec4 ice = vec4(vec3(0.62, 0.66, 0.70), lines * 0.55);
          #else
          vec4 ice = texture2D(map, vec2(vUv.x, 0.5));
          #endif
          // The planet's shadow falls across its rings.
          vec3 l = normalize(sun - vWorld), c = centre - vWorld;
          float along = dot(c, l);
          float miss = sqrt(max(dot(c, c) - along * along, 0.0));
          float lit = along > 0.0 ? smoothstep(ball * 0.93, ball * 1.03, miss) : 1.0;
          gl_FragColor = vec4(ice.rgb * (lit * 1.5 + 0.08 + fill), ice.a * alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    ring.renderOrder = 3;
    return { ring, uniforms };
  };

  for (const w of WORLDS) {
    const group = new THREE.Group(), axis = new THREE.Group();
    group.add(axis);
    let globe: THREE.Object3D, uniforms: Record<string, THREE.IUniform> | undefined, ring: THREE.Mesh | undefined;
    if (w.id === 'sun') globe = sun.group;
    else if (w.id === 'earth') globe = earth.globe;
    else {
      const s = surface(w);
      uniforms = s.uniforms;
      globe = new THREE.Mesh(sphere, s.material);
      if (w.id === 'moon') s.material.transparent = true; // it is solid, but has to be drawn after Earth's air when in front of it
      if (w.shape) globe.scale.set(...w.shape);
    }
    // North leans over towards a compass point of the picture.
    const to = (w.towards ?? 0) * DEG2RAD;
    axis.quaternion.setFromAxisAngle(new THREE.Vector3(Math.sin(to), 0, -Math.cos(to)).normalize(), w.lean * DEG2RAD);
    if (w.id === 'sun') { group.remove(axis); scene.add(sun.group); } else axis.add(globe);
    if (w.rings) {
      const r = makeRing(w.rings);
      ring = r.ring;
      axis.add(ring);
      uniforms!.ringMap!.value = ringTexture;
    }
    scene.add(group);
    const size = shownSize(w) * UNIT;
    const body: Made = { world: w, group, axis, globe, radius: size, viewRadius: size * reach(w), position: group.position, near: w.id === 'earth' ? 1 : 0.06, used: 0, ...(uniforms ? { uniforms, small: uniforms.map!.value as THREE.Texture } : {}), ...(ring ? { ring } : {}) };
    made.set(w.id, body);
    bodies.set(w.id, body);
  }
  // Earth's air is drawn in world axes, over the globe.
  scene.add(earth.air);
  const stars = createStars(maps, 900 * UNIT, 2.6);
  scene.add(stars.group);

  /* --- Orbits --------------------------------------------------------------------------------- */
  const circle = (n: number) => {
    const pts: number[] = [];
    for (let i = 0; i <= n; i++) pts.push(Math.cos((i / n) * TAU), 0, -Math.sin((i / n) * TAU));
    return new LineGeometry().setPositions(pts);
  };
  const wide = circle(256);
  const orbits: { line: Line2; material: LineMaterial; body: Made }[] = [];
  for (const body of made.values()) {
    if (!body.world.orbit) continue;
    const material = new LineMaterial({ linewidth: 2, transparent: true, depthWrite: false,
      // The brighter of line and sky, so the joints between segments do not show as dots.
      blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, fog: false, toneMapped: false });
    const line = new Line2(wide, material);
    line.frustumCulled = false;
    line.renderOrder = 1;
    scene.add(line);
    orbits.push({ line, material, body });
  }

  /* --- Moving ----------------------------------------------------------------------------------- */
  const frame = new THREE.Quaternion(), q = new THREE.Quaternion(), m = new THREE.Matrix4();
  const homeTurn = homeUp(home);
  const toSun = new THREE.Vector3(), v = new THREE.Vector3();
  const place = (w: World, moonTime: number, out: THREE.Vector3) => {
    if (!w.orbit) return out.set(0, 0, 0);
    if (!w.parent) {
      const a = w.at * DEG2RAD;
      return out.set(Math.cos(a), 0, -Math.sin(a)).multiplyScalar(w.orbit * UNIT);
    }
    const parent = made.get(w.parent)!;
    const a = w.at * DEG2RAD + (moonTime / moonSeconds(w.year)) * TAU;
    out.set(Math.cos(a), 0, -Math.sin(a)).multiplyScalar(w.orbit * shownSize(parent.world) * UNIT);
    // Moons go round their planet's middle, so they lean with it. Our Moon nearly follows the planets instead.
    if (w.id !== 'moon') out.applyQuaternion(parent.axis.quaternion);
    return out;
  };

  const earthFrame = (out = new THREE.Quaternion()) => {
    toSun.copy(made.get('earth')!.position).negate().normalize();
    // Earth leans sideways-on to the Sun, as it does in March and September, when day and night are equal.
    m.makeBasis(toSun, Y, new THREE.Vector3().crossVectors(toSun, Y));
    return out.setFromRotationMatrix(m).multiply(q.setFromAxisAngle(X, worldOf('earth').lean * DEG2RAD));
  };

  for (const b of made.values()) if (!b.world.parent) place(b.world, 0, b.position);

  let clock = 0, mapped = false;
  const system: System = {
    scene, bodies, earthFrame,

    placeOf(id, moons) {
      const w = made.get(id)!.world, at = place(w, moons, new THREE.Vector3());
      return w.parent ? at.add(place(made.get(w.parent)!.world, moons, new THREE.Vector3())) : at;
    },

    face(id, yaw, seconds) {
      const body = made.get(id)!, w = body.world;
      if (!w.day || !w.orbit || id === 'earth') return;
      const sunward = Math.atan2(body.position.z, -body.position.x);
      body.globe.rotation.y = sunward + (yaw * 0.7 - (w.face ?? 0)) * DEG2RAD - (seconds / daySeconds(w.day)) * TAU;
    },

    sharpen(id) {
      const body = made.get(id);
      const url = mapUrl(id);
      clock += 1;
      if (!body?.uniforms || !url) return;
      body.used = clock;
      if (!body.sharp) {
        const uniforms = body.uniforms;
        body.sharp = fetchMap(url, (t) => { if (body.sharp === t) uniforms.map!.value = t; });
      }
      // A phone cannot hold every sharp map at once.
      const held = [...made.values()].filter((b) => b.sharp).sort((a, b) => b.used - a.used);
      for (const old of held.slice(7)) {
        old.uniforms!.map!.value = old.small!;
        old.sharp!.dispose();
        old.sharp = undefined;
      }
    },

    pick(ray, camera) {
      let best: string | null = null, score = 1;
      const pixel = Math.tan((camera.fov * DEG2RAD) / 2) / (innerHeight / 2);
      for (const body of made.values()) {
        // Beside a world the other planets are only dots, not places to tap by accident.
        if (!body.group.visible || (body.near < 0.5 && !mapped)) continue;
        const depth = v.copy(body.position).sub(ray.origin).dot(ray.direction);
        if (depth <= 0) continue;
        const gap = ray.distanceToPoint(body.position) - body.radius;
        // 1 is the limit of a fingertip; anything actually touched counts as nearest first.
        const s = gap <= 0 ? -1 / depth : gap / (depth * pixel * 34);
        if (s < score) { score = s; best = body.world.id; }
      }
      return best;
    },

    update({ camera, turn, map, few, farness, shown, time, moons, dt, ratio, size, focus, leaving, sunAt = null }) {
      mapped = map > 0.5;
      const near = focus ? made.get(focus)!.world : null;
      const familyOf = (id: string | null) => (id ? made.get(id)!.world.parent ?? id : null);
      const family = familyOf(focus) ?? familyOf(leaving), other = familyOf(leaving);
      const settle = dt > 0 ? 1 - Math.exp(-dt * 3) : 1;
      for (const body of made.values()) {
        const w = body.world;
        place(w, moons, body.position);
        const ours = w.id === 'moon' ? 1 - farness : 0; // our Moon is on the close map
        // To the right of Earth on the screen, whichever way up the map is.
        if (ours) body.position.lerp(v.set(...MOON_ON_MAP[camera.aspect < 0.95 ? 'tall' : 'wide']).multiplyScalar(UNIT), smoothstep(map, 0, 1));
        if (w.parent) body.position.add(made.get(w.parent)!.position);
        const appear = w.id === 'earth' || w.id === 'sun' ? 1 : shown;
        const mine = (w.parent ?? w.id) === family, his = (w.parent ?? w.id) === other;
        // Where it is going appears at once; what is left behind shrinks to a dot.
        body.near = mine || his || w.id === 'sun' ? (mine ? Math.max(body.near, 0.5) : body.near) + (1 - body.near) * settle : lerp(body.near, w.parent ? 0 : 0.06, settle);
        if (dt === 0) body.near = mine || w.id === 'sun' ? 1 : w.parent ? 0 : 0.06;
        const there = w.parent ? lerp(body.near, ours, smoothstep(map, 0.05, 0.6)) : lerp(body.near, 1, smoothstep(map, 0, 0.5));
        body.radius = lerp(shownSize(w), w.parent && w.id !== 'moon' ? shownSize(w) : mapSize(w), map) * UNIT * Math.max(appear * there, 1e-4);
        body.group.visible = appear * there > 0.001 && !(few && !isNear(w));
        body.group.scale.setScalar(body.radius);
        if (w.id === 'sun') { sun.group.scale.setScalar(sunAt?.radius ?? body.radius); if (sunAt) sun.group.position.copy(sunAt.position); else sun.group.position.set(0, 0, 0); continue; }
        if (w.id === 'earth') { earth.uniforms.fill.value = map * 0.4; continue; }

        if (w.parent) {
          // One face always looks at the planet.
          v.copy(made.get(w.parent)!.position).sub(body.position);
          body.globe.rotation.y = Math.atan2(-v.z, v.x);
          if (w.id === 'moon') body.globe.renderOrder = camera.position.distanceTo(body.position) < camera.position.distanceTo(made.get('earth')!.position) ? earth.air.renderOrder + 1 : 0;
        } else body.globe.rotation.y += (dt / daySeconds(w.day)) * TAU;
        const u = body.uniforms!;
        u.fill!.value = map * 0.4;
        if (body.ring) {
          (u.ringNormal!.value as THREE.Vector3).copy(Y).applyQuaternion(body.axis.quaternion);
          (u.centre!.value as THREE.Vector3).copy(body.position);
          const r = RINGS[w.rings!];
          (u.ringSize!.value as THREE.Vector2).set(r.inner, r.outer).multiplyScalar(body.radius);
          const ru = (body.ring.material as THREE.ShaderMaterial).uniforms;
          (ru.centre!.value as THREE.Vector3).copy(body.position);
          ru.ball!.value = body.radius;
          ru.fill!.value = map * 0.3;
          ru.alpha!.value = w.rings === 'saturn' ? 1 : 1 - map;
        }
      }

      // Earth: exactly the garden's Earth, turned by the garden's own number.
      const e = made.get('earth')!;
      earthFrame(frame);
      e.axis.quaternion.copy(frame);
      spaceToGarden(turn, home.lat, m).transpose();
      e.globe.quaternion.setFromRotationMatrix(m).multiply(homeTurn);
      e.globe.scale.setScalar(0.9988);
      earth.uniforms.sunDir.value.copy(e.position).negate().normalize();
      earth.air.position.copy(e.position);
      earth.air.scale.setScalar(e.radius);
      const a = earth.airUniforms;
      a.sunDir.value.copy(earth.uniforms.sunDir.value);
      a.centre.value.copy(e.position);
      a.radius.value = e.radius;
      a.deep.value = e.radius * 0.009;
      a.power.value = 5.5; a.thick.value = 1; a.nightBlue.value = 0.1; a.ember.value = 0;

      for (const { line, material, body } of orbits) {
        const w = body.world;
        let show: number;
        if (w.parent) {
          const parent = made.get(w.parent)!;
          line.position.copy(parent.position);
          line.quaternion.copy(w.id === 'moon' ? q.identity() : parent.axis.quaternion);
          line.scale.setScalar(v.copy(body.position).sub(parent.position).length());
          show = Math.max(w.parent === family && near && !near.parent ? (1 - smoothstep(map, 0, 0.4)) * 0.4 : 0, w.id === 'moon' ? smoothstep(map, 0.35, 0.9) * (1 - farness) * 0.45 : 0);
        } else {
          line.scale.setScalar(w.orbit * UNIT);
          show = smoothstep(map, 0.35, 0.9) * 0.7;
        }
        material.color.setRGB(0.27, 0.38, 0.79).multiplyScalar(show * shown);
        line.visible = show * shown > 0.005;
        material.resolution.copy(size);
        material.linewidth = 1.6 * ratio;
      }

      stars.group.position.copy(camera.position);
      stars.set(1, time, ratio);
      sun.set({ camera, faces: sunInSpace(camera, sunFaces), low: 0, space: 1, glow: 0.9 });
    },
  };
  return system;
}
