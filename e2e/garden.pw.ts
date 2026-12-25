/*
 * The garden (the front page): the Sun only goes forward, the rocket climbs, worlds can be visited, and
 * the garden is still there. One pass with real pointer input; the maths is covered in
 * src/garden/garden.test.ts and src/space/space.test.ts.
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

test('night falls, the rocket climbs, worlds are visited and the garden is still there', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#cover')).toHaveClass(/away/);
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
  await world('Saturn').click();
  await run(page, 6);
  await settled(page, { focus: 'saturn', flying: false, name: 'Saturn' });
  await world('Titan').click();
  await run(page, 4);
  await settled(page, { focus: 'titan', flying: false });
  await back.click();
  await run(page, 4);
  await settled(page, { focus: null, flying: false });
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
  await expect(page.getByRole('button', { name: 'Fly up to space' })).toBeVisible();
});
