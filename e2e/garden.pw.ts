/*
 * The garden (garden.html): drag the Sun down, fly up, turn Earth, come home. One pass through the
 * whole idea with real pointer input; the maths is covered in src/garden/garden.test.ts.
 */
import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';

const state = (page: Page) => page.evaluate(() => (window as any).garden.state());

async function drag(page: Page, from: [number, number], to: [number, number]) {
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(...to, { steps: 10 });
  await page.waitForTimeout(150);
  await page.mouse.up();
}

test('night falls, the rocket climbs, Earth turns and the garden is still there', async ({ page }) => {
  await page.goto('/garden.html');
  await expect(page.locator('#cover')).toHaveClass(/away/);
  const { width, height } = page.viewportSize()!;
  expect((await state(page)).day).toBe(true);

  await drag(page, [width * 0.3, height * 0.3], [width * 0.75, height * 0.3]);
  expect((await state(page)).day).toBe(false);
  await expect(page.locator('#words')).toContainText('Night time');

  await page.getByRole('button', { name: 'Fly up to space' }).click();
  await expect.poll(async () => (await state(page)).travel, { timeout: 150000 }).toBe(1);
  const before = (await state(page)).turn;
  await page.keyboard.press('ArrowRight');
  await expect.poll(async () => (await state(page)).turn).toBeGreaterThan(before + 0.1);

  await page.getByRole('button', { name: 'Go back to the garden' }).click();
  await expect.poll(async () => (await state(page)).travel, { timeout: 150000 }).toBe(0);
});
