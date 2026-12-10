import { build } from 'esbuild';
import { cpSync, mkdirSync, rmSync, existsSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
const out = 'extension';
rmSync(out + '/dist', { recursive: true, force: true });
mkdirSync(out + '/dist', { recursive: true });
const common = { bundle: true, minify: false, target: 'chrome110', logLevel: 'info', format: 'iife' };
await build({ ...common, entryPoints: { content: 'src/content/index.ts' }, outdir: out + '/dist' });
await build({ ...common, entryPoints: { background: 'src/background/sw.ts' }, outdir: out + '/dist' });
await build({ ...common, entryPoints: { popup: 'src/popup/popup.ts' }, outdir: out + '/dist' });
cpSync('src/popup/popup.html', out + '/dist/popup.html');
if (process.argv.includes('--zip')) {
  mkdirSync('release', { recursive: true });
  execSync('cd extension && zip -r ../release/web-habitat.zip manifest.json dist icons -x "*.map"', { stdio: 'inherit' });
}
