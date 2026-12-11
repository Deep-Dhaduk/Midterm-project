# Validation record

The Node suite verifies durable queues/memory, restart recovery, pending approvals, exact-payload execution, repeated decisions, denials, publication idempotence, one-shot/repeating timers, scheduling during slow reasoning, retry backoff, approval batches, SDK request shape/thought signatures, argument validation, HTTP authentication/origin checks, receipts and HTML escaping.

The browser suite checks login, memory from a task, file approval/inspection, timer execution while the original page is closed, receipts, mobile overflow and logout. It uses an isolated deterministic server and installed Chrome. Final run results are in `artifacts/validation.txt`; screenshots show sample offline activity.

Verification boundaries:

- A real Gemini call requires the user's key. The SDK adapter test uses an injected client; it does not establish live account access or quota.
- Offline mode is a clearly labeled deterministic fixture.
- Docker was unavailable, so the image configuration was not built here.
- A static showcase deployment is separate from the live agent server.
