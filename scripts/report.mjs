// Summarise e2e result files; exit 1 if any reachable site failed.
import { readFileSync, existsSync } from 'node:fs';
let bad = 0;
for (const f of process.argv.slice(2)) {
  if (!existsSync(f)) { console.log(f, 'missing'); bad++; continue; }
  const rs = readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l));
  const reach = rs.filter(r => !r.unreachable), fail = reach.filter(r => !r.ok);
  console.log(`${f}: ${rs.length} sites, ${reach.length} reachable, ${reach.length - fail.length} ok, ${fail.length} failed`);
  for (const r of fail) console.log('  FAIL', r.url, r.problems.join('; '));
  bad += fail.length;
}
process.exit(bad ? 1 : 0);
