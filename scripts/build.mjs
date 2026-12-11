import { build } from 'esbuild';
import { cpSync, mkdirSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
const common = { bundle: true, target: 'chrome110', logLevel: 'warning', format: 'iife' };
async function bundle(outdir, test) {
  rmSync(outdir + '/dist', { recursive: true, force: true }); mkdirSync(outdir + '/dist', { recursive: true });
  const define = { __TEST__: String(test) };
  await build({ ...common, define, minify: !test, entryPoints: { content: 'src/content/index.ts', background: 'src/background/sw.ts', popup: 'src/popup/popup.ts' }, outdir: outdir + '/dist' });
  cpSync('src/popup/popup.html', outdir + '/dist/popup.html');
  cpSync('src/popup/demo.html', outdir + '/dist/demo.html');
}
await bundle('extension', false);
// test build: same code + test harness, content script on every page (no permission prompt needed in automation)
rmSync('build-test', { recursive: true, force: true }); mkdirSync('build-test/ext', { recursive: true });
cpSync('extension/icons', 'build-test/ext/icons', { recursive: true });
await bundle('build-test/ext', true);
const m = JSON.parse(readFileSync('extension/manifest.json', 'utf8'));
m.name += ' (TEST)'; m.host_permissions = ['<all_urls>']; m.content_scripts = [{ matches: ['<all_urls>'], js: ['dist/content.js'], run_at: 'document_idle' }];
writeFileSync('build-test/ext/manifest.json', JSON.stringify(m, null, 1));
if (process.argv.includes('--zip')) { mkdirSync('release', { recursive: true }); rmSync('release/web-habitat.zip', { force: true }); execSync('cd extension && zip -qr ../release/web-habitat.zip manifest.json dist icons', { stdio: 'inherit' }); }
