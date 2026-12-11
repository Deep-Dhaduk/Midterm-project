# API reference

Mutations use same-origin `application/json`. All `/api/*` routes except session/login require a dashboard session when a token is configured.

| Method | Route | Request / result |
| --- | --- | --- |
| GET | `/healthz` | Public health and mode |
| GET | `/api/session` | Authentication state |
| POST | `/api/login` | `{ "token": "dashboard password" }`; sets HttpOnly cookie |
| POST | `/api/logout` | Clears cookie |
| GET | `/api/state` | Recent tasks, timers, memory, approvals, outbox, files and events |
| POST | `/api/tasks` | `{ "prompt": "Read examples/sales.csv" }` |
| POST | `/api/timers` | `{ "label": "Reminder", "prompt": "Check in", "due_at": "2030-01-01T12:00:00Z", "interval_seconds": 86400 }`; omit interval for once |
| POST | `/api/timers/:id` | `{ "enabled": false }` to pause; true to resume |
| POST | `/api/approvals/:id` | `{ "decision": "approved" }` or `"denied"` |
| POST | `/api/memory` | `{ "key": "style", "value": "concise" }` |
| DELETE | `/api/memory/:key` | Delete; URL-encode key |
| GET | `/api/file?path=examples%2Fsales.csv` | File text |
| POST | `/api/outbox/ack` | `{ "ids": ["id"], "read": true }` |
| GET | `/api/export` | Evidence download; contains task/memory content |
| GET | `/published/:id` | Approved public note; no authentication |

Task status: queued, running, waiting_approval, completed, failed. Response times are Unix milliseconds. Incoming timer dates require ISO 8601 with explicit timezone. Minimum repeat interval: 60 seconds.
