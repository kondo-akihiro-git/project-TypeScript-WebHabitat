import { build } from 'esbuild';
import { execSync } from 'node:child_process';
import { rmSync } from 'node:fs'; rmSync('.test', { recursive: true, force: true });
await build({ entryPoints: ['tests/backend.test.ts', 'tests/sim.test.ts', 'tests/i18n.test.ts', 'tests/settings.test.ts'], bundle: true, platform: 'node', format: 'esm', outdir: '.test', outExtension: { '.js': '.mjs' }, logLevel: 'error', define: { __TEST__: 'true' } });
execSync('node --test .test/', { stdio: 'inherit' });
