const $ = selector => document.querySelector(selector);
const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const when = value => new Date(value).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const relative = value => { const seconds = Math.max(0, (Date.now() - value) / 1000); return seconds < 60 ? 'Just now' : seconds < 3600 ? `${Math.floor(seconds / 60)}m ago` : seconds < 86400 ? `${Math.floor(seconds / 3600)}h ago` : when(value); };
const status = value => `<span class="status ${escape(value)}">${escape(value.replaceAll('_', ' '))}</span>`;
const safeUrl = value => { try { const url = new URL(value, location.origin); return ['http:', 'https:'].includes(url.protocol) ? escape(url.href) : '#'; } catch { return '#'; } };
let state, view = '', pollBusy = false, toastTimer;
const empty = (title, copy) => `<div class="empty"><strong>${escape(title)}</strong>${escape(copy)}</div>`;
function fill(id, html) { const el = document.getElementById(id); if (el && el.innerHTML !== html) el.innerHTML = html; }
function toast(message, error = false) { $('#toast').textContent = message; $('#toast').classList.toggle('error', error); $('#toast').hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => $('#toast').hidden = true, 5500); }
async function api(path, data, method = 'POST') {
  const res = await fetch(path, data === undefined ? {} : { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
  const result = await res.json();
  if (res.status === 401 && path !== '/api/login') { $('#shell').hidden = true; $('#login').hidden = false; }
  if (!res.ok) throw new Error(result.error ?? 'Request failed.');
  return result;
}
function heading(title, copy, action = '') { return `<div class="page-heading"><div><h1>${title}</h1><p>${copy}</p></div>${action}</div>`; }
function panel(title, body, href = '', label = 'View all') { return `<section class="panel"><div class="panel-head"><h2>${title}</h2>${href ? `<a href="#${href}">${label}</a>` : ''}</div>${body}</section>`; }
function composer() {
  return `<div class="panel-body"><form id="task-form" class="composer"><label class="section-label" for="prompt">WHAT WOULD YOU LIKE TO GET DONE?</label><textarea id="prompt" name="prompt" required maxlength="12000" placeholder="Ask Relay to create something, remember a detail, or plan a task…"></textarea><div class="composer-bottom"><small>Durable by default. You stay in control.</small><button class="primary dark" type="submit">Send task</button></div></form><div class="suggestions"><button class="chip" data-prompt="Remember summary_style = concise">Remember a preference</button><button class="chip" data-prompt="Create a Python script that prints Hello from Relay. Save it as hello.py.">Create a script</button><button class="chip" data-prompt="Read examples/sales.csv and summarize its contents.">Read sample CSV</button></div></div>`;
}
function mount() {
  const requested = location.hash.slice(1) || 'overview';
  const allowed = ['overview', 'inbox', 'timers', 'memory', 'approvals', 'outbox', 'workspace', 'about'];
  const next = allowed.includes(requested) ? requested : 'overview';
  if (next === view) return;
  view = next;
  document.querySelectorAll('[data-view]').forEach(el => { el.classList.toggle('active', el.dataset.view === view); if (el.dataset.view === view) el.setAttribute('aria-current', 'page'); else el.removeAttribute('aria-current'); });
  $('#breadcrumb').textContent = view[0].toUpperCase() + view.slice(1);
  document.title = `${$('#breadcrumb').textContent} · Relay`;
  const taskList = `<div class="row-list" id="task-list"></div>`;
  const timerList = `<div class="timer-preview" id="timer-list"></div>`;
  const activity = `<div class="activity" id="activity-list"></div>`;
  const pages = {
    overview: () => `${heading('A little less on your plate.', 'Your agent is here. Give it something to work on.', `<span class="date-label">${escape(new Date().toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' }))}</span>`)}
      <section class="hero"><div><p class="eyebrow">AN EXTRA PAIR OF HANDS</p><h2>Good ideas don’t need to wait.</h2><p>Tasks, reminders, and the details worth remembering.<br>One persistent workspace, with you in control.</p></div><div class="orbit" aria-hidden="true"><div class="orbit-core">✳</div></div></section>
      <div id="demo-notice"></div><div class="stat-grid" id="stats"></div>
      <div class="dashboard-grid"><div class="stack">${panel('Give Relay a task', composer())}${panel('Recent tasks', taskList, 'inbox')}${panel('Recent activity', activity)}</div><div class="stack">${panel('Coming up', timerList, 'timers', 'Manage timers')}${panel('Your control center', '<div class="panel-body"><p class="note">File writes and public notes require your approval. Review the exact content before anything changes.</p><a class="secondary" href="#approvals">Review approvals <span id="pending-label"></span></a></div>')}${panel('A workspace that remembers', '<div class="panel-body"><p class="note">Preferences and context persist across sessions, so useful details are there when you return.</p><a class="text-link" href="#memory">Open memory</a></div>')}</div></div>`,
    inbox: () => `${heading('Your inbox.', 'Every task has a place, a status, and a trace.')}<div class="view-grid"><div class="stack">${panel('Tasks', taskList)}</div>${panel('New task', composer())}</div>`,
    timers: () => `${heading('Leave it for later.', 'The server wakes your agent, even when this page is closed.')}<div class="view-grid">${panel('Scheduled tasks', timerList)}${panel('Schedule a task', `<div class="panel-body"><form id="timer-form" class="form-grid"><div><label for="timer-label">Name</label><input id="timer-label" name="label" required maxlength="100" placeholder="Morning check-in"></div><div><label for="timer-prompt">Task</label><textarea id="timer-prompt" name="prompt" required maxlength="12000" placeholder="What should Relay do?"></textarea></div><div><label for="timer-due">First run (your local time)</label><input id="timer-due" name="due" type="datetime-local" required></div><div><label for="timer-repeat">Repeat</label><select id="timer-repeat" name="repeat"><option value="">Once</option><option value="60">Every minute · demo</option><option value="3600">Every hour</option><option value="86400">Every day</option><option value="604800">Every week</option></select></div><button class="primary" type="submit">Create timer</button><button class="secondary" type="button" data-action="quick-timer">Try a 15-second reminder</button><p class="note">Repeats use fixed intervals. A daily task repeats every 24 hours and does not adjust for daylight saving time.</p></form></div>`)}</div>`,
    memory: () => `${heading('The details that matter.', 'Persistent context your agent can save and recall.')}<div class="view-grid"><div class="cards" id="memory-list"></div>${panel('Save a memory', '<div class="panel-body"><form id="memory-form" class="form-grid"><div><label for="memory-key">Key</label><input id="memory-key" name="key" required maxlength="100" placeholder="summary_style"></div><div><label for="memory-value">Value</label><textarea id="memory-value" name="value" required maxlength="4000" placeholder="Concise, with clear action items"></textarea></div><button class="primary" type="submit">Save memory</button><p class="note">Use this for preferences and useful context. Keep passwords and API keys in server environment variables.</p></form></div>')}</div>`,
    approvals: () => `${heading('You have the final say.', 'Review the exact action before Relay changes a file or publishes a note.')}<div class="hint-banner"><strong>Enforced by the server.</strong> Pending actions are stored in SQLite. Denying an action prevents its side effect; approving executes the stored payload once.</div><div class="cards" id="approval-list"></div>`,
    outbox: () => `${heading('Work, delivered.', 'Results wait here until your dashboard receives them.', '<button class="secondary" data-action="mark-read">Mark all as read</button>')}<div class="cards" id="outbox-list"></div>`,
    workspace: () => `${heading('Room to make things.', 'Code and text files in your agent’s persistent virtual workspace.')}<div class="hint-banner">Relay can read and create code here. Files are stored in SQLite and downloaded as text. Arbitrary code execution is outside this project’s scope.</div><div class="view-grid">${panel('Workspace files', '<div class="row-list" id="file-list"></div>')}${panel('Approved public notes', '<div class="row-list" id="publication-list"></div>')}</div>`,
    about: () => `${heading('Small agent. Complete harness.', 'An always-on personal agent · Midterm project · Deep Dhaduk', '<a class="secondary" href="/api/export" download>Export evidence</a>')}<div class="stack"><div class="content-card"><p class="eyebrow">HOW RELAY WORKS</p><h2>The model reasons. The harness keeps everything moving.</h2><p>A Node.js service accepts tasks, stores them in SQLite, and runs a worker independently of the browser. Google’s Gen AI SDK powers a bounded tool-calling coding agent. Durable approval records keep control with the user.</p><div class="flow"><span>Message / timer</span><b>→</b><span>Inbox</span><b>→</b><span>Worker + Gemini</span><b>→</b><span>Tools + approvals</span><b>→</b><span>Outbox</span></div><div id="about-links"></div></div><div class="content-card"><h2>Assignment coverage</h2><table class="evidence-table"><thead><tr><th>Component</th><th>Implementation</th><th>Evidence</th></tr></thead><tbody><tr><td>Always on</td><td>Server worker, heartbeat, restart recovery; Docker restart policy</td><td>Close browser, wait, reopen</td></tr><tr><td>Inbox</td><td>SQLite task queue with atomic claims and retry backoff</td><td>Task states and audit log</td></tr><tr><td>Timers</td><td>Persistent one-shot and interval scheduler</td><td>15-second reminder</td></tr><tr><td>Memory</td><td>Key/value store supplied to Gemini each round</td><td>Save, restart, recall</td></tr><tr><td>Permissions</td><td>Exact-payload approval for file writes and public notes</td><td>Approve and deny</td></tr><tr><td>Outbox</td><td>Persistent results with delivery and read receipts</td><td>Results survive disconnects</td></tr><tr><td>Agent SDK</td><td>@google/genai, bounded function-calling loop, virtual coding tools</td><td>Read sample CSV, create code, inspect tool trace</td></tr></tbody></table></div><div class="content-card"><h2>Honest boundaries</h2><p>Offline mode is a deterministic fixture, not an AI model. Live mode requires a Gemini API key and a model available to your project. Free-tier quota can delay or reject requests. The worker retries transient failures with backoff. This is a single-user, single-process application with a persistent disk; it is not intended for serverless hosting or multiple replicas. Generated code is never executed on the host.</p><p>Inspired by the assignment’s <a href="https://github.com/avbiswas/neural-agent" target="_blank" rel="noreferrer">NeuralAgent reference</a>. Relay is an independent implementation using Gemini.</p></div></div>`
  };
  $('#main').innerHTML = pages[view]();
  const due = $('#timer-due'); if (due) { const d = new Date(Date.now() + 5 * 60000); due.value = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); }
  refresh();
}
function taskRows(tasks) {
  return tasks.map(task => `<div class="task-row"><span class="task-glyph">${task.status === 'completed' ? '✓' : task.status === 'waiting_approval' ? '⊙' : '▤'}</span><div class="task-text"><button class="list-button" data-action="task-detail" data-id="${task.id}"><strong>${escape(task.prompt.length > 115 ? task.prompt.slice(0, 115) + '…' : task.prompt)}</strong></button><small>${escape(relative(task.created_at))} · ${escape(task.source.startsWith('timer:') ? 'Scheduled' : 'From you')} · ${task.mode === 'demo' ? 'Offline demo' : 'Gemini'}</small></div>${status(task.status)}</div>`).join('');
}
function refresh() {
  if (!state) return;
  const pending = state.approvals.filter(a => a.status === 'pending');
  const active = state.tasks.filter(t => ['queued', 'running', 'waiting_approval'].includes(t.status));
  const timers = state.timers.filter(t => t.enabled);
  const online = Date.now() - (state.service.heartbeat ?? 0) < 90000;
  $('#worker-label').textContent = online ? 'Worker online' : 'Worker not responding';
  $('#worker-dot').classList.toggle('offline', !online);
  $('#heartbeat').textContent = state.service.busy ? 'Processing a task' : `Heartbeat · ${state.service.heartbeat ? relative(state.service.heartbeat) : 'starting'}`;
  $('#mode-badge').textContent = state.service.mode === 'demo' ? 'Offline demo' : 'Gemini live';
  $('#mode-badge').classList.toggle('warning', state.service.mode === 'demo');
  $('#inbox-count').textContent = active.length || '';
  $('#approval-count').textContent = pending.length || '';
  fill('demo-notice', state.service.mode === 'demo' ? '<div class="hint-banner"><strong>Offline demo mode.</strong> Queues, memory, timers, and approvals are real. Responses use a deterministic fixture. Set your Gemini key and restart in live mode for AI tasks.</div>' : '');
  fill('stats', [['Active tasks', active.length, 'In your durable inbox', '▤'], ['Scheduled', timers.length, 'Ready when the time comes', '◷'], ['Memories', state.memory.length, 'Context that carries over', '◇'], ['Need your approval', pending.length, 'You make the final call', '⊙']].map(([label, count, foot, icon]) => `<div class="stat"><div class="stat-label">${label}<span>${icon}</span></div><div class="stat-value">${count.toString().padStart(2, '0')}</div><div class="stat-foot">${foot}</div></div>`).join(''));
  fill('pending-label', pending.length ? `(${pending.length})` : '');
  fill('task-list', state.tasks.length ? taskRows(view === 'overview' ? state.tasks.slice(0, 4) : state.tasks) : empty('A clear inbox.', 'Send your first task to get things moving.'));
  const showTimers = view === 'overview' ? timers.slice(0, 3) : state.timers;
  fill('timer-list', showTimers.length ? showTimers.map(t => `<div class="timer-item"><span class="time-box">◷<span>${t.interval_ms ? 'REPEAT' : 'ONCE'}</span></span><div class="timer-copy"><strong>${escape(t.label)}</strong><p>${escape(when(t.due_at))}<br>${t.enabled ? 'Scheduled' : 'Paused or completed'}${t.interval_ms ? ` · Every ${t.interval_ms / 60000} min` : ''}</p>${view === 'timers' ? `<p>${escape(t.prompt)}</p><button class="quiet" data-action="timer-toggle" data-id="${t.id}" data-enabled="${t.enabled ? 'false' : 'true'}">${t.enabled ? 'Pause timer' : 'Resume timer'}</button>` : ''}</div></div>`).join('') : empty('Nothing on the clock.', 'Schedule something for your future self.'));
  fill('activity-list', state.events.slice(0, 5).map(e => `<div class="activity-item"><span class="activity-icon"></span><div><p>${escape(e.detail)}</p><small>${escape(relative(e.created_at))}</small></div></div>`).join(''));
  fill('memory-list', state.memory.length ? state.memory.map(m => `<article class="content-card"><div class="card-meta"><span>MEMORY · ${escape(when(m.updated_at))}</span><button class="quiet" data-action="delete-memory" data-key="${escape(m.key)}">Delete</button></div><h2>${escape(m.key)}</h2><p>${escape(m.value)}</p></article>`).join('') : empty('Start with a useful detail.', 'Save a preference here or ask Relay to remember one.'));
  fill('approval-list', state.approvals.length ? state.approvals.map(a => `<article class="content-card"><div class="card-meta"><span>${escape(when(a.created_at))}</span>${status(a.status)}</div><h2>${a.name === 'write_file' ? 'Write workspace file' : 'Publish a public note'}</h2><p>${a.name === 'write_file' ? `Path: ${escape(a.args.path)}` : `Title: ${escape(a.args.title)} · Anyone with the publication URL can read it.`}</p><pre>${escape(a.args.content)}</pre>${a.status === 'pending' ? `<div class="card-actions"><button class="primary" data-action="approve" data-id="${a.id}">Approve action</button><button class="danger" data-action="deny" data-id="${a.id}">Deny action</button><span class="note">Executes only this exact payload.</span></div>` : ''}</article>`).join('') : empty('You’re all caught up.', 'File writes and public notes will wait here for your decision.'));
  fill('outbox-list', state.outbox.length ? state.outbox.map(m => `<article class="content-card ${m.read_at ? '' : 'unread'}"><div class="card-meta"><span>${escape(when(m.created_at))} · ${m.read_at ? 'Read' : m.delivered_at ? 'Delivered' : 'Awaiting receipt'}</span>${status(m.is_error ? 'failed' : 'completed')}</div><h2>${escape(state.tasks.find(t => t.id === m.task_id)?.prompt ?? 'Task result')}</h2><pre>${escape(m.content)}</pre><div class="card-actions"><button class="quiet" data-action="copy-result" data-id="${m.id}">Copy result</button><button class="quiet" data-action="task-detail" data-id="${m.task_id}">View task trace</button></div></article>`).join('') : empty('Good things are on their way.', 'Completed task results will appear here.'));
  fill('file-list', state.files.map(f => `<div class="task-row"><span class="task-glyph">⌘</span><div class="task-text"><strong>${escape(f.path)}</strong><small>${f.size} characters · ${escape(when(f.updated_at))}</small></div><button class="quiet" data-action="open-file" data-path="${escape(f.path)}">Open</button></div>`).join(''));
  fill('publication-list', state.publications.length ? state.publications.map(p => `<div class="task-row"><div class="task-text"><strong><a href="/published/${p.id}" target="_blank" rel="noreferrer">${escape(p.title)}</a></strong><small>${escape(when(p.created_at))} · Public</small></div></div>`).join('') : empty('Nothing published yet.', 'Public notes require your explicit approval.'));
  fill('about-links', `<div class="card-actions"><a class="secondary" href="${safeUrl(state.links.source)}" target="_blank" rel="noreferrer">Source repository</a>${state.links.video ? `<a class="secondary" href="${safeUrl(state.links.video)}" target="_blank" rel="noreferrer">Watch walkthrough</a>` : '<span class="note">YouTube walkthrough: add VIDEO_URL when ready.</span>'}<span class="badge">${escape(state.service.model)}</span></div>`);
}
async function poll() {
  if (pollBusy || $('#shell').hidden) return;
  pollBusy = true;
  try {
    state = await api('/api/state'); mount(); refresh();
    const undelivered = state.outbox.filter(m => !m.delivered_at);
    if (undelivered.length) await api('/api/outbox/ack', { ids: undelivered.map(m => m.id), read: view === 'outbox' });
  } catch (error) { $('#worker-label').textContent = 'Connection interrupted'; $('#worker-dot').classList.add('offline'); }
  finally { pollBusy = false; }
}
function dialog(title, content) { $('#dialog-title').textContent = title; $('#dialog-content').innerHTML = content; $('#detail-dialog').showModal(); }
function download(name, content) { const url = URL.createObjectURL(new Blob([content], { type: 'text/plain' })); const a = document.createElement('a'); a.href = url; a.download = name.split('/').at(-1); a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
document.addEventListener('submit', async event => {
  const form = event.target; if (!['task-form', 'timer-form', 'memory-form', 'login-form'].includes(form.id)) return;
  event.preventDefault(); const submit = form.querySelector('[type=submit]'); submit.disabled = true;
  try {
    const data = Object.fromEntries(new FormData(form));
    if (form.id === 'login-form') {
      await api('/api/login', { token: $('#token').value }); $('#token').value = ''; $('#login').hidden = true; $('#shell').hidden = false; $('#logout').hidden = false; await poll();
    } else if (form.id === 'task-form') { await api('/api/tasks', data); form.reset(); toast('Task added to your inbox.'); await poll(); }
    else if (form.id === 'memory-form') { await api('/api/memory', data); form.reset(); toast('Memory saved.'); await poll(); }
    else if (form.id === 'timer-form') {
      await api('/api/timers', { label: data.label, prompt: data.prompt, due_at: new Date(data.due).toISOString(), ...(data.repeat ? { interval_seconds: Number(data.repeat) } : {}) }); toast('Timer scheduled.'); await poll();
    }
  } catch (error) { if (form.id === 'login-form') $('#login-error').textContent = error.message; else toast(error.message, true); }
  finally { submit.disabled = false; }
});
document.addEventListener('click', async event => {
  const button = event.target.closest('button'); if (!button) return;
  if (button.dataset.prompt) { $('#prompt').value = button.dataset.prompt; $('#prompt').focus(); return; }
  const { action, id } = button.dataset; if (!action) return;
  button.disabled = true;
  try {
    if (action === 'approve' || action === 'deny') { await api(`/api/approvals/${id}`, { decision: action === 'approve' ? 'approved' : 'denied' }); toast(action === 'approve' ? 'Action approved and applied.' : 'Action denied.'); }
    if (action === 'timer-toggle') await api(`/api/timers/${id}`, { enabled: button.dataset.enabled === 'true' });
    if (action === 'quick-timer') { await api('/api/timers', { label: '15-second check-in', prompt: 'Remind me to take a short break. This was scheduled by the server.', due_at: new Date(Date.now() + 15000).toISOString() }); toast('Reminder scheduled for 15 seconds from now. You can close this page.'); }
    if (action === 'delete-memory') { await api(`/api/memory/${encodeURIComponent(button.dataset.key)}`, {}, 'DELETE'); toast('Memory deleted.'); }
    if (action === 'mark-read') { await api('/api/outbox/ack', { ids: state.outbox.map(m => m.id), read: true }); toast('Messages marked as read.'); }
    if (action === 'copy-result') { await navigator.clipboard.writeText(state.outbox.find(m => m.id === id).content); toast('Result copied.'); }
    if (action === 'open-file') {
      const file = await api(`/api/file?path=${encodeURIComponent(button.dataset.path)}`);
      dialog(file.path, `<pre>${escape(file.content)}</pre><button class="primary" id="download-file">Download file</button>`); $('#download-file').onclick = () => download(file.path, file.content);
    }
    if (action === 'task-detail') {
      const task = state.tasks.find(t => t.id === id);
      const events = state.events.filter(e => e.task_id === id).reverse();
      const result = state.outbox.find(m => m.task_id === id);
      dialog('Task trace', `${task ? `<div class="card-meta">${status(task.status)}<span>${escape(task.mode)} · ${task.attempts} attempt(s)</span></div><p class="note">${escape(task.prompt)}</p>` : ''}${events.map(e => `<div class="activity-item"><span class="activity-icon"></span><div><p>${escape(e.type)}</p><p>${escape(e.detail)}</p><small>${escape(when(e.created_at))}</small></div></div>`).join('')}${result ? `<pre>${escape(result.content)}</pre>` : ''}`);
    }
    await poll();
  } catch (error) { toast(error.message, true); }
  finally { button.disabled = false; }
});
$('#close-dialog').onclick = () => $('#detail-dialog').close();
$('#logout').onclick = async () => { await api('/api/logout', {}); $('#shell').hidden = true; $('#login').hidden = false; state = undefined; view = ''; };
window.addEventListener('hashchange', mount);
async function init() {
  try { const session = await api('/api/session'); $('#shell').hidden = !session.authenticated; $('#login').hidden = session.authenticated; $('#logout').hidden = !session.protected; await poll(); }
  catch (error) { $('#shell').hidden = false; $('#main').innerHTML = '<div class="loading">Could not connect to Relay. Check that the server is running, then refresh.</div>'; }
}
init(); setInterval(poll, 2500);
