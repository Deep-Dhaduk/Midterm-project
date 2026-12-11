import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
const base = process.argv[2] || 'http://127.0.0.1:3000';
let cookie = '';
async function request(path, input) {
  const response = await fetch(new URL(path, base), { ...(input ? { method: 'POST', body: JSON.stringify(input) } : {}), headers: { 'Content-Type': 'application/json', Cookie: cookie } });
  if (path === '/api/login') cookie = response.headers.get('set-cookie')?.split(';')[0] ?? '';
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Request rejected.');
  return result;
}
try {
  await request('/api/login', { token: process.env.DASHBOARD_TOKEN });
  const initial = await request('/api/state'); assert.equal(initial.service.mode, 'gemini');
  const expected = 'print("Relay live SDK works")\n';
  const task = await request('/api/tasks', { prompt: 'This is a controlled live integration verification. Use remember to save verification_status = live_sdk_verified. Then use write_file to create verification/hello.py with exactly this content, including the final newline: print("Relay live SDK works")\\n . Do not create or change anything else. Wait for approval, then briefly report the actual tool results.' });
  const deadline = Date.now() + 180000;
  let final;
  while (Date.now() < deadline) {
    const state = await request('/api/state');
    const taskState = state.tasks.find(t => t.id === task.id);
    for (const approval of state.approvals.filter(a => a.task_id === task.id && a.status === 'pending')) {
      assert.equal(approval.name, 'write_file'); assert.equal(approval.args.path, 'verification/hello.py');
      assert.equal(approval.args.content.trim(), expected.trim());
      await request('/api/approvals/' + approval.id, { decision: 'approved' });
      console.log('Reviewed and approved the expected verification file payload.');
    }
    if (taskState.status === 'failed') throw new Error(taskState.error);
    if (taskState.status === 'completed') { final = state; break; }
    await new Promise(resolve => setTimeout(resolve, 2000));
  }
  assert.ok(final, 'Task did not finish within three minutes.');
  assert.equal(final.memory.find(m => m.key === 'verification_status')?.value, 'live_sdk_verified');
  const file = await request('/api/file?path=verification%2Fhello.py'); assert.equal(file.content.trim(), expected.trim());
  const result = final.outbox.find(m => m.task_id === task.id); assert.ok(result && !result.is_error);
  mkdirSync('artifacts', { recursive: true });
  writeFileSync('artifacts/live-verification.json', JSON.stringify({ verified_at: new Date().toISOString(), provider: 'Gemini via @google/genai', model: final.service.model, task: final.tasks.find(t => t.id === task.id), approvals: final.approvals.filter(a => a.task_id === task.id), result, events: final.events.filter(e => e.task_id === task.id) }, null, 2));
  console.log('Live inbox → Gemini tool calls → persistent memory → exact-payload approval → file → outbox passed.');
} catch (error) { console.error('Live verification failed:', error.message); process.exitCode = 1; }

