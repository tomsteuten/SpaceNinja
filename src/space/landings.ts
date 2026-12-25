/**
 * The worlds you can land on. A landing is a ground scene and the words for its morning; `main.ts`
 * does the rest the same way everywhere. Each one also needs `land: true` in `worlds.ts`.
 */
import type { Home } from '../garden/homes';
import type { SkyMaps } from '../garden/sky';
import type { Ground } from './ground';
import { createMars } from './mars';
import { createMoon } from './moon';
import { fetchLand } from './moonLand';

export interface Landing {
  create(maps: SkyMaps, home: Home): Ground;
  /** Sends for what the ground needs, when the child sets off for this world. */
  fetch?(): void;
  /** What hides the change of scene on the way down: the colour of the air, or the dark. */
  veil: string;
  /** The colours of its little window on the map: the ground, and the sky by day. */
  window: { ground: string; sky: string };
  words: {
    /** On landing, before dawn. What to do is said after it. */
    dark: string;
    /** What is special about the morning, once we have been turned round to the Sun. */
    sunrise: string;
    sunset: string;
    /** When the Sun is highest, if there is something to say. */
    noon?: string;
  };
}

/** In the order their mornings are suggested. */
export const LANDINGS: Record<string, Landing> = {
  moon: {
    create: createMoon,
    fetch: fetchLand,
    veil: '#05060a',
    window: { ground: '#b4b8c4', sky: '#05060f' },
    words: {
      dark: 'It is still dark on the Moon. See the big blue ball? That is Earth!',
      sunrise: 'There is no air here, so the sky stays black.',
      noon: 'Daytime here really lasts two weeks. We are making it go fast!',
      sunset: 'Sunset! Now it will be dark for two whole weeks.',
    },
  },
  mars: {
    create: createMars,
    veil: 'radial-gradient(circle at 50% 60%, #d99a66, #a8603a)',
    window: { ground: '#c4562f', sky: '#e8b083' },
    words: {
      dark: 'It is still dark on Mars. See the bright star? That is Earth!',
      sunrise: 'The Sun looks smaller here, because it is further away.',
      sunset: 'Sunset! On Mars it glows blue.',
    },
  },
};
