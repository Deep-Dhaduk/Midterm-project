import { chromium } from '@playwright/test';
const url = process.argv[2];
if (!url?.startsWith('https://')) throw new Error('Supply the public HTTPS origin.');
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const response = await page.goto(new URL('/project/', url).href);
  if (response.status() !== 200) throw new Error('Project page is not available.');
  await page.getByRole('heading', { name: 'An agent that keeps the thread.' }).waitFor();
  const archive = await page.request.get(new URL('/project/relay-source.tar.gz', url).href);
  if (archive.status() !== 200 || (await archive.body()).length < 1000) throw new Error('Source archive download failed.');
  await page.goto(url);
  await page.getByLabel('Dashboard token').fill(process.env.DASHBOARD_TOKEN ?? '');
  await page.getByRole('button', { name: 'Open workspace' }).click();
  await page.getByRole('heading', { name: 'A little less on your plate.' }).waitFor();
  const state = await page.request.get(new URL('/api/state', url).href);
  if (state.status() !== 200) throw new Error('Authenticated API failed.');
  await page.screenshot({ path: 'artifacts/dashboard-live.png', fullPage: true });
  console.log('Public HTTPS project page, source archive, secure login and authenticated API passed.');
} finally { await browser.close(); }

