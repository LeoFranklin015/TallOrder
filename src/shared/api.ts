import type { LevelSpec } from './engine';
import type { TwistInfo } from './daily';
import type { MapDraft } from './maps';

export type Result = {
  score: number;
  haul: number;
  daylight: number;
  stars: 1 | 2 | 3;
  crown: boolean;
  stackSize: number;
  finishedAt: number;
};

export type Reveal = {
  bestHaul: number;
  bestScore: number;
  bestDaylight: number;
  route: string;
};

export type Stats = {
  players: number;
  perfect: number;
  bestScore: number | null;
  bestUser: string | null;
  topLost: { item: string; pct: number } | null;
};

export type Streak = { current: number; best: number };

export type DayPayload = {
  kind: 'daily' | 'map';
  /** Community maps only: who made it. */
  author: string | null;
  abs: number;
  dayNo: number;
  title: string;
  dateLabel: string;
  twist: TwistInfo;
  level: LevelSpec;
  isToday: boolean;
  todayPostId: string | null;
  nextAt: number;
};

export type You = {
  loggedIn: boolean;
  username: string | null;
  seenTutorial: boolean;
  joined: boolean;
  /** False while Reddit has not approved subscribing from the app. */
  canJoin: boolean;
  /** Already posted a result comment for this board. */
  shared: boolean;
  official: Result | null;
  reveal: Reveal | null;
  rank: number | null;
  percentile: number | null;
  farmerLine: string | null;
  streak: Streak;
};

export type InitResponse = {
  type: 'init';
  subreddit: string;
  day: DayPayload;
  stats: Stats;
  you: You;
  warmups: LevelSpec[];
};

export type FinishRequest = { abs: number; route: string };

export type FinishResponse = {
  type: 'finish';
  official: boolean;
  result: Result;
  reveal: Reveal;
  rank: number | null;
  percentile: number | null;
  farmerLine: string;
  stats: Stats;
  streak: Streak;
};

export type LbRow = {
  rank: number;
  username: string;
  avatar: string | null;
  stars: number;
  score: number;
  you: boolean;
};
export type LeaderboardResponse = {
  scope: 'today' | 'week';
  top: LbRow[];
  you: LbRow | null;
};

export type JoinResponse =
  { ok: true } | { ok: false; pending?: boolean; error: string };

export type ShareResponse =
  { ok: true; commentUrl: string | null } | { ok: false; error: string };

export type ArchiveDay = {
  abs: number;
  dayNo: number;
  title: string;
  stars: number | null;
};
export type ArchiveResponse = { days: ArchiveDay[] };

export type ErrorResponse = { status: 'error'; message: string };

export type PublishMapRequest = MapDraft;
export type PublishMapResponse =
  { ok: true; postId: string; url: string } | { ok: false; error: string };
