// tools/validate.ts: map quality gate. Run before any map ships: npx tsx tools/validate.ts src/shared/levels/week1.json
import { readFileSync } from 'fs';
import { Level, type Dir, DIRS, clearance } from '../src/shared/engine';
import { outcomes, greedy } from './quality';
import { solve } from '../src/shared/solver';

let failures = 0;
for (const file of process.argv.slice(2)) {
  for (const spec of JSON.parse(readFileSync(file, 'utf8'))) {
    const lv = new Level(spec); const t0 = Date.now(); const best = solve(lv); const ms = Date.now() - t0;
    const errs: string[] = [];
    if (!best) { console.log(`${spec.id}: FAIL no solution`); failures++; continue; }
    const outs = [...outcomes(lv).values()];
    const exact = outs.filter(o => o.haul === best.haul && o.daylight === best.daylight).length;
    const near = outs.filter(o => o.haul >= best.haul - 2).length;
    const g = greedy(lv);
    if (exact !== 1) errs.push(`best score reached by ${exact} item sets (want 1)`);
    const top = Math.max(...outs.map(o => o.haul * 100 + o.daylight * 5));
    if (top !== best.haul * 100 + best.daylight * 5) errs.push(`a smaller haul with more daylight scores ${top}, higher than the best haul`);
    if (near < 2) errs.push(`only ${near} outcomes within 2 of best (want >= 2)`);
    if (g >= best.haul && spec.twist) errs.push(`greedy player already gets ${g}`);
    if (ms > 2000) errs.push(`solver took ${ms} ms`);
    // twist must sit on or next to the best route
    const twistTiles: Record<string, (t: string) => boolean> = {
      birds: t => t === 'K', mud: t => t === 'M', branches: t => /^T\d$/.test(t), everything: t => t === 'K' || t === 'M' || /^T\d$/.test(t),
    };
    if (spec.twist && twistTiles[spec.twist]) {
      let x = lv.home[0], y = lv.home[1]; const cells = new Set<string>([`${x},${y}`]);
      for (const d of best.route as string) { x += DIRS[d as Dir][0]; y += DIRS[d as Dir][1]; cells.add(`${x},${y}`); }
      let touches = false;
      for (const c of cells) { const [cx, cy] = c.split(',').map(Number);
        for (const [dx, dy] of [[0, 0], ...Object.values(DIRS)]) { const nx = cx + dx, ny = cy + dy;
          if (nx >= 0 && ny >= 0 && nx < lv.W && ny < lv.H && twistTiles[spec.twist](lv.tile(nx, ny))) touches = true; } }
      if (!touches) errs.push(`twist "${spec.twist}" never touches the best route`);
    }
    if (spec.twist === 'gooseOnTop' && !best.stack.includes('goose')) errs.push('goose is not part of the best haul');
    if (clearance('B1') !== 1) errs.push('engine sanity');
    failures += errs.length;
    console.log(`${spec.id.padEnd(4)} ${errs.length ? 'FAIL' : 'PASS'} best ${best.haul} (+${best.daylight} daylight), greedy ${g}, outcomes ${outs.length}, within 2: ${near}, ${ms} ms${errs.length ? '\n     - ' + errs.join('\n     - ') : ''}`);
  }
}
process.exit(failures ? 1 : 0);
