import { context, reddit, redis } from '@devvit/web/server';
import {
  Level,
  replay,
  startState,
  starsFor,
  step,
  isDir,
} from '../../shared/engine';
import type {
  DayPayload,
  LbRow,
  Result,
  Reveal,
  Stats,
  Streak,
} from '../../shared/api';
import {
  absDay,
  DAY_MS,
  dateLabel,
  farmerLine,
  mondayOf,
  postTitle,
  twistFor,
} from '../../shared/daily';
import { levelFor, type LevelEntry } from '../levels';

export const todayAbs = (): number => absDay(Date.now());

const K = {
  launch: 'config:launch',
  day: (abs: number) => `day:${abs}`,
  post: (postId: string) => `post:${postId}`,
  run: (board: BoardKey, user: string) => `run:${board}:${user}`,
  lb: (board: BoardKey) => `lb:${board}`,
  lbw: (monday: number) => `lbw:${monday}`,
  stats: (board: BoardKey) => `stats:${board}`,
  hist: (board: BoardKey) => `hist:${board}`,
  streak: (user: string) => `streak:${user}`,
  tut: (user: string) => `tut:${user}`,
  ava: (name: string) => `ava:${name}`,
  map: (id: string) => `map:${id}`,
  mapSeq: 'maps:seq',
  mapQuota: (user: string, abs: number) => `mapquota:${user}:${abs}`,
};

/** Daily boards are keyed by calendar day, community maps by `m<id>`. */
type BoardKey = string | number;

export type MapMeta = {
  id: string;
  name: string;
  author: string;
  postId: string | null;
};

export type Board = {
  key: string;
  abs: number;
  entry: LevelEntry;
  map: MapMeta | null;
};

export const dailyBoard = (abs: number): Board => ({
  key: String(abs),
  abs,
  entry: levelFor(abs),
  map: null,
});

export const launchAbs = async (): Promise<number> => {
  const v = await redis.get(K.launch);
  if (v) return Number(v);
  const t = todayAbs();
  await redis.set(K.launch, String(t), { nx: true });
  return Number((await redis.get(K.launch)) ?? t);
};

export const dayNoFor = async (abs: number): Promise<number> =>
  Math.max(1, abs - (await launchAbs()) + 1);

/** Which calendar day the current post belongs to. Posts without data fall back to today. */
export const postAbs = async (): Promise<number> => {
  const pd = context.postData;
  const fromData = pd && typeof pd.abs === 'number' ? pd.abs : null;
  if (fromData !== null) return fromData;
  if (context.postId) {
    const v = await redis.get(K.post(context.postId));
    if (v) return Number(v);
  }
  return todayAbs();
};

export const dayPayload = async (abs: number): Promise<DayPayload> => {
  const entry = levelFor(abs);
  const dayNo = await dayNoFor(abs);
  const today = todayAbs();
  const todayPostId = (await redis.hGet(K.day(today), 'postId')) ?? null;
  return {
    kind: 'daily',
    author: null,
    abs,
    dayNo,
    title: postTitle(dayNo, abs),
    dateLabel: dateLabel(abs),
    twist: twistFor(abs),
    level: entry.spec,
    isToday: abs === today,
    todayPostId,
    nextAt: (today + 1) * DAY_MS,
  };
};

export const revealOf = (e: LevelEntry): Reveal => ({
  bestHaul: e.best.haul,
  bestScore: e.best.score,
  bestDaylight: e.best.daylight,
  route: e.best.route,
});

const num = (v: string | undefined): number => (v ? Number(v) : 0);

export const readRun = async (
  board: BoardKey,
  userId: string
): Promise<(Result & { route: string; farmer: string }) | null> => {
  const h = await redis.hGetAll(K.run(board, userId));
  if (!h || !h.score) return null;
  const stars = num(h.stars);
  return {
    score: num(h.score),
    haul: num(h.haul),
    daylight: num(h.daylight),
    stars: stars >= 3 ? 3 : stars === 2 ? 2 : 1,
    crown: h.crown === '1',
    stackSize: num(h.stackSize),
    finishedAt: num(h.finishedAt),
    route: h.route ?? '',
    farmer: h.farmer ?? '',
  };
};

export const readStreak = async (userId: string): Promise<Streak> => {
  const h = await redis.hGetAll(K.streak(userId));
  return { current: num(h?.current), best: num(h?.best) };
};

export const readStats = async (board: BoardKey): Promise<Stats> => {
  const [h, top] = await Promise.all([
    redis.hGetAll(K.stats(board)),
    redis.zRange(K.lb(board), 0, 0, { by: 'rank', reverse: true }),
  ]);
  const players = num(h?.players);
  let topLost: Stats['topLost'] = null;
  for (const [k, v] of Object.entries(h ?? {})) {
    if (!k.startsWith('lost:')) continue;
    const n = Number(v);
    if (!topLost || n > topLost.pct) topLost = { item: k.slice(5), pct: n };
  }
  if (topLost && players > 0)
    topLost = {
      item: topLost.item,
      pct: Math.round((topLost.pct / players) * 100),
    };
  const best = top[0];
  return {
    players,
    perfect: num(h?.perfect),
    bestScore: best ? Math.floor(best.score / 1e7) : null,
    bestUser: best ? best.member : null,
    topLost: players > 0 ? topLost : null,
  };
};

export const rankOf = async (
  board: BoardKey,
  username: string
): Promise<{ rank: number | null; percentile: number | null }> => {
  const [asc, n] = await Promise.all([
    redis.zRank(K.lb(board), username),
    redis.zCard(K.lb(board)),
  ]);
  if (asc === undefined || n === 0) return { rank: null, percentile: null };
  return {
    rank: n - asc,
    percentile: n > 1 ? Math.round((asc / (n - 1)) * 100) : 100,
  };
};

export const tutorialSeen = async (userId: string): Promise<boolean> =>
  (await redis.get(K.tut(userId))) === '1';
export const markTutorialSeen = async (userId: string) =>
  redis.set(K.tut(userId), '1');

type Lost = { bonk: number; bird: number; honk: number; items: string[] };

/** Replays the route step by step to find out what fell off, for stats and the farmer line. */
const lostItems = (lv: Level, route: string): Lost => {
  const out: Lost = { bonk: 0, bird: 0, honk: 0, items: [] };
  let s = startState(lv);
  for (const d of route) {
    if (!isDir(d)) break;
    const r = step(lv, s, d);
    if (!r) break;
    for (const e of r.events) {
      if (e.t === 'bonk') {
        out.bonk += e.items.length;
        out.items.push(...e.items);
      } else if (e.t === 'bird') {
        out.bird++;
        out.items.push(e.item);
      } else if (e.t === 'honk') {
        out.honk++;
        out.items.push(e.item);
      }
    }
    s = r.state;
  }
  return out;
};

export type FinishOutcome =
  | { ok: false; error: string }
  | {
      ok: true;
      official: boolean;
      result: Result;
      farmer: string;
      entry: LevelEntry;
    };

export const finishRun = async (
  board: Board,
  route: string,
  userId: string | undefined,
  username: string | undefined
): Promise<FinishOutcome> => {
  const { entry, abs } = board;
  const daily = board.map === null;
  const lv = new Level(entry.spec);
  const r = replay(lv, route);
  if (!r.ok) return { ok: false, error: r.error };
  const lost = lostItems(lv, route);
  const stars = starsFor(r.haul, entry.best.haul);
  const crown = r.score >= entry.best.score;
  const now = Date.now();
  const result: Result = {
    score: r.score,
    haul: r.haul,
    daylight: r.daylight,
    stars,
    crown,
    stackSize: r.stack.length,
    finishedAt: now,
  };
  const farmer = farmerLine({
    haul: r.haul,
    bestHaul: entry.best.haul,
    daylight: r.daylight,
    crown,
    stack: r.stack,
    lost,
  });
  const official = (!daily || abs === todayAbs()) && !!userId && !!username;
  if (!official || !userId || !username)
    return { ok: true, official: false, result, farmer, entry };

  const key = K.run(board.key, userId);
  const claimed = await redis.hSetNX(key, 'route', route);
  if (claimed !== 1)
    return { ok: true, official: false, result, farmer, entry };
  await redis.hSet(key, {
    score: String(result.score),
    haul: String(result.haul),
    daylight: String(result.daylight),
    stars: String(stars),
    crown: crown ? '1' : '0',
    stackSize: String(result.stackSize),
    finishedAt: String(now),
    farmer,
  });
  // ties go to whoever got home first; map boards count seconds since 2026-01-01
  const since = daily ? abs * DAY_MS : Date.UTC(2026, 0, 1);
  const secs = Math.min(9_999_999, Math.floor((now - since) / 1000));
  await redis.zAdd(K.lb(board.key), {
    member: username,
    score: result.score * 1e7 + (1e7 - secs),
  });
  await redis.hIncrBy(K.stats(board.key), 'players', 1);
  if (stars === 3) await redis.hIncrBy(K.stats(board.key), 'perfect', 1);
  await redis.hIncrBy(K.hist(board.key), `haul:${result.haul}`, 1);
  for (const it of new Set(lost.items))
    await redis.hIncrBy(K.stats(board.key), `lost:${it}`, 1);
  if (!daily) return { ok: true, official: true, result, farmer, entry };
  await redis.zIncrBy(K.lbw(mondayOf(abs)), username, result.score);
  const streak = await bumpStreak(userId, abs);
  if (streak.current >= 2) {
    try {
      await reddit.setUserFlair({
        subredditName: context.subredditName,
        username,
        text: `🫏 ${streak.current}-day streak`,
      });
    } catch (e) {
      console.error('setUserFlair failed', e);
    }
  }
  return { ok: true, official: true, result, farmer, entry };
};

const bumpStreak = async (userId: string, abs: number): Promise<Streak> => {
  const h = await redis.hGetAll(K.streak(userId));
  const last = h?.lastAbs ? Number(h.lastAbs) : -1;
  let current = num(h?.current);
  if (last === abs) return { current, best: num(h?.best) };
  current = last === abs - 1 ? current + 1 : 1;
  const best = Math.max(current, num(h?.best));
  await redis.hSet(K.streak(userId), {
    current: String(current),
    best: String(best),
    lastAbs: String(abs),
  });
  return { current, best };
};

const avatarFor = async (name: string): Promise<string | null> => {
  const cached = await redis.get(K.ava(name));
  if (cached !== undefined && cached !== null) return cached || null;
  let url: string;
  try {
    url = (await reddit.getSnoovatarUrl(name)) ?? '';
  } catch {
    url = '';
  }
  await redis.set(K.ava(name), url, {
    expiration: new Date(Date.now() + DAY_MS),
  });
  return url || null;
};

export const leaderboard = async (
  board: Board,
  scopeIn: 'today' | 'week',
  username: string | undefined
): Promise<{ top: LbRow[]; you: LbRow | null }> => {
  const scope = board.map ? 'today' : scopeIn;
  const key = scope === 'today' ? K.lb(board.key) : K.lbw(mondayOf(board.abs));
  const raw = await redis.zRange(key, 0, 9, { by: 'rank', reverse: true });
  const scoreOf = (s: number) => (scope === 'today' ? Math.floor(s / 1e7) : s);
  const starsOf = async (name: string, s: number): Promise<number> => {
    if (scope !== 'today') return 0;
    void name;
    return starsFor(Math.floor(scoreOf(s) / 100), board.entry.best.haul);
  };
  const top = await Promise.all(
    raw.map(async (m, i) => ({
      rank: i + 1,
      username: m.member,
      avatar: await avatarFor(m.member),
      stars: await starsOf(m.member, m.score),
      score: scoreOf(m.score),
      you: m.member === username,
    }))
  );
  let you: LbRow | null = top.find((r) => r.you) ?? null;
  if (!you && username) {
    const [asc, n, s] = await Promise.all([
      redis.zRank(key, username),
      redis.zCard(key),
      redis.zScore(key, username),
    ]);
    if (asc !== undefined && s !== undefined) {
      you = {
        rank: n - asc,
        username,
        avatar: await avatarFor(username),
        stars: await starsOf(username, s),
        score: scoreOf(s),
        you: true,
      };
    }
  }
  return { top, you };
};

export const runRoute = async (
  board: BoardKey,
  userId: string
): Promise<string | null> =>
  (await redis.hGet(K.run(board, userId), 'route')) ?? null;

export const keys = K;
