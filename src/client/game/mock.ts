// Local-preview stand-in for the Devvit server. Only bundled with `--mode preview`.
import type {
  ArchiveResponse,
  FinishRequest,
  FinishResponse,
  InitResponse,
  LeaderboardResponse,
  PublishMapRequest,
  PublishMapResponse,
  Result,
} from '../../shared/api';
import { checkDraft, type MapDraft } from '../../shared/maps';
import { Level, replay, starsFor, type LevelSpec } from '../../shared/engine';
import {
  absDay,
  DAY_MS,
  dateLabel,
  farmerLine,
  mondayOf,
  postTitle,
  twistFor,
} from '../../shared/daily';
import { rawLevelFor } from '../../shared/levels/schedule';
import warmups from '../../shared/levels/warmups.json';

type Raw = ReturnType<typeof rawLevelFor> | (typeof warmups)[number];
const spec = (r: Raw): LevelSpec => {
  const items: Record<string, { value: number }> = {};
  for (const [k, v] of Object.entries(r.items))
    if (v) items[k] = { value: v.value };
  return {
    id: r.id,
    title: r.title,
    twist: r.twist,
    steps: r.steps,
    items,
    map: r.map,
    rules: r.rules,
  };
};

const params = new URLSearchParams(location.search);
const today = absDay(Date.now()) + Number(params.get('shift') ?? 0);
const LAUNCH = mondayOf(today);
const raw = rawLevelFor;
let official: (Result & { farmer: string }) | null = null;

// `?map=1` previews a community-map post
const SAMPLE_MAP: MapDraft = {
  name: 'Pie Bridge',
  steps: 14,
  gooseOnTop: false,
  map: [
    'cake . T2 . pie',
    '. # . # .',
    '~ B2 ~ B3 ~',
    'cheese . . K fish',
    'H . M . melon',
  ],
};
const sample = checkDraft(SAMPLE_MAP, 'm7');
const MAP_MODE = params.get('map') === '1' && sample.ok ? sample : null;
const solutionOf = (abs: number) =>
  MAP_MODE
    ? {
        bestHaul: MAP_MODE.best.haul,
        bestScore: MAP_MODE.best.score,
        daylightLeft: MAP_MODE.best.daylight,
        referenceRoute: MAP_MODE.best.route,
      }
    : raw(abs).solution;
const levelOf = (abs: number): LevelSpec =>
  MAP_MODE ? MAP_MODE.spec : spec(raw(abs));
const fakeTop = [
  ['meadowlark', 1305],
  ['crumbcart', 1300],
  ['oatsy_mcgee', 1205],
  ['bramblefoot', 1110],
  ['pondhopper', 1005],
] as const;

export const mock = {
  init: async (absIn?: number): Promise<InitResponse> => {
    const abs = absIn ?? today;
    const r = { solution: solutionOf(abs) };
    const dayNo = abs - LAUNCH + 1;
    return {
      type: 'init',
      subreddit: 'tall_order_daily_dev',
      day: {
        kind: MAP_MODE ? 'map' : 'daily',
        author: MAP_MODE ? 'crumbcart' : null,
        abs,
        dayNo: MAP_MODE ? 7 : dayNo,
        title: MAP_MODE ? SAMPLE_MAP.name : postTitle(dayNo, abs),
        dateLabel: MAP_MODE ? 'by u/crumbcart' : dateLabel(abs),
        twist: MAP_MODE
          ? {
              name: 'Community map',
              rule: 'Made by u/crumbcart. Watch for birds.',
              icon: 'bird',
            }
          : twistFor(abs),
        level: levelOf(abs),
        isToday: abs === today,
        todayPostId: null,
        nextAt: (absDay(Date.now()) + 1) * DAY_MS,
      },
      stats: {
        players: 1284,
        perfect: 231,
        bestScore: 1305,
        bestUser: 'meadowlark',
        topLost: { item: 'goose', pct: 41 },
      },
      you: {
        loggedIn: params.get('anon') !== '1',
        username: 'biscuit_fan',
        seenTutorial: params.get('tut') !== '1',
        joined: false,
        canJoin: true,
        shared: false,
        official,
        reveal: official
          ? {
              bestHaul: r.solution.bestHaul,
              bestScore: r.solution.bestScore,
              bestDaylight: r.solution.daylightLeft,
              route: r.solution.referenceRoute,
            }
          : null,
        rank: official ? 12 : null,
        percentile: official ? 72 : null,
        farmerLine: official?.farmer ?? null,
        streak: { current: 4, best: 9 },
      },
      warmups: warmups.map(spec),
    };
  },
  finish: async (req: FinishRequest): Promise<FinishResponse> => {
    const r = { solution: solutionOf(req.abs) };
    const res = replay(new Level(levelOf(req.abs)), req.route);
    if (!res.ok) throw new Error(res.error);
    const stars = starsFor(res.haul, r.solution.bestHaul);
    const crown = res.score >= r.solution.bestScore;
    const farmer = farmerLine({
      haul: res.haul,
      bestHaul: r.solution.bestHaul,
      daylight: res.daylight,
      crown,
      stack: res.stack,
      lost: { bonk: 0, bird: 0, honk: 0 },
    });
    const result: Result = {
      score: res.score,
      haul: res.haul,
      daylight: res.daylight,
      stars,
      crown,
      stackSize: res.stack.length,
      finishedAt: Date.now(),
    };
    const first = !official && req.abs === today;
    if (first) official = { ...result, farmer };
    await new Promise((ok) => setTimeout(ok, 250));
    return {
      type: 'finish',
      official: first,
      result: first || !official ? result : official,
      reveal: {
        bestHaul: r.solution.bestHaul,
        bestScore: r.solution.bestScore,
        bestDaylight: r.solution.daylightLeft,
        route: r.solution.referenceRoute,
      },
      rank: 12,
      percentile: 72,
      farmerLine: farmer,
      stats: {
        players: 1285,
        perfect: 231,
        bestScore: 1305,
        bestUser: 'meadowlark',
        topLost: { item: 'goose', pct: 41 },
      },
      streak: { current: 5, best: 9 },
    };
  },
  leaderboard: async (
    scope: 'today' | 'week'
  ): Promise<LeaderboardResponse> => ({
    scope,
    top: fakeTop.map(([u, s], i) => ({
      rank: i + 1,
      username: u,
      avatar: null,
      stars: scope === 'today' ? (i < 2 ? 3 : 2) : 0,
      score: scope === 'today' ? s : s * 4 + i * 7,
      you: false,
    })),
    you: official
      ? {
          rank: 12,
          username: 'biscuit_fan',
          avatar: null,
          stars: official.stars,
          score: official.score,
          you: true,
        }
      : null,
  }),
  publishMap: async (d: PublishMapRequest): Promise<PublishMapResponse> => {
    await new Promise((ok) => setTimeout(ok, 400));
    const c = checkDraft(d);
    return c.ok
      ? { ok: true, postId: 't3_preview', url: '' }
      : { ok: false, error: c.error };
  },
  archive: async (): Promise<ArchiveResponse> => ({
    days: Array.from({ length: Math.max(0, today - LAUNCH) }, (_, i) => {
      const abs = today - 1 - i;
      const dayNo = abs - LAUNCH + 1;
      return {
        abs,
        dayNo,
        title: postTitle(dayNo, abs),
        stars: i % 2 ? 2 : null,
      };
    }),
  }),
};
