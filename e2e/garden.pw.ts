/*
 * The garden (garden.html): the Sun only goes forward, the rocket climbs, worlds can be visited, and
 * the garden is still there. One pass with real pointer input; the maths is covered in
 * src/garden/garden.test.ts and src/space/space.test.ts.
 */
import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';

const state = (page: Page) => page.evaluate(() => (window as any).garden.state());
/** Skip ahead, so a slow test machine does not have to draw every frame. */
const run = (page: Page, seconds: number) => page.evaluate((s) => (window as any).garden.run(s), seconds);

/** With reduced motion a trip is a short timed cut rather than a flight, so allow it a moment. */
const settled = (page: Page, expected: object) => expect.poll(() => state(page)).toMatchObject(expected);

async function drag(page: Page, from: [number, number], to: [number, number]) {
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(...to, { steps: 10 });
  await page.waitForTimeout(150);
  await page.mouse.up();
}

test('night falls, the rocket climbs, worlds are visited and the garden is still there', async ({ page }) => {
  await page.goto('/garden.html');
  await expect(page.locator('#cover')).toHaveClass(/away/);
  const { width, height } = page.viewportSize()!;
  await run(page, 0.1);
  const first = (await state(page)).turn;

  // Dragging back does nothing; dragging on brings the night.
  await drag(page, [width * 0.75, height * 0.3], [width * 0.3, height * 0.3]);
  const back = await state(page);
  expect(back.turn).toBeGreaterThanOrEqual(first);
  expect(back.turn).toBeLessThan(first + 0.1);
  await drag(page, [width * 0.3, height * 0.3], [width * 0.75, height * 0.3]);
  expect((await state(page)).day).toBe(false);
  await expect(page.locator('#words')).toContainText('Night time');

  await page.getByRole('button', { name: 'Fly up to space' }).click();
  await run(page, 10);
  await settled(page, { travel: 1, focus: 'earth' });

  // By the row of worlds, then by touching a world on the map.
  await page.locator('[data-world=saturn]').click();
  await run(page, 6);
  await settled(page, { focus: 'saturn', flying: false, name: 'Saturn' });
  await page.locator('[data-world=titan]').click();
  await run(page, 4);
  await settled(page, { focus: 'titan', flying: false });
  await page.getByRole('button', { name: 'See all the planets' }).click();
  await run(page, 4);
  await settled(page, { focus: null, flying: false });
  const [x, y] = await page.evaluate(() => (window as any).garden.find('jupiter'));
  await page.mouse.click(x, y);
  await run(page, 6);
  await settled(page, { focus: 'jupiter', flying: false });

  // Dragging in space looks round and leaves time alone.
  const before = await state(page);
  await drag(page, [width * 0.4, height * 0.45], [width * 0.6, height * 0.45]);
  const after = await state(page);
  expect(after.look.yaw).toBeLessThan(before.look.yaw - 5);
  expect(after.turn).toBe(before.turn);

  await page.getByRole('button', { name: 'Fly home to the garden' }).click();
  await run(page, 14);
  await settled(page, { travel: 0, heading: 0 });
});
