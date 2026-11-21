// tools/validate.ts: map quality gate. Run before any map ships: npx tsx tools/validate.ts src/shared/levels/week1.json
import { readFileSync } from 'fs';
import { Level, type State, type Dir, DIRS, step, startState, haulOf, clearance } from '../src/shared/engine';
import { solve } from '../src/shared/solver';

/** Every distinct set of items a player can bring home, with the most daylight left for that set. */
function outcomes(lv: Level): Map<string, { haul: number; daylight: number }> {
  const out = new Map<string, { haul: number; daylight: number }>();
  const seen = new Set<string>(); const todo: State[] = [startState(lv)];
  while (todo.length) {
    const s = todo.pop()!; const k = `${s.x},${s.y},${s.daylight},${s.stack.join('.')},${s.itemsLeft},${s.birdsLeft}`;
    if (seen.has(k)) continue; seen.add(k);
    for (const d of Object.keys(DIRS) as Dir[]) {
      const r = step(lv, s, d); if (!r) continue;
      if (r.state.over === 'home') {
        const key = [...r.state.stack].sort().join('+'); const prev = out.get(key);
        if (!prev || r.state.daylight > prev.daylight) out.set(key, { haul: haulOf(lv, r.state.stack), daylight: r.state.daylight });
      } else if (!r.state.over) todo.push(r.state);
    }
  }
  return out;
}

/** Shortest walking distance (daylight cost) between tiles, ignoring items. */
function dist(lv: Level, from: [number, number]): Map<string, { d: number; prev: string | null }> {
  const res = new Map<string, { d: number; prev: string | null }>(); const q: [number, number, number][] = [[from[0], from[1], 0]];
  res.set(`${from[0]},${from[1]}`, { d: 0, prev: null });
  while (q.length) {
    q.sort((a, b) => a[2] - b[2]); const [x, y, d] = q.shift()!;
    for (const [dx, dy] of Object.values(DIRS)) {
      const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= lv.W || ny >= lv.H) continue;
      const t = lv.tile(nx, ny); if (t === '#' || t === '~') continue;
      const nd = d + (t === 'M' ? 2 : 1); const k = `${nx},${ny}`;
      if (!res.has(k) || res.get(k)!.d > nd) { res.set(k, { d: nd, prev: `${x},${y}` }); q.push([nx, ny, nd]); }
    }
  }
  return res;
}
function pathTo(lv: Level, from: [number, number], to: string): Dir[] {
  const m = dist(lv, from); const dirs: Dir[] = []; let cur = to;
  while (m.get(cur)?.prev) {
    const p = m.get(cur)!.prev!; const [x1, y1] = p.split(',').map(Number), [x2, y2] = cur.split(',').map(Number);
    dirs.unshift((Object.keys(DIRS) as Dir[]).find(d => DIRS[d][0] === x2 - x1 && DIRS[d][1] === y2 - y1)!); cur = p;
  }
  return dirs;
}
/** A naive player: always walk to the nearest item they can still afford, then go home. */
function greedy(lv: Level): number {
  let s = startState(lv); const home = `${lv.home[0]},${lv.home[1]}`;
  for (;;) {
    const here = dist(lv, [s.x, s.y]);
    const options = [...lv.itemAt.entries()].filter(([, it]) => (s.itemsLeft >> it.bit) & 1)
      .map(([k]) => ({ k, d: here.get(k)?.d ?? Infinity, back: dist(lv, k.split(',').map(Number) as [number, number]).get(home)?.d ?? Infinity }))
      .filter(o => o.d + o.back <= s.daylight).sort((a, b) => a.d - b.d);
    const target = options[0]?.k ?? home;
    for (const d of pathTo(lv, [s.x, s.y], target)) { const r = step(lv, s, d); if (!r) return 0; s = r.state; if (s.over) break; }
    if (s.over === 'home') return haulOf(lv, s.stack);
    if (s.over === 'sunset') return 0;
  }
}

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
