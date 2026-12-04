// tools/generate.ts: builds daily maps that pass the same quality gate as tools/validate.ts.
// npx tsx tools/generate.ts <weeks> <seed> <out.json> [first week number]
import { writeFileSync } from 'fs';
import { Level, type Dir, DIRS, type LevelSpec } from '../src/shared/engine';
import { solve, TooComplex, type Solution } from '../src/shared/solver';
import { outcomes, greedy, TooBig } from './quality';

type Theme = {
  id: string; title: string; twist: string | null; W: number; H: number;
  bridges: number[][]; values: number[]; houses: [number, number];
  birds?: number; mud?: number; branches?: number; fragile?: boolean; minSteps?: number;
};
const THEMES: Theme[] = [
  { id: 'mon', title: 'Bridge Day', twist: null, W: 6, H: 6, bridges: [[1, 3], [1, 2], [2, 3]], values: [5, 3, 2, 1], houses: [0, 2] },
  { id: 'tue', title: 'Three Bridges', twist: null, W: 7, H: 7, bridges: [[1, 2, 3]], values: [5, 3, 2, 2, 1, 1], houses: [1, 3] },
  { id: 'wed', title: 'Fragile Day', twist: 'gooseOnTop', W: 7, H: 7, bridges: [[2, 3], [1, 3], [2, 2]], values: [4, 3, 3, 2, 1, 1], houses: [1, 4], fragile: true },
  { id: 'thu', title: 'Bird Day', twist: 'birds', W: 7, H: 7, bridges: [[3, 2], [2, 1], [3, 1]], values: [5, 3, 2, 2, 0], houses: [1, 4], birds: 1 },
  { id: 'fri', title: 'Market Day', twist: 'branches', W: 8, H: 8, bridges: [[2, 3], [2, 2], [1, 3]], values: [4, 3, 3, 2, 2, 2, 1], houses: [2, 4], branches: 3 },
  { id: 'sat', title: 'Long Haul', twist: 'long', W: 7, H: 7, bridges: [[2, 3], [1, 3], [2, 2]], values: [5, 3, 2, 2, 1, 1], houses: [1, 3], minSteps: 26 },
  { id: 'sun', title: 'Grand Haul', twist: 'everything', W: 8, H: 8, bridges: [[3, 2], [2, 3], [3, 1]], values: [5, 4, 3, 2, 2, 1, 1, 0], houses: [3, 5], birds: 1, mud: 3, branches: 2 },
];
const IDS: Record<number, string[]> = {
  5: ['mayor'], 4: ['chest', 'drum'], 3: ['melon', 'plum'], 2: ['cake', 'pie', 'cheese', 'bread'],
  1: ['jam', 'milk', 'egg', 'fish', 'apple', 'hat'], 0: ['boot'],
};

let seed = 1;
const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const ri = (n: number) => Math.floor(rnd() * n);
const pick = <T>(a: readonly T[]): T => a[ri(a.length)]!;
const shuffle = <T>(a: T[]): T[] => { for (let i = a.length - 1; i > 0; i--) { const j = ri(i + 1); [a[i], a[j]] = [a[j]!, a[i]!]; } return a; };

const CAP = 250_000;
const trySolve = (spec: LevelSpec): Solution | null | 'big' => { try { return solve(new Level(spec), CAP); } catch (e) { if (e instanceof TooComplex) return 'big'; throw e; } };

function layout(t: Theme): { map: string[][]; items: Record<string, { value: number }> } | null {
  const { W, H } = t; const g: string[][] = Array.from({ length: H }, () => Array<string>(W).fill('.'));
  const river = rnd() < 0.5 ? Math.floor((H - 1) / 2) : Math.floor(H / 2);
  g[river]!.fill('~');
  const heights = shuffle([...pick(t.bridges)]);
  const cols = shuffle([...Array(W).keys()]).filter((c, i, a) => a.slice(0, i).every((p) => Math.abs(p - c) > 1)).slice(0, heights.length);
  if (cols.length < heights.length) return null;
  cols.forEach((c, i) => { g[river]![c] = `B${heights[i]}`; });
  const hx = 1 + ri(W - 2); g[H - 1]![hx] = 'H';
  const free = () => {
    const out: [number, number][] = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const nearHome = Math.abs(x - hx) + Math.abs(y - (H - 1)) <= 1;
      const bridgeMouth = cols.includes(x) && Math.abs(y - river) === 1;
      if (g[y]![x] === '.' && !nearHome && !bridgeMouth) out.push([x, y]);
    }
    return out;
  };
  const put = (tok: string, where: (y: number) => boolean) => { const c = shuffle(free()).find(([, y]) => where(y)); if (!c) return false; g[c[1]]![c[0]] = tok; return true; };
  const values = shuffle([...t.values]); const items: Record<string, { value: number }> = {}; const used = new Set<string>();
  let above = 0;
  for (let i = 0; i < values.length; i++) {
    const v = values[i]!; let id: string;
    if (t.fragile && v === 4 && !used.has('goose')) id = 'goose';
    else { const opts = IDS[v]!.filter((o) => !used.has(o)); if (!opts.length) return null; id = pick(opts); }
    used.add(id); items[id] = { value: v };
    const up = v >= 4 || id === 'goose' ? rnd() < 0.8 : above < Math.ceil(values.length / 2) ? rnd() < 0.6 : rnd() < 0.3;
    if (up) above++;
    if (!put(id, (y) => (up ? y < river : y > river))) return null;
  }
  const nh = t.houses[0] + ri(t.houses[1] - t.houses[0] + 1);
  for (let i = 0; i < nh; i++) put('#', (y) => y !== river);
  for (let i = 0; i < (t.branches ?? 0); i++) put(`T${1 + ri(3)}`, (y) => y !== river);
  for (let i = 0; i < (t.birds ?? 0); i++) put('K', (y) => Math.abs(y - river) <= 3);
  for (let i = 0; i < (t.mud ?? 0); i++) put('M', (y) => y !== river);
  return { map: g, items };
}

const swap = (spec: LevelSpec, f: (tok: string) => string): LevelSpec => ({ ...spec, map: spec.map.map((r) => r.split(' ').map(f).join(' ')) });
const same = (a: Solution | null | 'big', b: Solution) => a !== null && a !== 'big' && a.haul === b.haul && a.daylight === b.daylight;
const twistTiles: Record<string, (t: string) => boolean> = { birds: (t) => t === 'K', mud: (t) => t === 'M', branches: (t) => /^T\d$/.test(t), everything: (t) => t === 'K' || t === 'M' || /^T\d$/.test(t) };

function quality(spec: LevelSpec, best: Solution, total: number): Record<string, unknown> | null {
  const lv = new Level(spec);
  if (best.haul >= total || best.haul < total * 0.55 || best.daylight > 2) return null;
  if (best.route.length < spec.steps - 2) return null;
  if (revisits(lv, best.route) > 4) return null;
  if (Object.entries(spec.items).some(([id, it]) => it.value === 0 && !best.stack.includes(id))) return null;
  let outs; try { outs = [...outcomes(lv, 1_500_000).values()]; } catch (e) { if (e instanceof TooBig) return null; throw e; }
  const exact = outs.filter((o) => o.haul === best.haul && o.daylight === best.daylight).length;
  const near = outs.filter((o) => o.haul >= best.haul - 2).length;
  const top = Math.max(...outs.map((o) => o.haul * 100 + o.daylight * 5));
  if (exact !== 1 || near < 3 || top !== best.haul * 100 + best.daylight * 5) return null;
  if (greedy(lv) >= best.haul) return null;
  // every rule on the board has to change the best result
  if (same(trySolve(swap(spec, (t) => (/^B\d$/.test(t) ? 'B4' : t))), best)) return null;
  if (spec.rules.gooseOnTop && (!best.stack.includes('goose') || same(trySolve({ ...spec, rules: { gooseOnTop: false } }), best))) return null;
  if (spec.map.some((r) => / K( |$)|^K /.test(r)) && same(trySolve(swap(spec, (t) => (t === 'K' ? '.' : t))), best)) return null;
  if (spec.map.some((r) => r.split(' ').includes('M')) && same(trySolve(swap(spec, (t) => (t === 'M' ? '.' : t))), best)) return null;
  if (spec.map.some((r) => /T\d/.test(r)) && same(trySolve(swap(spec, (t) => (/^T\d$/.test(t) ? '.' : t))), best)) return null;
  const tt = spec.twist ? twistTiles[spec.twist] : undefined;
  if (tt) {
    let x = lv.home[0], y = lv.home[1]; const cells = [[x, y]];
    for (const d of best.route) { x += DIRS[d as Dir][0]; y += DIRS[d as Dir][1]; cells.push([x, y]); }
    if (!cells.some(([cx, cy]) => [[0, 0], ...Object.values(DIRS)].some(([dx, dy]) => tt(lv.tile(cx! + dx!, cy! + dy!))))) return null;
  }
  return { distinctOutcomes: outs.length, uniqueBest: true, outcomesWithin2: near };
}

const revisits = (lv: Level, route: string): number => {
  let x = lv.home[0], y = lv.home[1]; const seen = new Set([`${x},${y}`]); let n = 0;
  for (const d of route) { x += DIRS[d as Dir][0]; y += DIRS[d as Dir][1]; const k = `${x},${y}`; if (seen.has(k)) n++; seen.add(k); }
  return n;
};
const setTile = (spec: LevelSpec, x: number, y: number, tok: string): LevelSpec => ({ ...spec, map: spec.map.map((r, yy) => (yy !== y ? r : r.split(' ').map((c, xx) => (xx === x ? tok : c)).join(' '))) });
/** Drops every roadblock, branch and mud patch that doesn't change the best result, so nothing on the board is decoration. */
function prune(spec: LevelSpec, best: Solution): LevelSpec {
  let cur = spec;
  for (let changed = true; changed; ) {
    changed = false;
    for (let y = 0; y < cur.map.length; y++) for (let x = 0; x < cur.map[y]!.split(' ').length; x++) {
      const tok = cur.map[y]!.split(' ')[x]!;
      if (tok !== '#' && tok !== 'M' && !/^T\d$/.test(tok)) continue;
      const next = setTile(cur, x, y, '.');
      if (same(trySolve(next), best)) { cur = next; changed = true; }
    }
  }
  return cur;
}
/** Crates on both sides of the river, so the whole board is in play. */
const balanced = (spec: LevelSpec): boolean => {
  const river = spec.map.findIndex((r) => r.includes('~'));
  let up = 0, down = 0;
  spec.map.forEach((r, y) => r.split(' ').forEach((c) => { if (spec.items[c]) { if (y < river) up++; else down++; } }));
  return up >= 2 && down >= 2;
};

function make(t: Theme, n: number): Record<string, unknown> {
  for (let attempt = 0; ; attempt++) {
    const l = layout(t); if (!l) continue;
    const total = Object.values(l.items).reduce((a, i) => a + i.value, 0);
    const base: LevelSpec = { id: `${t.id}${n}`, title: t.title, twist: t.twist, steps: 0, items: l.items, map: l.map.map((r) => r.join(' ')), rules: { gooseOnTop: !!t.fragile } };
    if (!balanced(base)) continue;
    const maxSteps = 2 * (t.W + t.H) + (t.minSteps ? 2 : 0);
    for (let steps = t.minSteps ?? t.W + t.H - 2; steps <= maxSteps; steps++) {
      const raw = { ...base, steps }; const first = trySolve(raw);
      if (first === 'big') break; if (!first) continue;
      if (first.haul >= total) break;
      if (first.haul < total * 0.55 || first.daylight > 2 || first.route.length < steps - 2) continue;
      const spec = prune(raw, first); const best = trySolve(spec);
      if (!best || best === 'big') continue;
      const q = quality(spec, best, total);
      if (q) return { ...spec, solution: { bestHaul: best.haul, daylightLeft: best.daylight, bestScore: best.haul * 100 + best.daylight * 5, referenceRoute: best.route, finalStack: best.stack, ...q } };
    }
  }
}

const [weeks = '1', s = '1', out = 'out.json', first = '2'] = process.argv.slice(2);
seed = Number(s);
const res: Record<string, unknown>[] = [];
for (let w = 0; w < Number(weeks); w++) for (const t of THEMES) {
  const t0 = Date.now(); const m = make(t, w + Number(first)); res.push(m);
  console.log(`${String(m.id).padEnd(5)} steps ${m.steps} ${JSON.stringify(m.solution).slice(0, 60)} ${Date.now() - t0}ms`);
  writeFileSync(out, JSON.stringify(res, null, 1));
}
