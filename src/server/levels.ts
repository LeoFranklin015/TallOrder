import type { LevelSpec } from '../shared/engine';
import { mondayOf, weekdayOf } from '../shared/daily';
import week1 from '../shared/levels/week1.json';
import warmupsJson from '../shared/levels/warmups.json';

type RawLevel = {
  id: string;
  title: string;
  twist: string | null;
  steps: number;
  items: Partial<Record<string, { value: number }>>;
  map: string[];
  rules: { gooseOnTop: boolean };
  solution: {
    bestHaul: number;
    daylightLeft: number;
    bestScore: number;
    referenceRoute: string;
  };
};

export type LevelEntry = {
  spec: LevelSpec;
  best: { haul: number; daylight: number; score: number; route: string };
};

const itemsOf = (raw: RawLevel['items']): Record<string, { value: number }> => {
  const out: Record<string, { value: number }> = {};
  for (const [k, v] of Object.entries(raw)) if (v) out[k] = { value: v.value };
  return out;
};

const toEntry = (r: RawLevel): LevelEntry => ({
  spec: {
    id: r.id,
    title: r.title,
    twist: r.twist,
    steps: r.steps,
    items: itemsOf(r.items),
    map: r.map,
    rules: r.rules,
  },
  best: {
    haul: r.solution.bestHaul,
    daylight: r.solution.daylightLeft,
    score: r.solution.bestScore,
    route: r.solution.referenceRoute,
  },
});

const WEEKS: readonly (readonly LevelEntry[])[] = [week1].map((w: RawLevel[]) =>
  w.map(toEntry)
);
export const WARMUPS: readonly LevelEntry[] = warmupsJson.map(toEntry);

/** Content week 0 starts on Monday 2026-11-16. */
const EPOCH_MONDAY = mondayOf(Math.floor(Date.UTC(2026, 10, 16) / 86_400_000));

export const levelFor = (abs: number): LevelEntry => {
  const n = WEEKS.length;
  const w = Math.floor((mondayOf(abs) - EPOCH_MONDAY) / 7);
  const week = WEEKS[((w % n) + n) % n] ?? WEEKS[0];
  const entry = week?.[weekdayOf(abs)];
  if (!entry) throw new Error(`no level for day ${abs}`);
  return entry;
};
