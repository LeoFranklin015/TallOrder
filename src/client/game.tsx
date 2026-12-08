import './index.css';

import { StrictMode, useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { canRunAsUser, navigateTo, showLoginPrompt } from '@devvit/web/client';
import type { DayPayload, InitResponse } from '../shared/api';
import { haulOf, Level, scoreOf, type LevelSpec } from '../shared/engine';
import { api } from './game/api';
import { GameScreen, type FinishInfo } from './game/GameScreen';
import {
  ArchiveModal,
  Dialog,
  EndCard,
  LeaderboardModal,
  MenuModal,
  PracticeCard,
  TwistCard,
  type EndData,
} from './game/cards';
import { Toast } from './game/ui';
import { TruckIcon } from './game/TruckIcon';
import { Builder } from './game/Builder';

type Phase =
  | { k: 'loading' }
  | { k: 'error'; msg: string }
  | { k: 'warmup'; i: 0 | 1 }
  | { k: 'twist' }
  | { k: 'play' }
  | { k: 'end' }
  | { k: 'practice' }
  | { k: 'build'; back: Phase };

const TUT_KEY = 'tallorder-tutorial';
const WARMUP_CAPTION = [
  'Drive under the bridge, load the crate, then drive back home.',
  'The bridge takes max 1 crate. Bring the gold 5 home.',
];

const Caption = ({ text, sub }: { text: string; sub?: string }) => (
  <div
    key={text}
    className="pointer-events-none max-w-[560px] text-center fade-in"
  >
    <p className="inline-block rounded-2xl border-2 border-ink bg-paper px-4 py-1.5 font-display text-[16px] font-semibold leading-tight shadow-[0_3px_0_#3b2f2a]">
      {text}
    </p>
    {sub && (
      <p className="mt-1 text-[12px] font-extrabold uppercase tracking-wider text-ink">
        {sub}
      </p>
    )}
  </div>
);

export const App = () => {
  const [phase, setPhase] = useState<Phase>({ k: 'loading' });
  const [init, setInit] = useState<InitResponse | null>(null);
  const [day, setDay] = useState<DayPayload | null>(null);
  const [end, setEnd] = useState<EndData | null>(null);
  const [practice, setPractice] = useState<{
    haul: number;
    score: number;
  } | null>(null);
  const [modal, setModal] = useState<'menu' | 'lb' | 'archive' | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [warmupMsg, setWarmupMsg] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState(0);
  const [shared, setShared] = useState(false);
  const [joined, setJoined] = useState(false);
  const [peek, setPeek] = useState(false);
  const [canJoin, setCanJoin] = useState(true);
  const [pending, setPending] = useState<FinishInfo | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const say = useCallback((t: string) => {
    setToast(t);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2200);
  }, []);

  const apply = useCallback((r: InitResponse, abs?: number) => {
    setInit(r);
    setDay(r.day);
    setShared(r.you.shared);
    setJoined(r.you.joined);
    setCanJoin(r.you.canJoin);
    setPeek(false);
    setPractice(null);
    if (r.you.official && r.you.reveal) {
      setEnd({
        result: r.you.official,
        reveal: r.you.reveal,
        farmerLine: r.you.farmerLine ?? 'Same time tomorrow?',
        percentile: r.you.percentile,
        stats: r.stats,
        streak: r.you.streak,
        official: false,
      });
      setPhase({ k: 'end' });
      return;
    }
    setEnd(null);
    const seen = r.you.seenTutorial || localStorage.getItem(TUT_KEY) === '1';
    setPhase(seen || abs ? { k: 'twist' } : { k: 'warmup', i: 0 });
  }, []);
  const fail = useCallback(
    () =>
      setPhase({ k: 'error', msg: "Couldn't reach the market. Try again." }),
    []
  );

  const load = useCallback(
    (abs?: number) =>
      api
        .init(abs)
        .then((r) => apply(r, abs))
        .catch(fail),
    [apply, fail]
  );

  useEffect(() => {
    api
      .init()
      .then((r) => apply(r))
      .catch(fail);
  }, [apply, fail]);

  const finishTutorial = () => {
    localStorage.setItem(TUT_KEY, '1');
    void api.tutorialSeen().catch(() => undefined);
    setPhase({ k: 'twist' });
  };

  const submit = useCallback(
    async (f: FinishInfo) => {
      if (!day || !init) return;
      setPending(null);
      try {
        const r = await api.finish({ abs: day.abs, route: f.route });
        const guestFirst = !init.you.loggedIn && day.isToday && !end;
        if (r.official || guestFirst) {
          setEnd({
            result: r.result,
            reveal: r.reveal,
            farmerLine: r.farmerLine,
            percentile: r.percentile,
            stats: r.stats,
            streak: r.streak,
            official: true,
          });
          setPhase({ k: 'end' });
        } else {
          if (!end)
            setEnd({
              result: r.result,
              reveal: r.reveal,
              farmerLine: r.farmerLine,
              percentile: null,
              stats: r.stats,
              streak: r.streak,
              official: false,
            });
          setPractice({ haul: r.result.haul, score: r.result.score });
        }
      } catch {
        setPending(f);
      }
    },
    [day, init, end]
  );

  const onFinish = (f: FinishInfo) => {
    if (!day) return;
    if (phase.k === 'warmup' && init) {
      const spec = init.warmups[phase.i];
      if (!spec) return;
      const haul = haulOf(new Level(spec), f.state.stack);
      if (phase.i === 1 && !f.state.stack.includes('mayor')) {
        setWarmupMsg(
          f.state.stack.length
            ? 'The bridge knocked the 5 off. Tap Restart and load only the 5.'
            : 'Bring the gold 5 home. Tap Restart to try again.'
        );
        return;
      }
      setWarmupMsg(haul > 0 ? 'Nice hauling!' : 'Home!');
      setTimeout(() => {
        setWarmupMsg(null);
        if (phase.i === 0) setPhase({ k: 'warmup', i: 1 });
        else finishTutorial();
      }, 1100);
      return;
    }
    if (phase.k === 'practice' && !day.isToday) {
      // archived maps: score locally, never sent as official
      setPractice({
        haul: f.state.stack.length
          ? haulOf(new Level(day.level), f.state.stack)
          : 0,
        score: scoreOf(
          haulOf(new Level(day.level), f.state.stack),
          f.state.daylight
        ),
      });
      return;
    }
    if (phase.k === 'practice') {
      const lv = new Level(day.level);
      const h = haulOf(lv, f.state.stack);
      setPractice({ haul: h, score: scoreOf(h, f.state.daylight) });
      return;
    }
    void submit(f);
  };

  // Reddit asks the player to allow acting on their behalf; this needs the real click event.
  const allowed = (e: MouseEvent) => canRunAsUser(e).catch(() => true);

  const share = async (e: MouseEvent) => {
    if (!(await allowed(e)))
      return say('Allow Tall Order to comment for you first.');
    try {
      const r = await api.share();
      if (r.ok) {
        setShared(true);
        say('Posted to the comments.');
      } else say(r.error);
    } catch {
      say("Couldn't reach the market. Try again.");
    }
  };

  const join = async (e: MouseEvent) => {
    if (!(await allowed(e)))
      return say('Allow Tall Order to join for you first.');
    try {
      const r = await api.join();
      if (r.ok) {
        setJoined(true);
        say('Joined. See you tomorrow.');
      } else {
        if (r.pending) setCanJoin(false);
        say(r.error);
      }
    } catch {
      say("Couldn't join. Try again.");
    }
  };

  const goToday =
    day && !day.isToday && day.todayPostId
      ? () =>
          navigateTo(
            `https://www.reddit.com/comments/${day.todayPostId?.replace(/^t3_/, '')}`
          )
      : null;

  if (phase.k === 'loading' || !init || !day) {
    return (
      <div className="grid h-full place-items-center paper-grain">
        {phase.k === 'error' ? (
          <div className="text-center">
            <p className="font-display text-xl font-semibold">{phase.msg}</p>
            <button
              className="btn btn-sun mt-4 px-6 py-3"
              onClick={() => {
                setPhase({ k: 'loading' });
                void load();
              }}
            >
              Retry
            </button>
          </div>
        ) : (
          <div className="text-center">
            <div className="trot">
              <TruckIcon size={72} />
            </div>
            <p className="mt-3 font-display text-lg font-medium">
              Loading the truck...
            </p>
          </div>
        )}
      </div>
    );
  }

  if (phase.k === 'build')
    return (
      <div className="relative h-full overflow-hidden">
        <Builder
          loggedIn={init.you.loggedIn}
          onClose={() => setPhase(phase.back)}
        />
      </div>
    );

  const openBuilder = () => {
    setModal(null);
    setPhase({ k: 'build', back: phase });
  };

  let spec: LevelSpec = day.level;
  let title = day.title;
  let label: string | null = null;
  let captionEl = null;
  let cornerEl = null;
  if (phase.k === 'warmup') {
    const i = phase.i;
    spec = init.warmups[i] ?? day.level;
    title = `Tutorial ${i + 1}/2`;
    label = `TUTORIAL ${i + 1}/2`;
    captionEl = <Caption text={warmupMsg ?? WARMUP_CAPTION[i] ?? ''} />;
    cornerEl = (
      <button
        className="absolute bottom-3 right-3 z-20 rounded-full border-2 border-ink bg-paper px-4 py-1 text-sm font-extrabold"
        onClick={finishTutorial}
      >
        Skip
      </button>
    );
  } else if (phase.k === 'practice') {
    label = day.isToday ? 'Practice' : 'Practice · old map';
  }
  if (phase.k === 'end' && end && peek) {
    cornerEl = (
      <button
        className="absolute bottom-3 right-3 z-20 rounded-full border-2 border-ink bg-paper px-4 py-1 text-sm font-extrabold"
        onClick={() => setPeek(false)}
      >
        Show result
      </button>
    );
  }

  const overlay = (() => {
    if (phase.k === 'twist')
      return (
        <TwistCard
          day={day}
          onGo={() => setPhase(end ? { k: 'practice' } : { k: 'play' })}
          onToday={goToday}
        />
      );
    if (phase.k === 'end' && end && !peek)
      return (
        <EndCard
          day={day}
          data={end}
          loggedIn={init.you.loggedIn}
          stack={null}
          shared={shared}
          subreddit={init.subreddit}
          joined={joined}
          canJoin={canJoin}
          onJoin={(e) => void join(e.nativeEvent)}
          onClose={() => setPeek(true)}
          onShare={(e) => void share(e.nativeEvent)}
          onLeaderboard={() => setModal('lb')}
          onPractice={() => {
            setPractice(null);
            setResetKey((k) => k + 1);
            setPhase({ k: 'practice' });
          }}
          onLogin={() => showLoginPrompt()}
          onBuild={openBuilder}
        />
      );
    if (practice)
      return (
        <PracticeCard
          haul={practice.haul}
          best={end?.reveal.bestHaul ?? null}
          score={practice.score}
          onAgain={() => {
            setPractice(null);
            setResetKey((k) => k + 1);
          }}
          onBack={() => {
            setPractice(null);
            if (end && day.isToday) setPhase({ k: 'end' });
            else void load();
          }}
        />
      );
    if (pending)
      return (
        <Dialog label="Connection problem">
          <p className="font-display text-lg font-semibold">
            Couldn't reach the market. Try again.
          </p>
          <button
            className="btn btn-sun mt-3 px-6 py-2"
            onClick={() => void submit(pending)}
          >
            Retry
          </button>
        </Dialog>
      );
    return null;
  })();

  return (
    <div className="relative h-full overflow-hidden paper-grain">
      <GameScreen
        spec={spec}
        title={title}
        label={label}
        best={end && phase.k !== 'warmup' ? end.reveal.bestHaul : null}
        onFinish={onFinish}
        onBack={
          phase.k === 'practice' && end
            ? () => setPhase({ k: 'end' })
            : !day.isToday && phase.k === 'practice'
              ? () => void load()
              : null
        }
        onHelp={() => setModal('menu')}
        locked={
          phase.k === 'twist' || phase.k === 'end' || !!practice || !!pending
        }
        overlay={overlay}
        caption={captionEl}
        corner={cornerEl}
        resetKey={resetKey + (phase.k === 'warmup' ? phase.i * 1000 : 0)}
      />
      {modal === 'menu' && (
        <MenuModal
          onClose={() => setModal(null)}
          onHowTo={() => {
            setModal(null);
            setWarmupMsg(null);
            setPhase({ k: 'warmup', i: 0 });
          }}
          onArchive={() => setModal('archive')}
          onLeaderboard={() => setModal('lb')}
          onBuild={openBuilder}
        />
      )}
      {modal === 'lb' && (
        <LeaderboardModal abs={day.abs} onClose={() => setModal(null)} />
      )}
      {modal === 'archive' && (
        <ArchiveModal
          onClose={() => setModal(null)}
          onPick={(abs) => {
            setModal(null);
            setPhase({ k: 'loading' });
            void load(abs).then(() => setPhase({ k: 'practice' }));
          }}
        />
      )}
      <Toast text={toast} />
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
