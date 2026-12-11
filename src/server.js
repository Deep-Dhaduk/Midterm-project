import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { resolve, dirname, extname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { Harness } from './harness.js';
import { text } from './tools.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml' };
const escapeHtml = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const equal = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };

export function createServer({ harness, token = '', secure = false, sourceUrl = '', videoUrl = '' }) {
  const attempts = new Map();
  function session(day = Math.floor(Date.now() / 86400000)) { return `${day}.${createHmac('sha256', token).update(`relay:${day}`).digest('hex')}`; }
  function authorized(req) {
    if (!token) return true;
    const cookie = req.headers.cookie?.split(';').map(x => x.trim()).find(x => x.startsWith('relay_session='))?.slice(14) ?? '';
    return equal(cookie, session()) || equal(cookie, session(Math.floor(Date.now() / 86400000) - 1));
  }
  function send(res, code, body, type = 'application/json; charset=utf-8', extra = {}) {
    res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY', 'Content-Security-Policy': "default-src 'self'; style-src 'self'; script-src 'self'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'; form-action 'self'", ...extra });
    res.end(type.startsWith('application/json') ? JSON.stringify(body) : body);
  }
  async function body(req) {
    let size = 0, chunks = [];
    for await (const chunk of req) { size += chunk.length; if (size > 150000) throw new Error('Request too large.'); chunks.push(chunk); }
    try { return JSON.parse(Buffer.concat(chunks).toString() || '{}'); } catch { throw new Error('Invalid JSON.'); }
  }
  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost'), path = url.pathname;
      if (!['GET', 'HEAD', 'POST', 'DELETE'].includes(req.method)) return send(res, 405, { error: 'Method not allowed.' });
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        if (req.headers['sec-fetch-site'] === 'cross-site') return send(res, 403, { error: 'Cross-site requests blocked.' });
        if (req.headers.origin) {
          const origin = new URL(req.headers.origin);
          if (origin.host !== req.headers.host) return send(res, 403, { error: 'Origin mismatch.' });
        }
        if (req.method === 'POST' && !req.headers['content-type']?.startsWith('application/json')) return send(res, 415, { error: 'Use application/json.' });
      }
      if (path === '/healthz') return send(res, 200, { ok: true, worker: Boolean(harness.interval), mode: harness.mode });
      if (path === '/project') return send(res, 302, '', 'text/plain', { Location: '/project/' });
      if (path.startsWith('/project/') && ['GET', 'HEAD'].includes(req.method)) {
        const name = path.slice('/project/'.length);
        const assets = {
          '': ['showcase/index.html', 'text/html; charset=utf-8'],
          'style.css': ['showcase/style.css', 'text/css; charset=utf-8'],
          'site.js': ['showcase/site.js', 'text/javascript; charset=utf-8'],
          'config.js': ['showcase/config.js', 'text/javascript; charset=utf-8'],
          'favicon.svg': ['public/favicon.svg', 'image/svg+xml'],
          'dashboard-desktop.png': ['artifacts/dashboard-desktop.png', 'image/png'],
          'dashboard-mobile.png': ['artifacts/dashboard-mobile.png', 'image/png'],
          'dashboard-live.png': ['artifacts/dashboard-live.png', 'image/png'],
          'live-verification.json': ['artifacts/live-verification.json', 'text/plain; charset=utf-8'],
          'architecture.svg': ['artifacts/architecture.svg', 'image/svg+xml'],
          'validation.txt': ['artifacts/validation.txt', 'text/plain; charset=utf-8'],
          'relay-source.tar.gz': ['artifacts/relay-source.tar.gz', 'application/gzip'],
          'README.md': ['README.md', 'text/plain; charset=utf-8']
        };
        for (const doc of ['ARCHITECTURE', 'DEPLOYMENT', 'API', 'DEMO', 'SUBMISSION', 'VALIDATION']) assets[`docs/${doc}.md`] = [`docs/${doc}.md`, 'text/plain; charset=utf-8'];
        if (!assets[name]) return send(res, 404, { error: 'Project artifact not found.' });
        const [file, type] = assets[name];
        try { return send(res, 200, await readFile(resolve(root, file)), type, name.endsWith('.tar.gz') ? { 'Content-Disposition': 'attachment; filename="relay-source.tar.gz"' } : {}); }
        catch (error) { if (error.code === 'ENOENT') return send(res, 404, { error: 'Artifact not built yet. Run npm run package.' }); throw error; }
      }
      if (path === '/api/session' && req.method === 'GET') return send(res, 200, { authenticated: authorized(req), protected: Boolean(token) });
      if (path === '/api/login' && req.method === 'POST') {
        const ip = req.socket.remoteAddress, now = Date.now();
        if (attempts.size > 10000) attempts.clear();
        const record = attempts.get(ip) ?? { count: 0, reset: now + 60000 };
        if (record.reset < now) { record.count = 0; record.reset = now + 60000; }
        record.count++; attempts.set(ip, record);
        if (record.count > 10) return send(res, 429, { error: 'Too many attempts. Try again in a minute.' });
        const input = await body(req);
        if (typeof input.token !== 'string' || !equal(input.token, token)) return send(res, 401, { error: 'Incorrect dashboard token.' });
        return send(res, 200, { ok: true }, undefined, { 'Set-Cookie': `relay_session=${session()}; HttpOnly; SameSite=Strict; Path=/; Max-Age=86400${secure ? '; Secure' : ''}` });
      }
      if (path === '/api/logout' && req.method === 'POST') return send(res, 200, { ok: true }, undefined, { 'Set-Cookie': 'relay_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0' });
      if (path.startsWith('/api/')) {
        if (!authorized(req)) return send(res, 401, { error: 'Sign in to your dashboard.' });
        if (path === '/api/state' && req.method === 'GET') return send(res, 200, { ...harness.state(), links: { source: sourceUrl, video: videoUrl } });
        if (path === '/api/tasks' && req.method === 'POST') { const input = await body(req); return send(res, 201, { id: harness.enqueue(input.prompt) }); }
        if (path === '/api/timers' && req.method === 'POST') return send(res, 201, harness.addTimer(await body(req)));
        if (/^\/api\/timers\/[^/]+$/.test(path) && req.method === 'POST') {
          const input = await body(req); if (typeof input.enabled !== 'boolean') throw new Error('enabled must be boolean.');
          harness.setTimerEnabled(path.split('/').at(-1), input.enabled); return send(res, 200, { ok: true });
        }
        if (/^\/api\/approvals\/[^/]+$/.test(path) && req.method === 'POST') return send(res, 200, harness.decide(path.split('/').at(-1), (await body(req)).decision));
        if (path === '/api/memory' && req.method === 'POST') {
          const input = await body(req), key = text(input.key, 'Key', 100), value = text(input.value, 'Value', 4000);
          harness.perform('remember', { key, value }, null); harness.event(null, 'memory.saved', key); return send(res, 201, { key });
        }
        if (path.startsWith('/api/memory/') && req.method === 'DELETE') {
          const key = decodeURIComponent(path.slice('/api/memory/'.length)); harness.db.prepare('DELETE FROM memory WHERE key=?').run(key); harness.event(null, 'memory.deleted', key); return send(res, 200, { ok: true });
        }
        if (path === '/api/file' && req.method === 'GET') {
          const file = harness.db.prepare('SELECT path,content FROM artifacts WHERE path=?').get(url.searchParams.get('path'));
          return file ? send(res, 200, file) : send(res, 404, { error: 'File not found.' });
        }
        if (path === '/api/outbox/ack' && req.method === 'POST') {
          const input = await body(req);
          if (!Array.isArray(input.ids) || input.ids.length > 100 || input.ids.some(id => typeof id !== 'string')) throw new Error('Invalid message IDs.');
          const stmt = harness.db.prepare('UPDATE outbox SET delivered_at=COALESCE(delivered_at,?),read_at=CASE WHEN ? THEN COALESCE(read_at,?) ELSE read_at END WHERE id=?');
          for (const id of input.ids) stmt.run(Date.now(), input.read === true ? 1 : 0, Date.now(), id);
          return send(res, 200, { ok: true });
        }
        if (path === '/api/export' && req.method === 'GET') return send(res, 200, harness.state(), undefined, { 'Content-Disposition': 'attachment; filename="relay-evidence.json"' });
        return send(res, 404, { error: 'API route not found.' });
      }
      if (path.startsWith('/published/')) {
        if (!['GET', 'HEAD'].includes(req.method)) return send(res, 405, { error: 'Read only.' });
        const note = harness.db.prepare('SELECT * FROM publications WHERE id=?').get(path.split('/').at(-1));
        if (!note) return send(res, 404, { error: 'Published note not found.' });
        return send(res, 200, `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(note.title)} · Relay</title><link rel="stylesheet" href="/style.css"><main class="published"><a href="/">Relay</a><p class="eyebrow">APPROVED PUBLICATION</p><h1>${escapeHtml(note.title)}</h1><p>${escapeHtml(new Date(note.created_at).toISOString())}</p><pre>${escapeHtml(note.content)}</pre></main></html>`, 'text/html; charset=utf-8');
      }
      if (!['GET', 'HEAD'].includes(req.method)) return send(res, 405, { error: 'Read only.' });
      const routes = { '/': 'index.html', '/app.js': 'app.js', '/style.css': 'style.css', '/favicon.svg': 'favicon.svg' };
      if (!routes[path]) return send(res, 404, { error: 'Page not found.' });
      const file = routes[path];
      send(res, 200, await readFile(resolve(root, 'public', file)), mime[extname(file)]);
    } catch (error) { if (!res.headersSent) send(res, 400, { error: error.message }); else res.end(); }
  });
}

async function main() {
  const host = process.env.HOST ?? '127.0.0.1', port = Number(process.env.PORT ?? 3000), token = process.env.DASHBOARD_TOKEN ?? '';
  if (!['127.0.0.1', 'localhost', '::1'].includes(host) && token.length < 24) throw new Error('Set DASHBOARD_TOKEN to at least 24 characters before exposing the server.');
  const dataDir = resolve(process.env.DATA_DIR ?? './data'); await mkdir(dataDir, { recursive: true });
  const harness = new Harness({ dbPath: resolve(dataDir, 'relay.sqlite'), mode: process.env.AGENT_MODE ?? 'demo', apiKey: process.env.GEMINI_API_KEY, model: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite' });
  const server = createServer({ harness, token, secure: process.env.COOKIE_SECURE === 'true', sourceUrl: process.env.SOURCE_URL ?? 'https://github.com/Deep-Dhaduk/Midterm-project', videoUrl: process.env.VIDEO_URL ?? '' });
  server.listen(port, host, () => { harness.start(); console.log(`Relay: http://${host}:${port} · ${harness.mode} mode`); });
  const stop = () => { server.close(async () => { await harness.close(); process.exit(0); }); setTimeout(() => process.exit(1), 10000).unref(); };
  process.on('SIGTERM', stop); process.on('SIGINT', stop);
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main().catch(error => { console.error(error.message); process.exit(1); });
