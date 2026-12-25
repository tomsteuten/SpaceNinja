import { describe, expect, it } from 'vitest';
import { LANDINGS } from '../space/landings';
import { WORLDS } from '../space/worlds';
import { pulled } from './hint';
import { DONE, GUIDE, stepAt, type Step, type Whereabouts } from './trip';
import { pickVoice } from './voice';

describe('the first trip', () => {
  it('goes from the garden to the Moon and home, one step at a time', () => {
    const walk: [Whereabouts['place'], boolean, boolean][] = [
      ['garden', true, false], ['garden', false, false], ['earth', false, false], ['moon', false, false], ['ground', false, false],
      ['ground', true, true], ['earth', true, true], ['garden', false, true],
    ];
    expect(walk.map(([place, day, sunrise]) => stepAt({ place, day, sunrise }))).toEqual(['night', 'launch', 'moon', 'land', 'morning', 'leave', 'home', 'wake'] satisfies Step[]);
  });

  it('always has something to do, wherever the child has got to and whatever the hour', () => {
    for (const place of ['garden', 'earth', 'moon', 'ground'] as const) for (const day of [true, false]) for (const sunrise of [true, false]) {
      const guide = GUIDE[stepAt({ place, day, sunrise })];
      expect(guide.say.length).toBeGreaterThan(0);
      // The last thing said is what to do, and only that is asked again.
      expect(guide.say.at(-1)!).toMatch(/pull|press|tap/i);
      expect(guide.again).toMatch(/pull|press|tap/i);
    }
  });
});

describe('words for listening to', () => {
  it('are short', () => {
    const lines = [
      ...Object.values(GUIDE).flatMap((g) => [...g.say, g.again]), ...DONE,
      ...WORLDS.map((w) => w.fact), ...Object.values(LANDINGS).flatMap((l) => Object.values(l.words)),
    ];
    for (const line of lines) expect(line.split(/\s+/).length, line).toBeLessThanOrEqual(16);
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
