import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Harness } from '../src/harness.js';
import { createGeminiAgent } from '../src/agent.js';
import { validateTool } from '../src/tools.js';

async function fixture(t, options = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'relay-test-'));
  const dbPath = join(dir, 'test.sqlite');
  const h = new Harness({ dbPath, ...options });
  const handles = [h];
  t.after(async () => { for (const handle of handles) { try { await handle.close(); } catch {} } await rm(dir, { recursive: true, force: true }); });
  return { h, dbPath, reopen: () => { const next = new Harness({ dbPath, ...options }); handles.push(next); return next; } };
}

test('inbox → worker → outbox persists memory and result across restart', async t => {
  const { h, reopen } = await fixture(t);
  const id = h.enqueue('Remember summary_style = concise'); await h.tick();
  assert.equal(h.state().tasks[0].status, 'completed');
  assert.equal(h.state().outbox[0].task_id, id);
  assert.equal(h.state().memory[0].value, 'concise');
  await h.close();
  const restarted = reopen();
  restarted.enqueue('Recall my memory'); await restarted.tick();
  assert.match(restarted.state().outbox[0].content, /concise/);
  assert.equal(restarted.state().outbox.length, 2);
});

test('pending approval survives restart; approval applies exact payload once', async t => {
  const { h, reopen } = await fixture(t);
  const id = h.enqueue('Create a Python script'); await h.tick();
  assert.equal(h.state().tasks[0].status, 'waiting_approval');
  assert.equal(h.state().files.some(f => f.path === 'hello.py'), false);
  const approval = h.state().approvals[0]; await h.close();
  const restarted = reopen();
  assert.equal(restarted.state().approvals[0].status, 'pending');
  restarted.decide(approval.id, 'approved');
  assert.equal(restarted.db.prepare('SELECT content FROM artifacts WHERE path=?').get('hello.py').content, approval.args.content);
  assert.equal(restarted.decide(approval.id, 'approved').alreadyDecided, true);
  await restarted.tick();
  assert.equal(restarted.db.prepare('SELECT status FROM tasks WHERE id=?').get(id).status, 'completed');
  assert.equal(restarted.state().outbox.length, 1);
});

test('denial creates no publication and retrying a decision cannot override it', async t => {
  const { h } = await fixture(t); h.enqueue('Publish a demo note'); await h.tick();
  const a = h.state().approvals[0]; h.decide(a.id, 'denied');
  assert.equal(h.decide(a.id, 'approved').status, 'denied');
  await h.tick();
  assert.equal(h.state().publications.length, 0);
  assert.match(h.state().outbox[0].content, /denied/);
});

test('public publication is created once, even when approval request repeats', async t => {
  const { h } = await fixture(t); h.enqueue('Publish a demo note'); await h.tick();
  const a = h.state().approvals[0]; h.decide(a.id, 'approved'); h.decide(a.id, 'approved');
  assert.equal(h.state().publications.length, 1);
});

test('one-shot timers enqueue once; recurring timers coalesce missed intervals', async t => {
  let now = Date.now(); const { h } = await fixture(t, { clock: () => now });
  h.addTimer({ label: 'one', prompt: 'Check in', due_at: new Date(now + 2000).toISOString() });
  h.addTimer({ label: 'repeat', prompt: 'Repeat', due_at: new Date(now + 2000).toISOString(), interval_seconds: 60 });
  now += 182000; h.fireTimers(); h.fireTimers();
  assert.equal(h.state().tasks.length, 2);
  assert.equal(h.state().timers.find(x => x.label === 'one').enabled, 0);
  assert.equal(h.state().timers.find(x => x.label === 'repeat').due_at, now + 60000);
});

test('timers still enqueue while a slow agent is working', async t => {
  let now = Date.now(), release;
  const { h } = await fixture(t, { clock: () => now, agent: () => new Promise(resolve => { release = resolve; }) });
  h.addTimer({ label: 'while busy', prompt: 'Check in', due_at: new Date(now + 2000).toISOString() });
  h.enqueue('Slow task'); const pending = h.tick();
  now += 3000; await h.tick();
  assert.equal(h.state().tasks.length, 2);
  release({ role: 'model', parts: [{ text: 'Done' }] }); await pending;
});

test('running tasks recover after restart without duplicating completed tool effects', async t => {
  const { h, reopen } = await fixture(t);
  const id = h.enqueue('Remember theme = green');
  h.db.prepare("UPDATE tasks SET status='running' WHERE id=?").run(id); await h.close();
  const restarted = reopen();
  assert.equal(restarted.state().tasks[0].status, 'queued'); await restarted.tick();
  assert.equal(restarted.state().memory[0].value, 'green');
});

test('transient provider errors back off and eventually produce an honest failure', async t => {
  let now = Date.now(); const { h } = await fixture(t, { clock: () => now, agent: async () => { throw new Error('429 quota exhausted'); } });
  h.enqueue('Test quota'); await h.tick();
  assert.equal(h.state().tasks[0].available_at, now + 30000);
  await h.tick(); assert.equal(h.state().tasks[0].attempts, 1);
  now += 30000; await h.tick(); now += 60000; await h.tick();
  assert.equal(h.state().tasks[0].status, 'failed'); assert.equal(h.state().outbox.length, 1);
});

test('a task with several actions resumes only after every approval resolves', async t => {
  const agent = async ({ contents }) => contents.at(-1).parts.some(p => p.functionResponse)
    ? { role: 'model', parts: [{ text: 'Both decisions received.' }] }
    : { role: 'model', parts: [{ functionCall: { name: 'write_file', args: { path: 'a.py', content: 'a' } } }, { functionCall: { name: 'write_file', args: { path: 'b.py', content: 'b' } } }] };
  const { h } = await fixture(t, { agent }); h.enqueue('Create two files'); await h.tick();
  const [a, b] = h.state().approvals; h.decide(a.id, 'approved');
  assert.equal(h.state().tasks[0].status, 'waiting_approval');
  h.decide(b.id, 'denied'); await h.tick();
  assert.equal(h.state().tasks[0].status, 'completed'); assert.equal(h.state().files.length, 2);
});

test('Gemini adapter sends tools and preserves thought signatures', async () => {
  let request;
  const content = { role: 'model', parts: [{ thoughtSignature: 'signature', functionCall: { name: 'recall', args: {} } }] };
  const agent = createGeminiAgent({ apiKey: 'test-only', model: 'test-model', client: { models: { generateContent: async options => { request = options; return { candidates: [{ content }] }; } } } });
  const output = await agent({ contents: [{ role: 'user', parts: [{ text: 'Recall' }] }], memory: [], now: Date.now() });
  assert.equal(output.parts[0].thoughtSignature, 'signature');
  assert.equal(request.model, 'test-model'); assert.ok(request.config.tools[0].functionDeclarations.some(d => d.name === 'write_file'));
});

test('tool layer rejects traversal, invalid dates, unknown tools and oversized files', () => {
  for (const path of ['../.env', '/etc/passwd', 'C:\\secret', '.env', 'a/../b']) assert.throws(() => validateTool('read_file', { path }));
  assert.throws(() => validateTool('Bash', { command: 'anything' }));
  assert.throws(() => validateTool('schedule_task', { label: 'x', prompt: 'x', due_at: 'tomorrow' }));
  assert.throws(() => validateTool('write_file', { path: 'a.py', content: 'a'.repeat(100001) }));
});
