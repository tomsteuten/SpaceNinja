/*
 * The garden (the front page): the rocket goes, Earth turns and the Sun stays, and from beside Earth everything else is
 * open. With real pointer input, and without expecting exact words or one fixed way through; the maths is covered in
 * src/garden and src/space.
 */
import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';

type Spot = [number, number];
const garden = <T>(page: Page, what: string, ...args: unknown[]): Promise<T> => page.evaluate(([w, a]) => (window as any).garden[w as string](...a as unknown[]), [what, args] as const);
const state = (page: Page) => garden<any>(page, 'state');
/** Skip ahead, so a slow test machine does not have to draw every frame. */
const run = (page: Page, seconds: number) => garden<void>(page, 'run', seconds);
const find = (page: Page, id: string) => garden<Spot>(page, 'find', id);

/** With reduced motion a trip is a short timed cut, so let time pass until it is over, whichever way it goes. */
const until = async (page: Page, expected: object, step = 1) => {
  await expect.poll(async () => { await run(page, step); return state(page); }, { intervals: [80] }).toMatchObject(expected);
  await garden(page, 'draw'); // `run` stops the animation, and the cut may have ended since it last drew
};
const open = async (page: Page, now = '2026-12-25T15:00Z') => {
  await page.goto(`/?now=${now}`);
  await expect(page.locator('#cover')).toHaveClass(/away/);
};
const play = (page: Page) => page.getByRole('button', { name: 'Play', exact: true }).click();
const rocket = (page: Page) => page.getByRole('button', { name: 'Fly up to space' }).click();
const picture = (page: Page, name: string) => page.getByRole('navigation', { name: 'What to do with Earth' }).getByRole('button', { name });
const back = (page: Page) => page.locator('#back').click();
const world = (page: Page, name: string) => page.getByRole('navigation', { name: 'Worlds' }).getByRole('button', { name });

async function drag(page: Page, path: Spot[]) {
  await page.mouse.move(...path[0]!);
  await page.mouse.down();
  for (const p of path.slice(1)) await page.mouse.move(...p);
  await page.waitForTimeout(120);
  await page.mouse.up();
}
const line = (from: Spot, to: Spot): Spot[] => Array.from({ length: 11 }, (_, i) => [from[0] + ((to[0] - from[0]) * i) / 10, from[1] + ((to[1] - from[1]) * i) / 10]);

/** Up from the garden to beside Earth. */
async function up(page: Page) {
  await play(page);
  await run(page, 0.1);
  await rocket(page);
  await until(page, { place: 'earth', mixing: false });
  await run(page, 2); // the window opens
}

/** Let time pass until something is pointed at, then really touch exactly that, and say what it was. */
async function follow(page: Page): Promise<string> {
  await expect.poll(async () => { await run(page, 0.7); return (await state(page)).points; }, { intervals: [60] }).toBeTruthy();
  const s = await state(page);
  await expect(page.locator('#hint')).toHaveAttribute('data-at', s.points === 'friend' ? 'world' : s.points);
  if (s.points === 'path') {
    const path = await garden<Spot[] | null>(page, 'path');
    if (path) await drag(page, path);
  } else if (s.points === 'world') await page.mouse.click(...await find(page, s.next.world));
  else if (s.points === 'picture') await page.locator('#pictures button').nth(['turn', 'moon', 'year'].indexOf(s.next.picture)).click();
  else await page.locator({ button: '#fly', map: '#map', more: '#more', back: '#back' }[s.points as string]!).click();
  return s.points;
}

test('doing only what is pointed at turns Earth, takes the Moon round, goes round the Sun, and leads out to the map', async ({ page }) => {
  // A device voice that finishes at once and remembers what it said.
  await page.addInitScript(() => {
    const said: string[] = (window as any).said = [];
    class Line extends EventTarget { onend: (() => void) | null = null; constructor(public text: string) { super(); } }
    const voice = { name: 'Test', lang: 'en-GB', localService: true, default: true };
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: Line });
    Object.defineProperty(window, 'speechSynthesis', { value: { speaking: false, pending: false, getVoices: () => [voice], addEventListener() {}, cancel() {}, speak(line: Line) { said.push(line.text); line.onend?.(); } } });
  });
  const said = () => page.evaluate(() => (window as any).said as string[]);
  await open(page);
  const again = page.getByRole('button', { name: 'Play it all again' });
  // Nothing is said before the first touch, because browsers would not play it.
  await expect(page.locator('#hint')).toHaveAttribute('data-at', 'start');
  await expect(again).toBeHidden();
  expect(await said()).toEqual([]);
  await play(page);
  expect(await said()).toHaveLength(1); // said from inside the touch

  // The first part: the rocket, and then Earth, and only then a choice.
  expect(await follow(page)).toBe('button');
  await until(page, { place: 'earth', mixing: false });
  await expect(page.locator('#pictures')).toBeHidden();
  const steps: string[] = [];
  while (!(await state(page)).lit.includes('turn') && steps.length < 12) steps.push(await follow(page));
  expect(new Set(steps)).toEqual(new Set(['path']));
  await run(page, 0.1);
  await expect(page.locator('#pictures')).toBeVisible();

  while (steps.at(-1) !== 'map' && steps.length < 60) steps.push(await follow(page));
  expect((await state(page)).lit.sort()).toEqual(['moon', 'turn', 'year']);
  await until(page, { place: 'space', focus: null, flying: false });
  expect((await said()).length).toBeGreaterThan(8);

  // Remembered next time, and there to be played again from the start.
  await page.reload();
  await expect(page.locator('#cover')).toHaveClass(/away/);
  expect((await state(page)).lit).toHaveLength(3);
  await again.click();
  expect((await state(page)).lit).toEqual([]);
});

test('a child who only watches sees it all done by the hand', async ({ page }) => {
  await open(page);
  await up(page);
  await expect.poll(async () => { await run(page, 5); return (await state(page)).lit; }, { intervals: [60] }).toEqual(['turn']);
  await expect.poll(async () => { await run(page, 5); return (await state(page)).rested; }, { intervals: [60] }).toBe(true);
});

for (const zone of ['Europe/London', 'Australia/Sydney']) test.describe(zone, () => {
  test.use({ timezoneId: zone });
  test('the Sun stays where it is, whatever a finger does', async ({ page }) => {
    await open(page);
    await play(page);
    await run(page, 0.5);
    const { width, height } = page.viewportSize()!, spot = (s: any): Spot => [s.sun.x, s.sun.y];
    // In the garden: pulled, it does not move, and nor does time.
    const before = await state(page);
    await drag(page, line([width * 0.3, height * 0.35], [width * 0.8, height * 0.35]));
    expect((await state(page)).turn).toBe(before.turn);

    // From letting go on, through a whole turn of Earth, it is in one place.
    await rocket(page);
    await until(page, { place: 'leave' }, 0.2);
    await run(page, 0.05);
    const [x, y] = spot(await state(page)), face: number[] = (await state(page)).sunFace, still = async (what: string) => {
      const now = await state(page), [a, b] = spot(now);
      expect(Math.hypot(a - x, b - y), what).toBeLessThan(3);
      now.sunFace.forEach((v: number, i: number) => expect(v, `${what}: its face`).toBeCloseTo(face[i]!, 3)); // nor does it turn, which draws the eye
    };
    // And the child's own house is whole and in sight, because it is what moves.
    const whole = async (what: string) => {
      const b = await garden<{ l: number; t: number; r: number; b: number }>(page, 'box');
      expect(Math.min(b.l, b.t, width - b.r, height - b.b), what).toBeGreaterThan(-3);
    };
    // On the way up only the camera moves: Earth waits, or nobody can tell which of the two it is.
    const waits = (await state(page)).turn;
    for (let i = 0; i < 10 && (await state(page)).place === 'leave'; i++) { expect((await state(page)).turn).toBe(waits); await run(page, 0.9); await still('leaving'); await whole('leaving'); await page.waitForTimeout(50); }
    await until(page, { place: 'earth', mixing: false });
    await still('beside Earth');
    await whole('beside Earth');
    // Then Earth turns by itself, from day into night, before anything is asked for.
    expect((await state(page)).day).toBe(true);
    for (let i = 0; i < 20 && !(await state(page)).points; i++) { await run(page, 0.9); await still('Earth turning'); await whole('Earth turning'); }
    expect((await state(page)).day).toBe(false);
    const from = (await state(page)).turn;
    for (let i = 0; i < 4; i++) { const path = await garden<Spot[] | null>(page, 'path'); if (path) await drag(page, path); await run(page, 0.3); await still('turning Earth'); }
    expect((await state(page)).turn).toBeGreaterThan(from + 2);

    // Pulled out here, it stays too, and says so.
    const turn = (await state(page)).turn;
    await drag(page, line([x, y], [width / 2, height / 2]));
    await still('pulled');
    expect(Math.abs((await state(page)).turn - turn)).toBeLessThan(0.05);
    await picture(page, 'The Moon').click();
    await until(page, { mode: 'moon', mixing: false });
    await still('the Moon');
    await run(page, 8);
    await still('the Moon');
    // Further away for the year, it is in the middle, and stays there.
    await picture(page, 'A year').click();
    await until(page, { mode: 'year', mixing: false });
    const middle = spot(await state(page)), year = (await state(page)).year;
    await run(page, 12);
    const now = await state(page);
    expect(now.year).toBeGreaterThan(year + 0.5);
    expect(Math.hypot(now.sun.x - middle[0], now.sun.y - middle[1])).toBeLessThan(2);
  });
});

test('Earth turned back gives a long way, and rolls on again when it is let go', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('spaceninja:pictures', '["turn"]'));
  await open(page);
  await up(page);
  await expect(page.locator('#pictures')).toBeVisible(); // been here before: nothing has to be done first
  await expect(page.locator('#pane')).toBeVisible();
  await run(page, 6); // the house well round, clear of the edge of a narrow screen
  const before = (await state(page)).turn, path = await garden<Spot[]>(page, 'turning', -1.6);
  await page.mouse.move(...path[0]!);
  await page.mouse.down();
  for (const p of path.slice(1)) await page.mouse.move(...p);
  await run(page, 0.05);
  const held = await state(page);
  expect(before - held.turn).toBeGreaterThan(0.7); // over 40 degrees
  expect(before - held.turn).toBeLessThan(1.6); // less than the finger went: it is heavy
  expect(held.held).toBeGreaterThan(0.3);
  await page.waitForTimeout(120);
  await page.mouse.up();
  await run(page, 6);
  const after = await state(page);
  expect(after.turn).toBeGreaterThan(before - 0.2);
  expect(after.held).toBeLessThan(0.1);
});

test('every place has something to do and a way back, in any order', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('spaceninja:pictures', '["turn"]'));
  await open(page);
  const { width, height } = page.viewportSize()!;
  await up(page);

  // The window goes home, to the time it really is, and the rocket is there again.
  await page.locator('#pane').click();
  await until(page, { place: 'garden', day: true });
  await expect.poll(async () => { await run(page, 1); return (await state(page)).next?.touch; }, { intervals: [60] }).toBe('button');
  await rocket(page);
  await until(page, { place: 'earth', mixing: false });

  // The last picture first; then straight out to the map, though the Moon has not been done.
  await picture(page, 'A year').click();
  await until(page, { mode: 'year', mixing: false });
  await page.locator('#map').click();
  await until(page, { place: 'space', focus: null, flying: false });
  await expect(world(page, 'Saturn')).toBeHidden();
  // Planets, and our Moon, stay still for a small finger.
  const places = [await find(page, 'mercury'), await find(page, 'moon')];
  await run(page, 5);
  expect([await find(page, 'mercury'), await find(page, 'moon')]).toEqual(places);

  // Zooming out shows the rest, and so does the one button; the arrow comes back in.
  await page.mouse.move(width / 2, height / 2);
  for (let i = 0; i < 3; i++) await page.mouse.wheel(0, 200);
  await until(page, { focus: null, far: true, flying: false });
  await expect(world(page, 'The Moon')).toBeHidden();
  await back(page);
  await until(page, { focus: null, far: false, flying: false });
  await page.getByRole('button', { name: 'More worlds' }).click();
  await until(page, { focus: null, far: true, flying: false });
  await world(page, 'Saturn').click();
  await until(page, { focus: 'saturn', flying: false, name: 'Saturn' });
  await expect(page.locator('#fly')).toBeHidden(); // nothing here looks unfinished
  await world(page, 'Titan').click();
  await until(page, { focus: 'titan', flying: false });
  // A child who stops is shown the way back.
  await expect.poll(async () => { await run(page, 3); return (await state(page)).points; }, { intervals: [60] }).toBe('back');
  // Dragging in space looks round and leaves time alone. Zooming right out is another way back.
  const was = await state(page);
  await drag(page, line([width * 0.4, height * 0.45], [width * 0.6, height * 0.45]));
  const now = await state(page);
  expect(now.look.yaw).toBeLessThan(was.look.yaw - 5);
  expect(now.turn).toBe(was.turn);
  for (let i = 0; i < 8; i++) await page.mouse.wheel(0, 200);
  await until(page, { focus: null, far: true, flying: false });
  await back(page);
  await until(page, { focus: null, far: false, flying: false });

  // Mars: somebody to touch, no finger on the Sun, and a morning that comes by itself.
  await page.mouse.click(...await find(page, 'mars'));
  await until(page, { focus: 'mars', flying: false });
  await page.getByRole('button', { name: 'Land on Mars' }).click();
  await until(page, { dive: 1 });
  await run(page, 0.1);
  for (const who of ['rover', 'dog', 'child']) {
    await page.mouse.click(...await garden<Spot>(page, 'friend', who));
    expect(await state(page)).toMatchObject({ hop: who, dive: 1 });
  }
  const night = (await state(page)).landTurn;
  await drag(page, line([width * 0.3, height * 0.3], [width * 0.7, height * 0.3]));
  expect((await state(page)).landTurn).toBeCloseTo(night, 5);
  expect((await state(page)).morning).toBe(false);
  await until(page, { morning: true }, 3);
  await back(page);
  await until(page, { focus: null, flying: false, dive: 0 });

  // And from the map back to Earth, and home.
  await back(page);
  await until(page, { place: 'earth', mixing: false });
  await back(page);
  await until(page, { place: 'garden' });
});

test('a tap on the house on the other side shows that it is the other time of day there', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('spaceninja:pictures', '["turn"]'));
  await open(page);
  await up(page);
  await run(page, 3);
  const { far } = await garden<{ far: Spot }>(page, 'houses');
  await page.mouse.click(...far);
  expect(await state(page)).toMatchObject({ window: 'far' });
  await run(page, 0.2);
  await page.mouse.click(...(await garden<{ home: Spot }>(page, 'houses')).home);
  expect(await state(page)).toMatchObject({ window: 'home' });
});

for (const [name, saved] of [['one morning', ['moon', 'earth']], ['every morning', ['moon', 'mars', 'earth']], ['nonsense', { a: 1 }]] as const) test(`someone who played an earlier version can begin: ${name}`, async ({ page }) => {
  await page.addInitScript((ids) => {
    localStorage.setItem('spaceninja:first-trip', 'done');
    localStorage.setItem('spaceninja:mornings', JSON.stringify(ids));
    localStorage.setItem('spaceninja:pictures', '{');
  }, saved);
  await open(page);
  await up(page);
  await expect.poll(async () => { await run(page, 1); return (await state(page)).points; }, { intervals: [60] }).toBe('path');
});

/** Which way the Sun is in the garden, over and over, until we are beside Earth. */
async function watchUp(page: Page): Promise<number[]> {
  const hours: number[] = [];
  await play(page);
  await run(page, 0.1);
  await rocket(page);
  await expect.poll(async () => { await run(page, 0.5); const s = await state(page); if (s.place === 'blast') hours.push(s.hour); return s.place; }, { intervals: [40] }).toBe('earth');
  return hours;
}

test('the first trip begins in the afternoon at any time, so that the Sun is there to be watched', async ({ page }) => {
  await open(page, '2026-12-25T23:30Z');
  const first = await state(page);
  expect(first.day).toBe(true);
  for (const hour of await watchUp(page)) { expect(hour).toBeGreaterThan(12); expect(hour).toBeLessThan(18); }
});

test('later on it is the time it really is, and by night the Sun does not race across the sky', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('spaceninja:pictures', '["turn"]'));
  await open(page, '2026-12-25T23:30Z');
  const { hour } = await state(page);
  expect((await state(page)).day).toBe((await page.evaluate(() => { const h = new Date('2026-12-25T23:30Z').getHours(); return h > 8 && h < 16; })));
  for (const later of await watchUp(page)) expect(later).toBeCloseTo(hour, 1);
  expect((await state(page)).hour).toBeCloseTo(hour, 0);
  await expect(page.locator('#pictures')).toBeVisible();
});

test('the front page opens again with no signal', async ({ page, context }) => {
  await open(page);
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker?.controller))).toBe(true);
  await context.setOffline(true);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('#cover')).toHaveClass(/away/);
  await up(page);
  await expect(page.locator('#pane')).toBeVisible();
});
