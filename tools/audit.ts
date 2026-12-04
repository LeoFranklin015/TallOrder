// tools/audit.ts: flags board pieces that don't change the best result. npx tsx tools/audit.ts <maps.json...>
import { readFileSync } from 'fs';
import { Level, type LevelSpec, type Dir, DIRS } from '../src/shared/engine';
import { solve, TooComplex, type Solution } from '../src/shared/solver';

const CAP = 2_000_000;
const sol = (spec: LevelSpec): Solution | null | 'big' => { try { return solve(new Level(spec), CAP); } catch (e) { if (e instanceof TooComplex) return 'big'; throw e; } };
const setTile = (spec: LevelSpec, x: number, y: number, t: string): LevelSpec => ({ ...spec, map: spec.map.map((r, yy) => yy !== y ? r : r.trim().split(/\s+/).map((c, xx) => (xx === x ? t : c)).join(' ')) });
const same = (a: Solution | null | 'big', b: Solution) => a !== null && a !== 'big' && a.haul === b.haul && a.daylight === b.daylight;

export function audit(spec: LevelSpec): string[] {
  const lv = new Level(spec); const best = sol(spec); const issues: string[] = [];
  if (!best || best === 'big') return ['no solution / too big'];
  for (let y = 0; y < lv.H; y++) for (let x = 0; x < lv.W; x++) {
    const t = lv.tile(x, y); let alt: string | null = null;
    if (t === '#' || t === 'K' || t === 'M' || /^T\d$/.test(t)) alt = '.';
    else if (/^B\d$/.test(t)) alt = 'B4';
    if (alt && same(sol(setTile(spec, x, y, alt)), best)) issues.push(`${t}@${x},${y} does nothing`);
  }
  for (const [id, it] of Object.entries(spec.items)) if (it.value === 0 && !best.stack.includes(id)) issues.push(`0-point ${id} unused`);
  let x = lv.home[0], y = lv.home[1]; const seen = new Map<string, number>(); seen.set(`${x},${y}`, 1);
  for (const d of best.route) { x += DIRS[d as Dir][0]; y += DIRS[d as Dir][1]; const k = `${x},${y}`; seen.set(k, (seen.get(k) ?? 0) + 1); }
  const revisits = [...seen.values()].reduce((a, n) => a + n - 1, 0);
  if (revisits > 4) issues.push(`route revisits ${revisits} tiles`);
  const total = Object.values(spec.items).reduce((a, i) => a + i.value, 0);
  issues.unshift(`best ${best.haul}/${total} steps ${spec.steps} route ${best.route.length} revisits ${revisits}`);
  return issues;
}

if (process.argv[1]?.endsWith('audit.ts')) for (const f of process.argv.slice(2)) for (const spec of JSON.parse(readFileSync(f, 'utf8')) as LevelSpec[]) {
  const t0 = Date.now(); const r = audit(spec); console.log(`${spec.id.padEnd(5)} ${r.length > 1 ? 'BAD ' : 'ok  '} ${r.join(' | ')} (${Date.now() - t0}ms)`);
}
