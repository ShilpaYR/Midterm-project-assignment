// Exercise a running Relay server in a fresh workspace. Start it with npm start.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';

const origin = process.argv[2] || 'http://127.0.0.1:3000';
const token = randomBytes(24).toString('hex');
async function call(path, body) {
  const response = await fetch(new URL('/api/' + path, origin), {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  assert.equal(response.status, 200, path + ' returned ' + response.status);
  return response.json();
}

const health = await call('health');
console.log('Runtime:', health.mode);
await call('inbox', { kind: 'remember', key: 'course', text: 'Midterm' });
const recalled = await call('inbox', { kind: 'recall', key: 'course' });
assert.equal(recalled.outbox[0].text, 'course = Midterm');
console.log('Memory recall:', recalled.outbox[0].text);

for (const decision of ['deny', 'approve']) {
  const text = 'Draft to ' + decision;
  const pending = await call('inbox', { kind: 'publish', text });
  assert.equal(pending.outbox.some(item => item.text === text), false);
  const state = await call('decide', { id: pending.approvals[0].id, decision });
  const deliveries = state.outbox.filter(item => item.text === text).length;
  assert.equal(deliveries, decision === 'approve' ? 1 : 0);
  console.log('Permission:', decision, '→', deliveries, 'deliveries');
}

await call('inbox', { kind: 'remind', text: 'Unattended reminder', seconds: 2 });
await sleep(4000);
const state = await call('state');
assert.equal(state.timers[0].status, 'fired');
assert.equal(state.outbox.filter(item => item.text === 'Unattended reminder').length, 1);
console.log('Timer fired without polling:', new Date(state.timers[0].firedAt).toISOString());
console.log('Inbox records:', state.inbox.length, '| Outbox records:', state.outbox.length);

if (health.mode === 'server-codex') {
  const pending = await call('inbox', { kind: 'review' });
  const id = pending.inbox[0].id;
  await call('decide', { id: pending.approvals[0].id, decision: 'approve' });
  for (let attempt = 0; attempt < 60; attempt++) {
    await sleep(2000);
    const current = await call('state');
    const job = current.inbox.find(item => item.id === id);
    if (job.status === 'failed') throw new Error('The live SDK review failed.');
    if (job.status !== 'done') continue;
    const result = current.outbox.find(item => item.jobId === id);
    assert.ok(result?.text);
    console.log('Live Codex review:', result.text);
    break;
  }
  const final = await call('state');
  assert.equal(final.inbox.find(item => item.id === id).status, 'done', 'SDK review timed out');
}
