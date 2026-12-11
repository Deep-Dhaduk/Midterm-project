import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
if ((process.env.DASHBOARD_TOKEN ?? '').length < 24) {
  console.error('Before exposing Relay, put a random DASHBOARD_TOKEN (at least 24 characters) in .env, then restart Relay.');
  process.exit(1);
}
if (process.env.COOKIE_SECURE !== 'true') {
  console.error('Set COOKIE_SECURE=true in .env and restart Relay before opening the HTTPS public tunnel.');
  process.exit(1);
}
const local = resolve('tools', process.platform === 'win32' ? 'cloudflared.exe' : 'cloudflared');
const executable = existsSync(local) ? local : 'cloudflared';
console.log('Keep this process and Relay running. Your computer must remain awake. The public URL changes on restart.');
const child = spawn(executable, ['tunnel', '--url', `http://127.0.0.1:${process.env.PORT || '3000'}`], { stdio: 'inherit', windowsHide: true });
child.on('error', () => { console.error('Install cloudflared first. See docs/DEPLOYMENT.md.'); process.exitCode = 1; });
child.on('exit', code => { process.exitCode = code ?? 0; });
process.on('SIGINT', () => child.kill());
