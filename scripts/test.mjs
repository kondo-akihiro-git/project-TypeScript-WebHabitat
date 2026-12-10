import { build } from 'esbuild';
import { execSync } from 'node:child_process';
await build({ entryPoints: ['tests/backend.test.ts', 'tests/terrain.test.ts'], bundle: true, platform: 'node', format: 'esm', outdir: '.test', outExtension: { '.js': '.mjs' }, logLevel: 'error' });
execSync('node --test .test/', { stdio: 'inherit' });
