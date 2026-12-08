import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  clearance,
  DIR_LIST,
  DIRS,
  haulOf,
  Level,
  startState,
  step,
  type Dir,
  type GameEvent,
  type LevelSpec,
  type State,
} from '../../shared/engine';
import { itemName } from '../../shared/daily';

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

/** One short tip about what's next to the truck, so the rules explain themselves on the board. */
const coachFor = (lv: Level, s: State, moves: number): string | null => {
  if (s.over) return null;
  if (moves === 0)
    return 'Tap a glowing arrow to drive. Drive onto crates to pick them up.';
  const tips: string[] = [];
  for (const d of DIR_LIST) {
    const [dx, dy] = DIRS[d];
    const nx = s.x + dx;
    const ny = s.y + dy;
    if (nx < 0 || ny < 0 || nx >= lv.W || ny >= lv.H) continue;
    const t = lv.tile(nx, ny);
    const c = clearance(t);
    if (c !== null && s.stack.length > c) {
      const what = t[0] === 'B' ? 'Bridge' : 'Branch';
      tips.unshift(
        `${what}: max ${crates(c)}. You have ${crates(s.stack.length)}, so the red ${s.stack.length - c === 1 ? 'one falls' : 'ones fall'} off.`
      );
    }
    const bird = lv.birdAt.get(`${nx},${ny}`);
    if (bird !== undefined && (s.birdsLeft >> bird) & 1 && s.stack.length > 0)
      tips.push('A bird! Drive onto it and it steals your top crate.');
    if (t === 'M') tips.push('Mud costs 2 steps.');
  }
  if (
    lv.spec.rules.gooseOnTop &&
    s.stack[s.stack.length - 1] === 'goose' &&
    s.itemsLeft !== 0
  )
    tips.push('Red crate on top: driving onto another crate breaks it.');
  const [hx, hy] = lv.home;
  const toHome = Math.abs(s.x - hx) + Math.abs(s.y - hy);
  if (s.stack.length > 0 && s.daylight - toHome <= 2)
    tips.push(`Home is at least ${plural(toHome, 'step')} away. Head back!`);
  return tips[0] ?? null;
};
import { VillageScene } from './scene';
import { crateCss, crates, isFragile } from './crates';
import { Icon } from './ui';
import { TruckIcon } from './TruckIcon';
import { isMuted, setMuted, sfx } from './audio';

export type FinishInfo = {
  route: string;
  state: State;
  lost: { bonk: number; bird: number; honk: number };
};

type Props = {
  spec: LevelSpec;
  title: string;
  label?: string | null;
  best?: number | null;
  onFinish: (f: FinishInfo) => void;
  onBack?: (() => void) | null;
  onHelp?: () => void;
  autoplay?: {
    route: string;
    stepMs: number;
    /** Extra pause after the caption for step i shows. */
    pauseAt?: Record<number, number>;
    onStep?: (i: number) => void;
    onDone?: () => void;
  } | null;
  locked?: boolean;
  overlay?: ReactNode;
  caption?: ReactNode;
  /** Small control pinned inside the board, e.g. Skip. */
  corner?: ReactNode;
  resetKey?: number;
};

const DIR_NAME: Record<Dir, string> = {
  U: 'up',
  D: 'down',
  L: 'left',
  R: 'right',
};

const crateName = (lv: Level, id: string): string =>
  isFragile(id) ? 'the fragile crate' : `a ${lv.value(id)} crate`;

const describe = (lv: Level, s: State, events: GameEvent[]): string => {
  const parts: string[] = [];
  for (const e of events) {
    if (e.t === 'pick')
      parts.push(
        `Picked up ${crateName(lv, e.item)}. Haul ${haulOf(lv, s.stack)}.`
      );
    else if (e.t === 'bonk')
      parts.push(
        `Bonk! ${lv.tile(s.x, s.y).startsWith('T') ? 'A branch' : 'The bridge'} knocked off ${e.items.map((i) => crateName(lv, i)).join(' and ')}.`
      );
    else if (e.t === 'bird')
      parts.push(`A bird stole ${crateName(lv, e.item)}!`);
    else if (e.t === 'honk')
      parts.push(
        `Nothing goes on a fragile crate. ${crateName(lv, e.item)} stays behind.`
      );
    else if (e.t === 'mud') parts.push('Squelch. Mud costs 2 steps.');
    else if (e.t === 'home') parts.push(`Home! Haul ${e.haul}.`);
    else if (e.t === 'sunset') parts.push('The sun set before you got home.');
  }
  if (!parts.length) parts.push(`${s.daylight} steps left.`);
  return parts.join(' ');
};

const sky = (f: number): string => {
  if (f > 0.4)
    return 'linear-gradient(180deg,#bfe3ef 0%,#e9f1df 55%,#fcefd6 100%)';
  if (f > 0.15)
    return 'linear-gradient(180deg,#ffc89a 0%,#fde0b8 55%,#fcefd6 100%)';
  if (f > 0)
    return 'linear-gradient(180deg,#f59e7a 0%,#f9c9a0 55%,#f4dcc0 100%)';
  return 'linear-gradient(180deg,#5d6aa8 0%,#a593b4 60%,#d8bfae 100%)';
};

const useSize = () => {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const ro = useRef<ResizeObserver | null>(null);
  const ref = useCallback((el: HTMLDivElement | null) => {
    ro.current?.disconnect();
    if (!el) return;
    ro.current = new ResizeObserver(() =>
      setSize({ w: el.clientWidth, h: el.clientHeight })
    );
    ro.current.observe(el);
  }, []);
  return [ref, size] as const;
};

const Legend = ({ fragile }: { fragile: boolean }) => (
  <div className="flex min-w-0 flex-1 flex-col gap-1.5 rounded-xl border-2 border-ink bg-paper/70 p-2 text-[12px] font-bold leading-snug text-ink-soft">
    <span className="text-[10px] font-extrabold uppercase tracking-wide">
      Crate points
    </span>
    <div className="grid grid-cols-3 gap-1">
      {[1, 2, 3, 4, 5].map((v) => (
        <span
          key={v}
          className="grid h-7 place-items-center rounded-md border-2 border-[#6b4a2b] font-display text-[14px] font-semibold text-ink"
          style={{ background: crateCss(v, false) }}
        >
          {v}
        </span>
      ))}
      {fragile && (
        <span
          className="grid h-7 place-items-center rounded-md border-2 border-[#6b4a2b] text-[9px] font-extrabold text-white"
          style={{ background: crateCss(3, true) }}
        >
          FRAGILE
        </span>
      )}
    </div>
    <p className="mt-auto">
      <b className="text-ink">Score</b> = crate points × 100 + spare steps × 5.
      Low bars knock off crates above their max.
    </p>
  </div>
);

export const GameScreen = (p: Props) => {
  const lv = useMemo(() => new Level(p.spec), [p.spec]);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<VillageScene | null>(null);
  const [readyKey, setReadyKey] = useState<string | null>(null);
  const loadKey = `${p.spec.id}:${p.resetKey ?? 0}`;
  const ready = readyKey === loadKey;
  const [hist, setHist] = useState<State[]>(() => [startState(lv)]);
  const histRef = useRef(hist);
  const routeRef = useRef('');
  const lostRef = useRef({ bonk: 0, bird: 0, honk: 0 });
  const lostHist = useRef<{ bonk: number; bird: number; honk: number }[]>([]);
  const busy = useRef(false);
  const moveRef = useRef<(d: Dir) => void>(() => undefined);
  const queued = useRef<Dir | null>(null);
  const [status, setStatus] = useState('');
  const [hint, setHint] = useState<string | null>(null);
  const [confirmRestart, setConfirmRestart] = useState(false);
  const [muted, setMutedState] = useState(isMuted());
  const [shake, setShake] = useState(0);
  const [boardAr, setBoardAr] = useState(1.1);
  const [rootRef, root] = useSize();
  const [areaRef, area] = useSize();
  const warned = useRef(false);
  const s = hist[hist.length - 1] ?? startState(lv);
  const propsRef = useRef(p);
  useLayoutEffect(() => {
    propsRef.current = p;
  });

  const commit = (h: State[]) => {
    histRef.current = h;
    setHist(h);
  };

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const scene = new VillageScene(c, {
      onAspect: (ar) =>
        setBoardAr((cur) => (Math.abs(cur - ar) > 0.02 ? ar : cur)),
      onTap: (x, y) => {
        const cur = histRef.current[histRef.current.length - 1];
        if (!cur) return;
        const d = DIR_LIST.find(
          (k) => cur.x + DIRS[k][0] === x && cur.y + DIRS[k][1] === y
        );
        if (d) moveRef.current(d);
      },
      onSwipe: (d) => moveRef.current(d),
    });
    sceneRef.current = scene;
    return () => {
      scene.dispose();
      sceneRef.current = null;
    };
  }, []);

  useEffect(() => {
    const start = startState(lv);
    routeRef.current = '';
    lostRef.current = { bonk: 0, bird: 0, honk: 0 };
    lostHist.current = [];
    queued.current = null;
    busy.current = false;
    const scene = sceneRef.current;
    if (!scene) return;
    let live = true;
    void scene.setLevel(lv, start).then(() => {
      if (!live) return;
      scene.setDaylight(1);
      commit([start]);
      setStatus(
        `${lv.spec.title}. ${start.daylight} daylight. Use the arrows or swipe to move.`
      );
      setReadyKey(loadKey);
    });
    return () => {
      live = false;
    };
  }, [lv, loadKey]);

  const move = useCallback(
    async (d: Dir) => {
      const props = propsRef.current;
      const scene = sceneRef.current;
      if (!scene || !ready) return;
      if (busy.current) {
        queued.current = d;
        return;
      }
      const cur = histRef.current[histRef.current.length - 1];
      if (!cur || cur.over) return;
      const r = step(lv, cur, d);
      if (!r) {
        scene.bump(d);
        setShake((n) => n + 1);
        const [dx, dy] = DIRS[d];
        const t = lv.tile(cur.x + dx, cur.y + dy);
        if (t === 'M' && cur.daylight < 2)
          setHint('Not enough steps left for mud.');
        else if (!warned.current) setHint("Can't go there.");
        warned.current = true;
        return;
      }
      busy.current = true;
      routeRef.current += d;
      const lost = { ...lostRef.current };
      for (const e of r.events) {
        if (e.t === 'bonk') lost.bonk += e.items.length;
        if (e.t === 'bird') lost.bird++;
        if (e.t === 'honk') lost.honk++;
      }
      lostHist.current.push(lostRef.current);
      lostRef.current = lost;
      commit([...histRef.current, r.state]);
      setStatus(describe(lv, r.state, r.events));
      setHint(null);
      scene.setDaylight(r.state.daylight / lv.spec.steps);
      await scene.play(cur, r);
      busy.current = false;
      if (r.state.over === 'home') {
        props.onFinish({
          route: routeRef.current,
          state: r.state,
          lost: lostRef.current,
        });
        return;
      }
      const q = queued.current;
      queued.current = null;
      if (q && !props.autoplay) void moveRef.current(q);
    },
    [lv, ready]
  );
  useLayoutEffect(() => {
    moveRef.current = (d: Dir) => {
      if (propsRef.current.locked || propsRef.current.autoplay) return;
      void move(d);
    };
  }, [move]);

  const undo = useCallback(() => {
    const h = histRef.current;
    if (h.length < 2 || p.locked) return;
    queued.current = null;
    const next = h.slice(0, -1);
    const prev = next[next.length - 1];
    if (!prev) return;
    busy.current = false;
    routeRef.current = routeRef.current.slice(0, -1);
    lostRef.current = lostHist.current.pop() ?? { bonk: 0, bird: 0, honk: 0 };
    commit(next);
    sfx.tap();
    setStatus(`Undo. ${prev.daylight} steps left.`);
    void sceneRef.current?.snap(prev);
    sceneRef.current?.setDaylight(prev.daylight / lv.spec.steps);
  }, [lv, p.locked]);

  const restart = useCallback(
    (force = false) => {
      if (p.locked) return;
      if (!force && histRef.current.length - 1 > 5) {
        setConfirmRestart(true);
        return;
      }
      setConfirmRestart(false);
      queued.current = null;
      busy.current = false;
      const start = startState(lv);
      routeRef.current = '';
      lostRef.current = { bonk: 0, bird: 0, honk: 0 };
      lostHist.current = [];
      commit([start]);
      sfx.tap();
      setStatus(`Started over. ${start.daylight} daylight.`);
      void sceneRef.current?.snap(start);
      sceneRef.current?.setDaylight(1);
    },
    [lv, p.locked]
  );

  // keyboard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest('[role=dialog]'))
        return;
      const map: Record<string, Dir> = {
        ArrowUp: 'U',
        ArrowDown: 'D',
        ArrowLeft: 'L',
        ArrowRight: 'R',
        w: 'U',
        s: 'D',
        a: 'L',
        d: 'R',
        W: 'U',
        S: 'D',
        A: 'L',
        D: 'R',
      };
      const d = map[e.key];
      if (d) {
        e.preventDefault();
        moveRef.current(d);
      } else if (e.key === 'z' || e.key === 'u' || e.key === 'Backspace')
        undo();
      else if (e.key === 'r') restart();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, restart]);

  // scripted demo (tutorial)
  useEffect(() => {
    const auto = propsRef.current.autoplay;
    if (!auto || !ready) return;
    let i = 0;
    let live = true;
    const tick = async () => {
      if (!live) return;
      const d = auto.route[i];
      if (!d || (d !== 'U' && d !== 'D' && d !== 'L' && d !== 'R')) {
        auto.onDone?.();
        return;
      }
      auto.onStep?.(i);
      await new Promise((ok) => setTimeout(ok, 380 + (auto.pauseAt?.[i] ?? 0)));
      if (!live) return;
      await move(d);
      i++;
      setTimeout(() => void tick(), auto.stepMs);
    };
    const t = setTimeout(() => void tick(), 700);
    return () => {
      live = false;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, p.autoplay?.route]);

  useEffect(() => {
    if (!hint) return;
    const t = setTimeout(() => setHint(null), 1600);
    return () => clearTimeout(t);
  }, [hint]);

  useEffect(() => {
    sceneRef.current?.refit();
  }, [p.overlay]);

  // Side panel width is whatever the board leaves over once it fills the height.
  const sideFor = (tipH: number) =>
    root.w - (root.h - 60 - tipH) * boardAr - 22;
  const slim = sideFor(0) < 250;
  const side = sideFor(slim ? 58 : 0);
  const wide = root.w >= 600 && side >= 150;
  const sideW = Math.round(Math.min(300, Math.max(150, side)));
  const short = root.h < 560;
  const boardSize = (() => {
    if (!area.w || !area.h) return null;
    const w = Math.min(area.w, area.h * boardAr);
    return { w: Math.floor(w), h: Math.floor(Math.min(area.h, w / boardAr)) };
  })();
  const f = s.daylight / lv.spec.steps;
  const haul = haulOf(lv, s.stack);
  const low = s.daylight <= 3 && !s.over;
  const controlsOff = !!p.locked || !!p.autoplay || !ready;
  const coach = coachFor(lv, s, hist.length - 1);
  const cutoff = (() => {
    let c: number | null = null;
    for (const d of DIR_LIST) {
      const k = clearance(lv.tile(s.x + DIRS[d][0], s.y + DIRS[d][1]));
      if (k !== null && s.stack.length > k && (c === null || k < c)) c = k;
    }
    return s.over ? null : c;
  })();

  useEffect(() => {
    sceneRef.current?.setMarkers(!controlsOff);
  }, [controlsOff]);

  return (
    <div ref={rootRef} className="relative flex h-full w-full flex-col">
      {/* top bar */}
      <div className="flex h-12 shrink-0 items-center gap-2 px-3">
        {p.onBack ? (
          <button
            className="grid h-9 w-9 place-items-center rounded-full hover:bg-cream-2"
            onClick={p.onBack}
            aria-label="Back"
          >
            <Icon.Back />
          </button>
        ) : (
          <span className="w-1" />
        )}
        <h1 className="min-w-0 flex-1 truncate font-display text-[17px] font-semibold">
          {p.title}
        </h1>
        {p.label && (
          <span className="shrink-0 rounded-full border-2 border-ink bg-sun px-2 py-0.5 text-[11px] font-extrabold">
            {p.label}
          </span>
        )}
        {p.onHelp && (
          <button
            className="grid h-9 w-9 place-items-center rounded-full hover:bg-cream-2"
            onClick={p.onHelp}
            aria-label="Menu and help"
          >
            <Icon.Help />
          </button>
        )}
        <button
          className="grid h-9 w-9 place-items-center rounded-full hover:bg-cream-2"
          onClick={() => {
            setMuted(!muted);
            setMutedState(!muted);
          }}
          aria-label={muted ? 'Turn sound on' : 'Turn sound off'}
        >
          <Icon.Sound on={!muted} />
        </button>
      </div>

      <div
        className="mx-auto grid min-h-0 w-full flex-1 gap-1.5 px-2"
        style={
          wide
            ? {
                gridTemplateColumns: `minmax(0,1fr) ${sideW}px`,
                gridTemplateRows: slim
                  ? 'auto auto minmax(0,1fr) auto'
                  : 'auto auto minmax(0,1fr) auto',
                gridTemplateAreas: slim
                  ? '"tip tip" "board steps" "board tower" "board controls"'
                  : '"board steps" "board tip" "board tower" "board controls"',
                maxWidth: area.h ? area.h * boardAr + sideW + 22 : undefined,
                paddingBottom: 'max(8px, env(safe-area-inset-bottom))',
              }
            : {
                gridTemplateColumns: 'minmax(0,1fr)',
                gridTemplateRows: 'auto auto minmax(0,1fr) auto auto',
                gridTemplateAreas: '"steps" "tip" "board" "tower" "controls"',
              }
        }
      >
        {/* steps: the day's budget, always in view */}
        <div
          style={{ gridArea: 'steps' }}
          aria-label={`${s.daylight} steps left`}
        >
          {wide ? (
            <div
              className={`rounded-2xl border-2 border-ink bg-paper px-3 ${short || slim ? 'py-1' : 'py-2'}`}
            >
              <div className="flex items-baseline justify-between">
                <span className="text-[11px] font-extrabold uppercase tracking-wide text-ink-soft">
                  Steps left
                </span>
                <span className="text-[11px] font-extrabold text-ink-soft">
                  of {lv.spec.steps}
                </span>
              </div>
              <div className="flex items-center gap-2">
                {s.daylight > 0 ? (
                  <Icon.Sun size={30} className={low ? 'pulse-warn' : ''} />
                ) : (
                  <Icon.Moon size={28} />
                )}
                <span
                  className={`font-display ${short || slim ? 'text-[30px]' : 'text-[40px]'} font-semibold leading-none tabular-nums ${low ? 'text-berry pulse-warn' : ''}`}
                >
                  {s.daylight}
                </span>
              </div>
              <div className="mt-1.5 h-2.5 overflow-hidden rounded-full border-2 border-ink bg-cream-2">
                <div
                  className={`h-full transition-[width] duration-300 ${low ? 'bg-berry' : 'bg-sun'}`}
                  style={{ width: `${f * 100}%` }}
                />
              </div>
            </div>
          ) : (
            <div className="relative h-10">
              <div className="absolute inset-y-0 left-0 right-[124px]">
                <svg
                  className="absolute inset-0 h-full w-full"
                  viewBox="0 0 100 36"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <path
                    d="M2 32 Q50 2 98 32"
                    fill="none"
                    stroke="#e5cfa6"
                    strokeWidth="3"
                    strokeDasharray="1 5"
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                  />
                  <path
                    d="M0 33 H100"
                    stroke="#3b2f2a"
                    strokeWidth="2"
                    vectorEffect="non-scaling-stroke"
                  />
                </svg>
                {(() => {
                  const t = 1 - f;
                  const x = 2 + 96 * t;
                  const y = 32 - 30 * 4 * t * (1 - t) * 0.95;
                  return (
                    <span
                      className="absolute -translate-x-1/2 -translate-y-1/2 transition-all duration-300"
                      style={{ left: `${x}%`, top: `${(y / 36) * 100}%` }}
                    >
                      {s.daylight > 0 ? (
                        <Icon.Sun
                          size={26}
                          className={low ? 'pulse-warn' : ''}
                        />
                      ) : (
                        <Icon.Moon size={24} />
                      )}
                    </span>
                  );
                })()}
              </div>
              <div
                className={`absolute right-0 top-0.5 flex items-baseline gap-1 rounded-xl border-2 border-ink bg-paper px-2 py-0.5 ${low ? 'text-berry' : ''}`}
              >
                <span
                  className={`font-display text-[22px] font-semibold leading-none tabular-nums ${low ? 'inline-block pulse-warn' : ''}`}
                >
                  {s.daylight}
                </span>
                <span className="text-[11px] font-extrabold uppercase">
                  {s.daylight === 1 ? 'step left' : 'steps left'}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* tip row: never covers the board */}
        <div
          style={{ gridArea: 'tip' }}
          className={`flex items-center justify-center ${wide && slim ? 'h-[52px]' : wide ? (short ? 'min-h-[52px]' : 'min-h-[76px]') : p.caption ? 'h-[68px]' : 'h-11'}`}
          aria-live="polite"
        >
          {p.caption && !hint ? (
            p.caption
          ) : hint ? (
            <span
              key={shake}
              className="rounded-full border-2 border-berry bg-[#ffd9d6] px-3 py-1 text-[14px] font-extrabold shake-x"
            >
              {hint}
            </span>
          ) : coach && !controlsOff ? (
            <span
              key={coach}
              className="rounded-2xl border-2 border-ink bg-paper px-3 py-1 text-center text-[13.5px] font-extrabold leading-tight shadow-[0_2px_0_#3b2f2a] fade-in"
            >
              {coach}
            </span>
          ) : null}
        </div>

        {/* board, sized to the map so no empty field shows around it */}
        <div
          ref={areaRef}
          style={{ gridArea: 'board' }}
          className="relative grid min-h-0 min-w-0 place-items-center"
        >
          <div
            className="relative overflow-hidden rounded-[22px] border-[2.5px] border-ink transition-[background] duration-700"
            style={{
              background: sky(f),
              width: boardSize ? boardSize.w : '100%',
              height: boardSize ? boardSize.h : '100%',
            }}
          >
            <canvas
              ref={canvasRef}
              className={`absolute inset-0 h-full w-full touch-none ${shake ? '' : ''}`}
              aria-label="Village board"
              role="img"
            />
            {!ready && (
              <div className="absolute inset-0 grid place-items-center">
                <div className="text-center">
                  <div className="trot">
                    <TruckIcon size={60} />
                  </div>
                  <p className="mt-2 font-display font-medium">
                    Loading the truck...
                  </p>
                </div>
              </div>
            )}
            {p.corner}
            {s.over === 'sunset' && (
              <div className="absolute inset-x-3 bottom-3 card p-3 text-center fade-in">
                <p className="font-display text-lg font-semibold">
                  The sun set before you got home.
                </p>
                <div className="mt-2 flex justify-center gap-2">
                  <button className="btn btn-sun px-5 py-2" onClick={undo}>
                    Undo
                  </button>
                  <button
                    className="btn btn-paper px-5 py-2"
                    onClick={() => restart(true)}
                  >
                    Start over
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        <div
          style={{ gridArea: 'tower' }}
          className={
            wide ? `flex min-h-0 gap-2 ${slim ? 'justify-center' : ''}` : 'flex'
          }
        >
          <Tower
            row={!wide}
            stack={s.stack}
            cutoff={cutoff}
            value={(id) => lv.value(id)}
            haul={haul}
            best={p.best ?? null}
          />
          {wide && !short && !slim && (
            <Legend fragile={p.spec.rules.gooseOnTop} />
          )}
        </div>

        {/* controls */}
        <div
          style={{
            gridArea: 'controls',
            paddingBottom: wide
              ? undefined
              : 'max(8px, env(safe-area-inset-bottom))',
          }}
          className={`grid items-center gap-2 pt-1 ${wide && slim ? 'grid-cols-2 justify-items-stretch' : 'grid-cols-[1fr_auto_1fr]'}`}
        >
          <button
            className={`btn btn-paper flex h-10 items-center justify-center gap-1.5 px-3 text-[14px] ${wide && slim ? 'row-start-2 px-1' : 'justify-self-start'}`}
            onClick={undo}
            disabled={controlsOff || hist.length < 2}
          >
            <Icon.Undo size={18} /> Undo
          </button>
          <div
            className={`grid grid-cols-3 grid-rows-2 gap-1 ${wide && slim ? 'col-span-2 row-start-1 justify-self-center' : ''}`}
          >
            {(['U', 'L', 'D', 'R'] as const).map((d) => (
              <button
                key={d}
                className={`btn btn-paper grid h-10 w-11 place-items-center ${d === 'U' ? 'col-start-2 row-start-1' : d === 'L' ? 'col-start-1 row-start-2' : d === 'D' ? 'col-start-2 row-start-2' : 'col-start-3 row-start-2'}`}
                onClick={() => moveRef.current(d)}
                disabled={controlsOff || !!s.over}
                aria-label={`Move ${DIR_NAME[d]}`}
              >
                <Icon.Arrow dir={d} />
              </button>
            ))}
          </div>
          <button
            className={`btn btn-paper flex h-10 items-center justify-center gap-1.5 px-3 text-[14px] ${wide && slim ? 'row-start-2 px-1' : 'justify-self-end'}`}
            onClick={() => restart()}
            disabled={controlsOff || hist.length < 2}
          >
            <Icon.Restart size={18} /> Restart
          </button>
        </div>
      </div>

      <p className="sr-only" aria-live="polite">
        {status}
      </p>

      {p.overlay}

      {confirmRestart && (
        <div
          className="absolute inset-0 z-40 grid place-items-center bg-[rgba(59,47,42,0.35)] fade-in"
          role="dialog"
          aria-modal="true"
          aria-label="Start over"
        >
          <div className="card mx-6 p-5 text-center pop-in">
            <p className="font-display text-xl font-semibold">Start over?</p>
            <p className="mt-1 text-sm font-semibold text-ink-soft">
              Your moves will be lost.
            </p>
            <div className="mt-4 flex justify-center gap-2">
              <button
                className="btn btn-paper px-5 py-2"
                onClick={() => setConfirmRestart(false)}
              >
                Keep going
              </button>
              <button
                className="btn btn-sun px-5 py-2"
                onClick={() => restart(true)}
              >
                Start over
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/** The truck's stack seen from the side, bottom first, with the next bridge's limit drawn across it. */
const Tower = ({
  row,
  stack,
  cutoff,
  value,
  haul,
  best,
}: {
  row: boolean;
  stack: readonly string[];
  cutoff: number | null;
  value: (id: string) => number;
  haul: number;
  best: number | null;
}) => {
  const slots = Math.max(4, stack.length + 1, (cutoff ?? 0) + 1);
  const box = row ? 'h-11 min-w-0 flex-1 max-w-12' : 'h-11';
  return (
    <div
      className={
        row
          ? 'flex w-full items-stretch gap-1.5'
          : 'flex w-[64px] flex-col items-stretch'
      }
      aria-label={`Your stack: ${crates(stack.length)}, ${haul} points`}
    >
      <div
        className={`grid shrink-0 place-content-center rounded-xl border-2 border-ink bg-paper text-center leading-none ${row ? 'w-[60px]' : 'py-1'}`}
      >
        <div className="font-display text-[22px] font-semibold tabular-nums">
          {haul}
        </div>
        <div className="text-[10px] font-extrabold uppercase text-ink-soft">
          {best !== null ? `best ${best}` : 'points'}
        </div>
      </div>
      <div
        className={`relative flex min-h-0 min-w-0 flex-1 gap-1 rounded-xl border-2 border-ink bg-paper/70 p-1 ${row ? 'flex-row items-center overflow-hidden' : 'mt-1.5 flex-col-reverse overflow-hidden'}`}
      >
        {row && (
          <span className="shrink-0 px-0.5 text-[9px] font-extrabold uppercase leading-tight text-ink-soft">
            bottom
          </span>
        )}
        {Array.from({ length: slots }, (_, i) => {
          const id = stack[i];
          const falls = id !== undefined && cutoff !== null && i >= cutoff;
          return (
            <Fragment key={i}>
              {cutoff !== null &&
                i === cutoff &&
                (row ? (
                  <div
                    className="relative z-10 flex shrink-0 flex-col items-center self-stretch"
                    aria-hidden="true"
                  >
                    <span className="rounded bg-berry px-1 text-[10px] font-extrabold leading-tight text-white">
                      max {cutoff}
                    </span>
                    <div className="w-0 flex-1 border-l-[3px] border-dashed border-berry" />
                  </div>
                ) : (
                  <div
                    className="relative z-10 h-0 shrink-0"
                    aria-hidden="true"
                  >
                    <div className="absolute -inset-x-1 -top-[3px] border-t-[3px] border-dashed border-berry" />
                    <span className="absolute -top-[19px] left-0 right-0 text-center">
                      <span className="rounded bg-berry px-1 text-[10px] font-extrabold text-white">
                        max {cutoff}
                      </span>
                    </span>
                  </div>
                ))}
              {id === undefined ? (
                <div
                  className={`${box} shrink-0 rounded-lg border-2 border-dashed border-ink-soft/40`}
                />
              ) : (
                <div
                  className={`relative grid ${box} shrink-0 place-items-center rounded-lg border-2 ${falls ? 'border-berry bg-[#ffd9d6] shake-x' : 'border-ink bg-paper'}`}
                  title={itemName(id)}
                >
                  <span
                    className="grid h-8 w-8 place-items-center rounded-md border-2 border-[#6b4a2b] font-display text-[15px] font-semibold"
                    style={{ background: crateCss(value(id), isFragile(id)) }}
                  >
                    {isFragile(id) ? '!' : value(id)}
                  </span>
                  {isFragile(id) && (
                    <span className="absolute -right-1 -top-1.5 grid h-[18px] min-w-[18px] place-items-center rounded-full border-2 border-ink bg-paper px-0.5 text-[10px] font-extrabold">
                      {value(id)}
                    </span>
                  )}
                </div>
              )}
            </Fragment>
          );
        })}
        {row && (
          <span className="shrink-0 px-0.5 text-[9px] font-extrabold uppercase leading-tight text-ink-soft">
            top
          </span>
        )}
      </div>
      <div
        className={`text-center text-[10px] font-extrabold uppercase leading-tight text-ink-soft ${row ? 'grid w-[52px] shrink-0 place-content-center' : 'mt-1'}`}
      >
        {crates(stack.length)}
      </div>
    </div>
  );
};
