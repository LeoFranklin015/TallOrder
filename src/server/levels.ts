import type { LevelSpec } from '../shared/engine';
import { rawLevelFor } from '../shared/levels/schedule';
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

export const WARMUPS: readonly LevelEntry[] = warmupsJson.map(toEntry);

export const levelFor = (abs: number): LevelEntry => toEntry(rawLevelFor(abs));
