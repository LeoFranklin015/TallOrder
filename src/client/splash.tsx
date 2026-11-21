import './index.css';

import { requestExpandedMode } from '@devvit/web/client';
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { InitResponse } from '../shared/api';
import { api } from './game/api';
import { MiniMap } from './game/MiniMap';
import { fmt, Icon, Stars, useCountdown } from './game/ui';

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
            {d.day.kind === 'map' ? 'Community map' : `No. ${d.day.dayNo}`}
            <br />
            {d.day.dateLabel}
          </span>
        )}
      </div>
      {d && (
        <div className="mt-2 flex w-full max-w-[480px] items-center gap-2">
          <span className="chip">
            {d.day.kind === 'map' ? d.day.title : d.day.twist.name}
          </span>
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
                {d.stats.players === 1 ? 'donkey' : 'donkeys'} home
                {d.day.kind === 'map' ? '' : ' today'}
                {d.stats.perfect > 0
                  ? ` · ${Math.round((100 * d.stats.perfect) / d.stats.players)}% perfect haul`
                  : ''}
              </>
            ) : (
              'Be the first one home.'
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
          ) : d?.day.kind === 'map' ? (
            'Play this map'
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
          {d && d.day.kind === 'daily' && <span>Next in {countdown}</span>}
          {d?.day.kind === 'map' && <span>Made in the map builder</span>}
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
