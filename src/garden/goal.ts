/**
 * What there is to find out, and the one thing to touch next.
 *
 * Beside Earth there are three pictures: turning Earth, the Moon, and the year. Each lights up once it has been
 * done, and stays lit between visits. The first is asked for on the first trip; after that this only ever suggests:
 * any of them, the map or the way home can be had at any time. What to touch is worked out afresh from where the
 * child is, never stored, so wandering, waiting or tapping the wrong thing cannot leave it out of step.
 */
import type { Mode } from './letgo';
import { called, isNear, PLANETS, worldOf } from '../space/worlds';

export const HOME = 'earth';
/** In the order they are suggested. */
export const PICTURES: readonly Mode[] = ['turn', 'moon', 'year'];

export interface Where {
  place: 'garden' | /** Beside Earth. */ 'earth' | 'map' | /** Beside another world. */ 'beside' | /** Standing on one. */ 'ground';
  /** The world beside or underfoot. */
  world?: string | undefined;
  /** The picture that is open beside Earth, and whether everything it asks for is done. */
  mode?: Mode; rested?: boolean;
  /** Standing on a world: its morning has come. */
  morning?: boolean;
  /** The map of every world, not the near ones. */
  far?: boolean;
  /** The pictures that are lit. */
  lit: ReadonlySet<Mode>;
  /** Worlds flown to since the page opened. */
  seen?: ReadonlySet<string>;
}
export interface Next {
  touch: /** Earth or the Moon, along its path. */ 'path' | /** The big one. */ 'button' | 'picture' | 'map' | 'world' | 'more' | 'back' | /** Whoever is there. */ 'friend';
  world?: string; picture?: Mode;
  /** Only an idea, for a child who has stopped: it does not glow, and is pointed at after a wait. */
  soft?: true;
}

/** Whether a world can be seen and tapped on the map: the planets, and close in our Moon too. */
export const onMap = (id: string, far: boolean) => { const w = worldOf(id); return far ? !w.parent : isNear(w); };

export function nextAt(at: Where): Next {
  const { place, world, far = false, lit } = at;
  if (place === 'garden') return { touch: 'button' };
  if (place === 'ground') return at.morning ? { touch: 'button', soft: true } : { touch: 'friend', soft: true };
  if (place === 'beside') return worldOf(world!).land ? { touch: 'button' } : { touch: 'back', soft: true };
  if (place === 'earth') {
    if (!at.rested) return { touch: 'path' };
    const dark = PICTURES.find((p) => !lit.has(p) && p !== at.mode);
    return dark ? { touch: 'picture', picture: dark } : { touch: 'map', soft: true };
  }
  // Somewhere not looked at today, first of all where the rocket can land.
  const open = PLANETS.concat(worldOf('moon')).filter((w) => w.orbit && w.id !== HOME && onMap(w.id, far) && !at.seen?.has(w.id));
  const fresh = open.find((w) => w.land) ?? open[0];
  return fresh ? { touch: 'world', world: fresh.id, soft: true } : { touch: far ? 'back' : 'more', soft: true };
}

/** What to say to ask for it. */
export function askFor(next: Next, at: Where): string {
  switch (next.touch) {
    case 'path': return { turn: 'Turn Earth!', moon: 'Take the Moon round!', year: 'Take Earth round the Sun!' }[at.mode ?? 'turn'];
    case 'button': return at.place === 'beside' ? 'Press the astronaut to land!' : 'Press the rocket!';
    case 'picture': return next.picture === 'moon' ? 'What does the Moon do? Press the Moon!' : next.picture === 'year' ? 'What is a year? Press the birthday cake!' : 'Press the picture of Earth!';
    case 'map': return 'Would you like to see other worlds? Press the planet!';
    case 'world': return `Tap ${called(worldOf(next.world!))} to fly there!`;
    case 'more': return 'There are more worlds! Press the planet with a ring.';
    case 'back': return at.place === 'map' ? 'Press the arrow to fly back to Earth!' : 'Press the arrow to see the map!';
    case 'friend': return 'Tap somebody, and say hello while you wait!';
  }
}

const KEY = 'spaceninja:pictures';
/** What the versions before this one kept. They asked for other things, so everybody begins at the beginning. */
const OLD = ['spaceninja:mornings', 'spaceninja:first-trip'];
export function readPictures(saved: string | null): Set<Mode> {
  let ids: unknown;
  try { ids = JSON.parse(saved ?? '[]'); } catch { ids = []; }
  return new Set(PICTURES.filter((id) => Array.isArray(ids) && ids.includes(id)));
}
export function loadPictures(): Set<Mode> {
  try {
    for (const key of OLD) localStorage.removeItem(key);
    return readPictures(localStorage.getItem(KEY));
  } catch { return new Set(); }
}
export function savePictures(lit: ReadonlySet<Mode>): void {
  try { localStorage.setItem(KEY, JSON.stringify([...lit])); } catch { /* they still count until the page closes */ }
}
