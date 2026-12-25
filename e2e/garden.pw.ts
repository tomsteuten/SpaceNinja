/*
 * The garden (the front page): bring a morning to every world on the map, then fly home for one. With real
 * pointer input; the maths is covered in src/garden and src/space.
 */
import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';

const state = (page: Page) => page.evaluate(() => (window as any).garden.state());
/** Skip ahead, so a slow test machine does not have to draw every frame. */
const run = (page: Page, seconds: number) => page.evaluate((s) => (window as any).garden.run(s), seconds);

/** With reduced motion a trip is a short timed cut rather than a flight, so allow it a moment. `run` stops
 * the animation, so the picture and the names on it are then brought up to date. */
const settled = async (page: Page, expected: object) => {
  await expect.poll(() => state(page)).toMatchObject(expected);
  await page.evaluate(() => (window as any).garden.draw());
};

async function drag(page: Page, from: [number, number], to: [number, number]) {
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(...to, { steps: 10 });
  await page.waitForTimeout(150);
  await page.mouse.up();
}

const play = (page: Page) => page.getByRole('button', { name: 'Play', exact: true }).click();
const ready = (page: Page) => expect(page.locator('#cover')).toHaveClass(/away/);
const find = (page: Page, id: string): Promise<[number, number]> => page.evaluate((w) => (window as any).garden.find(w), id);
const windowOf = (page: Page, name: string) => page.getByRole('navigation', { name: 'Mornings' }).getByRole('button', { name });

/** Let time pass until something is pointed at, then really touch exactly that, and say what and where it was. */
async function follow(page: Page): Promise<{ touch: string; place: string; lit: number }> {
  await expect.poll(async () => { await run(page, 2); return (await state(page)).points; }, { intervals: [60] }).toBeTruthy();
  await page.evaluate(() => (window as any).garden.draw());
  const s = await state(page), { width, height } = page.viewportSize()!;
  await expect(page.locator('#hint')).toHaveAttribute('data-at', s.points);
  if (s.points === 'sun') {
    const up = s.wants === 'morning';
    await drag(page, [width * 0.3, height * (up ? 0.6 : 0.3)], [width * 0.6, height * (up ? 0.3 : 0.6)]);
    await run(page, 1);
  } else if (s.points === 'world') await page.mouse.click(...await find(page, s.next.world));
  else await page.locator({ button: '#fly', house: '#house', more: '#more', back: '#back' }[s.points as string]!).click();
  return { touch: s.points, place: `${s.travel ? s.focus ?? 'map' : 'garden'} ${s.dive} ${s.wants}`, lit: s.mornings.length };
}

test('following only what glows brings every morning and the last one at home, never in a circle', async ({ page }) => {
  // A device voice that finishes at once and remembers what it said.
  await page.addInitScript(() => {
    const said: string[] = (window as any).said = [];
    class Line extends EventTarget { onend: (() => void) | null = null; constructor(public text: string) { super(); } }
    const voice = { name: 'Test', lang: 'en-GB', localService: true, default: true };
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: Line });
    Object.defineProperty(window, 'speechSynthesis', { value: { speaking: false, pending: false, getVoices: () => [voice], addEventListener() {}, cancel() {}, speak(line: Line) { said.push(line.text); line.onend?.(); } } });
  });
  const said = () => page.evaluate(() => (window as any).said as string[]);
  await page.goto('/');
  await ready(page);
  const again = page.getByRole('button', { name: 'Play it all again' });
  // Nothing is said before the first touch, because browsers would not play it.
  await expect(page.locator('#hint')).toHaveAttribute('data-at', 'start');
  await expect(again).toBeHidden();
  expect(await said()).toEqual([]);
  await play(page);
  expect(await said()).toHaveLength(1); // said from inside the touch

  const steps: Awaited<ReturnType<typeof follow>>[] = [];
  while (!(await state(page)).mornings.includes('earth') && steps.length < 30) steps.push(await follow(page));
  // Never the same place twice with nothing new to show for it.
  const been = steps.map((s) => `${s.place} ${s.lit}`);
  expect(new Set(been).size).toBe(been.length);
  const done = await state(page);
  expect(done).toMatchObject({ travel: 0, day: true });
  expect(done.mornings).toEqual(expect.arrayContaining(['moon', 'mars', 'earth']));
  expect((await said()).length).toBeGreaterThan(steps.length); // and something was said at every step
  await expect(page.locator('#house')).toHaveClass(/lit/);
  await expect(page.locator('#windows')).toBeVisible();

  // Done, and everywhere is still open; the house does not call any more.
  expect((await follow(page)).touch).toBe('button');
  await expect.poll(async () => { await run(page, 2); return (await state(page)).focus; }, { intervals: [60] }).toBeNull();
  expect((await follow(page)).touch).not.toBe('house');
  expect((await state(page)).mornings).toEqual(done.mornings);

  // Remembered next time, and there to be played again from the start.
  await page.reload();
  await ready(page);
  expect((await state(page)).mornings).toEqual(done.mornings);
  await again.click();
  await run(page, 1);
  expect(await state(page)).toMatchObject({ mornings: [], day: true, points: 'sun' });
});

test('every world is open from the first look at the map, and every way back is to the map', async ({ page }) => {
  await page.goto('/');
  await ready(page);
  await play(page);
  const { width, height } = page.viewportSize()!;
  await run(page, 0.1);
  const first = (await state(page)).turn;

  // Dragging back does nothing; dragging on brings the night, and it waits.
  await drag(page, [width * 0.75, height * 0.3], [width * 0.3, height * 0.3]);
  const held = await state(page);
  expect(held.turn).toBeGreaterThanOrEqual(first);
  expect(held.turn).toBeLessThan(first + 0.1);
  await drag(page, [width * 0.2, height * 0.3], [width * 0.9, height * 0.3]);
  expect((await state(page)).day).toBe(false);
  await run(page, 60);
  expect((await state(page)).day).toBe(false);

  // Up, past the house riding round, and on to the map by itself, whatever is touched on the way.
  await page.getByRole('button', { name: 'Fly up to space' }).click();
  await run(page, 10);
  await settled(page, { travel: 1, focus: 'earth', ride: true });
  await expect(page.locator('#homepin')).toBeVisible();
  const before = (await state(page)).turn;
  await page.locator('#homepin').click({ force: true });
  await page.mouse.click(...await find(page, 'earth'));
  await run(page, 3);
  expect((await state(page)).turn).toBeGreaterThan(before + 0.15);
  expect(await state(page)).toMatchObject({ travel: 1, heading: 1, focus: 'earth' });
  await run(page, 20);
  await settled(page, { focus: null, flying: false });

  const back = page.getByRole('button', { name: 'Back to all the worlds' }), more = page.getByRole('button', { name: 'More worlds' });
  const world = (name: string) => page.getByRole('navigation', { name: 'Worlds' }).getByRole('button', { name });
  await expect(back).toBeHidden();
  await expect(world('Saturn')).toBeHidden();
  // Planets, and our Moon, stay still for a small finger.
  const places = [await find(page, 'mercury'), await find(page, 'moon')];
  await run(page, 5);
  expect([await find(page, 'mercury'), await find(page, 'moon')]).toEqual(places);
  // Touching nothing at all is answered with what to do.
  await run(page, 15);
  await page.mouse.click(width * 0.97, height * 0.55);
  await expect(page.locator('#words')).toContainText(/tap/i);

  // Zooming out shows the rest, and so does the one button; the arrow comes back in.
  for (let i = 0; i < 3; i++) await page.mouse.wheel(0, 200);
  await run(page, 4);
  await settled(page, { focus: null, far: true, flying: false });
  await expect(more).toBeHidden();
  await expect(world('The Moon')).toBeHidden();
  await back.click();
  await run(page, 4);
  await settled(page, { focus: null, far: false, flying: false });
  await more.click();
  await run(page, 4);
  await settled(page, { focus: null, far: true, flying: false });
  await world('Saturn').click();
  await run(page, 6);
  await settled(page, { focus: 'saturn', flying: false, name: 'Saturn' });
  await expect(page.locator('#fly')).toBeHidden(); // nothing here looks unfinished
  await expect.poll(async () => { await run(page, 2); return (await state(page)).words; }, { intervals: [60] }).toContain('morning');
  await expect.poll(async () => { await run(page, 2); return (await state(page)).words; }, { intervals: [60] }).toContain('years');
  await expect(page.locator('#words i')).toBeVisible();
  await world('Titan').click();
  await run(page, 4);
  await settled(page, { focus: 'titan', flying: false });
  // A child who stops is shown the way back.
  await run(page, 30);
  expect(await state(page)).toMatchObject({ points: 'back' });
  await back.click();
  await run(page, 4);
  await settled(page, { focus: null, far: true, flying: false });
  await page.mouse.click(...await find(page, 'jupiter'));
  await run(page, 6);
  await settled(page, { focus: 'jupiter', flying: false });

  // Dragging in space looks round and leaves time alone. Zooming right out is another way back.
  const was = await state(page);
  await drag(page, [width * 0.4, height * 0.45], [width * 0.6, height * 0.45]);
  const now = await state(page);
  expect(now.look.yaw).toBeLessThan(was.look.yaw - 5);
  expect(now.turn).toBe(was.turn);
  for (let i = 0; i < 8; i++) await page.mouse.wheel(0, 200);
  await run(page, 4);
  await settled(page, { focus: null, far: true, flying: false });
  await back.click();
  await run(page, 4);
  await settled(page, { far: false, flying: false });

  // Mars first, though the hand suggested the Moon. Leaving before its morning loses nothing.
  await world('Mars').click();
  await run(page, 6);
  await settled(page, { focus: 'mars', flying: false });
  await page.getByRole('button', { name: 'Land on Mars' }).click();
  await run(page, 7);
  await settled(page, { dive: 1, mornings: [] });
  // Whoever is touched answers, and is not talked over by what to do next.
  const words = (await state(page)).words;
  for (const who of ['rover', 'dog', 'child']) {
    await page.mouse.click(...await page.evaluate((w) => (window as any).garden.friend(w), who) as [number, number]);
    expect(await state(page)).toMatchObject({ hop: who, words, dive: 1 });
  }
  await back.click();
  await run(page, 12);
  await settled(page, { focus: null, flying: false, dive: 0, mornings: [] });
  await windowOf(page, 'Mars: still dark').click(); // a window goes to its world
  await run(page, 6);
  await settled(page, { focus: 'mars', flying: false });
  await page.getByRole('button', { name: 'Land on Mars' }).click();
  await run(page, 7);
  await settled(page, { dive: 1 });
  const night = (await state(page)).landTurn;
  await drag(page, [width * 0.6, height * 0.3], [width * 0.3, height * 0.3]);
  expect((await state(page)).landTurn).toBeLessThan(night + 0.1);
  await drag(page, [width * 0.3, height * 0.3], [width * 0.6, height * 0.3]);
  await settled(page, { mornings: ['mars'] });
  await expect(page.locator('#words')).toContainText(/morning/i);
  await page.getByRole('button', { name: 'Fly up to space' }).click();
  await run(page, 12);
  await settled(page, { focus: null, flying: false, dive: 0 });
  await expect(page.locator('#words')).toContainText('Mars');
  await expect(windowOf(page, 'Mars: it is morning')).toHaveClass(/lit/);
  await expect(world('Mars')).toHaveClass(/lit/);

  // Home can be chosen early. It is morning there too, but the last window is still to come.
  await windowOf(page, 'Fly home').click();
  await run(page, 6);
  await run(page, 14);
  await settled(page, { travel: 0, heading: 0, wants: 'morning' });
  await expect.poll(async () => { await run(page, 2); return (await state(page)).day; }, { intervals: [60] }).toBe(true);
  expect(await state(page)).toMatchObject({ mornings: ['mars'] });

  // Left half-way: next time the rocket is ready, and the map remembers.
  await page.reload();
  await ready(page);
  await play(page);
  await run(page, 10);
  expect(await state(page)).toMatchObject({ points: 'button', mornings: ['mars'] });
  await page.getByRole('button', { name: 'Fly up to space' }).click();
  await run(page, 10);
  await settled(page, { travel: 1, ride: true });
  await page.mouse.click(width / 2, height / 2); // seen before, so a touch goes straight on to the map
  expect(await state(page)).toMatchObject({ ride: false });
  await run(page, 6);
  await settled(page, { focus: null, flying: false });
  await expect.poll(async () => { await run(page, 2); return (await state(page)).points; }, { intervals: [60] }).toBe('world');
  expect((await state(page)).next.world).not.toBe('mars'); // its morning has been brought
});

for (const [name, saved, want] of [
  ['one morning brought', ['moon', 'earth'], { mornings: ['moon'], points: 'button' }],
  ['every morning brought', ['moon', 'earth', 'mars'], { mornings: [], points: 'sun' }],
] as const) test(`someone who played the version with the guided trip has something to do: ${name}`, async ({ page }) => {
  await page.addInitScript((ids) => {
    if (sessionStorage.getItem('begun')) return;
    sessionStorage.setItem('begun', 'yes');
    localStorage.setItem('spaceninja:first-trip', 'done');
    localStorage.setItem('spaceninja:mornings', JSON.stringify(ids));
  }, saved);
  await page.goto('/');
  await ready(page);
  await play(page);
  await run(page, 1);
  expect(await state(page)).toMatchObject(want);
  await page.reload();
  await ready(page);
  expect((await state(page)).mornings).toEqual(want.mornings);
});

test('someone who left just before the last morning comes back to it', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('spaceninja:mornings', JSON.stringify(['moon', 'mars'])));
  await page.goto('/');
  await ready(page);
  await play(page);
  await run(page, 1);
  expect(await state(page)).toMatchObject({ points: 'sun', wants: 'morning', day: false });
  // The hand brings it, for a child who only watches.
  await run(page, 40);
  expect(await state(page)).toMatchObject({ day: true, mornings: ['moon', 'mars', 'earth'] });
});

test('the front page opens again with no signal', async ({ page, context }) => {
  await page.goto('/');
  await expect(page.locator('#cover')).toHaveClass(/away/);
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker?.controller))).toBe(true);
  await context.setOffline(true);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('#cover')).toHaveClass(/away/);
  await play(page);
  await expect(page.locator('#words')).toContainText('Sun');
});
