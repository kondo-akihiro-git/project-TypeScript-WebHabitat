import { build } from 'esbuild';
import { cpSync, mkdirSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
const common = { bundle: true, target: 'chrome110', logLevel: 'warning', format: 'iife' };
async function bundle(outdir, test, ownerKey = '') {
  rmSync(outdir + '/dist', { recursive: true, force: true }); mkdirSync(outdir + '/dist', { recursive: true });
  const define = { __TEST__: String(test), __OWNER_KEY__: JSON.stringify(ownerKey) };
  await build({ ...common, define, minify: !test, entryPoints: { content: 'src/content/index.ts', background: 'src/background/sw.ts', popup: 'src/popup/popup.ts' }, outdir: outdir + '/dist' });
  cpSync('src/popup/popup.html', outdir + '/dist/popup.html');
  cpSync('src/popup/demo.html', outdir + '/dist/demo.html');
  if (outdir !== 'extension') cpSync('extension/_locales', outdir + '/_locales', { recursive: true });
}
await bundle('extension', false);
// test build: same code + test harness, content script on every page (no permission prompt needed in automation)
rmSync('build-test', { recursive: true, force: true }); mkdirSync('build-test/ext', { recursive: true });
cpSync('extension/icons', 'build-test/ext/icons', { recursive: true });
await bundle('build-test/ext', true);
const baseName = JSON.parse(readFileSync('extension/_locales/ja/messages.json', 'utf8')).extName.message; // suffixed builds show a plain name (a suffix next to __MSG_x__ would not be translated)
const m = JSON.parse(readFileSync('extension/manifest.json', 'utf8'));
m.name = baseName + ' (TEST)'; m.host_permissions = ['<all_urls>']; m.content_scripts = [{ matches: ['<all_urls>'], js: ['dist/content.js'], run_at: 'document_idle' }];
writeFileSync('build-test/ext/manifest.json', JSON.stringify(m, null, 1));
// personal build for the owner (OWNER_KEY=WH-… node scripts/build.mjs): production code on every page, paid features unlocked on first run.
// Written to release-owner/ (git-ignored); the key is only inside that local build and is never published.
if (process.env.OWNER_KEY) {
  rmSync('release-owner', { recursive: true, force: true }); mkdirSync('release-owner/ext', { recursive: true });
  cpSync('extension/icons', 'release-owner/ext/icons', { recursive: true });
  await bundle('release-owner/ext', false, process.env.OWNER_KEY);
  const o = JSON.parse(readFileSync('extension/manifest.json', 'utf8'));
  o.name = baseName + ' (owner)'; o.host_permissions = [...(o.host_permissions || []), '<all_urls>']; o.content_scripts = [{ matches: ['<all_urls>'], js: ['dist/content.js'], run_at: 'document_idle' }];
  writeFileSync('release-owner/ext/manifest.json', JSON.stringify(o, null, 1));
}
if (process.argv.includes('--zip')) { mkdirSync('release', { recursive: true }); rmSync('release/web-habitat.zip', { force: true }); execSync('cd extension && zip -qr ../release/web-habitat.zip manifest.json dist icons _locales', { stdio: 'inherit' }); }
