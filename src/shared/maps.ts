// Community maps: the builder's palette and the rules a map must pass before it can be posted.
// Used by the builder (instant feedback) and by the server (the real gate).
import { clearance, Level, scoreOf, type LevelSpec } from './engine';
import { solve, TooComplex } from './solver';

/** Item values are fixed for community maps so every map reads the same way. */
export const MAP_ITEMS: Record<string, number> = {
  mayor: 5,
  goose: 3,
  melon: 3,
  cake: 2,
  pie: 2,
  cheese: 2,
  bread: 2,
  jam: 1,
  milk: 1,
  egg: 1,
  fish: 1,
  apple: 1,
};
export const MAP_ITEM_IDS = Object.keys(MAP_ITEMS);

export const MAP_TILES = [
  '.',
  '#',
  '~',
  'M',
  'B1',
  'B2',
  'B3',
  'T1',
  'T2',
  'T3',
  'K',
  'H',
] as const;

export const LIMITS = {
  minW: 4,
  maxW: 7,
  minH: 4,
  maxH: 8,
  minSteps: 6,
  maxSteps: 32,
  minItems: 2,
  maxItems: 8,
  maxBirds: 3,
  minName: 3,
  maxName: 32,
  maxStates: 400_000,
} as const;

export type MapDraft = {
  name: string;
  steps: number;
  gooseOnTop: boolean;
  map: string[];
};

export type MapBest = {
  haul: number;
  daylight: number;
  score: number;
  route: string;
};

export type MapCheck =
  | { ok: true; spec: LevelSpec; best: MapBest; hazards: number }
  | { ok: false; error: string };

export const cleanName = (s: string): string =>
  s
    .replace(/\p{Cc}/gu, '')
    .replace(/[[\]()*_`~#>|\\]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

const validToken = (t: string): boolean =>
  (MAP_TILES as readonly string[]).includes(t) || t in MAP_ITEMS;

/** Builds the playable spec without solving. Returns an error string for malformed drafts. */
export const draftSpec = (d: MapDraft, id = 'draft'): LevelSpec | string => {
  const rows = d.map.map((r) => r.trim().split(/\s+/));
  const H = rows.length;
  const W = rows[0]?.length ?? 0;
  if (H < LIMITS.minH || H > LIMITS.maxH || W < LIMITS.minW || W > LIMITS.maxW)
    return `Maps are ${LIMITS.minW}–${LIMITS.maxW} wide and ${LIMITS.minH}–${LIMITS.maxH} tall.`;
  if (rows.some((r) => r.length !== W))
    return 'Every row needs the same width.';
  let homes = 0;
  let birds = 0;
  const items: Record<string, { value: number }> = {};
  for (const r of rows)
    for (const t of r) {
      if (!validToken(t)) return `Unknown tile "${t}".`;
      if (t === 'H') homes++;
      if (t === 'K') birds++;
      if (t in MAP_ITEMS) {
        if (items[t]) return `Only one ${t} per map.`;
        items[t] = { value: MAP_ITEMS[t] ?? 1 };
      }
    }
  if (homes !== 1) return homes ? 'Only one home.' : 'Place the home.';
  const n = Object.keys(items).length;
  if (n < LIMITS.minItems)
    return `Place at least ${LIMITS.minItems} things to carry.`;
  if (n > LIMITS.maxItems) return `At most ${LIMITS.maxItems} things to carry.`;
  if (birds > LIMITS.maxBirds) return `At most ${LIMITS.maxBirds} birds.`;
  if (
    !Number.isInteger(d.steps) ||
    d.steps < LIMITS.minSteps ||
    d.steps > LIMITS.maxSteps
  )
    return `Daylight must be ${LIMITS.minSteps}–${LIMITS.maxSteps}.`;
  if (d.gooseOnTop && !items.goose)
    return 'Fragile rule needs a red crate on the map.';
  return {
    id,
    title: cleanName(d.name) || 'Untitled',
    twist: null,
    steps: d.steps,
    rules: { gooseOnTop: d.gooseOnTop },
    items,
    map: rows.map((r) => r.join(' ')),
  };
};

/** Full gate: shape, solvability, and enough of a puzzle to be worth a post. */
export const checkDraft = (d: MapDraft, id = 'draft'): MapCheck => {
  const spec = draftSpec(d, id);
  if (typeof spec === 'string') return { ok: false, error: spec };
  const lv = new Level(spec);
  let sol;
  try {
    sol = solve(lv, LIMITS.maxStates);
  } catch (e) {
    if (e instanceof TooComplex)
      return {
        ok: false,
        error: 'Too many paths to check. Try a smaller map.',
      };
    throw e;
  }
  if (!sol) return { ok: false, error: 'The truck can’t get home in time.' };
  if (sol.haul === 0)
    return {
      ok: false,
      error: 'Nothing can be carried home. Add more steps?',
    };
  let hazards = d.gooseOnTop ? 1 : 0;
  for (const row of lv.grid)
    for (const t of row)
      if (clearance(t) !== null || t === 'K' || t === 'M') hazards++;
  if (!hazards)
    return {
      ok: false,
      error: 'Add a bridge, branch, bird or mud to make it a puzzle.',
    };
  return {
    ok: true,
    spec,
    hazards,
    best: {
      haul: sol.haul,
      daylight: sol.daylight,
      score: scoreOf(sol.haul, sol.daylight),
      route: sol.route,
    },
  };
};

export const blankDraft = (): MapDraft => ({
  name: '',
  steps: 18,
  gooseOnTop: false,
  map: ['. . . . .', '. . . . .', '~ ~ B2 ~ ~', '. . . . .', 'H . . . .'],
});
