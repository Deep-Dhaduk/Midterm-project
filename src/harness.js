import { randomUUID } from 'node:crypto';
import { openStore, transaction } from './store.js';
import { validateTool, requiresApproval, text } from './tools.js';
import { createGeminiAgent, demoAgent } from './agent.js';

export class Harness {
  constructor({ dbPath, mode = 'demo', apiKey, model = 'gemini-3.5-flash-lite', agent, clock = Date.now }) {
    if (!['demo', 'gemini'].includes(mode)) throw new Error('AGENT_MODE must be demo or gemini.');
    if (mode === 'gemini' && !apiKey && !agent) throw new Error('Live mode requires GEMINI_API_KEY. Put it in .env and restart.');
    this.db = openStore(dbPath); this.mode = mode; this.model = model; this.clock = clock;
    this.agent = agent ?? (mode === 'gemini' ? createGeminiAgent({ apiKey, model }) : demoAgent);
    this.startedAt = clock(); this.lastTick = null; this.busy = false;
    this.db.prepare("UPDATE tasks SET status='queued',updated_at=? WHERE status='running'").run(clock());
    this.db.prepare('INSERT OR IGNORE INTO artifacts(path,content,updated_at) VALUES(?,?,?)').run('examples/sales.csv', 'month,revenue,expenses\nJanuary,12000,8000\nFebruary,15000,9000\nMarch,18000,10000\n', clock());
    this.event(null, 'service.started', `Worker started in ${mode} mode`);
  }
  event(taskId, type, detail) {
    this.db.prepare('INSERT INTO events(task_id,type,detail,created_at) VALUES(?,?,?,?)').run(taskId, type, detail, this.clock());
  }
  enqueue(prompt, source = 'web') {
    prompt = text(prompt, 'Task', 12000);
    const id = randomUUID(), now = this.clock();
    this.db.prepare('INSERT INTO tasks(id,prompt,source,mode,contents,available_at,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)')
      .run(id, prompt, source, this.mode, JSON.stringify([{ role: 'user', parts: [{ text: prompt }] }]), now, now, now);
    this.event(id, 'inbox.received', `Task received from ${source}`);
    return id;
  }
  addTimer(input) {
    const args = validateTool('schedule_task', input), id = randomUUID();
    this.db.prepare('INSERT INTO timers(id,label,prompt,due_at,interval_ms,created_at) VALUES(?,?,?,?,?,?)')
      .run(id, args.label, args.prompt, Date.parse(args.due_at), args.interval_seconds ? args.interval_seconds * 1000 : null, this.clock());
    this.event(null, 'timer.created', args.label);
    return { id, ...args };
  }
  setTimerEnabled(id, enabled) {
    const timer = this.db.prepare('SELECT * FROM timers WHERE id=?').get(id);
    if (!timer) throw new Error('Timer not found.');
    if (enabled && !timer.interval_ms && timer.due_at <= this.clock()) throw new Error('Create a new timer to run a completed one-shot task again.');
    this.db.prepare('UPDATE timers SET enabled=? WHERE id=?').run(enabled ? 1 : 0, id);
    this.event(null, enabled ? 'timer.resumed' : 'timer.paused', timer.label);
  }
  fireTimers() {
    transaction(this.db, () => {
      const now = this.clock();
      for (const timer of this.db.prepare('SELECT * FROM timers WHERE enabled=1 AND due_at<=?').all(now)) {
        this.enqueue(timer.prompt, `timer:${timer.id}`);
        if (timer.interval_ms) {
          // Coalesce missed intervals into one task, then advance to the next future occurrence.
          const next = timer.due_at + (Math.floor((now - timer.due_at) / timer.interval_ms) + 1) * timer.interval_ms;
          this.db.prepare('UPDATE timers SET due_at=? WHERE id=?').run(next, timer.id);
        } else this.db.prepare('UPDATE timers SET enabled=0 WHERE id=?').run(timer.id);
        this.event(null, 'timer.fired', timer.label);
      }
    });
  }
  perform(name, args, taskId) {
    const now = this.clock();
    switch (name) {
      case 'list_files': return { files: this.db.prepare('SELECT path,length(content) AS size,updated_at FROM artifacts ORDER BY path').all() };
      case 'read_file': {
        const file = this.db.prepare('SELECT path,content FROM artifacts WHERE path=?').get(args.path);
        return file ?? { error: 'File not found.' };
      }
      case 'recall': return { memory: this.db.prepare('SELECT key,value FROM memory ORDER BY key').all() };
      case 'remember':
        this.db.prepare('INSERT INTO memory(key,value,updated_at) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at').run(args.key, args.value, now);
        return { saved: args.key };
      case 'schedule_task': return this.addTimer(args);
      case 'write_file':
        this.db.prepare('INSERT INTO artifacts(path,content,task_id,updated_at) VALUES(?,?,?,?) ON CONFLICT(path) DO UPDATE SET content=excluded.content,task_id=excluded.task_id,updated_at=excluded.updated_at').run(args.path, args.content, taskId, now);
        return { written: args.path, characters: args.content.length };
      case 'publish_note': {
        const id = randomUUID();
        this.db.prepare('INSERT INTO publications(id,title,content,task_id,created_at) VALUES(?,?,?,?,?)').run(id, args.title, args.content, taskId, now);
        return { published: `/published/${id}`, title: args.title };
      }
      default: throw new Error('Tool is not allowed.');
    }
  }
  executeCalls(task) {
    transaction(this.db, () => {
      for (const call of this.db.prepare("SELECT * FROM tool_calls WHERE task_id=? AND round=? AND status='new' ORDER BY ordinal").all(task.id, task.round)) {
        try {
          const args = validateTool(call.name, JSON.parse(call.args));
          if (requiresApproval(call.name)) {
            this.db.prepare('INSERT INTO approvals(id,call_id,task_id,name,args,created_at) VALUES(?,?,?,?,?,?)').run(randomUUID(), call.id, task.id, call.name, JSON.stringify(args), this.clock());
            this.db.prepare("UPDATE tool_calls SET status='pending' WHERE id=?").run(call.id);
            this.event(task.id, 'permission.requested', `Approval required: ${call.name}`);
          } else {
            const result = this.perform(call.name, args, task.id);
            this.db.prepare("UPDATE tool_calls SET status='done',result=? WHERE id=?").run(JSON.stringify(result), call.id);
            this.event(task.id, 'tool.completed', call.name);
          }
        } catch (error) {
          this.db.prepare("UPDATE tool_calls SET status='done',result=? WHERE id=?").run(JSON.stringify({ error: error.message }), call.id);
          this.event(task.id, 'tool.rejected', `${call.name}: ${error.message}`);
        }
      }
    });
    return this.appendToolResults(task);
  }
  appendToolResults(task) {
    const calls = this.db.prepare('SELECT * FROM tool_calls WHERE task_id=? AND round=? ORDER BY ordinal').all(task.id, task.round);
    if (!calls.length) return true;
    if (calls.some(c => c.status === 'pending' || c.status === 'new')) {
      this.db.prepare("UPDATE tasks SET status='waiting_approval',updated_at=? WHERE id=?").run(this.clock(), task.id);
      return false;
    }
    const contents = JSON.parse(task.contents);
    const modelCalls = contents.at(-1).parts.filter(p => p.functionCall).map(p => p.functionCall);
    contents.push({ role: 'user', parts: calls.map((c, i) => ({ functionResponse: {
      ...(modelCalls[i]?.id ? { id: modelCalls[i].id } : {}), name: c.name, response: JSON.parse(c.result)
    } })) });
    this.db.prepare('UPDATE tasks SET contents=?,round=round+1,updated_at=? WHERE id=?').run(JSON.stringify(contents), this.clock(), task.id);
    return true;
  }
  decide(id, decision) {
    if (!['approved', 'denied'].includes(decision)) throw new Error('Decision must be approved or denied.');
    return transaction(this.db, () => {
      const approval = this.db.prepare('SELECT * FROM approvals WHERE id=?').get(id);
      if (!approval) throw new Error('Approval not found.');
      if (approval.status !== 'pending') return { status: approval.status, alreadyDecided: true };
      const args = validateTool(approval.name, JSON.parse(approval.args));
      const result = decision === 'approved' ? this.perform(approval.name, args, approval.task_id) : { denied: true, message: 'The user denied this action. Do not retry it.' };
      this.db.prepare('UPDATE approvals SET status=?,decided_at=? WHERE id=?').run(decision, this.clock(), id);
      this.db.prepare("UPDATE tool_calls SET status='done',result=? WHERE id=?").run(JSON.stringify(result), approval.call_id);
      this.event(approval.task_id, `permission.${decision}`, approval.name);
      const pending = this.db.prepare("SELECT count(*) AS n FROM approvals WHERE task_id=? AND status='pending'").get(approval.task_id).n;
      if (!pending) this.db.prepare("UPDATE tasks SET status='queued',updated_at=? WHERE id=?").run(this.clock(), approval.task_id);
      return { status: decision, result };
    });
  }
  finish(taskId, content, isError = false) {
    transaction(this.db, () => {
      this.db.prepare('INSERT OR IGNORE INTO outbox(id,task_id,content,is_error,created_at) VALUES(?,?,?,?,?)').run(randomUUID(), taskId, content, isError ? 1 : 0, this.clock());
      this.db.prepare('UPDATE tasks SET status=?,error=?,updated_at=? WHERE id=?').run(isError ? 'failed' : 'completed', isError ? content : null, this.clock(), taskId);
      this.event(taskId, isError ? 'task.failed' : 'outbox.queued', isError ? content : 'Response queued for dashboard delivery');
    });
  }
  async process(taskId) {
    for (;;) {
      const task = this.db.prepare('SELECT * FROM tasks WHERE id=?').get(taskId);
      if (task.round >= 12) throw new Error('Agent reached the 12-round tool limit. Split the task into smaller steps.');
      const contents = JSON.parse(task.contents);
      if (contents.at(-1)?.role === 'model' && contents.at(-1).parts.some(p => p.functionCall)) {
        if (!this.executeCalls(task)) return;
        continue;
      }
      if (task.mode !== this.mode) throw new Error(`Task belongs to ${task.mode} mode. Restart in that mode to continue; tasks never silently switch providers.`);
      this.event(taskId, 'agent.thinking', `${task.mode === 'demo' ? 'Offline fixture' : this.model} · round ${task.round + 1}`);
      const response = await this.agent({ contents, memory: this.db.prepare('SELECT key,value FROM memory').all(), now: this.clock() });
      const calls = response.parts?.filter(p => p.functionCall) ?? [];
      if (!calls.length) {
        const answer = response.parts?.filter(p => p.text).map(p => p.text).join('\n');
        if (!answer) throw new Error('Agent returned no text or tool calls.');
        this.finish(taskId, answer); return;
      }
      transaction(this.db, () => {
        contents.push(response);
        this.db.prepare('UPDATE tasks SET contents=?,updated_at=? WHERE id=?').run(JSON.stringify(contents), this.clock(), taskId);
        calls.forEach((p, i) => this.db.prepare('INSERT INTO tool_calls(id,task_id,round,ordinal,name,args,status,created_at) VALUES(?,?,?,?,?,?,?,?)').run(randomUUID(), taskId, task.round, i, p.functionCall.name, JSON.stringify(p.functionCall.args ?? {}), 'new', this.clock()));
      });
    }
  }
  async tick() {
    this.lastTick = this.clock();
    this.fireTimers();
    if (this.busy) return;
    this.busy = true;
    try {
      const task = transaction(this.db, () => {
        const next = this.db.prepare("SELECT * FROM tasks WHERE status='queued' AND available_at<=? ORDER BY created_at LIMIT 1").get(this.clock());
        if (next) this.db.prepare("UPDATE tasks SET status='running',attempts=attempts+1,updated_at=? WHERE id=?").run(this.clock(), next.id);
        return next;
      });
      if (!task) return;
      this.event(task.id, 'worker.claimed', 'Worker claimed durable inbox task');
      try { await this.process(task.id); }
      catch (error) {
        const transient = /429|503|502|500|rate.limit|quota|timeout|fetch failed|ECONNRESET/i.test(error.message);
        if (transient && task.attempts < 2) {
          const delay = 30000 * 2 ** task.attempts;
          this.db.prepare("UPDATE tasks SET status='queued',available_at=?,error=?,updated_at=? WHERE id=?").run(this.clock() + delay, 'Provider temporarily unavailable; retry scheduled.', this.clock(), task.id);
          this.event(task.id, 'task.retry', `Provider unavailable; retry in ${delay / 1000}s`);
        } else {
          // Provider exception bodies can contain URLs with credentials. Never store them.
          const safe = this.mode === 'gemini' ? 'Live agent failed. Check your Gemini key, model access, quota and network. See server console for the error category.' : error.message;
          console.error('Agent failure category:', error.status ?? error.code ?? error.name);
          this.finish(task.id, safe, true);
        }
      }
    } finally { this.busy = false; }
  }
  state() {
    const tasks = this.db.prepare('SELECT id,prompt,source,status,mode,round,attempts,available_at,created_at,updated_at,error FROM tasks ORDER BY created_at DESC LIMIT 100').all();
    return {
      service: { mode: this.mode, model: this.mode === 'gemini' ? this.model : 'Deterministic offline fixture', started_at: this.startedAt, heartbeat: this.lastTick, busy: this.busy, now: this.clock() },
      tasks,
      timers: this.db.prepare('SELECT * FROM timers ORDER BY enabled DESC,due_at').all(),
      memory: this.db.prepare('SELECT * FROM memory ORDER BY updated_at DESC').all(),
      approvals: this.db.prepare('SELECT * FROM approvals ORDER BY created_at DESC LIMIT 100').all().map(a => ({ ...a, args: JSON.parse(a.args) })),
      outbox: this.db.prepare('SELECT * FROM outbox ORDER BY created_at DESC LIMIT 100').all(),
      files: this.db.prepare('SELECT path,length(content) AS size,updated_at FROM artifacts ORDER BY path').all(),
      publications: this.db.prepare('SELECT id,title,created_at FROM publications ORDER BY created_at DESC').all(),
      events: this.db.prepare('SELECT * FROM events ORDER BY id DESC LIMIT 100').all()
    };
  }
  start() { this.interval = setInterval(() => this.tick().catch(e => console.error('Worker tick failed:', e.name)), 1000); this.tick(); }
  async close() { if (this.closed) return; clearInterval(this.interval); while (this.busy) await new Promise(r => setTimeout(r, 25)); this.db.close(); this.closed = true; }
}
