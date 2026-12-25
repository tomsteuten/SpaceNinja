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
  /** Where on its orbit it is, in degrees. Planets stay there, in a loose line, so they can be tapped; moons begin there. */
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
  /** One thing to know, read out after its name. Short: it is for listening to. */
  fact: string;
  /** Nobody has photographed it close up: the map is an artist's idea and is labelled as one. */
  painted?: boolean;
}

export const WORLDS: readonly World[] = [
  { id: 'sun', name: 'The Sun', size: 109, orbit: 0, at: 0, day: 609, year: 0, lean: 7, fact: 'This is our star. It gives Earth light and warmth.' },
  { id: 'mercury', name: 'Mercury', size: 0.383, orbit: 14, at: -16, day: 1407, year: 88, lean: 0, fact: 'The closest planet to the Sun. The Sun looks huge from here!' },
  { id: 'venus', name: 'Venus', size: 0.949, orbit: 19, at: 13, day: -5832, year: 225, lean: 3, air: 0xffe2a8, haze: 0.55, fact: 'This planet spins backwards! The Sun comes up where ours goes down.' },
  { id: 'earth', name: 'Earth', size: 1, orbit: 25, at: -7, day: 24, year: 365.25, lean: 23.4, fact: 'This is our home, seen from space!' },
  { id: 'mars', name: 'Mars', land: true, face: -70, size: 0.532, orbit: 31, at: 10, day: 24.6, year: 687, lean: 25.2, towards: 60, air: 0xffb98a, haze: 0.2, fact: 'The red planet. A day here is almost as long as ours.' },
  { id: 'ceres', name: 'Ceres', size: 0.074, orbit: 36, at: -9, day: 9.1, year: 1682, lean: 4, fact: 'A tiny dwarf planet, out among the space rocks.' },
  { id: 'jupiter', name: 'Jupiter', face: -45, size: 11.2, orbit: 46, at: 4, day: 9.9, year: 4333, lean: 3.1, air: 0xffe0c0, haze: 0.18, shape: [1, 0.935, 1], fact: 'The biggest planet of all, and the fastest spinner!' },
  { id: 'saturn', name: 'Saturn', size: 9.45, orbit: 61, at: -6, day: 10.7, year: 10759, lean: 26.7, towards: 80, air: 0xffedc4, haze: 0.18, rings: 'saturn', shape: [1, 0.902, 1], fact: 'Look at its beautiful rings! They are made of ice and rock.' },
  { id: 'uranus', name: 'Uranus', size: 4.01, orbit: 74, at: 7, day: -17.2, year: 30687, lean: 82.2, towards: 35, air: 0xd0fbff, haze: 0.3, rings: 'uranus', fact: 'This planet lies on its side.' },
  { id: 'neptune', name: 'Neptune', face: 10, size: 3.88, orbit: 85, at: -4, day: 16.1, year: 60190, lean: 28.3, towards: 60, air: 0x8fc0ff, haze: 0.3, fact: 'The farthest planet. From here the Sun is just a very bright star.' },
  { id: 'pluto', name: 'Pluto', face: 200, size: 0.187, orbit: 93, at: 7, day: -153, year: 90560, lean: 57, towards: 60, air: 0xaaccff, haze: 0.1, fact: 'A dwarf planet with a big icy heart.' },
  { id: 'haumea', name: 'Haumea', size: 0.12, orbit: 100, at: -7, day: 3.9, year: 103410, lean: 20, towards: 70, rings: 'haumea', shape: [1.35, 0.68, 0.98], painted: true, fact: 'It spins so fast that it has stretched into an egg!' },
  { id: 'makemake', name: 'Makemake', size: 0.112, orbit: 106, at: 5, day: 22.8, year: 111845, lean: 10, painted: true, fact: 'A tiny, frozen dwarf planet. Nobody has ever seen it up close.' },
  { id: 'eris', name: 'Eris', size: 0.182, orbit: 113, at: -5, day: 379, year: 204199, lean: 30, towards: 40, painted: true, fact: 'So far away that sunshine takes more than half a day to get here.' },

  { id: 'moon', name: 'The Moon', land: true, parent: 'earth', size: 0.273, orbit: 2.2, at: 321, day: 0, year: 27.3, lean: 0, fact: 'Our own Moon. Daytime here lasts two weeks, and so does the night.' },
  { id: 'io', name: 'Io', parent: 'jupiter', size: 0.286, orbit: 1.36, at: 200, day: 0, year: 1.77, lean: 0, fact: 'It is covered in volcanoes! Some are erupting right now.' },
  { id: 'europa', name: 'Europa', parent: 'jupiter', size: 0.245, orbit: 1.62, at: 100, day: 0, year: 3.55, lean: 0, fact: 'A ball of cracked ice, with a dark ocean hiding underneath.' },
  { id: 'ganymede', name: 'Ganymede', parent: 'jupiter', size: 0.413, orbit: 1.92, at: 150, day: 0, year: 7.15, lean: 0, fact: 'The biggest moon of all. It is even bigger than Mercury!' },
  { id: 'callisto', name: 'Callisto', parent: 'jupiter', size: 0.378, orbit: 2.25, at: 60, day: 0, year: 16.7, lean: 0, fact: 'Look at all the craters, where space rocks bumped into it.' },
  { id: 'rhea', name: 'Rhea', parent: 'saturn', size: 0.12, orbit: 2.55, at: 160, day: 0, year: 4.52, lean: 0, fact: 'A big snowball of ice and rock.' },
  { id: 'titan', name: 'Titan', parent: 'saturn', size: 0.404, orbit: 2.9, at: 95, day: 0, year: 15.9, lean: 0, air: 0xffb14a, haze: 0.75, fact: 'A moon with thick orange air, and lakes that are not water.' },
  { id: 'iapetus', name: 'Iapetus', parent: 'saturn', size: 0.115, orbit: 3.25, at: 215, day: 0, year: 79.3, lean: 0, fact: 'One half is dark and one half is bright!' },
  { id: 'triton', name: 'Triton', parent: 'neptune', size: 0.212, orbit: 2.0, at: 294, from: -22, day: 0, year: -5.88, lean: 0, air: 0xcfe0ff, haze: 0.08, fact: 'This moon goes round its planet backwards!' },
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
/** Our Moon on the close map, from Earth, in Earth radii: beside it, on a tall screen and on a wide one. */
export const MOON_ON_MAP: Record<'tall' | 'wide', [number, number, number]> = { tall: [0.5, 0, -5], wide: [5, 0, 0.6] };
/** How far the rings reach, in radii of the world. */
export const RINGS = { saturn: { inner: 1.24, outer: 2.27 }, uranus: { inner: 1.6, outer: 2.02 }, haumea: { inner: 1.75, outer: 1.95 } } as const;
export const reach = (w: World) => (w.rings ? RINGS[w.rings].outer : Math.max(...(w.shape ?? [1])));

/** Real hours squeezed into seconds: faster worlds still spin faster, and Earth's day is `EARTH_DAY`. */
export const EARTH_DAY = 30;
export const daySeconds = (hours: number) => EARTH_DAY * Math.sign(hours) * Math.pow(Math.abs(hours) / 24, 0.55);
/** Seconds for a moon to go once round, by the same squeeze. */
export const moonSeconds = (days: number) => EARTH_DAY * 1.6 * Math.sign(days) * Math.pow(Math.abs(days), 0.6);
/** Where our Moon is on its way round when it is flown to from the map, in degrees: from here the way there and back is well clear of Earth. */
export const MOON_MET = 60;
/** The worlds on the first, close map: the Sun and its four nearest planets. The rest are a step further out. */
export const isNear = (w: World) => planetOf(w).orbit <= worldOf('mars').orbit;

/** How long a year is, said in birthdays. Only for worlds that go round the Sun. */
export function yearLine(w: World): string {
  const years = w.year / 365.25;
  if (w.id === 'earth') return 'Once round the Sun is one year. Then it is your birthday again!';
  if (years < 0.5) return `It races round the Sun! You would have ${{ 4: 'four' }[Math.floor(1 / years)] ?? Math.floor(1 / years)} birthdays every year here.`;
  if (years < 1) return 'Its year is shorter than ours. Your birthday would come sooner here!';
  if (years < 2) return 'You would wait almost two years for your birthday here!';
  return `You would wait about ${Math.round(years)} years for your birthday here!`;
}

/** The hours from one morning to the next: a turn, and a little more or less because the world also goes round the Sun. */
export const morningHours = (w: World) => 1 / Math.abs(1 / w.day - 1 / (w.year * 24));
const COUNT = ['', '', '', '', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven'];
/**
 * How often morning comes there, because every world turns. Only for planets. Uranus lies on its side,
 * where mornings are another story, so it says nothing.
 */
export function morningLine(w: World): string {
  if (w.parent || !w.orbit || w.id === 'earth' || Math.abs(w.lean - 90) < 20) return '';
  const hours = morningHours(w), days = Math.round(hours / 24);
  if (hours < 11.5) return `It turns so fast that morning comes every ${COUNT[Math.round(hours)]} hours!`;
  if (hours < 20) return 'It turns faster than Earth, so morning comes sooner there.';
  if (hours < 30) return 'It turns about as fast as Earth. Morning comes once a day, like ours!';
  return `It turns slowly. You would wait ${COUNT[days] ?? days} days for the next morning!`;
}
