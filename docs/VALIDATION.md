# Validation record

The Node suite verifies durable queues/memory, restart recovery, pending approvals, exact-payload execution, repeated decisions, denials, publication idempotence, one-shot/repeating timers, scheduling during slow reasoning, retry backoff, approval batches, SDK request shape/thought signatures, argument validation, HTTP authentication/origin checks, receipts and HTML escaping.

The browser suite checks login, memory from a task, file approval/inspection, timer execution while the original page is closed, receipts, mobile overflow and logout. It uses an isolated deterministic server and installed Chrome. Final run results are in `artifacts/validation.txt`; screenshots show sample offline activity.

Verification boundaries:

- A real Gemini authentication/function-calling request passed using the user's key stored locally. One complete live task saved a memory, proposed an exact sample file, received approval, created the file and produced an outbox response. See `artifacts/live-verification.json`. This verifies the account/model at that time, not future quota availability.
- Offline mode is a clearly labeled deterministic fixture.
- Docker was unavailable, so the image configuration was not built here.
- A static showcase deployment is separate from the live agent server.

The public HTTPS project page, source archive download, secure dashboard login and authenticated API also passed a Chrome smoke check. `dashboard-live.png` captures the actual live service. Other screenshots show deterministic offline data.
