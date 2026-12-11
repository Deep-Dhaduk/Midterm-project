# Deployment

## Free: your computer + Cloudflare Quick Tunnel

No hosting account is needed. Your computer becomes the server and must stay awake and connected. The app and tunnel must remain running; the browser can close. Tunnel URLs change on restart and have no uptime guarantee. [Official behavior](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/).

1. Install Node.js 22.18+, run `npm.cmd ci`, and edit `.env`.
2. Add `GEMINI_API_KEY`, set `AGENT_MODE=gemini`, and select an available `GEMINI_MODEL`. Keep `HOST=127.0.0.1` and `PORT=3000`.
3. Generate a dashboard password:

   ```powershell
   node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
   ```

   Put the result in `DASHBOARD_TOKEN` and set `COOKIE_SECURE=true`. Treat the token as a password. Use the HTTPS public address to sign in; secure cookies may not work on plain local HTTP.

   Alternatively run `npm.cmd run prepare:tunnel` to create a random token in `.env` and enable secure cookies without printing credentials. It preserves your Gemini key.
4. Download the [official Windows cloudflared binary](https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe) to `tools/cloudflared.exe`, or install cloudflared for your OS. `tools/` is excluded from Git/archives.
5. In one terminal run `npm.cmd start`.
6. In a second terminal run `npm.cmd run tunnel`.
7. Open the printed `https://….trycloudflare.com` URL. Sign in using the dashboard token. Give your instructor the token privately if necessary; never publish it in source/video.
   The public submission overview and source downloads are at `/project/` on the same host and do not require a token.
8. Keep the computer awake while plugged in for the review period. Closing the lid can put it to sleep.

Stop public exposure with Ctrl+C in the tunnel terminal. To return to local HTTP, set `COOKIE_SECURE=false` and restart Relay. The tunnel exposes the app port, not the project directory.

## Docker on a persistent server

Docker was unavailable in the development workspace; build/verify this image on your deployment host.

1. Configure `.env` with your key, live mode and a long dashboard token.
2. Run `docker compose up -d --build`.
3. Put HTTPS reverse proxy/tunnel in front of `127.0.0.1:3000`. Use secure cookies for HTTPS.
4. Inspect `docker compose logs -f relay` and `/healthz`.
5. Demonstrate a task, file approval, timer with browser closed and memory after restart.

The compose file restarts the service unless stopped and persists SQLite in a named volume. Run one replica. `docker compose down` preserves the volume; do not add `-v` unless intentionally deleting data.

## Optional paid Render service

`render.yaml` defines an always-running service and persistent disk. It is **not free**; review current pricing before deploying.

1. Push source to GitHub, create a Render account and create a Blueprint using this repository.
2. Add the Gemini key as a secret and select an available model. Add `VIDEO_URL` when ready.
3. Retrieve the generated `DASHBOARD_TOKEN` privately from service environment settings.
4. Confirm disk mount `/app/data`, one instance, and HTTPS access.
5. Verify a service restart preserves memory and approvals.

[Render free services](https://render.com/docs/free) sleep after 15 minutes of inactivity, lose local files and cannot attach persistent disks. They do not fit this SQLite always-on design. See [persistent disks](https://render.com/docs/disks).

## Backups

Stop Relay and copy the complete `DATA_DIR`, including any SQLite WAL files, then restart. Evidence export is not a restorable database backup.
