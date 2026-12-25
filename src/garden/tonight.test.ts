import { describe, expect, it } from 'vitest';
import { createHeavy } from './heavy';
import { moonHeight, moonPhase, turnNow } from './tonight';
import { isDay } from './turning';

const LONDON = { lat: 51.5, lon: 0 }, SYDNEY = { lat: -33.9, lon: 151 };
const degrees = (iso: string) => (moonPhase(new Date(iso)) * 180) / Math.PI;

describe('tonight', () => {
  it('has the Moon where the almanac has it', () => {
    expect(Math.min(degrees('2024-04-08T18:21Z'), 360 - degrees('2024-04-08T18:21Z'))).toBeLessThan(2); // an eclipse of the Sun
    expect(Math.abs(degrees('2025-03-14T06:55Z') - 180)).toBeLessThan(2); // and one of the Moon
    expect(Math.abs(degrees('2025-09-14T10:33Z') - 270)).toBeLessThan(2); // last quarter
  });
  it('knows when the Moon has set', () => {
    expect(moonHeight(new Date('2026-08-19T23:20Z'), LONDON as never)).toBeLessThan(-0.2); // an almanac says 18 degrees under
    expect(moonHeight(new Date('2025-03-14T00:00Z'), LONDON as never)).toBeGreaterThan(0.6); // a full Moon at midnight
  });
  it('opens the garden by day when it is day outside, and by night at night', () => {
    const day = (iso: string, home: typeof LONDON) => isDay(turnNow(new Date(iso), home as Parameters<typeof turnNow>[1]));
    expect(day('2026-06-21T04:30Z', LONDON)).toBe(true); // half past five on a summer morning
    expect(day('2026-12-21T06:30Z', LONDON)).toBe(false);
    expect(day('2026-12-21T12:00Z', LONDON)).toBe(true);
    expect(day('2026-12-21T17:30Z', LONDON)).toBe(false);
    expect(day('2026-12-21T02:00Z', SYDNEY)).toBe(true); // one in the afternoon there
    expect(day('2026-12-21T14:00Z', SYDNEY)).toBe(false);
  });
});

describe('Earth in the hand', () => {
  it('goes freely forwards, gives a long way backwards, and then rolls on forwards by itself', () => {
    const ball = createHeavy(0);
    for (let i = 0; i < 20; i++) ball.drag(0.05, 1 / 30);
    expect(ball.now).toBeCloseTo(1, 1);
    for (let i = 0; i < 40; i++) ball.drag(-0.1, 1 / 30);
    const back = 1 - ball.now;
    expect(back).toBeGreaterThan(0.7); // well over 40 degrees
    expect(back).toBeLessThan(1.5); // but not round to yesterday
    expect(ball.held).toBeGreaterThan(0.5);
    ball.drop(true);
    let was = ball.now;
    for (let i = 0; i < 240; i++) { ball.roll(1 / 30, 0.03); expect(ball.now).toBeGreaterThanOrEqual(was - 1e-6); was = ball.now; }
    expect(ball.now).toBeGreaterThan(1);
    expect(ball.held).toBeLessThan(0.1);
  });
});
