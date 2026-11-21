import './index.css';

import { requestExpandedMode } from '@devvit/web/client';
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { InitResponse } from '../shared/api';
import type { LevelSpec } from '../shared/engine';
import { api } from './game/api';
import { fmt, Icon, Stars, useCountdown } from './game/ui';

const TILE: Record<string, string> = {
  '.': '#a9cf7a',
  '#': '#c98d5b',
  '~': '#6fb7d6',
  M: '#9b7650',
  H: '#f2c14e',
  K: '#a9cf7a',
};

const MiniMap = ({ level }: { level: LevelSpec }) => {
  const grid = level.map.map((r) => r.trim().split(/\s+/));
  const h = grid.length;
  const w = grid[0]?.length ?? 0;
  const s = 20;
  return (
    <svg
      viewBox={`-2 -2 ${w * s + 4} ${h * s + 4}`}
      className="h-full w-auto max-w-full"
      role="img"
      aria-label={`${w} by ${h} village map`}
    >
      <rect
        x={-2}
        y={-2}
        width={w * s + 4}
        height={h * s + 4}
        rx={8}
        fill="#3b2f2a"
      />
      {grid.map((row, y) =>
        row.map((t, x) => {
          const bridge = /^B[1-4]$/.test(t);
          const tree = /^T[1-4]$/.test(t);
          const item = !!level.items[t];
          const base = bridge ? '#6fb7d6' : (TILE[t] ?? '#a9cf7a');
          const cx = x * s + s / 2;
          const cy = y * s + s / 2;
          return (
            <g key={`${x}-${y}`}>
              <rect
                x={x * s + 0.75}
                y={y * s + 0.75}
                width={s - 1.5}
                height={s - 1.5}
                rx={4}
                fill={base}
              />
              {bridge && (
                <rect
                  x={x * s + 2}
                  y={y * s + 6}
                  width={s - 4}
                  height={s - 12}
                  rx={2}
                  fill="#b07a4a"
                />
              )}
              {tree && <circle cx={cx} cy={cy} r={6.5} fill="#5a8f3c" />}
              {t === '#' && (
                <path
                  d={`M${x * s + 4} ${cy} L${cx} ${y * s + 4} L${x * s + s - 4} ${cy} V${y * s + s - 4} H${x * s + 4} Z`}
                  fill="#e9dcc3"
                  stroke="#8a5a3b"
                  strokeWidth={1.2}
                />
              )}
              {t === 'H' && (
                <path
                  d={`M${x * s + 5} ${cy} L${cx} ${y * s + 4} L${x * s + s - 5} ${cy} V${y * s + s - 4} H${x * s + 5} Z`}
                  fill="#fff8e8"
                  stroke="#3b2f2a"
                  strokeWidth={1.4}
                />
              )}
              {t === 'K' && (
                <path
                  d={`M${cx - 5} ${cy} q2.5 -4 5 0 q2.5 -4 5 0`}
                  fill="none"
                  stroke="#3b2f2a"
                  strokeWidth={1.6}
                  strokeLinecap="round"
                />
              )}
              {item && (
                <>
                  <circle
                    cx={cx}
                    cy={cy}
                    r={6.5}
                    fill={t === 'goose' ? '#ffffff' : '#fdf6e7'}
                    stroke="#3b2f2a"
                    strokeWidth={1.4}
                  />
                  <text
                    x={cx}
                    y={cy + 3.2}
                    textAnchor="middle"
                    fontSize={9}
                    fontWeight={800}
                    fill="#3b2f2a"
                    fontFamily="Nunito, sans-serif"
                  >
                    {level.items[t]?.value}
                  </text>
                </>
              )}
            </g>
          );
        })
      )}
    </svg>
  );
};

export const Splash = () => {
  const [d, setD] = useState<InitResponse | null>(null);
  const [err, setErr] = useState(false);
  useEffect(() => {
    api
      .init()
      .then(setD)
      .catch(() => setErr(true));
  }, []);
  const countdown = useCountdown(d?.day.nextAt ?? 0);
  const played = d?.you.official ?? null;

  return (
    <div className="paper-grain flex h-full flex-col items-center px-4 pb-3 pt-3">
      <div className="flex w-full max-w-[480px] items-center justify-between">
        <h1 className="font-display text-[30px] font-semibold leading-none tracking-tight">
          Tall <span className="text-sun-dark">Order</span>
        </h1>
        {d && (
          <span className="text-right text-[12px] font-extrabold uppercase leading-tight tracking-wider text-ink-soft">
            No. {d.day.dayNo}
            <br />
            {d.day.dateLabel}
          </span>
        )}
      </div>
      {d && (
        <div className="mt-2 flex w-full max-w-[480px] items-center gap-2">
          <span className="chip">{d.day.twist.name}</span>
          <span className="truncate text-[13px] font-semibold text-ink-soft">
            {d.day.twist.rule}
          </span>
        </div>
      )}
      <div className="my-2 flex min-h-0 w-full max-w-[480px] flex-1 items-center justify-center">
        {d ? (
          <MiniMap level={d.day.level} />
        ) : (
          <div className="trot text-5xl" aria-hidden="true">
            🫏
          </div>
        )}
      </div>
      <div className="w-full max-w-[480px]">
        {err && (
          <p className="mb-2 text-center text-sm font-bold">
            Couldn't load today's map.
          </p>
        )}
        {d && (
          <p className="mb-2 text-center text-[13px] font-bold text-ink-soft">
            {d.stats.players > 0 ? (
              <>
                {fmt(d.stats.players)}{' '}
                {d.stats.players === 1 ? 'donkey' : 'donkeys'} home today
                {d.stats.perfect > 0
                  ? ` · ${Math.round((100 * d.stats.perfect) / d.stats.players)}% perfect haul`
                  : ''}
              </>
            ) : (
              'Be the first one home today.'
            )}
          </p>
        )}
        <button
          className="btn btn-sun flex h-14 w-full items-center justify-center gap-2 text-[20px]"
          onClick={(e) => requestExpandedMode(e.nativeEvent, 'game')}
        >
          {played ? (
            <>
              See your result <Stars n={played.stars} size={18} />
            </>
          ) : (
            "Start today's haul"
          )}
        </button>
        <div className="mt-2 flex items-center justify-between text-[12px] font-extrabold text-ink-soft">
          <span className="flex items-center gap-1">
            {d && d.you.streak.current > 0 ? (
              <>
                <Icon.Flame size={14} /> Day {d.you.streak.current} streak
              </>
            ) : (
              'New map every day'
            )}
          </span>
          {d && <span>Next in {countdown}</span>}
        </div>
      </div>
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Splash />
  </StrictMode>
);
