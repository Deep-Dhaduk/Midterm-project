# Relay — Always-on Personal Agent

Relay is a personal coding agent with a persistent inbox, worker, timers, memory, enforced approvals and outbox. Google's official `@google/genai` SDK powers a bounded function-calling loop. A responsive dashboard exposes the whole harness.

**Author:** Deep Dhaduk · **Project:** Midterm, always-on agent harness

![Relay dashboard](artifacts/dashboard-desktop.png)

## Run locally

Requires **Node.js 22.18+**. SQLite is built into Node; no separate database server is needed.

```powershell
npm.cmd ci
Copy-Item .env.example .env
npm.cmd start
```

If `.env` already exists, edit it instead of overwriting it. Open **http://127.0.0.1:3000**. On macOS/Linux use `npm` and `cp` instead of `npm.cmd` and `Copy-Item`.

Initial `AGENT_MODE=demo` uses deterministic responses and makes **no AI calls**. Database, worker, permissions, timers and outbox are real in both modes. Only the response generator changes.

## Enable Gemini

Get a key from [Google AI Studio](https://aistudio.google.com/apikey). Add it to the ignored `.env` file:

```dotenv
GEMINI_API_KEY=your_key_here
GEMINI_MODEL=gemini-3.5-flash-lite
AGENT_MODE=gemini
```

Choose a function-calling model available to **your** project. Availability and free-tier quotas vary. Run `npm.cmd run models` to list your generation models, and `npm.cmd run verify:gemini` to make one small real request verifying function calling. Restart after configuration changes.

Never put the key in frontend code, Git, screenshots or video. The browser receives no provider credential. Live failures never silently fall back to demo responses.

## Try the complete flow

1. Ask `Remember summary_style = concise`. Inspect Memory.
2. Ask `Read examples/sales.csv. Compute monthly profit and total revenue. Create summarize.py containing a Python CSV summarizer.`
3. Review the exact write in Approvals. Approve, then inspect/download it from Workspace.
4. Ask `Publish a note saying my harness is working`. Deny and verify nothing was published. Request it again, approve, and open the public note.
5. In Timers, create the 15-second reminder. Close the browser, keep the server running, return and inspect Outbox.
6. Restart the server and recall your memory. Pending approvals and timers also survive restart.

Demo mode supports fixed examples: `Remember key = value`, `Recall my memory`, `Create a Python script`, `Read sample CSV` and `Publish a demo note`. It does not understand arbitrary requests.

## Architecture

```mermaid
flowchart LR
    U[Dashboard] --> I[(SQLite inbox)]
    S[Persistent scheduler] --> I
    I --> W[Worker + Gemini SDK]
    W --> M[Memory / virtual files]
    W --> P{Permission gate}
    P --> A[(Durable approval)]
    A --> H[Human decision]
    H --> W
    W --> O[(Outbox)]
    O --> U
```

| Assignment piece | Implementation |
| --- | --- |
| Always on | Server worker and independent scheduler; restart recovery; Docker restart policy |
| Inbox | SQLite queue, atomic claims, attempt tracking and bounded retries |
| Timers | Persistent one-shot and fixed interval tasks; coalescing after downtime |
| Memory | Persistent key/value context supplied to every model round |
| Permissions | Runtime tool validation; exact-payload approval for every file write and publication |
| Outbox | One final result per task, explicit delivered/read receipts |
| Coding SDK | Custom coding agent around Google's Gen AI SDK; virtual file tools |

The coding agent can read and create code. This implementation does not use Claude Code or Gemini CLI, and generated code is never executed on the host. SQLite stores files as well as records, so committed tool effects and their completion logs share a transaction. Provider requests may repeat after a crash before checkpointing; this can consume quota, but does not repeat committed tool effects.

## Free public URL

Run the real server on your computer through **Cloudflare Quick Tunnel**, without a hosting account. Your computer, app and tunnel must remain running. The temporary URL changes on tunnel restart and has no uptime guarantee. See [Deployment](docs/DEPLOYMENT.md). Optional Docker/paid persistent-host configuration is included; no paid service is required for the tunnel setup.

The app also serves its submission website at **`/project/`**, including source archive downloads. Your free public submission address can be `https://your-tunnel.trycloudflare.com/project/`; the dashboard requires your private token.

## Verify and package

```powershell
npm.cmd run check
npm.cmd test
npm.cmd run test:browser
npm.cmd run package
```

Browser tests use installed Chrome and an isolated server/database on port 3101. Install Chrome first or update the browser channel in `playwright.config.js`.

- [Architecture and reliability](docs/ARCHITECTURE.md)
- [Deployment and free tunnel](docs/DEPLOYMENT.md)
- [API reference](docs/API.md)
- [Demo checklist](docs/DEMO.md)
- [Submission checklist](docs/SUBMISSION.md)
- [Validation record](docs/VALIDATION.md)
- [Desktop](artifacts/dashboard-desktop.png) / [mobile](artifacts/dashboard-mobile.png) screenshots
- [Actual live Gemini dashboard](artifacts/dashboard-live.png) and [controlled live task evidence](artifacts/live-verification.json)

Live Gemini authentication/function calling and a complete task through memory, reviewed file approval, file creation and outbox have been verified. The public HTTPS project page, archive download, secure login and authenticated API also passed. See the validation record for limits. Re-run `npm.cmd run verify:live` against your own running server for a controlled integration check; it creates the known `verification/hello.py` file and a non-private verification memory.

`artifacts/relay-source.tar.gz` contains source, templates, tests, docs and screenshots; it excludes keys, databases and installed packages. Export evidence from the dashboard's About page for a JSON snapshot; inspect it before sharing because it contains prompts, memories and results.

## Configuration

The separately hosted submission showcase uses `showcase/config.js` for public live-dashboard/video links. After changing those links, run `npm.cmd run package`, then `npm.cmd run build:showcase`, and republish `sites/relay-showcase/dist`. Never put credentials in that public configuration.

| Variable | Purpose |
| --- | --- |
| `AGENT_MODE` | `demo` or `gemini` |
| `GEMINI_API_KEY` | Server-only provider credential |
| `GEMINI_MODEL` | Function-calling model available to your project |
| `HOST`, `PORT` | Default `127.0.0.1:3000` |
| `DATA_DIR` | Persistent SQLite directory, default `./data` |
| `DASHBOARD_TOKEN` | Dashboard password; at least 24 characters for public binding/tunnels |
| `COOKIE_SECURE` | `false` for local HTTP, `true` for public HTTPS |
| `VIDEO_URL` | Your YouTube walkthrough, shown on About |
| `SOURCE_URL` | Repository link |

Run **one process / one replica** with a persistent disk. This is a single-user app. It has no arbitrary execution, shell access or email integration. Daily timers use fixed 24-hour intervals, not timezone-aware cron. The dashboard shows the latest 100 tasks/results/events; records remain in SQLite. Node 22's SQLite API is experimental.

## Attribution

The assignment's [NeuralAgent](https://github.com/avbiswas/neural-agent) informed the inbox/worker/outbox concept. Relay is independently implemented. See [Google's SDK](https://github.com/googleapis/js-genai), [function calling](https://ai.google.dev/gemini-api/docs/function-calling), [Cloudflare Quick Tunnels](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/) and [Render persistent disks](https://render.com/docs/disks).
