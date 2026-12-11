const $ = id => document.getElementById(id);
const form = $('composer');
const buttons = [...document.querySelectorAll('[role=tab]')];
const defaults = {
  remember: ['Memory value', 'Relay midterm demo'],
  remind: ['Reminder', 'Check your Relay outbox'],
  publish: ['Draft text', 'Relay’s permission gate is working.'],
};
const emptyMessages = {
  outbox: 'Results and delivered drafts will appear here.',
  inbox: 'Add an action to see it in the inbox.',
  timers: 'Schedule a reminder to see its due time and delivery.',
  memory: 'Save a key and value to make them available to future actions.',
  approvals: 'Request draft delivery or code review to test the permission gate.',
};
const kinds = { remember: 'Save memory', recall: 'Recall memory', remind: 'Reminder', publish: 'Draft delivery', review: 'Code review' };
const symbols = { waiting: 'Waiting for approval', done: 'Done', scheduled: 'Scheduled', fired: 'Fired', pending: 'Pending', approved: 'Approved', denied: 'Denied', queued: 'Queued', running: 'Running', failed: 'Failed' };
const keyName = 'relay.workspace.v1';
let token = localStorage.getItem(keyName);
if (!/^[a-f0-9]{48}$/.test(token ?? '')) {
  token = Array.from(crypto.getRandomValues(new Uint8Array(24)), byte => byte.toString(16).padStart(2, '0')).join('');
  localStorage.setItem(keyName, token);
}

let state = {};
let active = 'outbox';
let dataVersion = 0;
let busy = false;

async function api(url, data) {
  const headers = { Authorization: 'Bearer ' + token };
  const options = { headers, cache: 'no-store' };
  if (data) {
    headers['Content-Type'] = 'application/json';
    Object.assign(options, { method: 'POST', body: JSON.stringify(data) });
  }
  const response = await fetch('/api/' + url, options);
  const json = await response.json();
  if (!response.ok) throw new Error(json.error ?? 'Request failed.');
  return json;
}

function showMessage(text, error = false) {
  $('notice').textContent = text;
  $('notice').dataset.error = String(error);
}

function select(view, focus = false) {
  active = view;
  for (const button of buttons) {
    const selected = button.dataset.view === view;
    button.setAttribute('aria-selected', String(selected));
    button.tabIndex = selected ? 0 : -1;
    if (selected && focus) button.focus();
  }
  $('records').setAttribute('aria-labelledby', 'tab-' + view);
  render();
}

function time(at) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'medium' }).format(at);
}

function rowContent(item) {
  switch (active) {
    case 'outbox': return [item.text, item.destination + ' · ' + time(item.at)];
    case 'memory': return [item.key + ' = ' + item.value, 'Saved ' + time(item.updatedAt)];
    case 'timers': return [item.text, symbols[item.status] + ' · Due ' + time(item.dueAt) + (item.firedAt ? ' · Fired ' + time(item.firedAt) : '')];
    default: return [item.text, kinds[item.kind] + ' · ' + symbols[item.status] + ' · ' + time(item.decidedAt ?? item.at)];
  }
}

function render() {
  for (const tab of buttons) tab.querySelector('span').textContent = state[tab.dataset.view]?.length ?? '';
  const list = $('records');
  list.replaceChildren();
  const entries = state[active] ?? [];
  if (!entries.length) {
    const empty = document.createElement('p');
    empty.className = 'empty';
    empty.textContent = emptyMessages[active];
    list.append(empty);
    return;
  }
  for (const item of entries) {
    const row = document.createElement('article');
    row.className = 'row';
    const [title, meta] = rowContent(item);
    const heading = document.createElement('div');
    heading.className = 'row-title';
    heading.textContent = title;
    const details = document.createElement('p');
    details.className = 'row-meta';
    details.textContent = meta;
    row.append(heading, details);
    if (active === 'approvals' && item.status === 'pending') {
      const actions = document.createElement('div');
      actions.className = 'controls';
      for (const decision of ['approve', 'deny']) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'decision';
        button.textContent = decision === 'approve' ? 'Approve' : 'Deny';
        button.addEventListener('click', () => mutation('decide', { id: item.id, decision }, active, 'Decision recorded.'));
        actions.append(button);
      }
      row.append(actions);
    }
    list.append(row);
  }
}

async function refresh() {
  const version = ++dataVersion;
  try {
    const next = await api('state');
    if (version !== dataVersion || busy) return;
    $('connection').textContent = 'Server connected';
    if (JSON.stringify(next) !== JSON.stringify(state)) {
      state = next;
      render();
    }
  } catch (error) {
    if (version !== dataVersion || busy) return;
    $('connection').textContent = 'Connection unavailable';
    showMessage(error.message, true);
  }
}

async function mutation(path, payload, view, message) {
  if (busy) return;
  busy = true;
  dataVersion++;
  $('send').disabled = true;
  try {
    state = await api(path, payload);
    select(view);
    showMessage(message);
  } catch (error) {
    showMessage(error.message, true);
  } finally {
    busy = false;
    $('send').disabled = false;
  }
}

function configure() {
  const kind = $('kind').value;
  $('key-row').hidden = !['remember', 'recall'].includes(kind);
  $('text-row').hidden = !defaults[kind];
  $('seconds-row').hidden = kind !== 'remind';
  $('fixture-note').hidden = kind !== 'review';
  if (defaults[kind]) {
    $('text-label').textContent = defaults[kind][0];
    $('text').value = defaults[kind][1];
  }
}

for (const [index, button] of buttons.entries()) {
  button.addEventListener('click', () => select(button.dataset.view));
  button.addEventListener('keydown', event => {
    const direction = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    const target = direction !== undefined ? (index + direction + buttons.length) % buttons.length
      : { Home: 0, End: buttons.length - 1 }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    select(buttons[target].dataset.view, true);
  });
}
$('kind').addEventListener('change', configure);
$('refresh').addEventListener('click', refresh);
$('recover').addEventListener('click', () => mutation('recover', {}, 'timers', 'Overdue reminders checked.'));
form.addEventListener('submit', event => {
  event.preventDefault();
  const kind = $('kind').value;
  const view = { remind: 'timers', publish: 'approvals', review: 'approvals' }[kind] ?? 'outbox';
  const payload = { kind };
  if (['remember', 'recall'].includes(kind)) payload.key = $('key').value;
  if (defaults[kind]) payload.text = $('text').value;
  if (kind === 'remind') payload.seconds = $('seconds').valueAsNumber;
  mutation('inbox', payload, view, 'Inbox action recorded.');
});

configure();
void refresh();
setInterval(() => { if (!document.hidden) void refresh(); }, 1300);
void api('health').then(({ mode, maxDelay }) => {
  $('seconds').max = maxDelay;
  $('recover').hidden = mode !== 'hosted-demo';
  $('runtime').textContent = {
    'hosted-demo': 'Hosted demo · D1 persistence · Reminders up to 15 seconds · Sample code-review output',
    'server-demo': 'Standalone server · SQLite persistence · Background scheduler · Sample code-review output',
    'server-codex': 'Standalone server · SQLite persistence · Background scheduler · Codex SDK review enabled',
  }[mode];
}).catch(() => { $('runtime').textContent = 'Server runtime unavailable.'; });
