import { context, reddit, redis } from '@devvit/web/server';
import type { DayPayload, PublishMapResponse } from '../../shared/api';
import { DAY_MS, type TwistInfo } from '../../shared/daily';
import type { LevelSpec } from '../../shared/engine';
import { checkDraft, cleanName, type MapDraft } from '../../shared/maps';
import {
  dailyBoard,
  keys,
  postAbs,
  todayAbs,
  type Board,
  type MapMeta,
} from './game';

const MAPS_PER_DAY = 3;

type StoredBest = {
  haul: number;
  daylight: number;
  score: number;
  route: string;
};

const parse = <T>(s: string | undefined, guard: (v: unknown) => v is T) => {
  if (!s) return null;
  try {
    const v: unknown = JSON.parse(s);
    return guard(v) ? v : null;
  } catch {
    return null;
  }
};

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null;
const isSpec = (v: unknown): v is LevelSpec =>
  isObj(v) && Array.isArray(v.map) && typeof v.steps === 'number';
const isBest = (v: unknown): v is StoredBest =>
  isObj(v) && typeof v.haul === 'number' && typeof v.route === 'string';

export const loadMap = async (id: string): Promise<Board | null> => {
  const h = await redis.hGetAll(keys.map(id));
  const spec = parse(h?.spec, isSpec);
  const best = parse(h?.best, isBest);
  if (!h || !spec || !best) return null;
  const meta: MapMeta = {
    id,
    name: h.name ?? spec.title,
    author: h.author ?? 'someone',
    postId: h.postId ?? null,
  };
  return { key: `m${id}`, abs: todayAbs(), entry: { spec, best }, map: meta };
};

/** The board for the post being viewed: a community map, or the daily (optionally an archived day). */
export const currentBoard = async (absOverride?: number): Promise<Board> => {
  const pd = context.postData;
  const mapId = pd && typeof pd.mapId === 'string' ? pd.mapId : null;
  if (mapId) {
    const b = await loadMap(mapId);
    if (b) return b;
  }
  const abs = absOverride ?? (await postAbs());
  return dailyBoard(Math.min(abs, todayAbs()));
};

const twistOf = (spec: LevelSpec, author: string): TwistInfo => {
  const tiles = spec.map.join(' ');
  const by = `Made by u/${author}.`;
  if (spec.rules.gooseOnTop)
    return {
      name: 'Community map',
      rule: `${by} Nothing goes on the red crate.`,
      icon: 'goose',
    };
  if (/\bK\b/.test(tiles))
    return {
      name: 'Community map',
      rule: `${by} Watch for birds.`,
      icon: 'bird',
    };
  if (/\bM\b/.test(tiles))
    return {
      name: 'Community map',
      rule: `${by} Mud costs 2 steps.`,
      icon: 'mud',
    };
  return {
    name: 'Community map',
    rule: `${by} Mind the low spots.`,
    icon: 'bridge',
  };
};

export const mapPayload = async (b: Board): Promise<DayPayload> => {
  const meta = b.map;
  const today = todayAbs();
  return {
    kind: 'map',
    author: meta?.author ?? null,
    abs: today,
    dayNo: Number(meta?.id ?? 0),
    title: meta?.name ?? b.entry.spec.title,
    dateLabel: `by u/${meta?.author ?? 'someone'}`,
    twist: twistOf(b.entry.spec, meta?.author ?? 'someone'),
    level: b.entry.spec,
    isToday: true,
    todayPostId: (await redis.hGet(keys.day(today), 'postId')) ?? null,
    nextAt: (today + 1) * DAY_MS,
  };
};

const isDraft = (v: unknown): v is MapDraft =>
  isObj(v) &&
  typeof v.name === 'string' &&
  typeof v.steps === 'number' &&
  typeof v.gooseOnTop === 'boolean' &&
  Array.isArray(v.map) &&
  v.map.length <= 8 &&
  v.map.every((r) => typeof r === 'string' && r.length <= 80);

export const publishMap = async (raw: unknown): Promise<PublishMapResponse> => {
  const { userId, username, subredditName } = context;
  if (!userId || !username)
    return { ok: false, error: 'Log in to post a map.' };
  if (!isDraft(raw)) return { ok: false, error: 'That map looks broken.' };
  const name = cleanName(raw.name);
  if (name.length < 3 || name.length > 32)
    return { ok: false, error: 'Give your map a name (3–32 letters).' };
  const check = checkDraft({ ...raw, name });
  if (!check.ok) return { ok: false, error: check.error };

  const quota = keys.mapQuota(userId, todayAbs());
  const used = await redis.incrBy(quota, 1);
  await redis.expire(quota, 2 * 86_400);
  if (used > MAPS_PER_DAY)
    return { ok: false, error: `You can post ${MAPS_PER_DAY} maps a day.` };

  const id = String(await redis.incrBy(keys.mapSeq, 1));
  const spec: LevelSpec = { ...check.spec, id: `m${id}`, title: name };
  await redis.hSet(keys.map(id), {
    spec: JSON.stringify(spec),
    best: JSON.stringify(check.best),
    name,
    author: username,
    createdAt: String(Date.now()),
  });
  let post: Awaited<ReturnType<typeof reddit.submitCustomPost>>;
  try {
    post = await reddit.submitCustomPost({
      title: `Community map: ${name} · by u/${username}`,
      postData: { mapId: id },
      textFallback: {
        text: `A Tall Order map by u/${username}. Best possible haul: ${check.best.haul}. Open on new Reddit or the app to play.`,
      },
    });
  } catch (e) {
    console.error('map post failed', e);
    await redis.del(keys.map(id));
    await redis.incrBy(quota, -1);
    return { ok: false, error: "Couldn't post the map. Try again." };
  }
  await redis.hSet(keys.map(id), { postId: post.id });
  try {
    await reddit.setPostFlair({
      subredditName,
      postId: post.id,
      text: 'Community map',
    });
  } catch (e) {
    console.error('setPostFlair failed', e);
  }
  return {
    ok: true,
    postId: post.id,
    url: `https://www.reddit.com${post.permalink}`,
  };
};
