import { mkdirSync, copyFileSync, cpSync, rmSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
const root = resolve('.'), stage = resolve('artifacts', 'relay-source');
// Only this fixed build staging directory is replaced; no user/runtime files are copied.
if (!stage.startsWith(root + '\\') && !stage.startsWith(root + '/')) throw new Error('Invalid package path.');
if (existsSync(stage)) rmSync(stage, { recursive: true });
mkdirSync(stage, { recursive: true });
const entries = ['src', 'public', 'scripts', 'test', 'e2e', 'docs', 'showcase', '.github', 'README.md', 'package.json', 'package-lock.json', '.env.example', '.gitignore', '.dockerignore', 'Dockerfile', 'compose.yaml', 'render.yaml', 'playwright.config.js'];
for (const entry of entries) if (existsSync(entry)) cpSync(entry, resolve(stage, entry), { recursive: true });
for (const name of ['dashboard-desktop.png', 'dashboard-mobile.png', 'dashboard-live.png', 'project-showcase.png', 'architecture.svg', 'validation.txt', 'live-verification.json']) if (existsSync(resolve('artifacts', name))) { mkdirSync(resolve(stage, 'artifacts'), { recursive: true }); copyFileSync(resolve('artifacts', name), resolve(stage, 'artifacts', name)); }
const archive = resolve('artifacts', 'relay-source.tar.gz');
const result = spawnSync('tar', ['-czf', archive, '-C', resolve('artifacts'), 'relay-source'], { stdio: 'inherit', windowsHide: true });
if (result.status !== 0) throw new Error('Could not create archive. Ensure tar is installed.');
console.log(`Source archive: ${archive}`);
