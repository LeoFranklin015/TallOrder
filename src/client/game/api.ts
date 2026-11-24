import type {
  ArchiveResponse,
  FinishRequest,
  FinishResponse,
  InitResponse,
  JoinResponse,
  LeaderboardResponse,
  PublishMapRequest,
  PublishMapResponse,
  ShareResponse,
} from '../../shared/api';

// `vite build --mode preview` swaps the server for an in-browser mock so the UI can be
// previewed outside Reddit. In production builds this branch (and the level data) is dropped.
const LOCAL = import.meta.env.MODE === 'preview';

const getJson = async <T>(url: string): Promise<T> => {
  const r = await fetch(url);
  if (!r.ok) throw new ApiError(`${r.status}`, r.status);
  const j: T = await r.json();
  return j;
};
const postJson = async <T>(url: string, body: unknown): Promise<T> => {
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!r.ok) {
    const err: { message?: unknown } = await r.json().catch(() => ({}));
    throw new ApiError(
      typeof err.message === 'string' ? err.message : `${r.status}`,
      r.status
    );
  }
  const j: T = await r.json();
  return j;
};

export class ApiError extends Error {
  status: number;
  constructor(msg: string, status: number) {
    super(msg);
    this.status = status;
  }
}

export const api = {
  init: async (abs?: number): Promise<InitResponse> =>
    LOCAL
      ? (await import('./mock')).mock.init(abs)
      : getJson(`/api/init${abs ? `?abs=${abs}` : ''}`),
  finish: async (req: FinishRequest): Promise<FinishResponse> =>
    LOCAL
      ? (await import('./mock')).mock.finish(req)
      : postJson('/api/finish', req),
  leaderboard: async (
    abs: number,
    scope: 'today' | 'week'
  ): Promise<LeaderboardResponse> =>
    LOCAL
      ? (await import('./mock')).mock.leaderboard(scope)
      : getJson(`/api/leaderboard?day=${abs}&scope=${scope}`),
  share: async (): Promise<ShareResponse> =>
    LOCAL ? { ok: true, commentUrl: null } : postJson('/api/share', {}),
  join: async (): Promise<JoinResponse> =>
    LOCAL ? { ok: true } : postJson('/api/join', {}),
  tutorialSeen: async (): Promise<void> => {
    if (!LOCAL) await postJson('/api/tutorial-seen', {});
  },
  publishMap: async (d: PublishMapRequest): Promise<PublishMapResponse> =>
    LOCAL
      ? (await import('./mock')).mock.publishMap(d)
      : postJson('/api/maps', d),
  archive: async (): Promise<ArchiveResponse> =>
    LOCAL ? (await import('./mock')).mock.archive() : getJson('/api/archive'),
};
