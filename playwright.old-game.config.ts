import { defineConfig } from '@playwright/test';
import base from './playwright.config';

/** The same browsers and screens, for the old game (`classic.html`). */
export default defineConfig({ ...base, testDir: './e2e/old-game', testIgnore: [] });
