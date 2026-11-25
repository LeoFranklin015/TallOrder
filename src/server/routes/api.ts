import { Hono } from 'hono';
import { context, reddit, redis } from '@devvit/web/server';
import type {
  ArchiveResponse,
  ErrorResponse,
  FinishRequest,
  FinishResponse,
  InitResponse,
  JoinResponse,
  LeaderboardResponse,
  PublishMapResponse,
  ShareResponse,
} from '../../shared/api';
import { mapShareText, postTitle, shareText } from '../../shared/daily';
import {
  dailyBoard,
  dayNoFor,
  dayPayload,
  keys,
  finishRun,
  launchAbs,
  leaderboard,
  markTutorialSeen,
  rankOf,
  readRun,
  readStats,
  readStreak,
  revealOf,
  todayAbs,
  tutorialSeen,
} from '../core/game';
import { currentBoard, mapPayload, publishMap } from '../core/maps';
import { WARMUPS } from '../levels';

export const api = new Hono();

const fail = (message: string): ErrorResponse => ({ status: 'error', message });

const parseAbs = (v: string | undefined): number | undefined => {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : undefined;
};

const noStreak = { current: 0, best: 0 };
const noRank = { rank: null, percentile: null };

api.get('/init', async (c) => {
  try {
    const board = await currentBoard(parseAbs(c.req.query('abs')));
    const { userId, username } = context;
    const [day, stats] = await Promise.all([
      board.map ? mapPayload(board) : dayPayload(board.abs),
      readStats(board.key),
    ]);
    const run = userId ? await readRun(board.key, userId) : null;
    const [streak, seen, rank, joined] = await Promise.all([
      userId ? readStreak(userId) : Promise.resolve(noStreak),
      userId ? tutorialSeen(userId) : Promise.resolve(false),
      run && username ? rankOf(board.key, username) : Promise.resolve(noRank),
      userId ? redis.get(`joined:${userId}`) : Promise.resolve(undefined),
    ]);
    return c.json<InitResponse>({
      type: 'init',
      subreddit: context.subredditName ?? '',
      day,
      stats,
      you: {
        loggedIn: !!userId,
        username: username ?? null,
        seenTutorial: seen,
        joined: joined === '1',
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
        reveal: run ? revealOf(board.entry) : null,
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
  let board = await currentBoard();
  if (!board.map) {
    if (body.abs > todayAbs() || body.abs < (await launchAbs()) - 7)
      return c.json(fail('That map is not available.'), 400);
    board = dailyBoard(body.abs);
  }
  const { userId, username } = context;
  const out = await finishRun(board, body.route, userId, username);
  if (!out.ok) return c.json(fail(out.error), 400);
  const [stats, streak, rank] = await Promise.all([
    readStats(board.key),
    userId ? readStreak(userId) : Promise.resolve(noStreak),
    username ? rankOf(board.key, username) : Promise.resolve(noRank),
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
  const board = await currentBoard(parseAbs(c.req.query('day')));
  const scope = c.req.query('scope') === 'week' ? 'week' : 'today';
  const lb = await leaderboard(board, scope, context.username);
  return c.json<LeaderboardResponse>({
    scope: board.map ? 'today' : scope,
    ...lb,
  });
});

api.post('/share', async (c) => {
  const { userId, postId } = context;
  if (!userId || !postId)
    return c.json<ShareResponse>({
      ok: false,
      error: 'Log in to post your result.',
    });
  const board = await currentBoard();
  const run = await readRun(board.key, userId);
  if (!run)
    return c.json<ShareResponse>({
      ok: false,
      error: 'Finish the run first.',
    });
  const common = {
    stars: run.stars,
    haul: run.haul,
    bestHaul: board.entry.best.haul,
    daylight: run.daylight,
    stackSize: run.stackSize,
    crown: run.crown,
  };
  const text = board.map
    ? mapShareText({
        ...common,
        name: board.map.name,
        author: board.map.author,
      })
    : shareText({
        ...common,
        dayNo: await dayNoFor(board.abs),
        abs: board.abs,
      });
  try {
    // Reddit's review rules want score comments as replies to the stickied comment.
    const pinId = board.map
      ? undefined
      : await redis.hGet(keys.day(board.abs), 'pinId');
    const comment = await reddit.submitComment({
      id: pinId && /^t1_/.test(pinId) ? `t1_${pinId.slice(3)}` : postId,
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

api.post('/join', async (c) => {
  if (!context.userId)
    return c.json<JoinResponse>({ ok: false, error: 'Log in to join.' });
  try {
    await reddit.subscribeToCurrentSubreddit();
    await redis.set(`joined:${context.userId}`, '1');
    return c.json<JoinResponse>({ ok: true });
  } catch (e) {
    console.error('join failed', e);
    // Reddit only enables subscribing for users once it has approved the app.
    const pending = String(e).includes('permission not granted');
    return c.json<JoinResponse>({
      ok: false,
      error: pending
        ? 'Joining from the game opens soon. Use the Join button on the subreddit for now.'
        : 'Couldn’t join. Try again.',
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

api.post('/maps', async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json<PublishMapResponse>({ ok: false, error: 'bad request' }, 400);
  }
  try {
    return c.json<PublishMapResponse>(await publishMap(body));
  } catch (e) {
    console.error('publish map failed', e);
    return c.json<PublishMapResponse>({
      ok: false,
      error: 'Couldn’t post the map. Try again.',
    });
  }
});
