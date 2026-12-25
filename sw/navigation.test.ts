import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { buildServiceWorker } from './build';

const source = buildServiceWorker({
  template: readFileSync(new URL('./sw.js', import.meta.url), 'utf8'),
  shell: ['index.html', 'classic.html'], textures: [], fingerprints: {},
});

describe('offline navigation boundary', () => {
  for (const [path, page] of [['/SpaceNinja/', 'index'], ['/SpaceNinja/index.html', 'index'], ['/SpaceNinja/?x', 'index'], ['/SpaceNinja/classic.html', 'classic'], ['/SpaceNinja/classic.html?grownups', 'classic']] as const) {
    it(`serves the installed ${page} page for ${path}`, async () => {
      expect(await navigate(path)).toBe(`https://example.com/SpaceNinja/${page}.html`);
    });
  }
  it('leaves nested design previews to the server instead of booting the game at a wrong base URL', async () => {
    expect(await navigate('/SpaceNinja/design/ui-prototype-2026-10-03/index.html')).toBeUndefined();
  });
});

async function navigate(path: string) {
  let fetchHandler: (event: unknown) => void = () => {};
  runInNewContext(source, {
    URL,
    self: {
      location: { origin: 'https://example.com' },
      registration: { scope: 'https://example.com/SpaceNinja/' },
      addEventListener(name: string, handler: typeof fetchHandler) { if (name === 'fetch') fetchHandler = handler; },
    },
    caches: { match: async (url: string) => url },
  });
  let response: Promise<string> | undefined;
  fetchHandler({
    request: { url: 'https://example.com' + path, method: 'GET', mode: 'navigate' },
    respondWith(value: Promise<string>) { response = value; },
  });
  return response;
}
