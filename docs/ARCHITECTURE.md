# Architecture and reliability

The browser is only an input/output channel. The Node process runs the worker and scheduler independently. SQLite WAL storage contains all state in `DATA_DIR/relay.sqlite`.

| Module | Responsibility |
| --- | --- |
| `src/server.js` | HTTP API, authentication, origin checks, dashboard, delivery acknowledgements |
| `src/store.js` | Database schema and transactions |
| `src/harness.js` | Queue, scheduler, execution, approvals, recovery, outbox |
| `src/agent.js` | Gemini SDK adapter and separate deterministic fixture |
| `src/tools.js` | Tool declarations, runtime validation, approval policy |
| `public/` | Responsive dashboard and polling |

## Task lifecycle

`queued → running → completed` or `failed`. A restricted tool yields `waiting_approval`; the worker moves on to other tasks. Once every approval in that round resolves, the task returns to `queued` with actual function responses and reasoning resumes.

Approvals change from `pending` to `approved` or `denied` once. Repeating a decision returns its existing state. The decision endpoint cannot alter the stored payload.

## Checkpoint protocol

1. Persist the task before acknowledging receipt.
2. Claim it in a `BEGIN IMMEDIATE` transaction.
3. Ask Gemini using saved conversation and memory.
4. Persist the complete model turn, including thought signatures, and tool-call records before execution.
5. Validate arguments. Automatic database operations and their completion records share one transaction. Restricted tools create pending approvals without applying the action.
6. Once calls resolve, append real function responses and advance the reasoning round.
7. Insert the final outbox message and terminal task state atomically. A unique task ID prevents duplicate final results.

All tool effects are local SQLite transactions, including virtual files and public notes. This does not claim exactly-once delivery to outside services. Gemini calls can repeat after a crash before their response is saved and can consume quota again. Committed tool effects do not repeat.

## Scheduling

Every second, persisted timers are checked independently of worker availability. Enqueueing the task and advancing/disabling the timer is atomic. Missed recurring intervals coalesce into one run, then advance to the next future occurrence. Browser polling never triggers timers. Fixed daily intervals do not adjust for daylight saving time.

## Permissions and access

Tools are limited to `list_files`, `read_file`, `write_file`, `remember`, `recall`, `schedule_task` and `publish_note`. There is no host filesystem or shell tool. Relative workspace paths reject traversal/dot directories. File writes and public notes always require approval. Code is downloadable, never executed.

Public notes are escaped HTML at `/published/:id`. Files remain behind dashboard authentication. Gemini keys stay on the server and never appear in state/export responses. Provider exception bodies are not stored because they can contain credential-bearing URLs.

Non-loopback binding requires a token of at least 24 characters. The tunnel launcher requires a token and secure cookies. Login uses a constant-time comparison, HttpOnly SameSite cookies and an attempt limit. Mutations must be same-origin JSON requests. Docker runs unprivileged with dropped capabilities and a persistent volume.

## Operating limits

One user, one process, one persistent disk. A task has at most 12 model rounds and 4,096 output tokens per round. SDK HTTP timeout is 60 seconds. Transient errors receive two retries with 30/60-second backoff. The UI returns the latest 100 tasks/results/approvals/events, while the database retains the history. No retention cleanup or multi-user tenancy is implemented.
