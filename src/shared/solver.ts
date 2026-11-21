// Finds the best possible result for a level. Used by tests, the map validator and the map builder.
import {
  DIR_LIST,
  Level,
  type State,
  step,
  startState,
  haulOf,
} from './engine';

const key = (s: State) =>
  `${s.x},${s.y},${s.daylight},${s.stack.join('.')},${s.itemsLeft},${s.birdsLeft}`;
type Best = readonly [number, number] | null;
const better = (a: Best, b: Best): Best =>
  !b ? a : !a ? b : a[0] > b[0] || (a[0] === b[0] && a[1] > b[1]) ? a : b;

export type Solution = {
  haul: number;
  daylight: number;
  route: string;
  stack: string[];
};

/** Thrown when a map has more reachable states than the caller allowed. */
export class TooComplex extends Error {}

export const solve = (lv: Level, maxStates = Infinity): Solution | null => {
  const memo = new Map<string, Best>();
  const [hx, hy] = lv.home;
  const f = (s: State): Best => {
    const k = key(s);
    const hit = memo.get(k);
    if (hit !== undefined) return hit;
    // can't reach home from here even on open grass
    if (Math.abs(s.x - hx) + Math.abs(s.y - hy) > s.daylight) return null;
    if (memo.size > maxStates) throw new TooComplex('too complex');
    let best: Best = null;
    for (const d of DIR_LIST) {
      const r = step(lv, s, d);
      if (!r) continue;
      if (r.state.over === 'home')
        best = better(best, [haulOf(lv, r.state.stack), r.state.daylight]);
      else if (r.state.over === null) best = better(best, f(r.state));
    }
    memo.set(k, best);
    return best;
  };
  const s0 = startState(lv);
  const target = f(s0);
  if (!target) return null;
  let s = s0;
  let route = '';
  for (;;) {
    let moved = false;
    for (const d of DIR_LIST) {
      const r = step(lv, s, d);
      if (!r) continue;
      if (r.state.over === 'home') {
        if (
          haulOf(lv, r.state.stack) === target[0] &&
          r.state.daylight === target[1]
        )
          return {
            haul: target[0],
            daylight: target[1],
            route: route + d,
            stack: r.state.stack,
          };
        continue;
      }
      if (r.state.over === null) {
        const v = f(r.state);
        if (v && v[0] === target[0] && v[1] === target[1]) {
          s = r.state;
          route += d;
          moved = true;
          break;
        }
      }
    }
    if (!moved) return null;
  }
};
