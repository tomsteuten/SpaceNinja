import { PerspectiveCamera, Ray, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { frameFor } from './journey';
import { besideEarth, layoutFor, letGo, SPACE_FOV, turnUnder } from './letgo';
import { EARTH_CENTRE } from './sky';
import { EARTH_R as R, isDay, spaceToGarden, turnAt } from './turning';

const PLACES = [60, 52, 23, 3, -12, -34, -42], FAR = 5 * R;

/** Beside Earth, in space's frame. */
function beside(lat: number) {
  const camera = new PerspectiveCamera(SPACE_FOV, 1, 1, 40000), { position, quaternion } = besideEarth(lat, FAR);
  camera.position.copy(position); camera.quaternion.copy(quaternion);
  camera.updateMatrixWorld();
  return camera;
}
const house = (hour: number, lat: number) => new Vector3(0, R, 0).applyMatrix4(spaceToGarden(turnAt(hour), lat).invert());

describe('letting go of the ground', () => {
  it('begins on the lawn and ends beside Earth, where the camera is the same whatever Earth does', () => {
    for (const lat of PLACES) for (const hour of [17, 20, 3]) {
      const turn = turnAt(hour), f = frameFor(1.3), start = letGo(0, turn, lat, f, FAR), end = letGo(1, turn, lat, f, FAR);
      expect(start.position.distanceTo(f.eye)).toBeLessThan(0.01);
      const inSpace = end.position.sub(EARTH_CENTRE).applyMatrix4(spaceToGarden(turn, lat).invert());
      expect(inSpace.distanceTo(besideEarth(lat, FAR).position)).toBeLessThan(0.01);
    }
  });

  it('keeps the Sun on the side it set on, and the house in sight all the way round', () => {
    for (const lat of PLACES) {
      const camera = beside(lat), side = lat >= 0 ? 1 : -1;
      const x = (p: Vector3) => p.clone().project(camera).x * side;
      expect(x(new Vector3(R, 0, 0))).toBeGreaterThan(0.1);
      expect(layoutFor(844, 390, side).sun.x > 422).toBe(side > 0);
      for (let hour = 0.5; hour < 24; hour++) {
        const p = house(hour, lat);
        expect(camera.position.angleTo(p)).toBeLessThan(Math.acos(R / FAR) + Math.acos(R / (R + 60))); // not behind Earth: it is over 100 tall there
        expect(x(p) > 0).toBe(isDay(turnAt(hour))); // in the lit half by day
      }
    }
  });

  it('turns Earth anticlockwise seen from the north and clockwise from the south', () => {
    for (const lat of PLACES) {
      const camera = beside(lat), a = house(17.9, lat).project(camera), b = house(18.1, lat).project(camera);
      expect(Math.sign(b.x - a.x)).toBe(lat >= 0 ? -1 : 1); // at sunset it is at the top, going away from the Sun
      expect(a.y).toBeGreaterThan(0);
    }
  });

  it('knows which turn is under a finger on the house', () => {
    for (const lat of PLACES) for (const hour of [1, 7, 13, 19]) {
      const camera = beside(lat), p = house(hour, lat);
      const found = turnUnder(new Ray(camera.position.clone(), p.clone().sub(camera.position).normalize()), lat);
      expect(Math.cos(found! - turnAt(hour))).toBeCloseTo(1, 4);
    }
  });
});
