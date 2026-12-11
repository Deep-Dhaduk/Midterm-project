const config = window.RELAY_PROJECT ?? {};
function valid(value) { try { const u = new URL(value); return ['http:', 'https:'].includes(u.protocol) ? u.href : null; } catch { return null; } }
const live = location.pathname.startsWith('/project/') ? new URL('/', location.origin).href : valid(config.liveUrl), video = valid(config.videoUrl), source = valid(config.sourceUrl);
if (config.liveVerified) {
  document.querySelector('.availability strong').textContent = 'Real Gemini tool calling and the complete task flow have been verified.';
  const count = document.querySelector('.proof-list > div:last-child');
  count.querySelector('strong').textContent = '1'; count.querySelector('span').textContent = 'Live Gemini task verified through memory, approval, file creation and outbox';
  const image = document.querySelector('.hero-visual img'); image.src = 'dashboard-live.png'; image.alt = 'Relay running live Gemini with a completed real coding-agent verification task';
  document.querySelector('.visual-caption').textContent = 'Real dashboard · verified live Gemini task';
}
if (live) { const link = document.getElementById('live-link'); link.href = live; link.hidden = false; document.getElementById('live-state').textContent = 'A live dashboard URL is configured. Availability depends on its server.'; }
if (video) { const link = document.getElementById('video-link'); link.href = video; link.hidden = false; document.getElementById('video-pending').hidden = true; document.getElementById('video-copy').textContent = 'A walkthrough of the architecture and complete agent flow.'; }
if (source) document.getElementById('source-nav').href = source;
const stages = [
  ['INBOX', 'inbox.received\nTask: Read the sample CSV and create summarize.py\n\nstatus: queued\nsource: web\ndurability: SQLite transaction committed'],
  ['WORKER + GEMINI', 'worker.claimed\nagent.thinking\n\ntool: read_file("examples/sales.csv")\nresult: actual CSV contents\nnext: Gemini proposes write_file("summarize.py", code)'],
  ['PERMISSION GATE', 'permission.requested\nstatus: waiting_approval\n\nHuman reviews the exact filename and code.\nApprove: commit the stored payload once.\nDeny: skip the write and return a denial to Gemini.'],
  ['OUTBOX', 'tool.completed\nagent.thinking\noutbox.queued\n\nThe result persists until the dashboard receives it.\nDelivery and read receipts are recorded separately.']
];
document.querySelectorAll('[data-step]').forEach(button => button.addEventListener('click', () => {
  const step = Number(button.dataset.step);
  document.querySelectorAll('[data-step]').forEach(el => { el.classList.toggle('selected', el === button); el.setAttribute('aria-pressed', String(el === button)); });
  document.getElementById('trace-stage').textContent = stages[step][0];
  document.getElementById('trace-text').textContent = stages[step][1];
}));

