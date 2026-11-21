import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { navigateTo, showLoginPrompt } from '@devvit/web/client';
import { haulOf, Level } from '../../shared/engine';
import {
  blankDraft,
  checkDraft,
  LIMITS,
  MAP_ITEM_IDS,
  MAP_ITEMS,
  type MapCheck,
  type MapDraft,
} from '../../shared/maps';
import { itemName } from '../../shared/daily';
import { api } from './api';
import { GameScreen, type FinishInfo } from './GameScreen';
import { useThumb } from './thumbs';
import { Icon, Toast } from './ui';

const DRAFT_KEY = 'tallorder-draft';

type Tool = { id: string; label: string };
const TERRAIN: Tool[] = [
  { id: '.', label: 'Grass' },
  { id: '#', label: 'House' },
  { id: '~', label: 'River' },
  { id: 'M', label: 'Mud' },
  { id: 'B1', label: 'Bridge, fits 1' },
  { id: 'B2', label: 'Bridge, fits 2' },
  { id: 'B3', label: 'Bridge, fits 3' },
  { id: 'T1', label: 'Branch, fits 1' },
  { id: 'T2', label: 'Branch, fits 2' },
  { id: 'T3', label: 'Branch, fits 3' },
  { id: 'K', label: 'Bird' },
  { id: 'H', label: 'Home' },
];

const loadDraft = (): MapDraft => {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? 'null');
    if (
      v &&
      typeof v === 'object' &&
      'map' in v &&
      Array.isArray(v.map) &&
      'steps' in v &&
      typeof v.steps === 'number' &&
      'name' in v &&
      typeof v.name === 'string' &&
      'gooseOnTop' in v &&
      typeof v.gooseOnTop === 'boolean' &&
      v.map.every((r: unknown) => typeof r === 'string')
    )
      return {
        name: v.name,
        steps: v.steps,
        gooseOnTop: v.gooseOnTop,
        map: v.map,
      };
  } catch {
    // ignore a corrupt draft
  }
  return blankDraft();
};

const gridOf = (d: MapDraft) => d.map.map((r) => r.trim().split(/\s+/));
const rowsOf = (g: string[][]) => g.map((r) => r.join(' '));

const resize = (d: MapDraft, w: number, h: number): MapDraft => {
  const g = gridOf(d);
  const out: string[][] = [];
  for (let y = 0; y < h; y++) {
    const row: string[] = [];
    for (let x = 0; x < w; x++) row.push(g[y]?.[x] ?? '.');
    out.push(row);
  }
  return { ...d, map: rowsOf(out) };
};

/** Puts a tile down. Home and each item exist once, so placing one moves it. */
const place = (d: MapDraft, x: number, y: number, tool: string): MapDraft => {
  const g = gridOf(d);
  const row = g[y];
  if (!row || row[x] === undefined || row[x] === tool) return d;
  if (tool === 'H' || tool in MAP_ITEMS)
    for (const r of g)
      for (let i = 0; i < r.length; i++) if (r[i] === tool) r[i] = '.';
  row[x] = tool;
  const hasGoose = g.some((r) => r.includes('goose'));
  return { ...d, map: rowsOf(g), gooseOnTop: d.gooseOnTop && hasGoose };
};

const ItemThumb = ({ id, size }: { id: string; size: number }) => {
  const url = useThumb(`item:${id}`, 96);
  return url ? (
    <img src={url} alt="" width={size} height={size} draggable={false} />
  ) : (
    <span
      className="block rounded-full bg-cream-2"
      style={{ width: size * 0.7, height: size * 0.7 }}
    />
  );
};

const HouseGlyph = () => (
  <svg viewBox="0 0 20 20" className="h-[70%] w-[70%]" aria-hidden="true">
    <path
      d="M3 10 L10 3 L17 10 V17 H3 Z"
      fill="#e9dcc3"
      stroke="#8a5a3b"
      strokeWidth={1.6}
    />
    <path
      d="M1.5 10.5 L10 2.5 L18.5 10.5"
      fill="none"
      stroke="#c0503a"
      strokeWidth={2.4}
      strokeLinecap="round"
    />
  </svg>
);
const BirdGlyph = () => (
  <svg viewBox="0 0 20 20" className="h-[60%] w-[60%]" aria-hidden="true">
    <path
      d="M3 11 q3.5 -5 7 0 q3.5 -5 7 0"
      fill="none"
      stroke="#3b2f2a"
      strokeWidth={2}
      strokeLinecap="round"
    />
  </svg>
);

const Cell = ({ t, small }: { t: string; small?: boolean }) => {
  const clr = /^([BT])([1-4])$/.exec(t);
  const item = t in MAP_ITEMS;
  let bg = '#a9cf7a';
  let body: ReactNode = null;
  if (t === '#') body = <HouseGlyph />;
  else if (t === '~') bg = '#6fb7d6';
  else if (t === 'M') {
    bg = '#9b7650';
    body = <Icon.Mud size={small ? 16 : 20} />;
  } else if (t === 'K') body = <BirdGlyph />;
  else if (t === 'H') {
    bg = '#f2c14e';
    body = (
      <span className="font-display text-[11px] font-bold leading-none">
        HOME
      </span>
    );
  } else if (clr) {
    const bridge = clr[1] === 'B';
    bg = bridge ? '#6fb7d6' : '#a9cf7a';
    body = (
      <span
        className={`grid place-items-center rounded-md border-2 border-ink font-display font-bold leading-none text-paper ${
          bridge
            ? 'h-[46%] w-[86%] bg-wood'
            : 'h-[62%] w-[62%] rounded-full bg-leaf-dark'
        }`}
        style={{ fontSize: small ? 11 : 13 }}
      >
        {clr[2]}
      </span>
    );
  } else if (item)
    body = (
      <span className="relative grid h-full w-full place-items-center">
        <ItemThumb id={t} size={small ? 30 : 38} />
        <span className="absolute right-0.5 top-0.5 grid h-4 w-4 place-items-center rounded-full border-[1.5px] border-ink bg-gold text-[10px] font-extrabold leading-none">
          {MAP_ITEMS[t]}
        </span>
      </span>
    );
  return (
    <span
      className="grid h-full w-full place-items-center rounded-[7px]"
      style={{ background: bg }}
    >
      {body}
    </span>
  );
};

const Stepper = (p: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
}) => (
  <div className="flex items-center gap-1.5">
    <span className="text-[12px] font-extrabold uppercase tracking-wider text-ink-soft">
      {p.label}
    </span>
    <div className="flex items-center overflow-hidden rounded-full border-2 border-ink bg-paper">
      <button
        className="h-8 w-8 text-lg font-extrabold disabled:opacity-30"
        onClick={() => p.onChange(p.value - 1)}
        disabled={p.value <= p.min}
        aria-label={`Fewer ${p.label}`}
      >
        −
      </button>
      <span className="w-7 text-center font-display text-[16px] font-semibold tabular-nums">
        {p.value}
      </span>
      <button
        className="h-8 w-8 text-lg font-extrabold disabled:opacity-30"
        onClick={() => p.onChange(p.value + 1)}
        disabled={p.value >= p.max}
        aria-label={`More ${p.label}`}
      >
        +
      </button>
    </div>
  </div>
);

export const Builder = (p: { loggedIn: boolean; onClose: () => void }) => {
  const [draft, setDraft] = useState<MapDraft>(loadDraft);
  const [tool, setTool] = useState('B1');
  const [check, setCheck] = useState<{ for: MapDraft; c: MapCheck } | null>(
    null
  );
  const [testedFor, setTestedFor] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [testMsg, setTestMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const painting = useRef<string | null>(null);

  const grid = useMemo(() => gridOf(draft), [draft]);
  const W = grid[0]?.length ?? 0;
  const H = grid.length;
  const draftKey = JSON.stringify({ ...draft, name: '' });
  const tested = testedFor === draftKey;

  useEffect(() => {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    const t = setTimeout(
      () => setCheck({ for: draft, c: checkDraft(draft) }),
      180
    );
    return () => clearTimeout(t);
  }, [draft]);

  const current = check && check.for === draft ? check.c : null;
  const say = (s: string) => {
    setToast(s);
    setTimeout(() => setToast(null), 2400);
  };

  const apply = (x: number, y: number, first: boolean) => {
    if (first) painting.current = grid[y]?.[x] === tool ? '.' : tool;
    const t = painting.current;
    if (t) setDraft((d) => place(d, x, y, t));
  };

  const items = new Set(grid.flat().filter((t) => t in MAP_ITEMS));
  const nameOk = draft.name.trim().length >= LIMITS.minName;

  const publish = async () => {
    if (!p.loggedIn) {
      showLoginPrompt();
      return;
    }
    setBusy(true);
    try {
      const r = await api.publishMap(draft);
      if (!r.ok) say(r.error);
      else {
        localStorage.removeItem(DRAFT_KEY);
        if (r.url) navigateTo(r.url);
        else say('Posted! (preview mode)');
      }
    } catch {
      say("Couldn't reach the market. Try again.");
    } finally {
      setBusy(false);
    }
  };

  if (testing && current?.ok) {
    const spec = current.spec;
    const best = current.best;
    return (
      <div className="relative h-full">
        <GameScreen
          spec={spec}
          title={`Test: ${draft.name.trim() || 'your map'}`}
          label="TEST DRIVE · reach home to unlock posting"
          best={best.haul}
          onBack={() => {
            setTesting(false);
            setTestMsg(null);
          }}
          onFinish={(f: FinishInfo) => {
            const haul = haulOf(new Level(spec), f.state.stack);
            setTestedFor(draftKey);
            setTestMsg(
              haul >= best.haul
                ? `Perfect haul: ${haul}. Ready to post.`
                : `Home with ${haul}. Best possible is ${best.haul}. Ready to post.`
            );
          }}
          locked={!!testMsg}
          overlay={
            testMsg ? (
              <div className="absolute inset-x-3 bottom-3 z-20 card p-4 text-center slide-up">
                <p className="font-display text-xl font-semibold">{testMsg}</p>
                <button
                  className="btn btn-sun mt-3 h-12 w-full text-lg"
                  onClick={() => {
                    setTesting(false);
                    setTestMsg(null);
                  }}
                >
                  Back to the editor
                </button>
              </div>
            ) : null
          }
        />
      </div>
    );
  }

  const status = (() => {
    if (!current)
      return <span className="text-ink-soft">Checking every path…</span>;
    if (!current.ok) return <span className="text-berry">{current.error}</span>;
    return (
      <span>
        Best haul <b>{current.best.haul}</b> with {current.best.daylight}{' '}
        daylight to spare.
      </span>
    );
  })();

  const cell = `min(${Math.floor(340 / W)}px, calc((100dvh - 540px) / ${H}), 54px)`;
  const toolLabel =
    TERRAIN.find((t) => t.id === tool)?.label ??
    `${itemName(tool).replace(/^the /, '')} (${MAP_ITEMS[tool] ?? 0})`;

  return (
    <div className="flex h-full flex-col paper-grain">
      <header className="flex items-center gap-2 px-3 pt-2">
        <button
          className="grid h-9 w-9 place-items-center rounded-full hover:bg-cream-2"
          onClick={p.onClose}
          aria-label="Back"
        >
          <Icon.Back />
        </button>
        <h1 className="font-display text-[22px] font-semibold">Make a map</h1>
      </header>
      <div className="px-3 pt-2">
        <input
          className="h-10 w-full rounded-xl border-[2.5px] border-ink bg-paper px-3 text-[16px] font-bold placeholder:text-ink-soft/70"
          placeholder="Name your map"
          maxLength={LIMITS.maxName}
          value={draft.name}
          onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
          aria-label="Map name"
        />
      </div>

      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 px-3 pt-2">
        <Stepper
          label="Wide"
          value={W}
          min={LIMITS.minW}
          max={LIMITS.maxW}
          onChange={(w) => setDraft((d) => resize(d, w, H))}
        />
        <Stepper
          label="Tall"
          value={H}
          min={LIMITS.minH}
          max={LIMITS.maxH}
          onChange={(h) => setDraft((d) => resize(d, W, h))}
        />
        <Stepper
          label="Daylight"
          value={draft.steps}
          min={LIMITS.minSteps}
          max={LIMITS.maxSteps}
          onChange={(n) => setDraft((d) => ({ ...d, steps: n }))}
        />
      </div>

      <div className="flex min-h-0 flex-1 items-center justify-center px-3 py-2">
        <div
          className="grid touch-none select-none gap-[3px] rounded-[12px] border-[2.5px] border-ink bg-ink p-[3px]"
          style={{
            gridTemplateColumns: `repeat(${W}, ${cell})`,
            gridAutoRows: cell,
          }}
          onPointerUp={() => (painting.current = null)}
          onPointerLeave={() => (painting.current = null)}
          role="grid"
          aria-label={`${W} by ${H} map editor`}
        >
          {grid.map((row, y) =>
            row.map((t, x) => (
              <button
                key={`${x},${y}`}
                className="block h-full w-full"
                aria-label={`Row ${y + 1}, column ${x + 1}: ${TERRAIN.find((o) => o.id === t)?.label ?? itemName(t)}`}
                onPointerDown={(e) => {
                  e.currentTarget.releasePointerCapture(e.pointerId);
                  apply(x, y, true);
                }}
                onPointerEnter={() => {
                  if (painting.current && !(tool in MAP_ITEMS) && tool !== 'H')
                    apply(x, y, false);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    apply(x, y, true);
                    painting.current = null;
                  }
                }}
              >
                <Cell t={t} />
              </button>
            ))
          )}
        </div>
      </div>

      <div className="px-3">
        <p className="mb-1 text-center text-[12px] font-extrabold uppercase tracking-wider text-ink-soft">
          Placing: {toolLabel}
        </p>
        <div
          className="flex flex-wrap justify-center gap-1.5 pb-1.5"
          role="toolbar"
          aria-label="Terrain"
        >
          {TERRAIN.map((t) => (
            <button
              key={t.id}
              className={`h-10 w-10 shrink-0 rounded-[10px] border-[2.5px] p-[2px] ${tool === t.id ? 'border-sun-dark bg-sun' : 'border-ink bg-paper'}`}
              onClick={() => setTool(t.id)}
              aria-label={t.label}
              aria-pressed={tool === t.id}
            >
              <Cell t={t.id} small />
            </button>
          ))}
        </div>
        <div
          className="flex flex-wrap justify-center gap-1.5 pb-1.5"
          role="toolbar"
          aria-label="Things to carry"
        >
          {MAP_ITEM_IDS.map((id) => (
            <button
              key={id}
              className={`relative h-10 w-10 shrink-0 rounded-[10px] border-[2.5px] p-[2px] ${tool === id ? 'border-sun-dark bg-sun' : 'border-ink bg-paper'} ${items.has(id) ? 'opacity-45' : ''}`}
              onClick={() => setTool(id)}
              aria-label={`${itemName(id)}, worth ${MAP_ITEMS[id]}${items.has(id) ? ', placed' : ''}`}
              aria-pressed={tool === id}
            >
              <Cell t={id} small />
            </button>
          ))}
        </div>
        <label
          className={`flex items-center justify-center gap-2 py-1 text-[13px] font-bold ${items.has('goose') ? '' : 'opacity-40'}`}
        >
          <input
            type="checkbox"
            className="h-4 w-4 accent-[#ff9f1c]"
            checked={draft.gooseOnTop}
            disabled={!items.has('goose')}
            onChange={(e) =>
              setDraft((d) => ({ ...d, gooseOnTop: e.target.checked }))
            }
          />
          Goose rule: anything put on the goose gets honked off
        </label>
      </div>

      <div className="border-t-2 border-ink/15 px-3 pb-3 pt-2">
        <p
          className="mb-2 min-h-[20px] text-center text-[14px] font-semibold"
          aria-live="polite"
        >
          {status}
        </p>
        <div className="grid grid-cols-2 gap-2">
          <button
            className="btn btn-paper h-12 text-[16px]"
            disabled={!current?.ok}
            onClick={() => setTesting(true)}
          >
            {tested ? 'Test again' : 'Test drive'}
          </button>
          <button
            className="btn btn-sun h-12 text-[16px]"
            disabled={!current?.ok || !tested || !nameOk || busy}
            onClick={() => void publish()}
          >
            {busy ? 'Posting…' : 'Post it'}
          </button>
        </div>
        {current?.ok && (!tested || !nameOk) && (
          <p className="mt-1.5 text-center text-[12px] font-bold text-ink-soft">
            {!tested
              ? 'Get Biscuit home once to unlock posting.'
              : 'Give your map a name.'}
          </p>
        )}
      </div>
      <Toast text={toast} />
    </div>
  );
};
