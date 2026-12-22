import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { homeFor } from './homes';
import { frameFor, pose } from './journey';
import { EARTH_CENTRE } from './sky';
import { EARTH_R, gardenSun, hourOf, isDay, spaceToGarden, sunDirection, sunHeight, turnAt } from './turning';

const LATITUDES = [60, 52, 23, 3, -12, -34, -42];
const SHAPES = { phone: 390 / 844, tablet: 1024 / 768, wide: 844 / 390 };
const hours = Array.from({ length: 48 }, (_, i) => i / 2 + 0.25);

function cameraAt(lift: number, hour: number, lat: number, aspect: number) {
  const framing = frameFor(aspect), turn = turnAt(hour);
  const p = pose(lift, turn, lat, framing, sunDirection(turn, lat, framing.sky, lift));
  const camera = new PerspectiveCamera(p.fov, aspect, p.near, 40000);
  camera.position.copy(p.position);
  camera.quaternion.copy(p.quaternion);
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();
  return { camera, p };
}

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

describe('the trip', () => {
  it('keeps the whole of the Sun\'s day on the screen', () => {
    for (const aspect of Object.values(SHAPES)) for (const lat of LATITUDES) for (let hour = 6.2; hour < 17.9; hour += 0.3) {
      const { camera, p } = cameraAt(0, hour, lat, aspect);
      const at = p.sunPosition.clone().project(camera);
      expect(Math.abs(at.x)).toBeLessThan(0.97);
      expect(Math.abs(at.y)).toBeLessThan(0.95);
    }
  });

  it('never jumps, and never goes through Earth', () => {
    for (const aspect of Object.values(SHAPES)) for (const lat of LATITUDES) for (const hour of [2, 7, 13, 18, 22]) {
      let before = cameraAt(0, hour, lat, aspect).p;
      for (let i = 1; i <= 400; i++) {
        const now = cameraAt(i / 400, hour, lat, aspect).p;
        expect(now.altitude).toBeGreaterThan(1);
        // Speed is judged against height: a metre matters on the lawn, not in space.
        expect(now.position.distanceTo(before.position) / (before.altitude + 15)).toBeLessThan(0.09);
        expect(now.quaternion.angleTo(before.quaternion)).toBeLessThan(0.06);
        before = now;
      }
    }
  });

  it('shows the house from space at every hour, and holds the Sun and Earth still', () => {
    for (const aspect of Object.values(SHAPES)) for (const lat of LATITUDES) {
      const still = { sun: [] as Vector3[], earth: [] as Vector3[] };
      for (const hour of hours) {
        const { camera, p } = cameraAt(1, hour, lat, aspect);
        const roof = new Vector3(0, 6 * p.grow, 0); // the house stands well clear of its lawn
        const toEye = camera.position.clone().sub(roof), d = toEye.clone().normalize();
        const centre = EARTH_CENTRE.clone().sub(roof);
        const along = centre.dot(d);
        const clear = along < 0 || Math.sqrt(centre.lengthSq() - along * along) > EARTH_R;
        expect(clear, `lat ${lat} at ${hour}`).toBe(true);
        const seen = roof.project(camera);
        expect(Math.max(Math.abs(seen.x), Math.abs(seen.y))).toBeLessThan(1);
        still.sun.push(p.sunPosition.clone().project(camera));
        still.earth.push(EARTH_CENTRE.clone().project(camera));
      }
      for (const list of Object.values(still)) for (const at of list) expect(at.distanceTo(list[0]!)).toBeLessThan(1e-3);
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
