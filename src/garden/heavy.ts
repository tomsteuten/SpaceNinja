/**
 * How Earth feels under a finger: a great heavy ball that wants to go its own way. Forward it goes with the
 * finger and rolls on. Backward it goes too, but heavier the further it is pulled, and let go of it gathers
 * speed and rolls on forward again. It never stops dead, because that feels like something broken, and it never
 * goes back for good, because the Sun would then come up in the west.
 */
const { exp, max, min } = Math;
/** The furthest it can ever be pulled back, in radians. */
export const GIVE = (80 * Math.PI) / 180;

export interface Heavy {
  now: number;
  /** How far back it is being held, 0 to 1. */
  readonly held: number;
  /** By a finger, `dt` seconds after the last time. */
  drag(by: number, dt: number): void;
  /** Let go: it keeps the speed it had, unless the finger had stopped. */
  drop(stopped: boolean): void;
  /** On by itself, never settling slower than `drift`. */
  roll(dt: number, drift: number): void;
  /** Start again from here. */
  set(at: number): void;
}

export function createHeavy(at: number): Heavy {
  let furthest = at, back = 0, speed = 0;
  const give = () => GIVE * (1 - exp(-back / GIVE));
  return {
    get now() { return furthest - give(); },
    set now(to) { furthest = to; back = 0; },
    get held() { return give() / GIVE; },
    drag(by, dt) {
      if (by < back) back = max(0, back - by); else { furthest += by - back; back = 0; }
      speed = min(2.5, max(0, speed * 0.6 + (by / max(dt, 0.004)) * 0.4));
    },
    drop(stopped) { if (stopped) speed = 0; },
    roll(dt, drift) {
      if (back > 0) {
        speed = min(1.6, speed + 2.4 * dt);
        back = max(0, back - speed * dt * exp(back / GIVE)); // as seen, at `speed`
        return;
      }
      speed = drift + (speed - drift) * exp(-dt * 2);
      furthest += speed * dt;
    },
    set(to) { furthest = to; back = speed = 0; },
  };
}
