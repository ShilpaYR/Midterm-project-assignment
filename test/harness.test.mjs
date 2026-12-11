import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { createHarness } from '../src/harness.mjs';

test('timers and approvals produce only one committed output under racing calls', async () => {
  let row;
  let now = 1000;
  const harness = createHarness({
    get: async () => row,
    write: async (_id, revision, payload) => {
      if (row?.revision !== revision) return false;
      row = { revision: (revision ?? -1) + 1, payload };
      return true;
    },
  }, { clock: () => now });
  await harness.submit('owner', { kind: 'remind', seconds: 2, text: 'Scheduled' });
  const state = await harness.submit('owner', { kind: 'publish', text: 'Approved draft' });
  assert.equal(state.outbox.length, 0);
  now += 2000;
  await Promise.all(Array.from({ length: 4 }, () => harness.tick('owner')));
  await Promise.all(Array.from({ length: 4 }, () => harness.decide('owner', state.approvals[0].id, 'approve')));
  const { outbox, timers } = await harness.read('owner');
  assert.equal(timers[0].status, 'fired');
  assert.deepEqual(outbox.map(item => item.text), ['Approved draft', 'Scheduled']);
});

test('approved SDK jobs have a lease and only the current attempt can commit', async () => {
  let row;
  let now = 1000;
  const harness = createHarness({
    get: async () => row,
    write: async (_id, revision, payload) => {
      if (row?.revision !== revision) return false;
      row = { revision: (revision ?? -1) + 1, payload };
      return true;
    },
  }, { reviewMode: 'codex', clock: () => now });
  const state = await harness.submit('owner', { kind: 'review' });
  assert.equal(await harness.claimReview('owner'), undefined);
  await harness.decide('owner', state.approvals[0].id, 'approve');
  const first = await harness.claimReview('owner');
  assert.ok(first);
  assert.equal(await harness.claimReview('owner'), undefined);
  now += 120001;
  const next = await harness.claimReview('owner');
  assert.notEqual(next.attempt, first.attempt);
  await harness.finishReview('owner', first, 'stale');
  await harness.finishReview('owner', next, 'current');
  await harness.finishReview('owner', next, 'duplicate');
  assert.deepEqual((await harness.read('owner')).outbox.map(item => item.text), ['current']);
});

test('HTTP server preserves memory and recovers a reminder across restart', { timeout: 15000 }, async t => {
  const directory = await mkdtemp(join(tmpdir(), 'relay-test-'));
  const db = join(directory, 'test.sqlite');
  const children = [];
  t.after(async () => {
    for (const child of children) {
      if (child.exitCode === null && child.signalCode === null) {
        const done = once(child, 'exit');
        child.kill();
        await done;
      }
    }
    await rm(directory, { recursive: true, force: true });
  });

  async function start() {
    const child = spawn(process.execPath, ['src/server.mjs'], {
      env: { ...process.env, PORT: '0', HOST: '127.0.0.1', RELAY_DB: db, RELAY_REVIEW_MODE: 'demo' },
      stdio: ['ignore', 'pipe', 'inherit'],
    });
    children.push(child);
    const [chunk] = await once(child.stdout, 'data');
    const origin = chunk.toString().match(/http:\/\/127\.0\.0\.1:\d+/)[0];
    return { child, origin };
  }

  let { child, origin } = await start();
  const token = 'a'.repeat(48);
  async function call(path, data, credential = token, status = 200) {
    const headers = { 'Content-Type': 'application/json' };
    if (credential) headers.Authorization = 'Bearer ' + credential;
    const response = await fetch(origin + '/api/' + path, {
      method: data ? 'POST' : 'GET', body: data && JSON.stringify(data), headers,
    });
    assert.equal(response.status, status);
    return response.json();
  }

  await call('state', null, '', 401);
  await call('inbox', { kind: 'remember', key: 'project', text: 'Relay' });
  assert.equal((await call('state', null, 'b'.repeat(48))).memory.length, 0);
  await call('inbox', { kind: 'remind', text: 'Idle reminder', seconds: 1 });
  await sleep(1500);
  assert.ok((await call('state')).outbox.some(item => item.text === 'Idle reminder'));

  await call('inbox', { kind: 'remind', text: 'Restart reminder', seconds: 2 });
  const exited = once(child, 'exit');
  child.kill();
  await exited;
  await sleep(2100);
  ({ child, origin } = await start());
  await sleep(400);
  const restored = await call('state');
  assert.equal(restored.memory[0].value, 'Relay');
  assert.equal(restored.outbox.filter(item => item.text === 'Restart reminder').length, 1);
  assert.equal((await call('inbox', { kind: 'recall', key: 'project' })).outbox[0].text, 'project = Relay');

  const pending = await call('inbox', { kind: 'publish', text: 'Block this draft' });
  assert.equal(pending.outbox.some(item => item.text === 'Block this draft'), false);
  const decision = { id: pending.approvals[0].id, decision: 'deny' };
  await call('decide', decision, 'b'.repeat(48), 404);
  const denied = await call('decide', decision);
  assert.equal(denied.approvals[0].status, 'denied');
  assert.equal(denied.outbox.some(item => item.text === 'Block this draft'), false);
  const review = await call('inbox', { kind: 'review' });
  assert.match((await call('decide', { id: review.approvals[0].id, decision: 'approve' })).outbox[0].text, /returns NaN/);
});
