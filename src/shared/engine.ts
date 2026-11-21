// Pure, deterministic game rules. Runs on client, server and in tests.
export type Dir = 'U' | 'D' | 'L' | 'R';
export const DIRS: Record<Dir, readonly [number, number]> = {
  U: [0, -1],
  D: [0, 1],
  L: [-1, 0],
  R: [1, 0],
};
export const DIR_LIST: readonly Dir[] = ['U', 'R', 'D', 'L'];
export const isDir = (c: string | undefined): c is Dir =>
  c === 'U' || c === 'D' || c === 'L' || c === 'R';

export type ItemDef = { value: number };
export type LevelSpec = {
  id: string;
  title: string;
  twist: string | null;
  steps: number;
  rules: { gooseOnTop: boolean };
  items: Record<string, ItemDef>;
  map: string[];
};

export type GameEvent =
  | { t: 'move'; x: number; y: number }
  | { t: 'pick'; item: string }
  | { t: 'honk'; item: string }
  | { t: 'bonk'; items: string[]; clearance: number }
  | { t: 'bird'; item: string; bird: number }
  | { t: 'mud' }
  | { t: 'home'; haul: number; daylight: number; score: number }
  | { t: 'sunset' };

export type State = {
  x: number;
  y: number;
  daylight: number;
  stack: string[];
  itemsLeft: number;
  birdsLeft: number;
  moves: number;
  over: null | 'home' | 'sunset';
};

export type PlacedItem = { id: string; bit: number; x: number; y: number };

export class Level {
  readonly grid: string[][];
  readonly W: number;
  readonly H: number;
  readonly home: readonly [number, number];
  readonly itemAt = new Map<string, PlacedItem>();
  readonly birdAt = new Map<string, number>();
  readonly spec: LevelSpec;

  constructor(spec: LevelSpec) {
    this.spec = spec;
    this.grid = spec.map.map((r) => r.trim().split(/\s+/));
    this.H = this.grid.length;
    this.W = this.grid[0]?.length ?? 0;
    let home: [number, number] | null = null;
    let ib = 0;
    let bb = 0;
    for (let y = 0; y < this.H; y++) {
      const row = this.grid[y] ?? [];
      if (row.length !== this.W) throw new Error(`ragged row ${y}`);
      for (let x = 0; x < this.W; x++) {
        const t = row[x] ?? '.';
        if (t === 'H') home = [x, y];
        else if (t === 'K') this.birdAt.set(`${x},${y}`, bb++);
        else if (spec.items[t])
          this.itemAt.set(`${x},${y}`, { id: t, bit: ib++, x, y });
      }
    }
    if (!home) throw new Error('no home');
    this.home = home;
  }

  tile(x: number, y: number): string {
    return this.grid[y]?.[x] ?? '#';
  }

  value(id: string): number {
    return this.spec.items[id]?.value ?? 0;
  }
}

export const clearance = (t: string): number | null =>
  /^[BT][1-4]$/.test(t) ? Number(t[1]) : null;
export const isBlocked = (t: string): boolean => t === '#' || t === '~';
export const haulOf = (lv: Level, stack: readonly string[]): number =>
  stack.reduce((a, i) => a + lv.value(i), 0);
export const scoreOf = (haul: number, daylight: number): number =>
  haul * 100 + daylight * 5;

export const startState = (lv: Level): State => ({
  x: lv.home[0],
  y: lv.home[1],
  daylight: lv.spec.steps,
  stack: [],
  itemsLeft: (1 << lv.itemAt.size) - 1,
  birdsLeft: (1 << lv.birdAt.size) - 1,
  moves: 0,
  over: null,
});

export type StepResult = { state: State; events: GameEvent[] };

/** Returns null if the move is illegal (edge, house, water, not enough daylight, game over). */
export const step = (lv: Level, s: State, d: Dir): StepResult | null => {
  if (s.over) return null;
  const [dx, dy] = DIRS[d];
  const x = s.x + dx;
  const y = s.y + dy;
  if (x < 0 || y < 0 || x >= lv.W || y >= lv.H) return null;
  const t = lv.tile(x, y);
  if (isBlocked(t)) return null;
  const cost = t === 'M' ? 2 : 1;
  if (cost > s.daylight) return null;
  const ev: GameEvent[] = [{ t: 'move', x, y }];
  if (cost === 2) ev.push({ t: 'mud' });
  let stack = s.stack.slice();
  let itemsLeft = s.itemsLeft;
  let birdsLeft = s.birdsLeft;
  const c = clearance(t);
  if (c !== null && stack.length > c) {
    ev.push({ t: 'bonk', items: stack.slice(c), clearance: c });
    stack = stack.slice(0, c);
  }
  const b = lv.birdAt.get(`${x},${y}`);
  const top = stack[stack.length - 1];
  if (b !== undefined && (birdsLeft >> b) & 1 && top !== undefined) {
    ev.push({ t: 'bird', item: top, bird: b });
    stack = stack.slice(0, -1);
    birdsLeft &= ~(1 << b);
  }
  const it = lv.itemAt.get(`${x},${y}`);
  if (it && (itemsLeft >> it.bit) & 1) {
    itemsLeft &= ~(1 << it.bit);
    if (lv.spec.rules.gooseOnTop && stack[stack.length - 1] === 'goose') {
      ev.push({ t: 'honk', item: it.id });
    } else {
      stack.push(it.id);
      ev.push({ t: 'pick', item: it.id });
    }
  }
  const daylight = s.daylight - cost;
  let over: State['over'] = null;
  if (x === lv.home[0] && y === lv.home[1]) {
    over = 'home';
    const h = haulOf(lv, stack);
    ev.push({ t: 'home', haul: h, daylight, score: scoreOf(h, daylight) });
  } else if (daylight === 0) {
    over = 'sunset';
    ev.push({ t: 'sunset' });
  }
  return {
    state: {
      x,
      y,
      daylight,
      stack,
      itemsLeft,
      birdsLeft,
      moves: s.moves + 1,
      over,
    },
    events: ev,
  };
};

export type ReplayResult =
  | { ok: true; score: number; haul: number; daylight: number; stack: string[] }
  | { ok: false; error: string };

/** Server-side replay. Only a run that ends at home is valid. The client never sends a score. */
export const replay = (lv: Level, route: string): ReplayResult => {
  if (!/^[UDLR]{1,200}$/.test(route)) return { ok: false, error: 'bad route' };
  let s = startState(lv);
  for (let i = 0; i < route.length; i++) {
    const d = route[i];
    if (!isDir(d)) return { ok: false, error: 'bad route' };
    const r = step(lv, s, d);
    if (!r) return { ok: false, error: `illegal move ${i}` };
    s = r.state;
    if (s.over && i !== route.length - 1)
      return { ok: false, error: 'moves after end' };
  }
  if (s.over === 'home') {
    const h = haulOf(lv, s.stack);
    return {
      ok: true,
      score: scoreOf(h, s.daylight),
      haul: h,
      daylight: s.daylight,
      stack: s.stack,
    };
  }
  if (s.over === 'sunset')
    return { ok: false, error: 'sunset: the donkey never got home' };
  return { ok: false, error: 'run not finished' };
};

export const starsFor = (haul: number, bestHaul: number): 1 | 2 | 3 =>
  haul >= bestHaul ? 3 : haul >= Math.ceil(bestHaul * 0.75) ? 2 : 1;
