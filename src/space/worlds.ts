/**
 * The solar system the rocket flies round: every planet, the dwarf planets and the major moons.
 *
 * What is true: the order from the Sun, which world is bigger than which, which way and how far each
 * one leans and spins, which spins and orbits are faster, and the maps. What is squeezed: distances
 * and the sizes of the giants, or nothing would fit on a screen, and the length of days and years.
 */
export interface World {
  id: string;
  name: string;
  /** The world this one goes round. Absent for those that go round the Sun. */
  parent?: string;
  /** True radius, in Earths. */
  size: number;
  /** Planets: squeezed distance from the Sun, in Earth radii. Moons: in radii of the parent. */
  orbit: number;
  /** Where on its orbit it waits, in degrees. On the map the planets wait in a loose line. */
  at: number;
  /** Hours for one turn; negative spins the other way. Zero keeps one face to its parent. */
  day: number;
  /** Earth days to go once round. */
  year: number;
  /** How far the axis leans, in degrees, and towards which compass point of the picture. */
  lean: number;
  towards?: number;
  /** Colour of the air seen edge-on, if there is any. */
  air?: number;
  haze?: number;
  rings?: 'saturn' | 'uranus' | 'haumea';
  /** Squashed or stretched worlds: scale along x, y (the axis) and z. */
  shape?: [number, number, number];
  /** You can land here and watch the Sun come up. */
  land?: boolean;
  /** Longitude to show first: where the famous thing is. */
  face?: number;
  /** Height to look from first, in degrees, if not a little above. */
  from?: number;
  /** One thing to know, spoken where a recording exists (`line`). */
  fact: string;
  line?: 'earth' | 'sun' | 'moon' | 'mars' | 'saturn';
  /** Nobody has photographed it close up: the map is an artist's idea and is labelled as one. */
  painted?: boolean;
}

export const WORLDS: readonly World[] = [
  { id: 'sun', name: 'The Sun', size: 109, orbit: 0, at: 0, day: 609, year: 0, lean: 7, fact: 'We made it to the Sun! It is our nearest star. It gives Earth light and warmth.', line: 'sun' },
  { id: 'mercury', name: 'Mercury', size: 0.383, orbit: 14, at: -16, day: 1407, year: 88, lean: 0, fact: 'The closest planet to the Sun. From here the Sun looks almost three times wider.' },
  { id: 'venus', name: 'Venus', size: 0.949, orbit: 19, at: 13, day: -5832, year: 225, lean: 3, air: 0xffe2a8, haze: 0.55, fact: 'Venus spins backwards, so here the Sun comes up in the west.' },
  { id: 'earth', name: 'Earth', size: 1, orbit: 25, at: -7, day: 24, year: 365.25, lean: 23.4, fact: 'We made it to Earth! This is our home, seen from space.', line: 'earth' },
  { id: 'mars', name: 'Mars', land: true, face: -70, size: 0.532, orbit: 31, at: 10, day: 24.6, year: 687, lean: 25.2, towards: 60, air: 0xffb98a, haze: 0.2, fact: 'Watch day come to Mars. A day here is almost exactly as long as a day on Earth.', line: 'mars' },
  { id: 'ceres', name: 'Ceres', size: 0.074, orbit: 36, at: -9, day: 9.1, year: 1682, lean: 4, fact: 'A dwarf planet. It lives among the space rocks between Mars and Jupiter.' },
  { id: 'jupiter', name: 'Jupiter', face: -45, size: 11.2, orbit: 46, at: 4, day: 9.9, year: 4333, lean: 3.1, air: 0xffe0c0, haze: 0.18, shape: [1, 0.935, 1], fact: 'The biggest planet, and the fastest spinner. Its whole day is only ten hours.' },
  { id: 'saturn', name: 'Saturn', size: 9.45, orbit: 61, at: -6, day: 10.7, year: 10759, lean: 26.7, towards: 80, air: 0xffedc4, haze: 0.18, rings: 'saturn', shape: [1, 0.902, 1], fact: 'Watch day come to Saturn. It spins so fast that a whole day here is only about ten hours long.', line: 'saturn' },
  { id: 'uranus', name: 'Uranus', size: 4.01, orbit: 74, at: 7, day: -17.2, year: 30687, lean: 82.2, towards: 35, air: 0xd0fbff, haze: 0.3, rings: 'uranus', fact: 'Uranus lies on its side. At its poles, one day of sunshine lasts for years and years.' },
  { id: 'neptune', name: 'Neptune', face: 10, size: 3.88, orbit: 85, at: -4, day: 16.1, year: 60190, lean: 28.3, towards: 60, air: 0x8fc0ff, haze: 0.3, fact: 'The farthest planet. From here the Sun is just a very, very bright star.' },
  { id: 'pluto', name: 'Pluto', face: 200, size: 0.187, orbit: 93, at: 7, day: -153, year: 90560, lean: 57, towards: 60, air: 0xaaccff, haze: 0.1, fact: 'A dwarf planet with a big icy heart. The Sun comes up only once every six days.' },
  { id: 'haumea', name: 'Haumea', size: 0.12, orbit: 100, at: -7, day: 3.9, year: 103410, lean: 20, towards: 70, rings: 'haumea', shape: [1.35, 0.68, 0.98], painted: true, fact: 'It spins so fast that it has stretched into the shape of an egg.' },
  { id: 'makemake', name: 'Makemake', size: 0.112, orbit: 106, at: 5, day: 22.8, year: 111845, lean: 10, painted: true, fact: 'A tiny, frozen dwarf planet. Nobody has ever seen it up close.' },
  { id: 'eris', name: 'Eris', size: 0.182, orbit: 113, at: -5, day: 379, year: 204199, lean: 30, towards: 40, painted: true, fact: 'So far away that sunlight takes more than half a day to get here.' },

  { id: 'moon', name: 'The Moon', land: true, parent: 'earth', size: 0.273, orbit: 2.2, at: 321, day: 0, year: 27.3, lean: 0, fact: 'Watch day come to the Moon. Its days are very long: two weeks of sunshine, then two weeks of dark.', line: 'moon' },
  { id: 'io', name: 'Io', parent: 'jupiter', size: 0.286, orbit: 1.36, at: 200, day: 0, year: 1.77, lean: 0, fact: 'Covered in volcanoes! Hundreds of them, and some are erupting right now.' },
  { id: 'europa', name: 'Europa', parent: 'jupiter', size: 0.245, orbit: 1.62, at: 100, day: 0, year: 3.55, lean: 0, fact: 'A ball of cracked ice, with a deep dark ocean hiding underneath.' },
  { id: 'ganymede', name: 'Ganymede', parent: 'jupiter', size: 0.413, orbit: 1.92, at: 150, day: 0, year: 7.15, lean: 0, fact: 'The biggest moon of all. It is even bigger than the planet Mercury.' },
  { id: 'callisto', name: 'Callisto', parent: 'jupiter', size: 0.378, orbit: 2.25, at: 60, day: 0, year: 16.7, lean: 0, fact: 'Space rocks have been bumping into Callisto for billions of years. Look at all the craters!' },
  { id: 'rhea', name: 'Rhea', parent: 'saturn', size: 0.12, orbit: 2.55, at: 160, day: 0, year: 4.52, lean: 0, fact: 'A big snowball of ice and rock, going round and round Saturn.' },
  { id: 'titan', name: 'Titan', parent: 'saturn', size: 0.404, orbit: 2.9, at: 95, day: 0, year: 15.9, lean: 0, air: 0xffb14a, haze: 0.75, fact: 'A moon with thick orange air, and lakes and rain, but not water ones.' },
  { id: 'iapetus', name: 'Iapetus', parent: 'saturn', size: 0.115, orbit: 3.25, at: 215, day: 0, year: 79.3, lean: 0, fact: 'One half is dark and one half is bright, like a two-colour ball.' },
  { id: 'triton', name: 'Triton', parent: 'neptune', size: 0.212, orbit: 2.0, at: 294, from: -22, day: 0, year: -5.88, lean: 0, air: 0xcfe0ff, haze: 0.08, fact: 'This moon goes round its planet backwards, and shoots out icy fountains.' },
  { id: 'charon', name: 'Charon', parent: 'pluto', size: 0.095, orbit: 2.05, at: 140, day: 0, year: 6.39, lean: 0, fact: 'Pluto and Charon always face each other, as if they were dancing.' },
];

export const worldOf = (id: string): World => {
  const world = WORLDS.find((w) => w.id === id);
  if (!world) throw new Error(`No world called ${id}`);
  return world;
};
/** Its name in the middle of a sentence. */
export const called = (w: World) => w.name.replace(/^The /, 'the ');
/** The planet a world belongs with on the map. */
export const planetOf = (w: World) => (w.parent ? worldOf(w.parent) : w);
export const PLANETS = WORLDS.filter((w) => !w.parent);
export const moonsOf = (id: string) => WORLDS.filter((w) => w.parent === id);

/** Size up close, in Earth radii: true up to Earth, then squeezed so the giants still fit. */
export function shownSize(w: World): number {
  if (w.id === 'sun') return 8;
  return w.size <= 1 ? w.size : Math.pow(w.size, 0.6);
}
/** Size on the map of the whole system: everything big enough to see, still in the right order. */
export function mapSize(w: World): number {
  if (w.id === 'sun') return 8;
  return 1.05 + 1.05 * Math.pow(w.size, 0.52);
}
/** How far the rings reach, in radii of the world. */
export const RINGS = { saturn: { inner: 1.24, outer: 2.27 }, uranus: { inner: 1.6, outer: 2.02 }, haumea: { inner: 1.75, outer: 1.95 } } as const;
export const reach = (w: World) => (w.rings ? RINGS[w.rings].outer : Math.max(...(w.shape ?? [1])));

/** Real hours squeezed into seconds: faster worlds still spin faster, and Earth's day is `EARTH_DAY`. */
export const EARTH_DAY = 30;
export const daySeconds = (hours: number) => EARTH_DAY * Math.sign(hours) * Math.pow(Math.abs(hours) / 24, 0.55);
/** Seconds for a moon to go once round, by the same squeeze. */
export const moonSeconds = (days: number) => EARTH_DAY * 1.6 * Math.sign(days) * Math.pow(Math.abs(days), 0.6);
/**
 * Turns round the Sun in the two years the map plays over and over. Rounded to whole turns, so
 * everything is back in line at the end: Mercury 8, Venus 3, Earth 2, Mars 1. Jupiter would do a
 * sixth of a turn and the rest far less, so past Mars they wait.
 */
export const turnsInTwoYears = (w: World) => (w.year ? Math.round(730.5 / w.year) : 0);
