// tools/test.ts: run with: npx tsx tools/test.ts
import { readFileSync } from 'fs';
import { Level, replay, scoreOf } from '../src/shared/engine';
import { solve } from '../src/shared/solver';

const files = ['src/shared/levels/week1.json', 'src/shared/levels/season1.json', 'src/shared/levels/season2.json', 'src/shared/levels/warmups.json'];
let fail = 0;
for (const f of files) {
  for (const spec of JSON.parse(readFileSync(f, 'utf8'))) {
    const lv = new Level(spec); const t = Date.now(); const r = solve(lv); if (!r) { fail++; continue; }
    const ref = replay(lv, spec.solution.referenceRoute);
    const ok = !!r && r.haul === spec.solution.bestHaul && r.daylight === spec.solution.daylightLeft
      && ref.ok && ref.score === spec.solution.bestScore && scoreOf(r.haul, r.daylight) === spec.solution.bestScore;
    if (!ok) fail++;
    console.log(`${spec.id.padEnd(4)} ${ok ? 'OK ' : 'BAD'} best haul ${r.haul}, daylight ${r.daylight}, score ${scoreOf(r.haul, r.daylight)}, solved in ${Date.now() - t} ms`);
  }
}
// negative tests: the server must reject these
const mon = new Level(JSON.parse(readFileSync(files[0], 'utf8'))[0]);
const neg: [string, string][] = [['LLLL', 'walks off the map'], ['X', 'garbage'], ['UURR', 'never gets home'], ['UUUUUUUUUUUUUUUUUUUUUUUUU', 'too long / blocked']];
for (const [route, why] of neg) {
  const r = replay(mon, route); if (r.ok) fail++;
  console.log(`reject ${why.padEnd(18)} -> ${r.ok ? 'ACCEPTED (bug)' : r.error}`);
}
process.exit(fail ? 1 : 0);
