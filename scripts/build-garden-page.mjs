/**
 * Builds the garden (index.html) as one self-contained HTML file, with its pictures and voice inside,
 * so it can be opened or shared without a server: dist-garden/index.html.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { build } from 'vite';

const { output } = await build({
  configFile: false, base: './', logLevel: 'warn', publicDir: false,
  build: { write: false, target: 'es2020', assetsInlineLimit: Infinity, cssCodeSplit: false, modulePreload: false, chunkSizeWarningLimit: 9000, rolldownOptions: { input: 'index.html' } },
});
const text = (test) => {
  const found = output.filter((file) => test(file.fileName));
  if (found.length !== 1) throw new Error(`Expected one file, found ${found.map((f) => f.fileName).join(', ') || 'none'}`);
  return String(found[0].type === 'chunk' ? found[0].code : found[0].source);
};
const js = text((n) => n.endsWith('.js')).replaceAll('</script', '<\\/script');
const css = text((n) => n.endsWith('.css'));
const html = text((n) => n.endsWith('.html'))
  .replace(/\s*<script type="module"[^>]*><\/script>/, '')
  // No icons or manifest: those are the installed game's, and need files beside the page.
  .replace(/\s*<link rel="(icon|manifest|apple-touch-icon)"[^>]*>/g, '')
  .replace(/\s*<link rel="stylesheet"[^>]*>/, () => `\n  <style>${css}</style>`)
  .replace('</body>', () => `<script type="module">${js}</script>\n</body>`);
mkdirSync('dist-garden', { recursive: true });
writeFileSync('dist-garden/index.html', html);
console.log(`dist-garden/index.html ${(html.length / 1e6).toFixed(1)} MB`);
