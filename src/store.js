import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export function openStore(path) {
  mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA journal_mode=WAL;
    PRAGMA foreign_keys=ON;
    PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY, prompt TEXT NOT NULL, source TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'queued', mode TEXT NOT NULL,
      contents TEXT NOT NULL DEFAULT '[]', round INTEGER NOT NULL DEFAULT 0,
      attempts INTEGER NOT NULL DEFAULT 0, available_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, error TEXT
    );
    CREATE TABLE IF NOT EXISTS tool_calls (
      id TEXT PRIMARY KEY, task_id TEXT NOT NULL REFERENCES tasks(id), round INTEGER NOT NULL,
      ordinal INTEGER NOT NULL, name TEXT NOT NULL, args TEXT NOT NULL,
      status TEXT NOT NULL, result TEXT, created_at INTEGER NOT NULL,
      UNIQUE(task_id, round, ordinal)
    );
    CREATE TABLE IF NOT EXISTS approvals (
      id TEXT PRIMARY KEY, call_id TEXT NOT NULL UNIQUE REFERENCES tool_calls(id),
      task_id TEXT NOT NULL REFERENCES tasks(id), name TEXT NOT NULL, args TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending', created_at INTEGER NOT NULL, decided_at INTEGER
    );
    CREATE TABLE IF NOT EXISTS memory (
      key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS timers (
      id TEXT PRIMARY KEY, label TEXT NOT NULL, prompt TEXT NOT NULL, due_at INTEGER NOT NULL,
      interval_ms INTEGER, enabled INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS artifacts (
      path TEXT PRIMARY KEY, content TEXT NOT NULL, task_id TEXT, updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS publications (
      id TEXT PRIMARY KEY, title TEXT NOT NULL, content TEXT NOT NULL,
      task_id TEXT, created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS outbox (
      id TEXT PRIMARY KEY, task_id TEXT NOT NULL UNIQUE REFERENCES tasks(id),
      content TEXT NOT NULL, is_error INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL, delivered_at INTEGER, read_at INTEGER
    );
    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT, task_id TEXT, type TEXT NOT NULL,
      detail TEXT NOT NULL, created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS tasks_ready ON tasks(status,available_at);
    CREATE INDEX IF NOT EXISTS events_task ON events(task_id,id);
  `);
  return db;
}

export function transaction(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try { const result = fn(); db.exec('COMMIT'); return result; }
  catch (error) { db.exec('ROLLBACK'); throw error; }
}
