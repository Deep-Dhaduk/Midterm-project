import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
const path = '.env';
let content = readFileSync(existsSync(path) ? path : '.env.example', 'utf8');
function set(key, value) { const pattern = new RegExp('^' + key + '=.*$', 'm'); content = pattern.test(content) ? content.replace(pattern, key + '=' + value) : content + '\n' + key + '=' + value + '\n'; }
const token = content.match(/^DASHBOARD_TOKEN=(.*)$/m)?.[1]?.trim() ?? '';
if (token.length < 24) set('DASHBOARD_TOKEN', randomBytes(32).toString('hex'));
set('COOKIE_SECURE', 'true');
writeFileSync(path, content, { mode: 0o600 });
console.log('Dashboard token is configured in .env; no credentials were printed.');
console.log('Restart Relay, run npm run tunnel, and use the public HTTPS URL.');
