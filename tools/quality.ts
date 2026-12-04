// tools/quality.ts: map-quality helpers shared by the validator and the generator.
import { Level, type State, type Dir, DIRS, step, startState, haulOf } from '../src/shared/engine';

export class TooBig extends Error {}

/** Every distinct set of items a player can bring home, with the most daylight left for that set. */
export function outcomes(lv: Level, cap = Infinity): Map<string, { haul: number; daylight: number }> {
  const out = new Map<string, { haul: number; daylight: number }>();
  const seen = new Set<string>(); const todo: State[] = [startState(lv)];
  while (todo.length) {
    const s = todo.pop()!; const k = `${s.x},${s.y},${s.daylight},${s.stack.join('.')},${s.itemsLeft},${s.birdsLeft}`;
    if (seen.has(k)) continue; seen.add(k); if (seen.size > cap) throw new TooBig();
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
export function greedy(lv: Level): number {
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

