const maxRecords = 70;
const kinds = ['remember', 'recall', 'remind', 'publish', 'review'];
const timestamp = () => Date.now();

export class RelayError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

function input(value, length, label) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > length) {
    throw new RelayError(label + ' must contain 1 to ' + length + ' characters.');
  }
  return value.trim();
}

function memoryKey(value) {
  const key = input(value, 32, 'Memory key').toLowerCase();
  if (!/^[a-z0-9][a-z0-9_-]*$/.test(key)) {
    throw new RelayError('Use letters, numbers, underscores, or hyphens in a memory key.');
  }
  return key;
}

const empty = () => ({ inbox: [], timers: [], memory: [], approvals: [], outbox: [] });

function insert(list, entry) {
  list.unshift(entry);
  if (list.length > maxRecords) list.length = maxRecords;
}

function record(list, data, now) {
  const entry = { id: crypto.randomUUID(), at: now, ...data };
  insert(list, entry);
  return entry;
}

function output(state, job, text, now, destination = 'Personal outbox') {
  record(state.outbox, { jobId: job.id, kind: job.kind, text, destination }, now);
}

export function createHarness(store, { maxDelay = 15, reviewMode = 'demo', clock = timestamp } = {}) {
  async function update(id, change) {
    for (let attempt = 0; attempt < 12; attempt++) {
      const row = await store.get(id);
      const state = row ? JSON.parse(row.payload) : empty();
      const result = change(state, clock());
      if (result === undefined) return state;
      if (await store.write(id, row?.revision, JSON.stringify(state))) return state;
    }
    throw new RelayError('The workspace is busy. Try again.', 503);
  }

  return {
    async read(id) {
      const row = await store.get(id);
      return row ? JSON.parse(row.payload) : empty();
    },

    async submit(id, data) {
      if (!kinds.includes(data.kind)) throw new RelayError('Choose a supported inbox action.');
      return update(id, (state, now) => {
        const { kind } = data;
        if (state.inbox.length >= maxRecords) {
          const completed = state.inbox.findLastIndex(job => ['done', 'denied', 'failed'].includes(job.status));
          if (completed < 0) throw new RelayError('Finish a pending action before adding another.', 409);
          state.inbox.splice(completed, 1);
        }
        const job = record(state.inbox, { kind, status: 'done', text: '' }, now);
        switch (kind) {
          case 'remember': {
            const key = memoryKey(data.key);
            const value = input(data.text, 240, 'Memory value');
            job.text = key + ' = ' + value;
            state.memory = state.memory.filter(item => item.key !== key);
            insert(state.memory, { key, value, updatedAt: now });
            output(state, job, 'Saved ' + key + '.', now);
            break;
          }
          case 'recall': {
            const key = memoryKey(data.key);
            job.text = key;
            const fact = state.memory.find(item => item.key === key);
            output(state, job, fact ? key + ' = ' + fact.value : 'No memory found for ' + key + '.', now);
            break;
          }
          case 'remind': {
            if (!Number.isInteger(data.seconds) || data.seconds < 1 || data.seconds > maxDelay) {
              throw new RelayError('Choose a whole number of seconds from 1 to ' + maxDelay + '.');
            }
            if (state.timers.filter(timer => timer.status === 'scheduled').length >= 10) {
              throw new RelayError('This workspace already has 10 scheduled reminders.', 409);
            }
            job.status = 'scheduled';
            job.text = input(data.text, 240, 'Reminder');
            const dueAt = now + data.seconds * 1000;
            if (state.timers.length >= maxRecords) {
              state.timers.splice(state.timers.findLastIndex(timer => timer.status === 'fired'), 1);
            }
            record(state.timers, { jobId: job.id, dueAt, text: job.text, status: 'scheduled' }, now);
            break;
          }
          case 'publish':
          case 'review': {
            if (state.approvals.filter(item => item.status === 'pending').length >= 10) {
              throw new RelayError('Resolve a pending approval before adding another.', 409);
            }
            job.status = 'waiting';
            job.text = kind === 'publish' ? input(data.text, 240, 'Draft') : 'Review the sample average() function';
            if (state.approvals.length >= maxRecords) {
              state.approvals.splice(state.approvals.findLastIndex(item => item.status !== 'pending'), 1);
            }
            record(state.approvals, { jobId: job.id, kind, text: job.text, status: 'pending' }, now);
            break;
          }
        }
        return true;
      });
    },

    async decide(id, approvalId, decision) {
      if (!['approve', 'deny'].includes(decision)) throw new RelayError('Choose approve or deny.');
      return update(id, (state, now) => {
        const approval = state.approvals.find(item => item.id === approvalId);
        if (!approval) throw new RelayError('Approval does not exist.', 404);
        if (approval.status !== 'pending') return undefined;
        const job = state.inbox.find(item => item.id === approval.jobId);
        approval.status = decision === 'approve' ? 'approved' : 'denied';
        approval.decidedAt = now;
        if (decision === 'deny') {
          job.status = 'denied';
        } else if (job.kind === 'publish') {
          job.status = 'done';
          output(state, job, job.text, now, 'Demo delivery channel');
        } else if (reviewMode === 'demo') {
          job.status = 'done';
          output(state, job, 'Sample review: average([]) returns NaN because it divides by zero. Add an empty-input guard that returns null.', now, 'Fixture review · demo mode');
        } else {
          job.status = 'queued';
        }
        return true;
      });
    },

    async tick(id) {
      return update(id, (state, now) => {
        let changed = false;
        for (const timer of state.timers) {
          if (timer.status !== 'scheduled' || timer.dueAt > now) continue;
          timer.status = 'fired';
          timer.firedAt = now;
          const job = state.inbox.find(item => item.id === timer.jobId);
          job.status = 'done';
          output(state, job, timer.text, now);
          changed = true;
        }
        return changed || undefined;
      });
    },

    async claimReview(id) {
      let claim;
      await update(id, (state, now) => {
        claim = undefined;
        const job = state.inbox.find(item => item.kind === 'review' &&
          (item.status === 'queued' || (item.status === 'running' && item.leaseUntil <= now)));
        if (!job) return undefined;
        job.status = 'running';
        job.attempt = crypto.randomUUID();
        job.leaseUntil = now + 120000;
        claim = { jobId: job.id, attempt: job.attempt };
        return true;
      });
      return claim;
    },

    async finishReview(id, claim, result, failed = false) {
      return update(id, (state, now) => {
        const job = state.inbox.find(item => item.id === claim.jobId);
        if (!job || job.status !== 'running' || job.attempt !== claim.attempt) return undefined;
        job.status = failed ? 'failed' : 'done';
        delete job.leaseUntil;
        delete job.attempt;
        output(state, job, result.slice(0, 1800), now, 'Codex SDK review');
        return true;
      });
    },
  };
}
