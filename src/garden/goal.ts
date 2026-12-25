/**
 * The one goal, a morning for every world, and the one thing to touch next.
 *
 * Every landing has a little window on the map that is dark until its morning has been brought. When
 * they are all lit the last flight is home, for morning in the garden. What to touch is worked out
 * afresh from where the child is, never stored, so wandering, waiting or tapping the wrong thing cannot
 * leave it out of step. It only ever points: nothing is locked. `goal.test.ts` follows it from the first
 * touch to the last morning, with more landings than there are now.
 */
import { LANDINGS } from '../space/landings';
import { called, isNear, PLANETS, worldOf } from '../space/worlds';

export const HOME = 'earth';
/** The worlds to bring a morning to, in the order they are suggested. */
export const GOALS: readonly string[] = Object.keys(LANDINGS);

export interface Where {
  place: 'garden' | 'map' | /** Beside a world. */ 'beside' | /** Standing on one. */ 'ground';
  /** The world beside or underfoot. */
  world?: string | undefined;
  /** What the Sun is wanted for here, until it has happened. */
  wants: 'night' | 'morning' | null;
  /** The map of every world, not the near ones. */
  far?: boolean;
  /** Worlds with their morning; `HOME` once the last flight has been made. */
  lit: ReadonlySet<string>;
  /** Worlds flown to since the page opened. */
  seen?: ReadonlySet<string>;
}
export interface Next {
  touch: 'sun' | /** The big one. */ 'button' | 'world' | /** Home, on the map. */ 'house' | 'more' | 'back';
  world?: string;
  /** Only an idea, for a child who has stopped: it does not glow, and is pointed at after a wait. */
  soft?: true;
}

export const allLit = (lit: ReadonlySet<string>, goals = GOALS) => goals.every((id) => lit.has(id));
/** Every morning has been brought, and the last flight is still to come. */
export const isReady = (lit: ReadonlySet<string>, goals = GOALS) => allLit(lit, goals) && !lit.has(HOME);
/** Whether a world can be seen and tapped on the map: the planets, and close in our Moon too. */
export const onMap = (id: string, far: boolean) => { const w = worldOf(id); return far ? !w.parent : isNear(w); };

export function nextAt(at: Where, goals = GOALS): Next {
  const { place, world, wants, far = false, lit } = at;
  const dark = goals.filter((id) => !lit.has(id));
  if (place === 'garden' || place === 'ground') return { touch: wants ? 'sun' : 'button' };
  if (place === 'beside') {
    if (world === HOME ? isReady(lit, goals) : dark.includes(world!)) return { touch: 'button' };
    const moon = dark.find((id) => worldOf(id).parent === world);
    return moon ? { touch: 'world', world: moon, soft: true } : { touch: 'back', soft: true };
  }
  const across: Next = far ? { touch: 'back', soft: true } : { touch: 'more' };
  if (dark.length) {
    const here = dark.find((id) => onMap(id, far) && !(far && onMap(id, false))) ?? dark.find((id) => onMap(id, far));
    // A child who has gone out to look at all the worlds is not pulled straight back to a near one.
    return here ? { touch: 'world', world: here, ...(far && onMap(here, false) ? { soft: true as const } : {}) } : across;
  }
  if (!lit.has(HOME)) return { touch: 'house' };
  // All done: somewhere not looked at today.
  const fresh = PLANETS.find((w) => w.orbit && onMap(w.id, far) && !at.seen?.has(w.id));
  return fresh ? { touch: 'world', world: fresh.id, soft: true } : { ...across, soft: true };
}

/** What to say to ask for it. */
export function askFor(next: Next, at: Where): string {
  switch (next.touch) {
    case 'sun': return at.wants === 'night' ? 'Pull the Sun down!' : 'Pull the Sun up!';
    case 'button': return at.place !== 'beside' ? 'Press the rocket!' : at.world === HOME ? 'Press the house!' : 'Press the astronaut to land!';
    case 'world': return `Tap ${called(worldOf(next.world!))}!`;
    case 'house': return 'Press the little house!';
    case 'more': return 'There are more worlds! Press the planet with a ring.';
    case 'back': return 'Press the arrow to see the map!';
  }
}

const KEY = 'spaceninja:mornings', OLD_TRIP = 'spaceninja:first-trip';
/**
 * The mornings brought on earlier visits. The garden's only counts when it was the last, so a landing
 * added later opens the goal again. A save from before there was a goal (it had a guided first trip) keeps
 * its worlds, unless that would leave nothing to do; then it begins at the beginning.
 */
export function readMornings(saved: string | null, old: boolean, goals = GOALS): Set<string> {
  let ids: unknown;
  try { ids = JSON.parse(saved ?? '[]'); } catch { ids = []; }
  const lit = new Set(goals.filter((id) => Array.isArray(ids) && ids.includes(id)));
  if (allLit(lit, goals)) {
    if (old) lit.clear(); else if ((ids as string[]).includes(HOME)) lit.add(HOME);
  }
  return lit;
}
export function loadMornings(): Set<string> {
  try {
    const old = localStorage.getItem(OLD_TRIP) !== null, lit = readMornings(localStorage.getItem(KEY), old);
    if (old) { saveMornings(lit); localStorage.removeItem(OLD_TRIP); }
    return lit;
  } catch { return new Set(); }
}
export function saveMornings(lit: ReadonlySet<string>): void {
  try { localStorage.setItem(KEY, JSON.stringify([...lit])); } catch { /* they still count until the page closes */ }
}
