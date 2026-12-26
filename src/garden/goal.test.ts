import { describe, expect, it } from 'vitest';
import { LANDINGS } from '../space/landings';
import { morningHours, morningLine, WORLDS, worldOf } from '../space/worlds';
import { askFor, HOME, nextAt, onMap, PICTURES, readPictures, type Where } from './goal';
import type { Mode } from './letgo';
import { pulled } from './hint';
import { pickVoice } from './voice';

const every: Where[] = [[], ['turn'], ['moon'], [...PICTURES]].flatMap((ids) => {
  const lit = new Set(ids as Mode[]);
  return [
    { place: 'garden', lit }, { place: 'map', lit }, { place: 'map', far: true, lit },
    ...PICTURES.flatMap((mode) => [true, false].map((rested) => ({ place: 'earth', mode, rested, lit }) as Where)),
    ...WORLDS.filter((w) => w.id !== HOME).map((w) => ({ place: 'beside', world: w.id, lit }) as Where),
    ...WORLDS.filter((w) => w.land).flatMap((w) => [true, false].map((morning) => ({ place: 'ground', world: w.id, morning, lit }) as Where)),
  ] as Where[];
});

describe('what to touch next', () => {
  it('finishes the first part by touching only what is asked for', () => {
    const lit = new Set<Mode>();
    expect(nextAt({ place: 'garden', lit }).touch).toBe('button');
    for (const mode of PICTURES) {
      expect(nextAt({ place: 'earth', mode, rested: false, lit }).touch).toBe('path');
      lit.add(mode);
      const next = nextAt({ place: 'earth', mode, rested: true, lit });
      expect(next.touch).toBe(lit.size < PICTURES.length ? 'picture' : 'map');
    }
  });
  it('is something, everywhere, and can be asked for in words', () => {
    for (const at of every) expect(askFor(nextAt(at), at), JSON.stringify(at)).toMatch(/press|tap|turn|take/i);
  });
  it('only ever has an idea out in space, never a demand', () => {
    for (const at of every) if (at.place === 'map' || at.place === 'ground' || at.place === 'beside' && !worldOf(at.world!).land) expect(nextAt(at).soft, JSON.stringify(at)).toBe(true);
  });
  it('suggests each world on the map, and then the way out of it', () => {
    for (const far of [false, true]) {
      const seen = new Set<string>();
      for (let i = 0; i < 20; i++) { const n = nextAt({ place: 'map', far, lit: new Set(), seen }); if (n.touch !== 'world') break; expect(onMap(n.world!, far)).toBe(true); expect(seen.has(n.world!)).toBe(false); seen.add(n.world!); }
      expect(seen.size).toBeGreaterThan(2);
      expect(nextAt({ place: 'map', far, lit: new Set(), seen }).touch).toBe(far ? 'back' : 'more');
    }
  });
});

describe('pictures kept from earlier visits', () => {
  it('count, and nonsense or another version\'s does not', () => {
    const read = (ids: unknown) => [...readPictures(ids === null ? null : JSON.stringify(ids))];
    expect(read(null)).toEqual([]);
    expect(read(['moon', 'turn'])).toEqual(['turn', 'moon']);
    expect(read(['moon', 'mars', 'earth'])).toEqual(['moon']);
    expect(read({ a: 1 })).toEqual([]);
    expect(read([1, null])).toEqual([]);
    expect([...readPictures('{')]).toEqual([]);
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
    const show = { every: 7, from: 0.6, to: 2.6 };
    for (let t = 0.05; t < 7; t += 0.05) expect(pulled(t, show)).toBeGreaterThanOrEqual(pulled(t - 0.05, show));
    expect(pulled(6.9, show)).toBe(1);
    expect(pulled(7.1, show)).toBe(0);
  });
});
