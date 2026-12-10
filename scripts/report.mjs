// Summarise e2e result files; exit 1 if any reachable site failed. --strict: a page that could not be loaded also fails (fixed local pages must always load).
import { readFileSync, existsSync } from 'node:fs';
const strict = process.argv.includes('--strict');
let bad = 0;
for (const f of process.argv.slice(2).filter(a => a !== '--strict')) {
  if (!existsSync(f)) { console.log(f, 'missing'); bad++; continue; }
  const rs = readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l));
  const reach = rs.filter(r => !r.unreachable), fail = reach.filter(r => !r.ok);
  console.log(`${f}: ${rs.length} sites, ${reach.length} reachable, ${reach.length - fail.length} ok, ${fail.length} failed`);
  for (const r of fail) console.log('  FAIL', r.url, r.problems.join('; '));
  bad += fail.length;
  if (strict) for (const r of rs.filter(r => r.unreachable)) { console.log('  UNREACHABLE', r.url, r.unreachable); bad++; }
  if (strict && rs.length === 0) { console.log('  no results'); bad++; }
}
process.exit(bad ? 1 : 0);
