import {
  useEffect,
  useState,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from 'react';
import type {
  ArchiveDay,
  DayPayload,
  LbRow,
  Result,
  Reveal,
  Stats,
  Streak,
} from '../../shared/api';
import {
  itemName,
  RULE_INFO,
  rulesOf,
  type RuleKey,
  type TwistInfo,
} from '../../shared/daily';
import { crateCss } from './crates';
import { api } from './api';
import { Avatar, fmt, Icon, Modal, Stars, useCountdown, useFit } from './ui';
import { useThumb } from './thumbs';
import { sfx } from './audio';
import { MiniMap } from './MiniMap';

export const TwistIcon = ({
  twist,
  size = 88,
}: {
  twist: TwistInfo;
  size?: number;
}) => {
  const key =
    twist.icon === 'mud' || twist.icon === 'crown'
      ? 'none'
      : `twist:${twist.icon}`;
  const url = useThumb(key === 'none' ? 'item:apple' : key, 192);
  if (twist.icon === 'mud') return <Icon.Mud size={size} />;
  if (twist.icon === 'crown') return <Icon.Crown size={size} />;
  return url ? (
    <img src={url} alt="" style={{ width: size, height: size }} />
  ) : (
    <span style={{ width: size, height: size }} />
  );
};

const Swatch = ({ k }: { k: 'crate' | 'bar' | 'steps' | RuleKey }) => {
  const box =
    'grid h-7 w-7 shrink-0 place-items-center rounded-md border-2 border-[#6b4a2b] font-display text-[13px] font-semibold';
  if (k === 'crate')
    return (
      <span className={box} style={{ background: crateCss(3, false) }}>
        3
      </span>
    );
  if (k === 'fragile')
    return (
      <span
        className={`${box} text-white`}
        style={{ background: crateCss(3, true) }}
      >
        !
      </span>
    );
  if (k === 'bar')
    return (
      <span
        className="h-3 w-7 shrink-0 rounded-sm border-2 border-ink"
        style={{
          background:
            'repeating-linear-gradient(135deg,#e25b52 0 5px,#fff 5px 10px)',
        }}
      />
    );
  if (k === 'steps')
    return (
      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-ink text-[12px] font-extrabold text-paper">
        24
      </span>
    );
  if (k === 'mud') return <Icon.Mud size={28} />;
  return (
    <span className="h-7 w-7 shrink-0">
      <TwistIcon twist={{ name: '', rule: '', icon: 'bird' }} size={28} />
    </span>
  );
};

const CORE_RULES: [Parameters<typeof Swatch>[0]['k'], string][] = [
  ['crate', 'Drive onto crates to load them. The newest goes on top.'],
  ['bar', 'Bridges and branches knock off crates above their max.'],
  ['steps', 'Get home before your steps run out. Spare steps score too.'],
];

const RuleRow = (p: {
  k: Parameters<typeof Swatch>[0]['k'];
  text: string;
  fresh?: boolean;
}) => (
  <li className="flex items-center gap-2.5 text-left text-[13.5px] font-semibold leading-snug">
    <span className="grid w-7 place-items-center">
      <Swatch k={p.k} />
    </span>
    <span className="min-w-0 flex-1">{p.text}</span>
    {p.fresh && (
      <span className="rounded-full bg-sun px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-ink">
        New
      </span>
    )}
  </li>
);

/** The 3 core rules, then whichever extra rules apply. */
export const RulesList = (p: {
  extra: readonly RuleKey[];
  extraLabel: string;
  fresh?: ReadonlySet<RuleKey>;
}) => (
  <div className="rounded-2xl border-2 border-ink/20 bg-cream/70 px-3 py-2">
    <p className="text-left text-[10.5px] font-extrabold uppercase tracking-wider text-ink-soft">
      Every day
    </p>
    <ul className="mt-1 space-y-1.5">
      {CORE_RULES.map(([k, t]) => (
        <RuleRow key={k} k={k} text={t} />
      ))}
    </ul>
    {p.extra.length > 0 && (
      <>
        <p className="mt-2 text-left text-[10.5px] font-extrabold uppercase tracking-wider text-ink-soft">
          {p.extraLabel}
        </p>
        <ul className="mt-1 space-y-1.5">
          {p.extra.map((k) => (
            <RuleRow
              key={k}
              k={k}
              text={`${RULE_INFO[k].name}: ${RULE_INFO[k].rule}`}
              fresh={p.fresh?.has(k) ?? false}
            />
          ))}
        </ul>
      </>
    )}
  </div>
);

const SEEN_RULE = (k: RuleKey) => `tallorder-rule-${k}`;
const seenRule = (k: RuleKey) => {
  try {
    return localStorage.getItem(SEEN_RULE(k)) === '1';
  } catch {
    return true;
  }
};

const BACKDROP =
  'no-scrollbar absolute inset-0 z-30 flex overflow-y-auto bg-[rgba(59,47,42,0.35)] p-4 [@media(max-height:760px)]:p-2 fade-in';

export const Dialog = ({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) => {
  const fit = useFit();
  return (
    <div
      className={BACKDROP}
      role="dialog"
      aria-modal="true"
      aria-label={label}
    >
      <div
        ref={fit}
        className="card m-auto w-full max-w-[400px] p-5 text-center pop-in"
      >
        {children}
      </div>
    </div>
  );
};

export const TwistCard = ({
  day,
  onGo,
  onToday,
}: {
  day: DayPayload;
  onGo: () => void;
  onToday: (() => void) | null;
}) => {
  const extra = rulesOf(day.level);
  const [fresh] = useState(() => new Set(extra.filter((k) => !seenRule(k))));
  const fit = useFit();
  const go = () => {
    try {
      for (const k of extra) localStorage.setItem(SEEN_RULE(k), '1');
    } catch {
      // storage can be blocked; the NEW badge just shows again
    }
    onGo();
  };
  return (
    <div
      className={`${BACKDROP} bg-[rgba(252,239,214,0.55)] backdrop-blur-[6px]`}
      role="dialog"
      aria-modal="true"
      aria-label={day.twist.name}
    >
      <div
        ref={fit}
        className="card paper-grain m-auto w-full max-w-[360px] px-6 pb-6 pt-5 [@media(max-height:760px)]:px-4 [@media(max-height:760px)]:pb-4 [@media(max-height:760px)]:pt-3 text-center pop-in"
      >
        <p className="text-[13px] font-extrabold uppercase tracking-wider text-ink-soft">
          {day.kind === 'map'
            ? `${day.title} · ${day.dateLabel}`
            : `No. ${day.dayNo} · ${day.dateLabel}`}
        </p>
        {day.kind === 'map' ? (
          <div className="mt-3 flex h-[104px] [@media(max-height:760px)]:mt-2 [@media(max-height:760px)]:h-[72px] justify-center -rotate-2 drop-shadow-[0_3px_0_rgba(43,31,22,0.25)]">
            <MiniMap level={day.level} />
          </div>
        ) : (
          <div className="mx-auto mt-2 grid h-[104px] w-[104px] [@media(max-height:760px)]:h-[68px] [@media(max-height:760px)]:w-[68px] place-items-center rounded-full border-[2.5px] border-ink bg-cream-2">
            <span className="block [@media(max-height:760px)]:scale-[0.65]">
              <span className="bob block">
                <TwistIcon twist={day.twist} />
              </span>
            </span>
          </div>
        )}
        <h2 className="mt-3 font-display text-[30px] [@media(max-height:760px)]:mt-1 [@media(max-height:760px)]:text-[25px] font-semibold leading-tight">
          {day.twist.name}
        </h2>
        <p className="mt-1 text-[16px] [@media(max-height:760px)]:mt-0 [@media(max-height:760px)]:text-[14.5px] font-semibold leading-snug text-ink-soft">
          {day.twist.rule}
        </p>
        <p className="mt-2 text-[14px] [@media(max-height:760px)]:mt-1 [@media(max-height:760px)]:text-[13px] font-semibold">
          <b>{day.level.steps}</b> steps to get home. Bring the most points
          home.
        </p>
        <div className="mt-3 [@media(max-height:760px)]:mt-2">
          <RulesList
            extra={extra}
            extraLabel={extra.length > 1 ? "Today's twists" : "Today's twist"}
            fresh={fresh}
          />
        </div>
        {!day.isToday && (
          <p className="mt-3 rounded-xl bg-cream-2 px-3 py-2 [@media(max-height:760px)]:mt-2 [@media(max-height:760px)]:py-1.5 text-[13px] font-extrabold">
            This is an old map. It's practice only.
          </p>
        )}
        <button
          className="btn btn-sun mt-4 h-14 w-full text-xl [@media(max-height:760px)]:mt-3 [@media(max-height:760px)]:h-12"
          onClick={go}
          autoFocus
        >
          Got it
        </button>
        {onToday && (
          <button
            className="mt-3 text-sm font-extrabold underline"
            onClick={onToday}
          >
            Play today's map
          </button>
        )}
      </div>
    </div>
  );
};

export type EndData = {
  result: Result;
  reveal: Reveal;
  farmerLine: string;
  percentile: number | null;
  stats: Stats;
  streak: Streak;
  official: boolean;
};

const starsHint = (n: number) =>
  n === 3 ? 'Best possible haul' : n === 2 ? '3 stars = best haul' : '';

export const EndCard = (p: {
  day: DayPayload;
  data: EndData;
  loggedIn: boolean;
  stack: string[] | null;
  onShare: (e: ReactMouseEvent) => void;
  onLeaderboard: () => void;
  onPractice: () => void;
  onLogin: () => void;
  onBuild: () => void;
  onClose: () => void;
  onJoin: (e: ReactMouseEvent) => void;
  subreddit: string;
  joined: boolean;
  canJoin: boolean;
  shared: boolean;
}) => {
  const isMap = p.day.kind === 'map';
  const { result, reveal, stats, streak } = p.data;
  const countdown = useCountdown(p.day.nextAt);
  const farmer = useThumb('farmer', 160);
  const fit = useFit();
  useEffect(() => {
    if (p.data.official) {
      [0, 1, 2]
        .slice(0, result.stars)
        .forEach((i) => setTimeout(() => sfx.star(i), 250 * i + 200));
      if (result.crown) setTimeout(() => sfx.fanfare(), 1000);
    }
  }, [p.data.official, result.stars, result.crown]);
  return (
    <div
      className={BACKDROP}
      role="dialog"
      aria-modal="true"
      aria-label="Result"
    >
      <div
        ref={fit}
        className="card paper-grain m-auto w-full max-w-[440px] px-5 pb-4 pt-4 pop-in"
      >
        <div className="flex items-center justify-between">
          <h2 className="font-display text-[32px] font-semibold leading-none">
            Home!
          </h2>
          <div className="flex items-center gap-1">
            <Stars n={result.stars} size={34} animate={p.data.official} />
            <button
              className="grid h-9 w-9 place-items-center rounded-full hover:bg-cream-2"
              onClick={p.onClose}
              aria-label="Close"
            >
              <Icon.Close />
            </button>
          </div>
        </div>
        {(result.stars === 3 || result.crown) && (
          <p
            className="mt-1 flex items-center gap-1.5 font-display text-[15px] font-semibold text-sun-dark pop-in"
            style={{ animationDelay: '800ms' }}
          >
            {result.crown && <Icon.Crown size={22} />}
            {result.crown ? 'Flawless · Perfect haul' : 'Perfect haul'}
          </p>
        )}
        <div className="mt-3 grid grid-cols-3 gap-1.5 text-center">
          {[
            ['Crate points', `${fmt(result.haul)}/${fmt(reveal.bestHaul)}`],
            ['Spare steps', fmt(result.daylight)],
            ['Score', fmt(result.score)],
          ].map(([k, v], i) => (
            <div
              key={k}
              className={`rounded-2xl border-2 border-ink px-1 py-1.5 ${i === 2 ? 'bg-gold' : 'bg-cream'}`}
            >
              <div className="text-[11px] font-extrabold uppercase tracking-wide text-ink-soft">
                {k}
              </div>
              <div className="font-display text-[22px] font-semibold leading-tight tabular-nums">
                {v}
              </div>
            </div>
          ))}
        </div>
        <p className="mt-1.5 text-center text-[12px] font-bold text-ink-soft">
          {fmt(result.haul)} points × 100 + {fmt(result.daylight)} spare steps ×
          5 = <b className="text-ink">{fmt(result.score)}</b>
        </p>
        {!isMap && streak.current > 0 && (
          <div className="mt-2 flex items-center justify-center gap-2 rounded-2xl border-2 border-ink bg-[#ffe2c4] px-3 py-1.5 font-display text-[17px] font-semibold">
            <Icon.Flame size={20} /> Day {streak.current} streak
            <span className="text-[13px] font-bold text-ink-soft">
              · best {streak.best}
            </span>
          </div>
        )}
        <div className="mt-3 flex items-center gap-3">
          {farmer && (
            <img
              src={farmer}
              alt=""
              className="h-14 w-14 shrink-0 rounded-full border-2 border-ink bg-cream-2"
            />
          )}
          <div className="relative rounded-2xl border-2 border-ink bg-white px-3 py-2 text-[14px] font-bold leading-snug">
            “{p.data.farmerLine}”
            <span className="block text-[11px] font-extrabold text-ink-soft">
              Farmer Pat
            </span>
          </div>
        </div>
        {p.data.official || !p.loggedIn ? (
          <div className="mt-3 space-y-0.5 text-[14px] font-semibold">
            {p.data.percentile !== null &&
              stats.players > 1 &&
              (p.data.percentile >= 50 || stats.bestScore === null ? (
                <p>
                  You beat <b>{p.data.percentile}%</b> of {fmt(stats.players)}{' '}
                  players{isMap ? '' : ' today'}.
                </p>
              ) : (
                <p>
                  Best{isMap ? '' : ' today'}: <b>{fmt(stats.bestScore)}</b>
                  {stats.bestUser ? ` by u/${stats.bestUser}` : ''}.{' '}
                  {isMap ? 'Practice and beat it?' : 'Try again tomorrow?'}
                </p>
              ))}
            {stats.topLost && (
              <p className="text-ink-soft">
                Most dropped item{isMap ? '' : ' today'}:{' '}
                {itemName(stats.topLost.item)} ({stats.topLost.pct}%).
              </p>
            )}
          </div>
        ) : null}
        {!p.loggedIn && (
          <button
            className="mt-3 w-full rounded-xl bg-cream-2 px-3 py-2 text-[14px] font-extrabold"
            onClick={p.onLogin}
          >
            Log in to save your score and streak.
          </button>
        )}
        <div className="mt-4 grid grid-cols-[1fr_auto_auto] gap-2">
          <button
            className="btn btn-sun flex h-12 items-center justify-center gap-2 text-[17px]"
            onClick={p.onShare}
            disabled={!p.loggedIn || !p.day.isToday || p.shared}
          >
            <Icon.Share /> {p.shared ? 'Posted' : 'Post my result'}
          </button>
          <button
            className="btn btn-paper grid h-12 w-12 place-items-center"
            onClick={p.onLeaderboard}
            aria-label="Leaderboard"
          >
            <Icon.Trophy />
          </button>
          <button
            className="btn btn-paper h-12 px-3 text-[15px]"
            onClick={p.onPractice}
          >
            Practice
          </button>
        </div>
        {p.loggedIn && p.subreddit && (p.canJoin || p.joined) && (
          <button
            className="btn btn-paper mt-2 h-10 w-full truncate px-3 text-[15px]"
            onClick={p.onJoin}
            disabled={p.joined}
          >
            {p.joined ? `Joined r/${p.subreddit}` : `Join r/${p.subreddit}`}
          </button>
        )}
        {p.loggedIn && p.subreddit && !p.canJoin && !p.joined && (
          <p className="mt-2 text-center text-[13px] font-bold text-ink-soft">
            Tap Join on r/{p.subreddit} to get tomorrow's map in your feed.
          </p>
        )}
        <div className="mt-3 flex items-center justify-between text-[13px] font-extrabold text-ink-soft">
          <span>{starsHint(result.stars)}</span>
          {isMap ? (
            <span>by u/{p.day.author}</span>
          ) : (
            <span>Next delivery in {countdown}</span>
          )}
        </div>
        <button
          className="mt-2 w-full text-center text-[13px] font-extrabold underline decoration-2 underline-offset-2"
          onClick={p.onBuild}
        >
          {isMap ? 'Make your own map' : 'Make a map for the village'}
        </button>
      </div>
    </div>
  );
};

export const PracticeCard = ({
  haul,
  best,
  score,
  onAgain,
  onBack,
}: {
  haul: number;
  best: number | null;
  score: number;
  onAgain: () => void;
  onBack: () => void;
}) => (
  <div
    className={BACKDROP}
    role="dialog"
    aria-modal="true"
    aria-label="Practice run"
  >
    <div className="card m-auto w-full max-w-[400px] px-5 py-4 text-center pop-in">
      <p className="text-[12px] font-extrabold uppercase tracking-wider text-ink-soft">
        Practice run
      </p>
      <p className="mt-1 font-display text-[26px] font-semibold">
        Haul {haul}
        {best !== null ? ` / ${best}` : ''} · {fmt(score)}
      </p>
      <p className="text-[13px] font-semibold text-ink-soft">
        Your official result is saved.
      </p>
      <div className="mt-3 flex justify-center gap-2">
        <button className="btn btn-sun px-5 py-2" onClick={onAgain}>
          Again
        </button>
        <button className="btn btn-paper px-5 py-2" onClick={onBack}>
          Back to result
        </button>
      </div>
    </div>
  </div>
);

export const LeaderboardModal = ({
  abs,
  onClose,
}: {
  abs: number;
  onClose: () => void;
}) => {
  const [scope, setScope] = useState<'today' | 'week'>('today');
  const [got, setGot] = useState<{
    scope: string;
    data: { top: LbRow[]; you: LbRow | null } | null;
    err: boolean;
  } | null>(null);
  const data = got?.scope === scope ? got.data : null;
  const err = got?.scope === scope && got.err;
  useEffect(() => {
    let live = true;
    api
      .leaderboard(abs, scope)
      .then((d) => live && setGot({ scope, data: d, err: false }))
      .catch(() => live && setGot({ scope, data: null, err: true }));
    return () => {
      live = false;
    };
  }, [abs, scope]);
  const row = (r: LbRow) => (
    <li
      key={`${r.rank}-${r.username}`}
      className={`flex items-center gap-2.5 rounded-2xl px-2 py-1.5 ${r.you ? 'border-2 border-ink bg-gold' : ''}`}
    >
      <span className="w-7 text-center font-display text-[17px] font-semibold tabular-nums">
        {r.rank}
      </span>
      <Avatar name={r.username} url={r.avatar} />
      <span className="min-w-0 flex-1 truncate text-[15px] font-extrabold">
        {r.you ? `${r.username} (you)` : r.username}
      </span>
      {scope === 'today' && <Stars n={r.stars} size={14} />}
      <span className="w-14 text-right font-display font-semibold tabular-nums">
        {fmt(r.score)}
      </span>
    </li>
  );
  return (
    <Modal onClose={onClose} label="Leaderboard">
      <div className="card p-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl font-semibold">Best haulers</h2>
          <button
            className="grid h-9 w-9 place-items-center rounded-full hover:bg-cream-2"
            onClick={onClose}
            aria-label="Close"
          >
            <Icon.Close />
          </button>
        </div>
        <div
          className="mt-2 grid grid-cols-2 rounded-full border-2 border-ink bg-cream p-0.5"
          role="tablist"
        >
          {(['today', 'week'] as const).map((s) => (
            <button
              key={s}
              role="tab"
              aria-selected={scope === s}
              className={`rounded-full py-1.5 font-display font-semibold ${scope === s ? 'bg-ink text-paper' : ''}`}
              onClick={() => setScope(s)}
            >
              {s === 'today' ? 'Today' : 'This week'}
            </button>
          ))}
        </div>
        <div className="mt-3 min-h-[220px]">
          {err && (
            <p className="py-8 text-center font-semibold">
              Couldn't reach the market. Try again.
            </p>
          )}
          {!err && !data && (
            <p className="py-8 text-center font-semibold text-ink-soft">
              Counting carrots...
            </p>
          )}
          {data && data.top.length === 0 && (
            <p className="py-8 text-center font-semibold text-ink-soft">
              Nobody's home yet. Be the first.
            </p>
          )}
          {data && (
            <ol className="space-y-0.5">
              {data.top.map(row)}
              {data.you && !data.top.some((r) => r.you) && (
                <>
                  <li className="text-center text-ink-soft">···</li>
                  {row(data.you)}
                </>
              )}
            </ol>
          )}
        </div>
      </div>
    </Modal>
  );
};

export const ArchiveModal = ({
  onClose,
  onPick,
}: {
  onClose: () => void;
  onPick: (abs: number) => void;
}) => {
  const [days, setDays] = useState<ArchiveDay[] | null>(null);
  useEffect(() => {
    void api
      .archive()
      .then((d) => setDays(d.days))
      .catch(() => setDays([]));
  }, []);
  return (
    <Modal onClose={onClose} label="Archive">
      <div className="card p-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl font-semibold">
            Past deliveries
          </h2>
          <button
            className="grid h-9 w-9 place-items-center rounded-full hover:bg-cream-2"
            onClick={onClose}
            aria-label="Close"
          >
            <Icon.Close />
          </button>
        </div>
        <p className="text-[13px] font-semibold text-ink-soft">
          Old maps are always practice.
        </p>
        <ul className="mt-2 max-h-[50vh] space-y-1 overflow-y-auto">
          {days === null && (
            <li className="py-6 text-center text-ink-soft">
              Dusting off the ledger...
            </li>
          )}
          {days?.length === 0 && (
            <li className="py-6 text-center text-ink-soft">
              No past maps yet. Come back tomorrow.
            </li>
          )}
          {days?.map((d) => (
            <li key={d.abs}>
              <button
                className="flex w-full items-center gap-2 rounded-2xl px-2 py-2 text-left hover:bg-cream-2"
                onClick={() => onPick(d.abs)}
              >
                <span className="flex-1 truncate text-[15px] font-extrabold">
                  {d.title}
                </span>
                {d.stars ? (
                  <Stars n={d.stars} size={14} />
                ) : (
                  <span className="text-[12px] font-extrabold text-ink-soft">
                    not played
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </Modal>
  );
};

export const MenuModal = (p: {
  onClose: () => void;
  onHowTo: () => void;
  onArchive: () => void;
  onLeaderboard: () => void;
  onBuild: () => void;
}) => (
  <Modal onClose={p.onClose} label="Menu">
    <div className="card p-4">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-2xl font-semibold">Tall Order</h2>
        <button
          className="grid h-9 w-9 place-items-center rounded-full hover:bg-cream-2"
          onClick={p.onClose}
          aria-label="Close"
        >
          <Icon.Close />
        </button>
      </div>
      <div className="mt-2">
        <RulesList
          extra={['fragile', 'bird', 'mud']}
          extraLabel="Some days add one twist"
        />
      </div>
      <p className="mt-2 text-center text-[12.5px] font-semibold text-ink-soft">
        Score = crate points × 100 + spare steps × 5
      </p>
      <div className="mt-4 grid gap-2">
        <button className="btn btn-sun h-12" onClick={p.onHowTo}>
          Play the tutorial
        </button>
        <div className="grid grid-cols-2 gap-2">
          <button
            className="btn btn-paper flex h-12 items-center justify-center gap-2"
            onClick={p.onLeaderboard}
          >
            <Icon.Trophy /> Leaderboard
          </button>
          <button
            className="btn btn-paper flex h-12 items-center justify-center gap-2"
            onClick={p.onArchive}
          >
            <Icon.Calendar /> Archive
          </button>
        </div>
        <button className="btn btn-leaf h-12" onClick={p.onBuild}>
          Make a map
        </button>
      </div>
      <p className="mt-3 text-center text-[11px] font-semibold text-ink-soft">
        3D models: Kenney & Quaternius (CC0)
      </p>
    </div>
  </Modal>
);
