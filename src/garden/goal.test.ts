import { describe, expect, it } from 'vitest';
import { LANDINGS } from '../space/landings';
import { morningHours, morningLine, WORLDS, worldOf } from '../space/worlds';
import { allLit, askFor, GOALS, HOME, nextAt, onMap, readMornings, type Where } from './goal';
import { pulled } from './hint';
import { RIDE_SECONDS, rideRate, rideReach, rideYaw } from './journey';
import { hourAngle, turnAt } from './turning';
import { pickVoice } from './voice';

/** Landings to come: one on the near map, one only on the far one. */
const MORE = [...GOALS, 'mercury', 'pluto'];

/** Do only what is pointed at, and return every place that led through. */
function follow(goals: readonly string[], begin: Partial<Where> = {}) {
  const lit = new Set<string>(begin.lit);
  let at: Where = { place: 'garden', wants: 'night', ...begin, lit };
  const been: string[] = [];
  for (let i = 0; i < 200 && !lit.has(HOME); i++) {
    const next = nextAt(at, goals);
    been.push(`${at.place} ${at.world ?? ''} ${at.wants} ${at.far} ${lit.size}`);
    if (next.touch === 'sun') {
      if (at.place === 'ground') lit.add(at.world!);
      else if (at.wants === 'morning' && allLit(lit, goals)) lit.add(HOME);
      at = { ...at, wants: null };
    } else if (next.touch === 'world') at = { ...at, place: 'beside', world: next.world };
    else if (next.touch === 'more') at = { ...at, far: true };
    else if (next.touch === 'back') at = { ...at, place: 'map', world: undefined, far: at.place === 'map' ? false : at.far };
    else if (next.touch === 'house') at = { place: 'garden', wants: 'morning', lit };
    else if (at.place === 'beside') at = at.world === HOME ? { place: 'garden', wants: 'morning', lit } : { ...at, place: 'ground', wants: 'morning' };
    else at = { place: 'map', wants: null, lit, far: at.place === 'ground' && !onMap(at.world!, false) };
  }
  return { been, lit };
}

describe('the goal', () => {
  it('is reached by touching only what glows, without ever being in the same place twice', () => {
    for (const goals of [GOALS, MORE]) {
      const { been, lit } = follow(goals);
      expect([...lit].sort()).toEqual([...goals, HOME].sort());
      expect(new Set(been).size).toBe(been.length);
    }
  });

  it('is reached from wherever a child has wandered to', () => {
    for (const goals of [GOALS, MORE]) for (const lit of [[], ['moon'], ['mars'], [...goals]]) for (const far of [true, false]) {
      const starts: Partial<Where>[] = [{ place: 'garden', wants: null }, { place: 'garden', wants: 'morning' }, { place: 'map', wants: null }, ...WORLDS.map((w) => ({ place: 'beside' as const, world: w.id, wants: null }))];
      for (const start of starts) expect(follow(goals, { ...start, far, lit: new Set(lit) }).lit.has(HOME), JSON.stringify([start, far, lit])).toBe(true);
    }
  });

  it('never glows home before every morning has been brought, nor anywhere once it is done', () => {
    const map = { place: 'map', wants: null } as const;
    for (const far of [true, false]) {
      expect(nextAt({ ...map, far, lit: new Set(['moon']) }).touch).not.toBe('house');
      expect(nextAt({ ...map, far, lit: new Set(GOALS) }).touch).toBe('house');
      expect(nextAt({ ...map, far, lit: new Set([...GOALS, HOME]) }).soft).toBe(true);
    }
    expect(nextAt({ place: 'beside', world: HOME, wants: null, lit: new Set() })).toEqual({ touch: 'world', world: 'moon', soft: true });
    expect(nextAt({ place: 'beside', world: HOME, wants: null, lit: new Set([...GOALS, HOME]) }).soft).toBe(true);
  });

  it('only ever has an idea, not a demand, beside a world that cannot be landed on', () => {
    for (const w of WORLDS) if (!w.land) expect(nextAt({ place: 'beside', world: w.id, wants: null, lit: new Set() }).soft, w.id).toBe(true);
  });

  it('can be asked for in words everywhere', () => {
    for (const place of ['garden', 'map', 'beside', 'ground'] as const) for (const wants of ['night', 'morning', null] as const) for (const lit of [new Set<string>(), new Set(GOALS)]) for (const world of place === 'map' ? [undefined] : ['moon', 'earth', 'venus']) {
      const at: Where = { place, world, wants, lit };
      expect(askFor(nextAt(at), at)).toMatch(/pull|press|tap/i);
    }
  });
});

describe('mornings kept from earlier visits', () => {
  const read = (ids: unknown, old = false, goals = GOALS) => [...readMornings(ids === null ? null : JSON.stringify(ids), old, goals)];
  it('count for as much as they did', () => {
    expect(read(null)).toEqual([]);
    expect(read(['mars'])).toEqual(['mars']);
    expect(read(['moon', 'mars'])).toEqual(['moon', 'mars']);
    expect(read(['moon', 'mars', 'earth'])).toEqual(['moon', 'mars', 'earth']);
  });
  it('from the version with the guided trip always leave something to do', () => {
    expect(read(['moon', 'earth'], true)).toEqual(['moon']);
    expect(read(['moon', 'earth', 'mars'], true)).toEqual([]);
  });
  it('open the goal again when there is a new world to land on', () => {
    expect(read(['moon', 'mars', 'earth'], false, MORE)).toEqual(['moon', 'mars']);
  });
  it('survive nonsense', () => {
    expect(read({ a: 1 })).toEqual([]);
    expect(read([1, 'nowhere', null])).toEqual([]);
    expect([...readMornings('{', false)]).toEqual([]);
  });
});

describe('the ride past Earth on the way up', () => {
  it('carries the house well into the dark in the evening, and never too fast to follow', () => {
    for (let hour = 0; hour < 24; hour += 0.25) {
      const turn = turnAt(hour), rate = rideRate(turn), degrees = (rate * 180) / Math.PI;
      expect(degrees).toBeGreaterThan(4);
      expect(degrees).toBeLessThan(18);
      const end = Math.abs(hourAngle(turn + rate * RIDE_SECONDS) * 180) / Math.PI;
      if (hour >= 14 && hour <= 22) expect(end, `from ${hour}`).toBeGreaterThan(115);
    }
  });
  it('comes round the night side until the Sun shows behind Earth', () => {
    for (const tall of [true, false]) {
      let yaw = 72, turn = turnAt(19.3);
      const rate = rideRate(turn);
      for (let t = 0; t < RIDE_SECONDS; t += 1 / 30) {
        turn += rate / 30;
        const next = rideYaw(yaw, turn, rideReach(t, true, tall));
        expect(Math.abs(next - yaw)).toBeLessThan(1.5); // a swing, not a jump
        yaw = next;
      }
      // At 180 the Sun is straight behind Earth. It is 18 degrees wide from its middle; the view, 10 or 24.
      expect(180 - yaw).toBeLessThan(tall ? 20 : 34);
    }
  });
  it('keeps the house in the picture', () => {
    let yaw = 72, turn = turnAt(13);
    for (let i = 0; i < 300; i++) {
      turn += 0.01; yaw = rideYaw(yaw, turn);
      expect(Math.abs(hourAngle(turn - (yaw * Math.PI) / 180))).toBeLessThan(0.97);
    }
  });
});

describe('words for listening to', () => {
  it('are short', () => {
    const lines = [...WORLDS.flatMap((w) => [w.fact, morningLine(w)]), ...Object.values(LANDINGS).flatMap((l) => Object.values(l.words))];
    for (const line of lines) expect(line.split(/\s+/).length, line).toBeLessThanOrEqual(16);
  });
  it('say truly how long it is from one morning to the next', () => {
    expect(morningHours(worldOf('earth'))).toBeCloseTo(24, 0);
    expect(morningHours(worldOf('mercury')) / 24).toBeCloseTo(176, -1);
    expect(morningHours(worldOf('venus')) / 24).toBeCloseTo(117, 0);
    expect(morningLine(worldOf('jupiter'))).toContain('ten hours');
    expect(morningLine(worldOf('pluto'))).toContain('six days');
    for (const id of ['sun', 'earth', 'moon', 'uranus']) expect(morningLine(worldOf(id)), id).toBe('');
  });
});

describe('the device\'s voice', () => {
  const voice = (name: string, lang: string, localService = true, isDefault = false) => ({ name, lang, localService, default: isDefault });
  it('is British and natural where there is one, and never a joke', () => {
    const apple = [voice('Albert', 'en-US', true, true), voice('Samantha', 'en-US'), voice('Daniel', 'en-GB'), voice('Grandma', 'en-GB'), voice('Thomas', 'fr-FR')];
    expect(pickVoice(apple)!.name).toBe('Daniel');
    expect(pickVoice([...apple, voice('Kate (Enhanced)', 'en-GB')])!.name).toBe('Kate (Enhanced)');
    expect(pickVoice([voice('Google US English', 'en-US', false), voice('Google UK English Female', 'en-GB', false)])!.name).toBe('Google UK English Female');
    expect(pickVoice([voice('Bells', 'en-US'), voice('Samantha', 'en-US')])!.name).toBe('Samantha');
  });
  it('works with no signal, Android\'s spelling, and no voice at all', () => {
    expect(pickVoice([voice('Google UK English Female', 'en-GB', false), voice('English', 'en_US')], false)!.name).toBe('English');
    expect(pickVoice([voice('a', 'en_US'), voice('b', 'en_GB')])!.name).toBe('b');
    expect(pickVoice([voice('Thomas', 'fr-FR')])).toBeNull();
    expect(pickVoice([])).toBeNull();
  });
});

describe('the pulling hand', () => {
  it('only ever pulls forward, then begins again', () => {
    const show = { every: 7, from: 0.6, to: 2.6, day: 1.3, dark: 0.26 };
    for (let t = 0.05; t < 7; t += 0.05) expect(pulled(t, show)).toBeGreaterThanOrEqual(pulled(t - 0.05, show));
    expect(pulled(6.9, show)).toBe(1);
    expect(pulled(7.1, show)).toBe(0);
  });
});
