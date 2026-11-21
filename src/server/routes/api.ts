import { Hono } from 'hono';
import { context, reddit } from '@devvit/web/server';
import type {
  ArchiveResponse,
  ErrorResponse,
  FinishRequest,
  FinishResponse,
  InitResponse,
  LeaderboardResponse,
  ShareResponse,
} from '../../shared/api';
import { postTitle, shareText } from '../../shared/daily';
import {
  dayNoFor,
  dayPayload,
  finishRun,
  launchAbs,
  leaderboard,
  markTutorialSeen,
  postAbs,
  rankOf,
  readRun,
  readStats,
  readStreak,
  revealOf,
  todayAbs,
  tutorialSeen,
} from '../core/game';
import { levelFor, WARMUPS } from '../levels';

export const api = new Hono();

const fail = (message: string): ErrorResponse => ({ status: 'error', message });

const parseAbs = (v: string | undefined, fallback: number): number => {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : fallback;
};

api.get('/init', async (c) => {
  try {
    const today = todayAbs();
    const abs = Math.min(parseAbs(c.req.query('abs'), await postAbs()), today);
    const { userId, username } = context;
    const [day, stats] = await Promise.all([dayPayload(abs), readStats(abs)]);
    const run = userId ? await readRun(abs, userId) : null;
    const [streak, seen, rank] = await Promise.all([
      userId ? readStreak(userId) : Promise.resolve({ current: 0, best: 0 }),
      userId ? tutorialSeen(userId) : Promise.resolve(false),
      run && username
        ? rankOf(abs, username)
        : Promise.resolve({ rank: null, percentile: null }),
    ]);
    return c.json<InitResponse>({
      type: 'init',
      day,
      stats,
      you: {
        loggedIn: !!userId,
        username: username ?? null,
        seenTutorial: seen,
        official: run
          ? {
              score: run.score,
              haul: run.haul,
              daylight: run.daylight,
              stars: run.stars,
              crown: run.crown,
              stackSize: run.stackSize,
              finishedAt: run.finishedAt,
            }
          : null,
        reveal: run ? revealOf(levelFor(abs)) : null,
        rank: rank.rank,
        percentile: rank.percentile,
        farmerLine: run?.farmer ?? null,
        streak,
      },
      warmups: WARMUPS.map((w) => w.spec),
    });
  } catch (e) {
    console.error('init failed', e);
    return c.json(fail('Could not load the map.'), 500);
  }
});

api.post('/finish', async (c) => {
  let body: FinishRequest;
  try {
    body = await c.req.json<FinishRequest>();
  } catch {
    return c.json(fail('bad request'), 400);
  }
  if (typeof body.route !== 'string' || typeof body.abs !== 'number')
    return c.json(fail('bad request'), 400);
  const today = todayAbs();
  if (body.abs > today || body.abs < (await launchAbs()) - 7)
    return c.json(fail('That map is not available.'), 400);
  const { userId, username } = context;
  const out = await finishRun(body.abs, body.route, userId, username);
  if (!out.ok) return c.json(fail(out.error), 400);
  const [stats, streak, rank] = await Promise.all([
    readStats(body.abs),
    userId ? readStreak(userId) : Promise.resolve({ current: 0, best: 0 }),
    username
      ? rankOf(body.abs, username)
      : Promise.resolve({ rank: null, percentile: null }),
  ]);
  return c.json<FinishResponse>({
    type: 'finish',
    official: out.official,
    result: out.result,
    reveal: revealOf(out.entry),
    rank: rank.rank,
    percentile: rank.percentile,
    farmerLine: out.farmer,
    stats,
    streak,
  });
});

api.get('/leaderboard', async (c) => {
  const abs = parseAbs(c.req.query('day'), await postAbs());
  const scope = c.req.query('scope') === 'week' ? 'week' : 'today';
  const lb = await leaderboard(abs, scope, context.username);
  return c.json<LeaderboardResponse>({ scope, ...lb });
});

api.post('/share', async (c) => {
  const { userId, postId } = context;
  if (!userId || !postId)
    return c.json<ShareResponse>({
      ok: false,
      error: 'Log in to post your result.',
    });
  const abs = await postAbs();
  const run = await readRun(abs, userId);
  if (!run)
    return c.json<ShareResponse>({
      ok: false,
      error: 'Finish today’s run first.',
    });
  const text = shareText({
    dayNo: await dayNoFor(abs),
    abs,
    stars: run.stars,
    haul: run.haul,
    bestHaul: levelFor(abs).best.haul,
    daylight: run.daylight,
    stackSize: run.stackSize,
    crown: run.crown,
  });
  try {
    const comment = await reddit.submitComment({
      id: postId,
      text,
      runAs: 'USER',
    });
    return c.json<ShareResponse>({
      ok: true,
      commentUrl: `https://www.reddit.com${comment.permalink}`,
    });
  } catch (e) {
    console.error('share failed', e);
    return c.json<ShareResponse>({
      ok: false,
      error: 'Couldn’t reach the market. Try again.',
    });
  }
});

api.post('/tutorial-seen', async (c) => {
  if (context.userId) await markTutorialSeen(context.userId);
  return c.json({ ok: true });
});

api.get('/archive', async (c) => {
  const today = todayAbs();
  const launch = await launchAbs();
  const { userId } = context;
  const days: ArchiveResponse['days'] = [];
  for (let abs = today - 1; abs >= Math.max(launch, today - 30); abs--) {
    const run = userId ? await readRun(abs, userId) : null;
    const dayNo = abs - launch + 1;
    days.push({
      abs,
      dayNo,
      title: postTitle(dayNo, abs),
      stars: run?.stars ?? null,
    });
  }
  return c.json<ArchiveResponse>({ days });
});
