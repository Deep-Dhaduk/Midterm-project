export const declarations = [
  { name: 'list_files', description: 'List files in the persistent virtual coding workspace.', parameters: { type: 'OBJECT', properties: {} } },
  { name: 'read_file', description: 'Read a file from the virtual coding workspace.', parameters: { type: 'OBJECT', properties: { path: { type: 'STRING' } }, required: ['path'] } },
  { name: 'write_file', description: 'Create or replace a code/text file. Requires human approval of the exact path and content.', parameters: { type: 'OBJECT', properties: { path: { type: 'STRING' }, content: { type: 'STRING' } }, required: ['path', 'content'] } },
  { name: 'remember', description: 'Persist a user preference or fact. Never store credentials.', parameters: { type: 'OBJECT', properties: { key: { type: 'STRING' }, value: { type: 'STRING' } }, required: ['key', 'value'] } },
  { name: 'recall', description: 'Read all saved user memory.', parameters: { type: 'OBJECT', properties: {} } },
  { name: 'schedule_task', description: 'Schedule a future task. due_at must be an ISO 8601 timestamp including timezone. interval_seconds is optional for recurring tasks.', parameters: { type: 'OBJECT', properties: { label: { type: 'STRING' }, prompt: { type: 'STRING' }, due_at: { type: 'STRING' }, interval_seconds: { type: 'INTEGER' } }, required: ['label', 'prompt', 'due_at'] } },
  { name: 'publish_note', description: 'Publish exact text to a publicly accessible page on this server. Requires human approval. Do not publish private information.', parameters: { type: 'OBJECT', properties: { title: { type: 'STRING' }, content: { type: 'STRING' } }, required: ['title', 'content'] } }
];

export function text(value, name, max = 20000) {
  if (typeof value !== 'string' || !value.trim() || value.length > max) throw new Error(`${name} must be text between 1 and ${max} characters.`);
  return value.trim();
}

export function validateTool(name, args = {}) {
  if (!args || typeof args !== 'object' || Array.isArray(args)) throw new Error('Tool arguments must be an object.');
  switch (name) {
    case 'list_files': case 'recall': return {};
    case 'read_file': return { path: filePath(args.path) };
    case 'write_file':
      if (typeof args.content !== 'string' || args.content.length > 100000) throw new Error('File content must be text under 100,000 characters.');
      return { path: filePath(args.path), content: args.content };
    case 'remember': return { key: text(args.key, 'Memory key', 100), value: text(args.value, 'Memory value', 4000) };
    case 'publish_note': return { title: text(args.title, 'Title', 160), content: text(args.content, 'Content', 20000) };
    case 'schedule_task': {
      const due = Date.parse(args.due_at);
      if (!Number.isFinite(due) || !/([zZ]|[+-]\d\d:\d\d)$/.test(args.due_at)) throw new Error('Use an ISO date with timezone.');
      if (due < Date.now() - 1000) throw new Error('Timer must be in the future.');
      const interval = args.interval_seconds;
      if (interval != null && (!Number.isInteger(interval) || interval < 60 || interval > 31536000)) throw new Error('Repeat interval must be 60–31,536,000 seconds.');
      return { label: text(args.label, 'Label', 100), prompt: text(args.prompt, 'Prompt', 12000), due_at: new Date(due).toISOString(), ...(interval != null ? { interval_seconds: interval } : {}) };
    }
    default: throw new Error(`Unknown tool: ${name}`);
  }
}

function filePath(value) {
  const path = text(value, 'Path', 180);
  if (!/^[a-zA-Z0-9_\-/\.]+$/.test(path) || path.startsWith('/') || path.split('/').some(p => !p || p === '.' || p === '..' || p.startsWith('.'))) throw new Error('Use a relative workspace path without dot directories.');
  return path;
}

export const requiresApproval = name => name === 'write_file' || name === 'publish_note';
