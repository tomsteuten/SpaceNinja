/**
 * The worlds you can land on. A landing is a ground scene and the words for its morning; `main.ts`
 * does the rest the same way everywhere. Each one also needs `land: true` in `worlds.ts`.
 */
import type { Home } from '../garden/homes';
import type { SkyMaps } from '../garden/sky';
import type { Ground } from './ground';
import { createMars } from './mars';
import { createMoon } from './moon';

export interface Landing {
  create(maps: SkyMaps, home: Home): Ground;
  /** What hides the change of scene on the way down: the colour of the air, or the dark. */
  veil: string;
  words: {
    /** On landing, before dawn. */
    dark: string; sunrise: string; sunset: string;
    /** When the Sun is highest, if there is something to say. */
    noon?: string;
    /** Back on the map, the first time. */
    news: string;
  };
}

export const LANDINGS: Record<string, Landing> = {
  mars: {
    create: createMars,
    veil: 'radial-gradient(circle at 50% 60%, #d99a66, #a8603a)',
    words: {
      dark: 'It is still dark on Mars. See the bright star? That is Earth, our home!',
      sunrise: 'Good morning, Mars! The Sun looks smaller here, because it is further away.',
      sunset: 'Sunset! On Mars it glows blue.',
      news: 'You saw morning on Mars! Now its little Sun shines.',
    },
  },
  moon: {
    create: createMoon,
    veil: '#05060a',
    words: {
      dark: 'It is still dark on the Moon. See the big blue ball? That is Earth, our home!',
      sunrise: 'Good morning, Moon! There is no air here, so the sky stays black.',
      noon: 'A day on the Moon lasts two whole weeks. We are making it go fast!',
      sunset: 'Sunset! Now it will be dark here for two whole weeks.',
      news: 'You saw morning on the Moon! Now the little Sun by Earth shines.',
    },
  },
};
