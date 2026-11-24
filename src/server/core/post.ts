import { context, reddit, redis, type Post } from '@devvit/web/server';
import {
  postTitle,
  starsLabel,
  twistFor,
  itemName,
  dateLabel,
} from '../../shared/daily';
import {
  dailyBoard,
  dayNoFor,
  keys,
  leaderboard,
  readStats,
  todayAbs,
} from './game';

/** Creates the post for a calendar day once; later calls return the existing post id. */
export const createDailyPost = async (
  abs: number = todayAbs()
): Promise<{ id: string; created: boolean }> => {
  const existing = await redis.hGet(keys.day(abs), 'postId');
  if (existing) return { id: existing, created: false };
  const lock = await redis.hSetNX(
    keys.day(abs),
    'creating',
    String(Date.now())
  );
  if (lock !== 1) {
    const again = await redis.hGet(keys.day(abs), 'postId');
    if (again) return { id: again, created: false };
  }
  const dayNo = await dayNoFor(abs);
  const twist = twistFor(abs);
  const post = await reddit.submitCustomPost({
    title: postTitle(dayNo, abs),
    postData: { abs, dayNo },
    textFallback: {
      text: `Tall Order #${dayNo} · ${dateLabel(abs)} · ${twist.name}. ${twist.rule} Open on new Reddit or the app to play.`,
    },
  });
  await redis.hSet(keys.day(abs), {
    postId: post.id,
    createdAt: String(Date.now()),
  });
  await redis.set(keys.post(post.id), String(abs));
  await redis.set('day:current', String(abs));
  try {
    await reddit.setPostFlair({
      subredditName: context.subredditName,
      postId: post.id,
      text: 'Daily haul',
    });
  } catch (e) {
    console.error('setPostFlair failed', e);
  }
  try {
    await post.sticky(1);
  } catch (e) {
    console.error('sticky failed', e);
  }
  try {
    await pinYesterday(post.id, abs - 1);
  } catch (e) {
    console.error('pinned comment failed', e);
  }
  return { id: post.id, created: true };
};

export const yesterdayText = async (abs: number): Promise<string> => {
  const dayNo = await dayNoFor(abs);
  const [lb, stats] = await Promise.all([
    leaderboard(dailyBoard(abs), 'today', undefined),
    readStats(abs),
  ]);
  const head = `**Yesterday's best haulers** (Tall Order #${dayNo} · ${twistFor(abs).name})`;
  if (!lb.top.length)
    return `${head}\n\nNobody made it home yesterday. Today's truck is waiting.`;
  const rows = lb.top
    .slice(0, 3)
    .map(
      (r) =>
        `${r.rank}. u/${r.username} · ${starsLabel(r.stars)} · ${r.score.toLocaleString('en-US')}`
    );
  const perfectPct = stats.players
    ? Math.round((stats.perfect / stats.players) * 100)
    : 0;
  const tail = `Perfect hauls: ${perfectPct}% of ${stats.players.toLocaleString('en-US')} players${
    stats.topLost ? ` · Most dropped: ${itemName(stats.topLost.item)}` : ''
  }`;
  return [head, rows.join('  \n'), tail].join('\n\n');
};

const pinYesterday = async (postId: Post['id'], abs: number) => {
  const comment = await reddit.submitComment({
    id: postId,
    text: await yesterdayText(abs),
    runAs: 'APP',
  });
  await comment.distinguish(true);
  await redis.hSet(keys.day(abs + 1), { pinId: comment.id });
};
