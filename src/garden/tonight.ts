/**
 * The real sky over the child's house, from the device's clock alone: how far through its day the garden is, and
 * the Moon's real shape and place. Good to about a degree, which is far finer than anybody can see here.
 */
import type { Home } from './homes';
import { hourAngle, turnAt } from './turning';

const RAD = Math.PI / 180, TAU = Math.PI * 2;
const wrap = (a: number) => ((a % TAU) + TAU) % TAU;

/** Where the Sun and the Moon are along the sky's year-path, and how far the Sun is north or south, in radians. */
function sky(when: Date) {
  const d = when.getTime() / 864e5 - 10957.5; // days since noon on 1 January 2000
  const g = (357.529 + 0.98560028 * d) * RAD;
  const sun = (280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD;
  const M = (134.963 + 13.064993 * d) * RAD, D = (297.85 + 12.190749 * d) * RAD, F = (93.272 + 13.22935 * d) * RAD;
  const moon = (218.316 + 13.176396 * d + 6.289 * Math.sin(M) + 1.274 * Math.sin(2 * D - M) + 0.658 * Math.sin(2 * D)
    + 0.214 * Math.sin(2 * M) - 0.186 * Math.sin(g) - 0.114 * Math.sin(2 * F)) * RAD;
  const tilt = 23.439 * RAD, north = Math.asin(Math.sin(tilt) * Math.sin(sun));
  const across = Math.atan2(Math.cos(tilt) * Math.sin(sun), Math.cos(sun)); // right ascension
  return { d, sun, moon, north, across };
}

/** How far the Moon is on its way round, from new (0) through growing, full (π) and shrinking. */
export const moonPhase = (when: Date) => { const s = sky(when); return wrap(s.moon - s.sun); };

/** How high the Moon really is over the child's home, in radians: below 0 it has set. */
export function moonHeight(when: Date, home: Home): number {
  const { d, moon } = sky(when), off = 5.128 * RAD * Math.sin((93.272 + 13.22935 * d) * RAD), tilt = 23.439 * RAD, lat = home.lat * RAD;
  const north = Math.asin(Math.sin(off) * Math.cos(tilt) + Math.cos(off) * Math.sin(tilt) * Math.sin(moon));
  const across = Math.atan2(Math.sin(moon) * Math.cos(tilt) - Math.tan(off) * Math.sin(tilt), Math.cos(moon));
  const past = (280.46062 + 360.98564737 * d + home.lon) * RAD - across;
  return Math.asin(Math.sin(lat) * Math.sin(north) + Math.cos(lat) * Math.cos(north) * Math.cos(past));
}

/** The Sun's real place in the child's sky: its angle past noon, and that angle at sunset. */
export function realSun(when: Date, home: Home): { past: number; sunset: number } {
  const { d, across, north } = sky(when);
  const past = hourAngle((280.46062 + 360.98564737 * d + home.lon) * RAD - across);
  // Sunset is when the Sun's top edge goes, a little under the horizon.
  const cos = (Math.sin(-0.833 * RAD) - Math.sin(home.lat * RAD) * Math.sin(north)) / (Math.cos(home.lat * RAD) * Math.cos(north));
  return { past, sunset: Math.acos(Math.min(0.98, Math.max(-0.98, cos))) };
}

/**
 * The garden's turn now. Its days are always twelve hours long, so a real day or night of any length is
 * squeezed into one: the garden is light exactly when it is light outside, whatever the time of year.
 */
export function turnNow(when: Date, home: Home): number {
  const { past, sunset } = realSun(when, home), h = Math.abs(past);
  const turn = h < sunset ? (h / sunset) * (Math.PI / 2) : Math.PI / 2 + ((h - sunset) / (Math.PI - sunset)) * (Math.PI / 2);
  const signed = past < 0 ? -turn : turn;
  // Not right on sunset, or there would be no evening left to watch.
  return signed > turnAt(16.6) && signed < turnAt(18.7) ? turnAt(signed < turnAt(18) ? 16.6 : 18.7) : signed;
}
