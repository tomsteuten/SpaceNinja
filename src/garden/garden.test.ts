import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { homeFor } from './homes';
import { frameFor } from './journey';
import { letGo, stageFor } from './letgo';
import { EARTH_CENTRE } from './sky';
import { EARTH_R, gardenSun, hourOf, isDay, spaceToGarden, sunHeight, turnAt } from './turning';

const LATITUDES = [60, 52, 23, 3, -12, -34, -42];
const SHAPES = { phone: 390 / 844, tablet: 1024 / 768, wide: 844 / 390 };
const hours = Array.from({ length: 48 }, (_, i) => i / 2 + 0.25);

describe('the turning Earth', () => {
  it('agrees with a clock', () => {
    expect(hourOf(turnAt(15))).toBeCloseTo(15);
    expect(hourOf(turnAt(15) + Math.PI * 2)).toBeCloseTo(15);
    expect(isDay(turnAt(12))).toBe(true);
    expect(isDay(turnAt(0))).toBe(false);
  });

  it('gives the garden and space the same day, night, sunrise and sunset', () => {
    for (const lat of LATITUDES) for (const hour of hours) {
      const turn = turnAt(hour);
      const fromSpace = new Vector3(1, 0, 0).applyMatrix4(spaceToGarden(turn, lat));
      expect(fromSpace.y).toBeCloseTo(sunHeight(turn, lat), 6);
      const drawn = gardenSun(turn, lat, frameFor(1.3).sky);
      expect(Math.sign(drawn.y)).toBe(Math.sign(fromSpace.y));
      expect(drawn.y > 0).toBe(isDay(turn));
    }
  });

  it('carries the Sun left to right in the north and right to left in the south', () => {
    const { sky } = frameFor(1.3);
    expect(gardenSun(turnAt(8), 52, sky).x).toBeLessThan(0);
    expect(gardenSun(turnAt(16), 52, sky).x).toBeGreaterThan(0);
    expect(gardenSun(turnAt(8), -34, sky).x).toBeGreaterThan(0);
    expect(gardenSun(turnAt(16), -34, sky).x).toBeLessThan(0);
  });
});

describe('the view from the lawn, and letting go of it', () => {
  it('keeps the whole of the Sun\'s day on the screen', () => {
    for (const aspect of Object.values(SHAPES)) for (const lat of LATITUDES) for (let hour = 6.2; hour < 17.9; hour += 0.3) {
      const f = frameFor(aspect), camera = new PerspectiveCamera(f.groundFov, aspect, 0.3, 45000);
      camera.position.copy(f.eye);
      camera.rotation.x = f.pitch;
      camera.updateMatrixWorld();
      const at = gardenSun(turnAt(hour), lat, f.sky).multiplyScalar(20000).add(f.eye).project(camera);
      expect(Math.abs(at.x)).toBeLessThan(0.97);
      expect(Math.abs(at.y)).toBeLessThan(0.95);
    }
  });

  it('never jumps, and never goes through Earth', () => {
    for (const [w, h] of [[390, 844], [1024, 768], [844, 390]] as const) for (const lat of LATITUDES) {
      const f = frameFor(w / h), stage = stageFor('turn', w, h, lat), at = (k: number) => {
        const p = letGo(k, turnAt(18), lat, f, stage);
        return { ...p, altitude: p.position.distanceTo(EARTH_CENTRE) - EARTH_R };
      };
      let before = at(0);
      for (let i = 1; i <= 400; i++) {
        const now = at(i / 400);
        expect(now.altitude).toBeGreaterThan(1);
        // Speed is judged against height: a metre matters on the lawn, not in space.
        expect(now.position.distanceTo(before.position) / (before.altitude + 15)).toBeLessThan(0.09);
        expect(now.quaternion.angleTo(before.quaternion)).toBeLessThan(0.06);
        before = now;
      }
    }
  });
});

describe('the garden\'s place on Earth', () => {
  it('uses the device time zone, or somewhere sensible', () => {
    expect(homeFor('Australia/Sydney', 11).lat).toBeLessThan(0);
    expect(homeFor('Etc/Unknown', -8).lon).toBeLessThan(-100);
    expect(homeFor(undefined, 0).lat).toBeGreaterThan(0);
  });
});
