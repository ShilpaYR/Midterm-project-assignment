import { readFile, mkdir } from 'node:fs/promises';
import { build } from 'esbuild';

const paths = {
  '/': ['ui/index.html', 'text/html; charset=utf-8'],
  '/style.css': ['ui/style.css', 'text/css; charset=utf-8'],
  '/app.js': ['ui/app.js', 'text/javascript; charset=utf-8'],
  '/architecture': ['ARCHITECTURE.md', 'text/plain; charset=utf-8'],
  '/captions.vtt': ['demo/captions.vtt', 'text/vtt; charset=utf-8'],
  '/demo.mp4': ['demo.mp4', 'video/mp4', true],
};
const assets = {};
for (const [url, [file, type, binary]] of Object.entries(paths)) {
  assets[url] = [type, await readFile(file, binary ? 'base64' : 'utf8'), Boolean(binary)];
}
await mkdir('dist/server', { recursive: true });
await build({
  entryPoints: ['src/worker.mjs'],
  outfile: 'dist/server/index.js',
  bundle: true,
  platform: 'browser',
  format: 'esm',
  target: 'es2022',
  plugins: [{
    name: 'relay-assets',
    setup(builder) {
      builder.onResolve({ filter: /worker-assets\.mjs$/ }, () => ({ path: 'relay-assets', namespace: 'virtual' }));
      builder.onLoad({ filter: /.*/, namespace: 'virtual' }, () => ({
        contents: 'export const assets = ' + JSON.stringify(assets),
      }));
    },
  }],
});
