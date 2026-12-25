import { existsSync, readFileSync } from 'node:fs';
import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { ROCKET_SPOT } from '../garden/garden';
import { frameFor } from '../garden/journey';
import { gardenSun, turnAt } from '../garden/turning';
import { landingPose } from './ground';
import { LANDINGS } from './landings';
import { measured, farSize, unpack } from './moonLand';
import { EARTH_RADIUS, earthAt, earthLight, moonView, SUN_RADIUS, sunFromEarth } from './moon';
import type { Body } from './system';
import { between, clearOf, eyeOf, FIRST, firstView, FOV, MAP_LOOK, mapShot, round, worldShot, type Room, type Shot } from './view';
import { daySeconds, EARTH_DAY, isNear, mapSize, MOON_MET, MOON_ON_MAP, moonsOf, PLANETS, reach, shownSize, WORLDS, worldOf, yearLine } from './worlds';

const ROOMS: Room[] = [
  { width: 390, height: 844, clearHeight: 624, raise: 90 },
  { width: 1024, height: 768, clearHeight: 600, raise: 0 },
  { width: 844, height: 390, clearHeight: 282, raise: 10 },
];
function bodyOf(id: string): Body {
  const world = worldOf(id), a = (world.at * Math.PI) / 180;
  const position = new Vector3(Math.cos(a), 0, -Math.sin(a)).multiplyScalar(world.orbit * 1000);
  const radius = shownSize(world) * 1000;
  return { world, group: null!, radius, viewRadius: radius * reach(world), position };
}
function lensFor(shot: Shot, room: Room) {
  const camera = new PerspectiveCamera(FOV, room.width / room.height, 10, 1e7);
  camera.position.copy(eyeOf(shot));
  camera.quaternion.copy(shot.quaternion);
  camera.updateMatrixWorld();
  return camera;
}

describe('the worlds', () => {
  it('are all here, in order from the Sun, each with a map', () => {
    expect(PLANETS.map((w) => w.id)).toEqual(['sun', 'mercury', 'venus', 'earth', 'mars', 'ceres', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto', 'haumea', 'makemake', 'eris']);
    for (let i = 1; i < PLANETS.length; i++) {
      expect(PLANETS[i]!.orbit).toBeGreaterThan(PLANETS[i - 1]!.orbit);
      expect(PLANETS[i]!.year).toBeGreaterThan(PLANETS[i - 1]!.year);
    }
    for (const w of WORLDS) {
      if (w.id === 'earth') continue; // drawn by garden/sky.ts from its own maps
      expect(existsSync(new URL(`./maps/${w.id}-small.jpg`, import.meta.url)), w.id).toBe(true);
      expect(existsSync(new URL(`./maps/${w.id}.jpg`, import.meta.url)), w.id).toBe(true);
    }
  });

  it('keep their real order of size, close up and on the map', () => {
    const bySize = WORLDS.filter((w) => w.id !== 'sun').sort((a, b) => a.size - b.size);
    for (let i = 1; i < bySize.length; i++) {
      expect(shownSize(bySize[i]!)).toBeGreaterThanOrEqual(shownSize(bySize[i - 1]!));
      expect(mapSize(bySize[i]!)).toBeGreaterThanOrEqual(mapSize(bySize[i - 1]!));
    }
  });

  it('spin the right way, and faster worlds faster', () => {
    expect(daySeconds(24)).toBe(EARTH_DAY);
    expect(daySeconds(worldOf('venus').day)).toBeLessThan(0);
    expect(daySeconds(worldOf('uranus').day)).toBeLessThan(0);
    expect(daySeconds(worldOf('jupiter').day)).toBeLessThan(EARTH_DAY);
  });

  it('have years said in birthdays, and true', () => {
    expect(yearLine(worldOf('mercury'))).toContain('four birthdays');
    expect(yearLine(worldOf('venus'))).toContain('sooner');
    expect(yearLine(worldOf('mars'))).toContain('almost two years');
    expect(yearLine(worldOf('jupiter'))).toContain('about 12 years');
    expect(yearLine(worldOf('neptune'))).toContain('about 165 years');
  });

  it('never touch: moons clear their planet and rings, planets clear each other', () => {
    for (const p of PLANETS) {
      const moons = moonsOf(p.id);
      for (const m of moons) expect(m.orbit * shownSize(p) - shownSize(m), m.id).toBeGreaterThan(shownSize(p) * (p.id === 'saturn' ? 2.27 : 1.2));
    }
    for (let i = 1; i < PLANETS.length; i++) {
      const a = PLANETS[i - 1]!, b = PLANETS[i]!;
      expect(b.orbit - a.orbit, `${a.id} and ${b.id}`).toBeGreaterThan(Math.max(0, mapSize(a) + mapSize(b)) * 0.7);
    }
  });
});

describe('the camera in space', () => {
  it('fits every world on every screen', () => {
    for (const room of ROOMS) for (const w of WORLDS) {
      const body = bodyOf(w.id), shot = worldShot(body, FIRST, room), camera = lensFor(shot, room);
      const edge = new Vector3(body.viewRadius, 0, 0).applyQuaternion(shot.quaternion).add(body.position).project(camera);
      expect(edge.x, w.id).toBeLessThan(0.95);
      expect(edge.x * room.width, w.id).toBeGreaterThan(room.clearHeight * 0.2);
      expect(eyeOf(shot).distanceTo(body.position)).toBeGreaterThan(body.radius * 2);
    }
  });

  it('keeps every moon of a visited planet in the picture, so it can be tapped', () => {
    for (const room of ROOMS) for (const p of PLANETS) {
      const body = bodyOf(p.id), camera = lensFor(worldShot(body, { ...FIRST, pitch: p.from ?? FIRST.pitch }, room), room);
      for (const m of moonsOf(p.id)) for (let a = 0; a < 360; a += 10) {
        const lean = ((m.id === 'moon' ? 0 : p.lean) * Math.PI) / 180, t = (a * Math.PI) / 180, r = m.orbit * body.radius;
        const at = new Vector3(Math.cos(t) * r, 0, Math.sin(t) * r).applyAxisAngle(new Vector3(0, 0, 1), lean).add(body.position).project(camera);
        expect(Math.abs(at.x), `${m.id} at ${a}`).toBeLessThan(1);
        expect(Math.abs(at.y), `${m.id} at ${a}`).toBeLessThan(1);
      }
    }
  });

  it('is never inside or behind the planet when it arrives beside a moon', () => {
    for (const room of ROOMS) for (const w of WORLDS.filter((o) => o.parent)) for (let a = 0; a < 360; a += 5) {
      const planet = bodyOf(w.parent!), moon = bodyOf(w.id), t = (a * Math.PI) / 180;
      const lean = w.id === 'moon' ? 0 : (planet.world.lean * Math.PI) / 180, towards = ((planet.world.towards ?? 0) * Math.PI) / 180;
      moon.position.set(Math.cos(t), 0, -Math.sin(t)).multiplyScalar(w.orbit * planet.radius).applyAxisAngle(new Vector3(Math.sin(towards), 0, -Math.cos(towards)), lean).add(planet.position);
      expect(clearOf(planet, worldShot(moon, firstView(moon, planet, room), room)), `${w.id} at ${a}`).toBe(true);
    }
  });

  it('never flies through the planet on the way to a moon or back, from either side', () => {
    for (const room of ROOMS) for (const w of WORLDS.filter((o) => o.parent)) for (const yaw of [72, -72, 150]) for (let a = 0; a < 360; a += 15) {
      const planet = bodyOf(w.parent!), moon = bodyOf(w.id), t = (a * Math.PI) / 180;
      const lean = w.id === 'moon' ? 0 : (planet.world.lean * Math.PI) / 180, towards = ((planet.world.towards ?? 0) * Math.PI) / 180;
      moon.position.set(Math.cos(t), 0, -Math.sin(t)).multiplyScalar(w.orbit * planet.radius).applyAxisAngle(new Vector3(Math.sin(towards), 0, -Math.cos(towards)), lean).add(planet.position);
      const there = worldShot(moon, firstView(moon, planet, room, yaw), room), here = worldShot(planet, { yaw, pitch: 20, zoom: 1 }, room);
      let fromPlanet = Infinity, fromMoon = Infinity;
      for (const [from, to] of [[here, there], [there, here]] as const) for (let i = 0; i <= 40; i++) {
        const eye = eyeOf(round(from, to, i / 40, planet.position));
        fromPlanet = Math.min(fromPlanet, eye.distanceTo(planet.position) / planet.radius);
        fromMoon = Math.min(fromMoon, eye.distanceTo(moon.position) / moon.radius);
      }
      expect(fromPlanet, `${w.id} at ${a}`).toBeGreaterThan(1.1);
      expect(fromMoon, `${w.id} at ${a}`).toBeGreaterThan(1.5);
    }
  });

  it('meets our Moon from the side we are on already', () => {
    const planet = bodyOf('earth'), moon = bodyOf('moon');
    moon.position.copy(planet.position).multiplyScalar(1 + (2.2 * planet.radius) / planet.position.length()); // full, out beyond Earth
    for (const room of ROOMS) for (const side of [1, -1]) expect(Math.sign(firstView(moon, planet, room, 72 * side).yaw)).toBe(side);
  });

  it('fits the whole system on every screen', () => {
    for (const room of ROOMS) {
      const camera = lensFor(mapShot(MAP_LOOK, room, true), room);
      for (const w of PLANETS) {
        const at = bodyOf(w.id).position.clone().project(camera);
        expect(Math.abs(at.x), w.id).toBeLessThan(0.99);
        expect(Math.abs(at.y) * room.height, w.id).toBeLessThan(room.clearHeight);
      }
    }
  });

  it('starts close in, with the near planets big enough for small fingers', () => {
    expect(PLANETS.filter(isNear).map((w) => w.id)).toEqual(['sun', 'mercury', 'venus', 'earth', 'mars']);
    for (const room of ROOMS) {
      const shot = mapShot(MAP_LOOK, room, false), camera = lensFor(shot, room);
      for (const w of PLANETS.filter(isNear)) {
        const body = bodyOf(w.id), at = body.position.clone().project(camera);
        const edge = new Vector3(mapSize(w) * 1000, 0, 0).applyQuaternion(shot.quaternion).add(body.position).project(camera);
        expect((edge.x - at.x) * room.width, `${w.id} on ${room.width}`).toBeGreaterThan(38); // pixels across
        expect(Math.abs(at.x), w.id).toBeLessThan(0.95);
        expect(Math.abs(at.y) * room.height, w.id).toBeLessThan(room.clearHeight);
      }
    }
  });

  it('flies from the map to the Moon and back past Earth, not through it, for as long as anyone would stay', () => {
    const earth = bodyOf('earth'), smooth = (k: number, a: number, b: number) => { const t = Math.min(1, Math.max(0, (k - a) / (b - a))); return t * t * (3 - 2 * t); };
    for (const room of ROOMS) for (let phase = MOON_MET; phase < 240; phase += 5) {
      const a = (phase * Math.PI) / 180, orbit = new Vector3(Math.cos(a), 0, -Math.sin(a)).multiplyScalar(2200);
      const there: Body = { ...bodyOf('moon'), position: orbit.clone().add(earth.position) };
      const look = firstView(there, earth, room), map = mapShot(MAP_LOOK, room, false);
      for (const out of [true, false]) for (let k = 0; k <= 1; k += 0.01) {
        const mapness = out ? 1 - smooth(k, 0.1, 0.9) : smooth(k, 0.1, 0.9);
        const position = orbit.clone().lerp(new Vector3(...MOON_ON_MAP[room.width < room.height ? 'tall' : 'wide']).multiplyScalar(1000), smooth(mapness, 0, 1)).add(earth.position);
        const moon = worldShot({ ...there, position }, look, room), eye = eyeOf(out ? between(map, moon, k) : between(worldShot(there, look, room), map, k));
        const grown = (id: string) => (shownSize(worldOf(id)) * (1 - mapness) + mapSize(worldOf(id)) * mapness) * 1000;
        expect(eye.distanceTo(earth.position) / grown('earth'), `${room.width}, Moon at ${phase}, ${out ? 'to' : 'from'} it, ${k}`).toBeGreaterThan(1.1);
        expect(eye.distanceTo(position) / grown('moon'), `${room.width}, Moon at ${phase}, ${out ? 'to' : 'from'} it, ${k}`).toBeGreaterThan(1.1);
      }
    }
  });

  it('flies between any two worlds without a jump', () => {
    const room = ROOMS[0]!;
    const shots = [mapShot(MAP_LOOK, room, false), mapShot(MAP_LOOK, room, true), ...['earth', 'mars', 'saturn', 'eris', 'sun'].map((id) => worldShot(bodyOf(id), FIRST, room))];
    for (const a of shots) for (const b of shots) {
      let before = between(a, b, 0);
      for (let i = 1; i <= 300; i++) {
        const now = between(a, b, i / 300);
        expect(Math.abs(Math.log(now.distance / before.distance))).toBeLessThan(0.09);
        expect(now.centre.distanceTo(before.centre) / before.distance).toBeLessThan(0.06);
        before = now;
      }
    }
  });
});

describe('landing', () => {
  it('comes down from high up to the same view as in the garden, without a jump', () => {
    const framing = frameFor(4 / 3);
    const end = landingPose(1, framing);
    expect(end.position.distanceTo(framing.eye)).toBeCloseTo(0);
    expect(end.rocketY).toBe(0);
    expect(landingPose(0, framing).rocketY).toBeGreaterThan(20);
    for (let i = 1; i <= 100; i++) {
      const a = landingPose((i - 1) / 100, framing), b = landingPose(i / 100, framing);
      expect(b.position.y).toBeLessThanOrEqual(a.position.y);
      expect(b.rocketY).toBeLessThanOrEqual(a.rocketY);
      expect(b.position.distanceTo(a.position)).toBeLessThan(1.5);
    }
  });
  it('is offered exactly where there is somewhere to stand', () => {
    expect(WORLDS.filter((w) => w.land).map((w) => w.id).sort()).toEqual(Object.keys(LANDINGS).sort());
  });
});

describe('Earth in the Moon\'s sky', () => {
  const degrees = (a: number) => (a * 180) / Math.PI;
  for (const { width, height } of ROOMS) for (const side of [1, -1] as const) {
    const framing = frameFor(width / height), view = moonView(framing), earth = earthAt(side, framing), name = `${width}x${height}, side ${side}`;
    const camera = new PerspectiveCamera(framing.groundFov, width / height, 0.3, 2600);
    camera.position.copy(view.eye);
    camera.rotation.x = view.pitch;
    camera.updateMatrixWorld();

    it(`is all in the picture, clear of the ground, the rocket and the Sun: ${name}`, () => {
      const right = new Vector3().crossVectors(earth, new Vector3(0, 1, 0)).normalize(), up = new Vector3().crossVectors(right, earth);
      const tip = ROCKET_SPOT.clone().add(new Vector3(0, 4.85, 0)).sub(view.eye).normalize();
      expect(degrees(tip.angleTo(earth) - EARTH_RADIUS)).toBeGreaterThan(0.8);
      for (let a = 0; a < 6.28; a += 0.2) {
        const edge = earth.clone().addScaledVector(right, Math.cos(a) * Math.tan(EARTH_RADIUS)).addScaledVector(up, Math.sin(a) * Math.tan(EARTH_RADIUS));
        expect(degrees(Math.asin(edge.clone().normalize().y))).toBeGreaterThan(4);
        edge.multiplyScalar(900).add(view.eye).project(camera);
        expect(Math.abs(edge.x)).toBeLessThan(0.99);
        // On a wide screen the words are along the top, up to 500 pixels wide and three lines deep on a tall one.
        const words = width > height && Math.abs(edge.x) * width < 500;
        expect((1 - edge.y) * height / 2).toBeGreaterThan(words ? (height > 480 ? 112 : 74) : 10);
      }
      for (let hour = 5; hour < 19; hour += 0.1) {
        const sun = gardenSun(turnAt(hour), 20 * side, view.sky);
        expect(degrees(sun.angleTo(earth) - EARTH_RADIUS - SUN_RADIUS), `at ${hour}`).toBeGreaterThan(0.5);
      }
    });

    it(`is lit from the Sun's side, by as much as it should be: ${name}`, () => {
      const lit = (hour: number) => (1 - earthLight(turnAt(hour), side, framing).dot(earth)) / 2;
      expect(lit(5.1)).toBeGreaterThan(0.85); // nearly full before dawn
      expect(lit(6)).toBeGreaterThan(lit(9));
      expect(lit(9)).toBeGreaterThan(lit(12));
      for (let hour = 5; hour < 19; hour += 0.5) {
        const turn = turnAt(hour), light = earthLight(turn, side, framing), sun = gardenSun(turn, 20 * side, view.sky);
        expect(light.length()).toBeCloseTo(1);
        // Across the picture the lit edge points at the Sun.
        const flat = (v: Vector3) => v.clone().addScaledVector(earth, -v.dot(earth)).normalize();
        expect(flat(light).dot(flat(sun)), `at ${hour}`).toBeCloseTo(1, 3);
        if (sunFromEarth(turn, framing) > 0.2) expect(light.angleTo(earth)).toBeCloseTo(sunFromEarth(turn, framing), 3);
      }
    });
  }
});

describe('The Moon\'s real ground', () => {
  const file = readFileSync(new URL('./moon-land/height.bin', import.meta.url));
  const land = unpack(new Uint8Array(file).buffer);
  /** How high the land stands, in degrees, at an angle across from where the camera is. */
  const skyline = (angle: number, eye: Vector3) => {
    let top = -90;
    for (let d = 60; d < 38000; d *= 1.02) {
      const a = (angle * Math.PI) / 180;
      top = Math.max(top, (Math.atan2(measured(land, eye.x + Math.sin(a) * d, eye.z - Math.cos(a) * d) - eye.y, d) * 180) / Math.PI);
    }
    return top;
  };

  it('is level where people stand, and under the camera', () => {
    expect(Math.abs(measured(land, -3.3, -1.2))).toBeLessThan(0.2); // the lander is where heights are counted from
    for (const [x, z] of [[4.6, 0.4], [-0.9, 2.4], [0.1, 3]] as const) expect(Math.abs(measured(land, x, z))).toBeLessThan(1);
    for (const { width, height } of ROOMS) { const { eye } = frameFor(width / height); expect(eye.y - measured(land, eye.x, eye.z)).toBeGreaterThan(1.8); }
  });

  it('has its mountain in the middle and a low skyline where the Sun rises and sets', () => {
    for (const { width, height } of ROOMS) {
      const f = frameFor(width / height), size = farSize(f), side = (f.sky.side * 180) / Math.PI;
      for (const end of [-side, side]) expect(skyline(end / size, f.eye) * size, `${width}x${height}`).toBeLessThan(3);
    }
    const f = frameFor(1024 / 768);
    expect(Math.max(...[-10, -5, 0, 5].map((a) => skyline(a, f.eye)))).toBeGreaterThan(5);
  });
});
