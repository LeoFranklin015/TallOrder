// Which map runs on which day. Server-only (and the local preview mock): it pulls in the solutions.
import { DAY_MS, mondayOf, weekdayOf } from '../daily';
import week1 from './week1.json';
import season1 from './season1.json';

type Raw = (typeof week1)[number] | (typeof season1)[number];

const chunk = (list: readonly Raw[]): Raw[][] => {
  const out: Raw[][] = [];
  for (let i = 0; i + 7 <= list.length; i += 7) out.push(list.slice(i, i + 7));
  return out;
};

/** Days before this ran week1 and keep it, so old posts and their scores never change. */
const SEASON_START = Date.UTC(2026, 11, 1) / DAY_MS;
const WEEKS: readonly Raw[][] = [...chunk(season1), week1];

export const rawLevelFor = (abs: number): Raw => {
  const day = weekdayOf(abs);
  if (abs < SEASON_START) return week1[day] ?? week1[0]!;
  const n = WEEKS.length;
  const w = Math.floor((mondayOf(abs) - mondayOf(SEASON_START)) / 7);
  return WEEKS[((w % n) + n) % n]?.[day] ?? week1[day] ?? week1[0]!;
};
