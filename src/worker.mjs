import { createHarness } from './harness.mjs';
import { createApi } from './http.mjs';
import { assets } from './worker-assets.mjs';

function storeFor(db) {
  return {
    get: id => db.prepare('SELECT revision, payload FROM relay_workspace WHERE id = ?').bind(id).first(),
    async write(id, revision, payload) {
      const statement = revision === undefined
        ? db.prepare('INSERT OR IGNORE INTO relay_workspace (id, revision, payload) VALUES (?, 0, ?)').bind(id, payload)
        : db.prepare('UPDATE relay_workspace SET revision = revision + 1, payload = ? WHERE id = ? AND revision = ?')
          .bind(payload, id, revision);
      return (await statement.run()).meta.changes === 1;
    },
  };
}

export default {
  async fetch(request, env, context) {
    const path = new URL(request.url).pathname;
    if (path.startsWith('/api/')) {
      const maxDelay = 15;
      const harness = createHarness(storeFor(env.DB), { maxDelay });
      return createApi(harness, {
        maxDelay,
        mode: 'hosted-demo',
        schedule(id, delay) {
          context.waitUntil(new Promise(resolve => setTimeout(resolve, delay + 120))
            .then(() => harness.tick(id)).catch(error => console.error('Timer delivery:', error.message)));
        },
      })(request);
    }
    if (path === '/source.zip') {
      return Response.redirect('https://github.com/ShilpaYR/Midterm-project-assignment/archive/refs/heads/main.zip', 302);
    }
    const asset = Object.hasOwn(assets, path) ? assets[path] : null;
    if (!asset || !['GET', 'HEAD'].includes(request.method)) return new Response('Not found', { status: 404 });
    const [type, body, isBase64] = asset;
    const bytes = isBase64 ? Uint8Array.from(atob(body), character => character.charCodeAt(0)) : null;
    const headers = {
      'Content-Type': type,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': path === '/' ? 'no-cache' : 'public, max-age=300',
    };
    if (path === '/demo.mp4') {
      headers['Accept-Ranges'] = 'bytes';
      const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get('Range') ?? '');
      if (range) {
        const start = Number(range[1]);
        const end = range[2] ? Math.min(Number(range[2]), bytes.length - 1) : bytes.length - 1;
        if (start > end) {
          headers['Content-Range'] = 'bytes */' + bytes.length;
          return new Response(null, { status: 416, headers });
        }
        headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + bytes.length;
        headers['Content-Length'] = String(end - start + 1);
        return new Response(request.method === 'HEAD' ? null : bytes.slice(start, end + 1), { status: 206, headers });
      }
    }
    return new Response(request.method === 'HEAD' ? null : (bytes ?? body), { headers });
  },
};
