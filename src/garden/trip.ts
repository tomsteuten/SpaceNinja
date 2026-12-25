/**
 * The first trip: garden, blast-off, a morning on the Moon, and home in time for morning.
 *
 * Until it has been done once there is one thing to do at each moment, and nothing else can be chosen.
 * Which one is worked out afresh from where the child is, never remembered, so wandering, waiting or
 * tapping the wrong thing cannot leave the trip out of step with the picture.
 */
export type Step =
  | 'night' /* pull the Sun down */ | 'launch' /* fly up */ | 'moon' /* tap the Moon */ | 'land'
  | 'morning' /* pull the Sun up on the Moon */ | 'leave' | 'home' /* fly down from Earth */ | 'wake' /* pull the Sun up at home */;

export interface Whereabouts {
  place: 'garden' | 'earth' | 'moon' | 'ground';
  /** Whether it is day where the child stands. */
  day: boolean;
  /** The Sun has come up on the Moon on this trip. */
  sunrise: boolean;
}

export function stepAt({ place, day, sunrise }: Whereabouts): Step {
  switch (place) {
    case 'garden': return sunrise ? 'wake' : day ? 'night' : 'launch';
    case 'earth': return sunrise ? 'home' : 'moon';
    // A child back beside the Moon after its morning may go down again; there is nothing else to do there.
    case 'moon': return 'land';
    case 'ground': return sunrise ? 'leave' : 'morning';
  }
}

export interface Guide {
  /** The one thing to touch: the Sun's path, the big button or the Moon. */
  touch: 'sun' | 'button' | 'world';
  /** Read out one after the other. The last one asks, and what to touch then glows. */
  say: readonly string[];
  /** Asked again if nothing happens, or if something else is touched. */
  again: string;
}

export const GUIDE: Record<Step, Guide> = {
  night: { touch: 'sun', say: ['Look, there is the Sun! Can you pull it down?'], again: 'Pull the Sun down!' },
  launch: { touch: 'button', say: ['Night time! Where did the Sun go?', 'Let’s fly up and see! Press the rocket.'], again: 'Press the rocket!' },
  moon: { touch: 'world', say: ['There is your house, in the dark. The Sun is shining on the other side!', 'Let’s go to the Moon. Tap the Moon!'], again: 'Tap the Moon!' },
  land: { touch: 'button', say: ['Here is the Moon! Press the astronaut to land.'], again: 'Press the astronaut!' },
  morning: { touch: 'sun', say: ['It is dark on the Moon too. Can you pull the Sun up?'], again: 'Pull the Sun up!' },
  leave: { touch: 'button', say: ['Good morning, Moon! There is no air here, so the sky stays black.', 'Let’s go home. Press the rocket!'], again: 'Press the rocket!' },
  home: { touch: 'button', say: ['There is your house! Let’s go home for morning. Press the house!'], again: 'Press the house!' },
  wake: { touch: 'sun', say: ['Home again! It is nearly morning. Can you pull the Sun up?'], again: 'Pull the Sun up!' },
};

/** When the Sun comes up at home the trip is done. */
export const DONE: readonly string[] = ['Good morning! The Sun did not move. Earth turned you back to it.', 'Now you can fly anywhere! Press the rocket.'];

/** The hours the night, the Moon's morning and the morning at home wait at, so the picture still fits the words. */
export const NIGHT_HOLDS = 20.5, MORNING_HOLDS = 13, HOME_HOLDS = 9;

const KEY = 'spaceninja:first-trip';
export const isDone = (): boolean => { try { return localStorage.getItem(KEY) === 'done'; } catch { return false; } };
export const setDone = (): void => { try { localStorage.setItem(KEY, 'done'); } catch { /* then the next visit begins with it again */ } };
