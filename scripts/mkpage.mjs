import { readFileSync, writeFileSync } from 'node:fs';
const html = readFileSync('tests/page.html', 'utf8');
const js = readFileSync('build-test/ext/dist/content.js', 'utf8').replace(/<\/script>/g, '<\\/script>');
writeFileSync('tests/page-inline.html', html.replace(/<script src="[^"]+"><\/script>/, `<script>${js}</script>`));
