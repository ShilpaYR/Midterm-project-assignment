import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import { readFile, mkdir } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './harness.mjs';
import { createApi } from './http.mjs';

const project = fileURLToPath(new URL('..', import.meta.url));
const dbPath = resolve(process.env.RELAY_DB ?? resolve(project, 'data/relay.sqlite'));
const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? '127.0.0.1';
const reviewMode = process.env.RELAY_REVIEW_MODE ?? 'demo';
if (!['demo', 'codex'].includes(reviewMode)) throw new Error('RELAY_REVIEW_MODE must be demo or codex.');
let reviewFixture;
if (reviewMode === 'codex') {
  const { Codex } = await import('@openai/codex-sdk');
  const fixture = resolve(project, 'fixture');
  const codex = new Codex({ apiKey: process.env.OPENAI_API_KEY });
  reviewFixture = async () => {
    const thread = codex.startThread({
      workingDirectory: fixture,
      skipGitRepoCheck: true,
      sandboxMode: 'read-only',
      approvalPolicy: 'never',
      networkAccessEnabled: false,
      webSearchMode: 'disabled',
    });
    const turn = await thread.run(
      'Review only average.js in the supplied directory against its documented empty input contract. ' +
      'Describe the bug, a minimal fix, and one regression test in less than 130 words. Do not edit files.',
      { signal: AbortSignal.timeout(90000) },
    );
    if (!turn.finalResponse?.trim()) throw new Error('No final response');
    return turn.finalResponse;
  };
}

await mkdir(dirname(dbPath), { recursive: true, mode: 0o700 });
const db = new DatabaseSync(dbPath);
db.exec('PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL;');
const migration = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'relay_workspace'");
if (!migration.get()) {
  db.exec((await readFile(resolve(project, 'drizzle/0000_relay.sql'), 'utf8')).replace('CREATE TABLE', 'CREATE TABLE IF NOT EXISTS'));
}
const get = db.prepare('SELECT revision, payload FROM relay_workspace WHERE id = ?');
const add = db.prepare('INSERT OR IGNORE INTO relay_workspace (id, revision, payload) VALUES (?, 0, ?)');
const replace = db.prepare('UPDATE relay_workspace SET revision = revision + 1, payload = ? WHERE id = ? AND revision = ?');
const workspaces = db.prepare(
  "SELECT id FROM relay_workspace WHERE payload LIKE '%\"status\":\"scheduled\"%' OR payload LIKE '%\"status\":\"queued\"%' OR payload LIKE '%\"status\":\"running\"%'"
);
const store = {
  get: (id) => get.get(id),
  write: (id, revision, payload) => (revision === undefined
    ? add.run(id, payload)
    : replace.run(payload, id, revision)).changes === 1,
};

const maxDelay = 86400;
const harness = createHarness(store, { maxDelay, reviewMode });
const api = createApi(harness, { maxDelay, mode: reviewMode === 'codex' ? 'server-codex' : 'server-demo' });
let sweeping = false;
let activeReview;
async function sweep() {
  if (sweeping) return;
  sweeping = true;
  try {
    for (const { id } of workspaces.iterate()) {
      await harness.tick(id);
      if (!reviewFixture || activeReview) continue;
      const claim = await harness.claimReview(id);
      if (!claim) continue;
      activeReview = reviewFixture()
        .then(
          result => harness.finishReview(id, claim, result),
          () => harness.finishReview(id, claim, 'Codex could not finish the review. Verify server credentials and submit a new review.', true),
        )
        .catch(error => console.error('Review completion failed:', error.message))
        .finally(() => { activeReview = undefined; });
    }
  } catch (error) {
    console.error('Scheduler pass failed:', error.message);
  } finally {
    sweeping = false;
  }
}
const interval = setInterval(sweep, 250);
void sweep();

const fileMap = {
  '/': ['ui/index.html', 'text/html; charset=utf-8'],
  '/style.css': ['ui/style.css', 'text/css; charset=utf-8'],
  '/app.js': ['ui/app.js', 'text/javascript; charset=utf-8'],
  '/architecture': ['ARCHITECTURE.md', 'text/plain; charset=utf-8'],
  '/captions.vtt': ['demo/captions.vtt', 'text/vtt; charset=utf-8'],
  '/demo.mp4': ['demo.mp4', 'video/mp4'],
};
const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname.startsWith('/api/')) {
      const body = ['GET', 'HEAD'].includes(req.method) ? undefined : Readable.toWeb(req);
      const request = new Request(url, { method: req.method, headers: req.headers, body, duplex: 'half' });
      const response = await api(request);
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(await response.text());
      return;
    }
    if (url.pathname === '/source.zip' && req.method === 'GET') {
      res.writeHead(302, { Location: 'https://github.com/ShilpaYR/Midterm-project-assignment/archive/refs/heads/main.zip' }).end();
      return;
    }
    const file = fileMap[url.pathname];
    if (!file || req.method !== 'GET') {
      res.writeHead(404).end('Not found');
      return;
    }
    const bytes = await readFile(resolve(project, file[0]));
    res.writeHead(200, { 'Content-Type': file[1], 'X-Content-Type-Options': 'nosniff' }).end(bytes);
  } catch (error) {
    if (error.code === 'ENOENT') res.writeHead(404).end('Artifact unavailable in this checkout.');
    else {
      console.error(error);
      res.writeHead(500).end('Server error');
    }
  }
});
server.listen(port, host, () => {
  console.log('Relay listening on http://' + host + ':' + server.address().port + ' [' + reviewMode + ']');
});
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.once(signal, () => {
    clearInterval(interval);
    server.close(() => process.exit(0));
  });
}
