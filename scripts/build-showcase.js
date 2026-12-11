import { cpSync, mkdirSync, copyFileSync } from 'node:fs';
import { resolve } from 'node:path';
const dist = resolve('sites/relay-showcase/dist'); mkdirSync(dist, { recursive: true });
cpSync('showcase', dist, { recursive: true }); cpSync('docs', resolve(dist, 'docs'), { recursive: true });
for (const name of ['dashboard-desktop.png', 'dashboard-mobile.png', 'dashboard-live.png', 'architecture.svg', 'validation.txt', 'live-verification.json', 'relay-source.tar.gz']) copyFileSync(resolve('artifacts', name), resolve(dist, name));
copyFileSync('public/favicon.svg', resolve(dist, 'favicon.svg'));
copyFileSync('README.md', resolve(dist, 'README.md'));
console.log('Showcase built in sites/relay-showcase/dist');

