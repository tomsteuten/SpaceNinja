import { Matrix4, PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { homeFor } from './homes';
import { frameFor, pose, type Arrival } from './journey';
import { EARTH_CENTRE } from './sky';
import { EARTH_R, gardenSun, hourOf, isDay, spaceToGarden, sunDirection, sunHeight, turnAt } from './turning';

const LATITUDES = [60, 52, 23, 3, -12, -34, -42];
const SHAPES = { phone: 390 / 844, tablet: 1024 / 768, wide: 844 / 390 };
const hours = Array.from({ length: 48 }, (_, i) => i / 2 + 0.25);

/** A half-lit Earth from the evening or morning side, as the game ends the climb, in the garden's frame. */
function arrivalAt(turn: number, lat: number): Arrival {
  const toGarden = spaceToGarden(turn, lat);
  const lon = Math.sin(turn) >= 0 ? 1.25 : -1.25, up = lat >= 0 ? 0.35 : -0.35;
  const out = new Vector3(Math.cos(lon) * Math.cos(up), Math.sin(up), -Math.sin(lon) * Math.cos(up));
  const place = (v: Vector3) => v.applyMatrix4(toGarden).add(EARTH_CENTRE);
  const q = new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(out, new Vector3(), new Vector3(0, 1, 0)));
  return {
    position: place(out.multiplyScalar(5.5 * EARTH_R)), quaternion: q.premultiply(new Quaternion().setFromRotationMatrix(toGarden)),
    sunPosition: place(new Vector3(25 * EARTH_R, 0, 0)), sunRadius: 8 * EARTH_R,
    rocket: { position: new Vector3(300, 160, -1600), tilt: 0.42, scale: 25 },
  };
}

function cameraAt(lift: number, hour: number, lat: number, aspect: number) {
  const framing = frameFor(aspect), turn = turnAt(hour);
  const p = pose(lift, framing, sunDirection(turn, lat, framing.sky, lift), arrivalAt(turn, lat));
  const camera = new PerspectiveCamera(p.fov, aspect, p.near, 45000);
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

  it('keeps Earth in the picture all the way, and ends exactly at the view it was given', () => {
    for (const aspect of Object.values(SHAPES)) for (const lat of LATITUDES) for (const hour of [2, 7, 13, 18, 22]) {
      for (let lift = 0.35; lift <= 1; lift += 0.05) {
        const { camera } = cameraAt(lift, hour, lat, aspect);
        const near = camera.worldToLocal(EARTH_CENTRE.clone());
        // The angle from the middle of the screen to Earth's edge stays inside the lens.
        const off = Math.atan2(Math.hypot(near.x, near.y), -near.z) - Math.asin(Math.min(1, EARTH_R / near.length()));
        expect(off, `lat ${lat} at ${hour}, lift ${lift}`).toBeLessThan(0.25);
      }
      const { p } = cameraAt(1, hour, lat, aspect), end = arrivalAt(turnAt(hour), lat);
      expect(p.position.distanceTo(end.position)).toBeLessThan(1e-6);
      expect(p.quaternion.angleTo(end.quaternion)).toBeLessThan(1e-6);
      expect(p.sunPosition.distanceTo(end.sunPosition)).toBeLessThan(1e-3);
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
