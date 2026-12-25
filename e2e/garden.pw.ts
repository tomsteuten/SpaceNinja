/*
 * The garden (the front page): the first trip, one thing at a time; then everywhere, freely. With real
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
/** As if the first trip had been done on an earlier visit. */
const tripDone = (page: Page) => page.addInitScript(() => localStorage.setItem('spaceninja:first-trip', 'done'));
/** Let time pass until the trip asks for something. */
const asks = async (page: Page, step: string) => {
  await expect.poll(async () => { await run(page, 1); return (await state(page)).step; }, { intervals: [60] }).toBe(step);
  await run(page, 12); // to the end of what it has to say
  await page.evaluate(() => (window as any).garden.draw());
};
const pointsAt = (page: Page, what: string) => expect(page.locator('#hint')).toHaveAttribute('data-at', what);

test('the first trip asks for one thing at a time, out loud, and nothing else works', async ({ page }) => {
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
  await expect(page.locator('#cover')).toHaveClass(/away/);
  const { width, height } = page.viewportSize()!;
  const back = page.locator('#back'), fly = page.locator('#fly'), again = page.getByRole('button', { name: 'Play the first trip again' });

  // Nothing is said before the first touch, because browsers would not play it.
  await pointsAt(page, 'start');
  await expect(again).toBeHidden();
  expect(await said()).toEqual([]);
  await play(page);
  expect(await said()).toEqual(['Look, there is the Sun! Can you pull it down?']);
  await run(page, 0.1);

  // Pull the Sun down. There is no button yet, and touching something else only asks again.
  await pointsAt(page, 'sun');
  await expect(fly).toBeHidden();
  await expect(back).toBeHidden();
  await page.mouse.click(width * 0.5, height * 0.65);
  expect(await state(page)).toMatchObject({ travel: 0, heading: 0, step: 'night' });
  expect((await said()).at(-1)).toBe('Pull the Sun down!');
  // Downwards works as well as along, since that is what the words say.
  await drag(page, [width * 0.5, height * 0.2], [width * 0.5, height * 0.6]);
  expect((await state(page)).turn).toBeGreaterThan(0.4);
  await drag(page, [width * 0.2, height * 0.3], [width * 0.8, height * 0.3]);
  await asks(page, 'launch');
  await pointsAt(page, 'button');
  // The night waits, however long the child does.
  await run(page, 60);
  expect(await state(page)).toMatchObject({ day: false, step: 'launch' });
  await fly.click();

  await asks(page, 'moon');
  await pointsAt(page, 'world');
  await expect(fly).toBeHidden();
  const earth = await page.evaluate(() => (window as any).garden.find('earth'));
  await page.mouse.click(earth[0], earth[1]);
  await page.keyboard.press('Escape');
  for (let i = 0; i < 8; i++) await page.mouse.wheel(0, 200);
  await drag(page, [width * 0.2, height * 0.5], [width * 0.7, height * 0.5]);
  await run(page, 8); // the view comes back to the Moon by itself
  expect(await state(page)).toMatchObject({ focus: 'earth', step: 'moon' });
  const moon = await page.evaluate(() => (window as any).garden.find('moon'));
  await page.mouse.click(moon[0], moon[1]);

  await asks(page, 'land');
  await pointsAt(page, 'button');
  await expect(back).toBeHidden();
  await page.getByRole('button', { name: 'Land on the Moon' }).click();
  await expect.poll(async () => { await run(page, 1); return (await state(page)).step; }, { intervals: [60] }).toBe('morning');
  // A child who only watches sees the hand bring the morning.
  await asks(page, 'leave');
  await fly.click();
  await asks(page, 'home');
  await pointsAt(page, 'button');
  await page.getByRole('button', { name: 'Fly home to the garden', exact: true }).click();
  await expect.poll(async () => { await run(page, 1); return (await state(page)).step; }, { intervals: [60] }).toBe('wake');
  expect(await state(page)).toMatchObject({ trip: true, day: false });
  await drag(page, [width * 0.3, height * 0.7], [width * 0.3, height * 0.3]);
  await run(page, 1);
  expect(await state(page)).toMatchObject({ trip: false, day: true, mornings: ['moon', 'earth'] });
  await run(page, 10);
  expect((await said()).slice(-2)).toEqual(['Good morning! The Sun did not move. Earth turned you back to it.', 'Now you can fly anywhere! Press the rocket.']);
  await page.evaluate(() => (window as any).garden.draw());
  await pointsAt(page, 'button');

  // Remembered next time, and there to be played again: at the start, or by the arrow from the garden.
  await page.reload();
  await expect(page.locator('#cover')).toHaveClass(/away/);
  expect(await state(page)).toMatchObject({ trip: false });
  await play(page);
  await expect(page.getByRole('button', { name: 'Fly up to space' })).toBeVisible();
  await back.click();
  await again.click();
  expect(await state(page)).toMatchObject({ trip: true, day: true, step: 'night' });
});

test('night falls, the rocket climbs, worlds are visited and the garden is still there', async ({ page }) => {
  await tripDone(page);
  await page.goto('/');
  await expect(page.locator('#cover')).toHaveClass(/away/);
  await play(page);
  const { width, height } = page.viewportSize()!;
  await run(page, 0.1);
  const first = (await state(page)).turn;

  // Dragging back does nothing; dragging on brings the night.
  await drag(page, [width * 0.75, height * 0.3], [width * 0.3, height * 0.3]);
  const held = await state(page);
  expect(held.turn).toBeGreaterThanOrEqual(first);
  expect(held.turn).toBeLessThan(first + 0.1);
  await drag(page, [width * 0.3, height * 0.3], [width * 0.75, height * 0.3]);
  expect((await state(page)).day).toBe(false);
  await expect(page.locator('#words')).toContainText('Night time');

  await page.getByRole('button', { name: 'Fly up to space' }).click();
  await run(page, 10);
  await settled(page, { travel: 1, focus: 'earth' });

  // The view goes on to the map by itself. From there a name, or the world itself, takes you anywhere.
  const back = page.getByRole('button', { name: 'Back to all the worlds' });
  const world = (name: string) => page.getByRole('navigation', { name: 'Worlds' }).getByRole('button', { name });
  await run(page, 20);
  await settled(page, { focus: null, flying: false });
  await expect(back).toBeHidden();
  // It starts close in, with the planets big and still, so a small finger can choose.
  const find = (id: string): Promise<[number, number]> => page.evaluate((w) => (window as any).garden.find(w), id);
  const more = page.getByRole('button', { name: 'More worlds' });
  await expect(world('Saturn')).toBeHidden();
  const mercury = await find('mercury');
  await run(page, 5);
  expect(await find('mercury')).toEqual(mercury);
  // Zooming out shows the rest, and so does the one button; the arrow comes back in.
  for (let i = 0; i < 3; i++) await page.mouse.wheel(0, 200);
  await run(page, 4);
  await settled(page, { focus: null, far: true, flying: false });
  await expect(more).toBeHidden();
  await back.click();
  await run(page, 4);
  await settled(page, { focus: null, far: false, flying: false });
  await more.click();
  await run(page, 4);
  await settled(page, { focus: null, far: true, flying: false });
  await world('Saturn').click();
  await run(page, 6);
  await settled(page, { focus: 'saturn', flying: false, name: 'Saturn' });
  await run(page, 8); // the second thing to know is its year, with a little picture of it
  await expect(page.locator('#words')).toContainText('about 29 years');
  await expect(page.locator('#words i')).toBeVisible();
  await world('Titan').click();
  await run(page, 4);
  await settled(page, { focus: 'titan', flying: false });
  await back.click();
  await run(page, 4);
  await settled(page, { focus: null, flying: false });
  await page.evaluate(() => (window as any).garden.draw());
  const [x, y] = await page.evaluate(() => (window as any).garden.find('jupiter'));
  await page.mouse.click(x, y);
  await run(page, 6);
  await settled(page, { focus: 'jupiter', flying: false });

  // Dragging in space looks round and leaves time alone. Zooming right out is another way back.
  const before = await state(page);
  await drag(page, [width * 0.4, height * 0.45], [width * 0.6, height * 0.45]);
  const after = await state(page);
  expect(after.look.yaw).toBeLessThan(before.look.yaw - 5);
  expect(after.turn).toBe(before.turn);
  for (let i = 0; i < 8; i++) await page.mouse.wheel(0, 200);
  await run(page, 4);
  await settled(page, { focus: null, flying: false });

  // Jupiter is one of the far worlds, so that is the map it comes back to.
  await settled(page, { far: true });
  await back.click();
  await run(page, 4);
  await settled(page, { far: false, flying: false });

  // Land on Mars in the dark, bring the morning, and see it remembered on the map.
  await world('Mars').click();
  await run(page, 6);
  await settled(page, { focus: 'mars', flying: false });
  await page.getByRole('button', { name: 'Land on Mars' }).click();
  await run(page, 7);
  await settled(page, { dive: 1, mornings: [] });
  await drag(page, [width * 0.3, height * 0.3], [width * 0.6, height * 0.3]);
  await settled(page, { mornings: ['mars'] });
  await expect(page.locator('#words')).toContainText('Good morning, Mars');
  await back.click();
  await run(page, 12);
  await settled(page, { focus: null, flying: false, dive: 0 });
  await expect(world('Mars')).toHaveClass(/seen/);
  await expect(page.locator('#words')).toContainText('You saw morning on Mars');

  // The Moon has no name on the map, so the little Sun by Earth leads there. The same again: down in the
  // dark, bring the morning, and back to a map that remembers it.
  await expect(world('Earth')).not.toHaveClass(/seen/);
  await world('Earth').click();
  await run(page, 6);
  await settled(page, { focus: 'earth', flying: false });
  await world('The Moon').click();
  await run(page, 4);
  await settled(page, { focus: 'moon', flying: false });
  await page.getByRole('button', { name: 'Land on the Moon' }).click();
  await run(page, 7);
  await settled(page, { dive: 1, focus: 'moon', mornings: ['mars'] });
  await expect(page.locator('#words')).toContainText('still dark on the Moon');
  const night = (await state(page)).landTurn;
  await drag(page, [width * 0.6, height * 0.3], [width * 0.3, height * 0.3]);
  expect((await state(page)).landTurn).toBeLessThan(night + 0.1);
  await drag(page, [width * 0.3, height * 0.3], [width * 0.6, height * 0.3]);
  await settled(page, { mornings: ['mars', 'moon'] });
  await expect(page.locator('#words')).toContainText('sky stays black');
  await page.getByRole('button', { name: 'Fly up to space' }).click();
  await run(page, 12);
  await settled(page, { focus: null, flying: false, dive: 0 });
  await expect(world('Earth')).toHaveClass(/seen/);
  await expect(page.locator('#words')).toContainText('You saw morning on the Moon');

  // Home is through Earth, and always in time for the Sun to come up.
  await world('Earth').click();
  await run(page, 6);
  await settled(page, { focus: 'earth', flying: false });
  await page.getByRole('button', { name: 'Fly home to the garden', exact: true }).click();
  await run(page, 14);
  await settled(page, { travel: 0, heading: 0 });
  await run(page, 6);
  await settled(page, { day: true, mornings: ['mars', 'moon', 'earth'] });
});

test('the front page opens again with no signal', async ({ page, context }) => {
  await page.goto('/');
  await expect(page.locator('#cover')).toHaveClass(/away/);
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker?.controller))).toBe(true);
  await context.setOffline(true);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('#cover')).toHaveClass(/away/);
  await play(page);
  await expect(page.locator('#words')).toContainText('Look, there is the Sun');
});
