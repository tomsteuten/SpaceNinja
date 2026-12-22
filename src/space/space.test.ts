import { existsSync } from 'node:fs';
import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { frameFor } from '../garden/journey';
import { landingPose } from './mars';
import type { Body } from './system';
import { between, eyeOf, FIRST, FOV, MAP_LOOK, mapShot, worldShot, type Room, type Shot } from './view';
import { daySeconds, EARTH_DAY, mapSize, moonsOf, PLANETS, reach, shownSize, turnsInTwoYears, WORLDS, worldOf } from './worlds';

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
    expect([...'mercury venus earth mars jupiter'.split(' ')].map((id) => turnsInTwoYears(worldOf(id)))).toEqual([8, 3, 2, 1, 0]);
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

  it('fits the whole system on every screen', () => {
    for (const room of ROOMS) {
      const camera = lensFor(mapShot(MAP_LOOK, room), room);
      for (const w of PLANETS) {
        const at = bodyOf(w.id).position.clone().project(camera);
        expect(Math.abs(at.x), w.id).toBeLessThan(0.99);
        expect(Math.abs(at.y) * room.height, w.id).toBeLessThan(room.clearHeight);
      }
    }
  });

  it('flies between any two worlds without a jump', () => {
    const room = ROOMS[0]!;
    const shots = [mapShot(MAP_LOOK, room), ...['earth', 'mars', 'saturn', 'eris', 'sun'].map((id) => worldShot(bodyOf(id), FIRST, room))];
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

describe('standing on Mars', () => {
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
});
