// Dev-only static server (127.0.0.1) with CORS so built scripts can be loaded into real pages for testing.
import http from 'node:http'; import { readFileSync } from 'node:fs'; import { fileURLToPath } from 'node:url'; import path from 'node:path';
const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), '../extension/dist');
http.createServer((q, r) => {
  let body; try { body = readFileSync(path.join(dist, q.url.split('?')[0].replace(/[^\w.\-]/g, '') || 'content.js')); } catch { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': 'text/javascript', 'access-control-allow-origin': '*', 'access-control-allow-private-network': 'true' }); r.end(body);
}).listen(8765, '127.0.0.1');
