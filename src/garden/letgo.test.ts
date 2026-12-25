import { PerspectiveCamera, Ray, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { frameFor } from './journey';
import { layoutFor, letGo, moonAt, roundUnder, SPACE_FOV, stageCamera, stageFor, sunFrom, sunsetSpot, turnUnder, upFrom, type Mode } from './letgo';
import { EARTH_CENTRE } from './sky';
import { EARTH_R as R, isDay, spaceToGarden, turnAt } from './turning';

const PLACES = [60, 52, 23, 3, -12, -34, -42], SCREENS = [[390, 844], [1024, 768], [844, 390], [768, 1024], [1440, 900]] as const;
const MODES: Mode[] = ['turn', 'moon', 'year'];
const sideOf = (lat: number) => (lat >= 0 ? 1 : -1);

/** Beside Earth, in space's frame, and where a point of it is on the screen. */
function beside(lat: number, w: number, h: number, mode: Mode = 'turn', year = 0) {
  const stage = stageFor(mode, w, h, lat), camera = new PerspectiveCamera(SPACE_FOV, w / h, 1, 400000), at = stageCamera(stage, sideOf(lat), year);
  camera.position.copy(at.position); camera.quaternion.copy(at.quaternion);
  camera.setViewOffset(w, h, w / 2 - stage.x, h / 2 - stage.y, w, h);
  camera.updateMatrixWorld();
  return { stage, camera, spot: (p: Vector3) => { const q = p.clone().project(camera); return { x: ((q.x + 1) / 2) * w, y: ((1 - q.y) / 2) * h }; } };
}
const house = (hour: number, lat: number) => new Vector3(0, R, 0).applyMatrix4(spaceToGarden(turnAt(hour), lat).invert());

describe('letting go of the ground', () => {
  it('begins on the lawn and ends beside Earth, where the camera is the same whatever Earth does', () => {
    for (const lat of PLACES) for (const hour of [17, 20, 3]) {
      const turn = turnAt(hour), f = frameFor(1.3), stage = stageFor('turn', 1024, 768, lat), start = letGo(0, turn, lat, f, stage), end = letGo(1, turn, lat, f, stage);
      expect(start.position.distanceTo(f.eye)).toBeLessThan(0.01);
      const inSpace = end.position.sub(EARTH_CENTRE).applyMatrix4(spaceToGarden(turn, lat).invert());
      expect(inSpace.distanceTo(stageCamera(stage, sideOf(lat)).position)).toBeLessThan(0.02);
    }
  });

  it('leaves the Sun exactly where it set, for turning and for the Moon', () => {
    for (const lat of PLACES) for (const [w, h] of SCREENS) for (const mode of ['turn', 'moon'] as const) {
      const { stage, spot } = beside(lat, w, h, mode), seen = sunsetSpot(w, h, lat), sun = spot(new Vector3(stage.apart, 0, 0));
      // The Moon is looked at from more above, so the Sun may be a little off there.
      expect(Math.hypot(sun.x - seen.x, sun.y - seen.y), `${mode} ${lat} ${w}`).toBeLessThan(mode === 'turn' ? w * 0.1 : w * 0.2);
      expect(sun.x > w / 2).toBe(lat >= 0);
    }
  });

  it('keeps the house in sight all the way round, in the lit half by day', () => {
    for (const lat of PLACES) for (const [w, h] of SCREENS) {
      const { stage, camera } = beside(lat, w, h);
      for (let hour = 0.5; hour < 24; hour++) {
        const p = house(hour, lat);
        expect(camera.position.angleTo(p)).toBeLessThan(Math.acos(R / stage.distance) + Math.acos(R / (R + 60))); // not behind Earth: it is over 100 tall there
        expect(p.x > 0).toBe(isDay(turnAt(hour)));
      }
    }
  });

  it('turns Earth anticlockwise seen from the north and clockwise from the south', () => {
    for (const lat of PLACES) for (const [w, h] of SCREENS) for (const mode of MODES) {
      const { spot } = beside(lat, w, h, mode), middle = spot(new Vector3(0, R * Math.sin((lat * Math.PI) / 180), 0)), a = spot(house(5, lat)), b = spot(house(6, lat));
      const cross = (a.x - middle.x) * (b.y - middle.y) - (a.y - middle.y) * (b.x - middle.x); // y is down: anticlockwise is negative
      expect(Math.sign(cross), `${mode} ${lat} ${w}`).toBe(-sideOf(lat));
    }
  });

  it('keeps everything in the picture and clear of everything else', () => {
    for (const lat of [51, -34]) for (const [w, h] of SCREENS) for (const mode of MODES) {
      const l = layoutFor(mode, w, h, lat), out = l.ring || l.earth.r;
      if (mode === 'year') { expect(l.sun.x - out - l.earth.r).toBeGreaterThan(0); continue; }
      expect(l.earth.x - out, `${mode} ${w}`).toBeGreaterThan(-1);
      expect(l.earth.x + out).toBeLessThan(w + 1);
      expect(l.earth.y + out).toBeLessThan(h);
      const p = l.pane, dx = Math.max(p.x - l.earth.x, 0, l.earth.x - p.x - p.w), dy = Math.max(p.y - l.earth.y, 0, l.earth.y - p.y - p.h);
      expect(Math.hypot(dx, dy), `window ${mode} ${w}`).toBeGreaterThan(out);
      expect(Math.hypot(l.sun.x - l.earth.x, l.sun.y - l.earth.y)).toBeGreaterThan(l.sun.r + out);
    }
  });
});

describe('the Moon and the year', () => {
  it('go round the way they really do, the same way Earth turns', () => {
    for (const lat of [51, -34]) for (const [w, h] of SCREENS) {
      const side = sideOf(lat), moon = beside(lat, w, h, 'moon');
      const turned = (o: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }) => Math.sign((a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x));
      for (let a = 0; a < 6; a += 0.5) {
        expect(turned(moon.spot(new Vector3()), moon.spot(moonAt(a, side, moon.stage.ring)), moon.spot(moonAt(a + 0.2, side, moon.stage.ring)))).toBe(-side);
        const year = beside(lat, w, h, 'year'), earth = (y: number) => sunFrom(0, side).sub(sunFrom(y, side)).multiplyScalar(year.stage.apart);
        expect(turned(year.spot(new Vector3(year.stage.apart, 0, 0)), year.spot(earth(a)), year.spot(earth(a + 0.2)))).toBe(-side);
      }
    }
  });
  it('keep the Sun still in the picture as Earth goes round it', () => {
    for (const lat of [51, -34]) for (let year = 0; year < 6; year += 0.7) {
      const side = sideOf(lat), { stage, spot } = beside(lat, 1024, 768, 'year', year), sun = spot(sunFrom(year, side).multiplyScalar(stage.apart));
      expect(sun.x).toBeCloseTo(stage.x, 3); expect(sun.y).toBeCloseTo(stage.y, 3);
    }
  });
  it('are where the finger is', () => {
    for (const lat of PLACES) {
      const { stage, camera } = beside(lat, 1024, 768), moon = beside(lat, 1024, 768, 'moon'), side = sideOf(lat);
      for (const hour of [1, 7, 13, 19]) {
        const p = house(hour, lat);
        expect(Math.cos(turnUnder(new Ray(camera.position.clone(), p.clone().sub(camera.position).normalize()), lat)! - turnAt(hour))).toBeCloseTo(1, 4);
      }
      for (let a = 0.3; a < 6; a++) {
        const flat = sunFrom(a, side).multiplyScalar(stage.ring * R), from = moon.camera.position;
        expect(Math.cos(roundUnder(new Ray(from.clone(), flat.clone().sub(from).normalize()), side, new Vector3())! - a)).toBeCloseTo(1, 4);
      }
      expect(upFrom(side).y * side).toBeGreaterThan(0);
    }
  });
});
