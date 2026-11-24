import './index.css';

import { requestExpandedMode } from '@devvit/web/client';
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { InitResponse } from '../shared/api';
import { api } from './game/api';
import { MiniMap } from './game/MiniMap';
import { TruckIcon } from './game/TruckIcon';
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

  const isMap = d?.day.kind === 'map';
  const twistIcon =
    d?.day.twist.icon === 'mud' ? (
      <Icon.Mud size={26} />
    ) : d?.day.twist.icon === 'crown' ? (
      <Icon.Crown size={26} />
    ) : (
      <Icon.Sun size={26} />
    );

  return (
    <div className="paper-grain flex h-full flex-col items-center px-4 pb-3 pt-3">
      <div className="flex w-full max-w-[640px] items-start justify-between">
        <h1 className="font-display text-[34px] font-semibold leading-none tracking-tight">
          Tall <span className="text-sun-dark">Order</span>
        </h1>
        {d && (
          <span className="text-right leading-tight">
            <span className="block font-display text-[16px] font-semibold">
              {isMap ? 'Community map' : `No. ${d.day.dayNo}`}
            </span>
            <span className="text-[13px] font-semibold text-ink-soft">
              {d.day.dateLabel}
            </span>
          </span>
        )}
      </div>
      <div className="my-2 flex min-h-0 w-full max-w-[640px] flex-1 flex-col items-center gap-3 sm:flex-row sm:items-center sm:gap-5">
        <div className="flex min-h-0 w-full flex-1 items-center justify-center sm:h-full sm:w-auto">
          {d ? (
            <MiniMap level={d.day.level} />
          ) : (
            <div className="trot">
              <TruckIcon size={72} />
            </div>
          )}
        </div>
        {d && (
          <div className="w-full shrink-0 sm:w-[46%]">
            <p className="font-display text-[20px] font-semibold leading-tight">
              {isMap
                ? `${d.day.title} by u/${d.day.author ?? 'someone'}`
                : 'Drive crates home. Low bridges knock off the extra crates.'}
            </p>
            <div className="mt-2 flex items-start gap-2">
              <span className="shrink-0">{twistIcon}</span>
              <p className="text-[14px] font-semibold leading-snug">
                <b className="font-extrabold">
                  {isMap ? 'Rules' : `Today: ${d.day.twist.name}`}
                </b>
                <br />
                <span className="text-ink-soft">{d.day.twist.rule}</span>
              </p>
            </div>
            <p className="mt-2 text-[13px] font-bold text-ink-soft">
              {d.stats.players > 0 ? (
                <>
                  {fmt(d.stats.players)} played{isMap ? '' : ' today'}
                  {d.stats.bestScore !== null && d.stats.bestUser && (
                    <>
                      {' '}
                      · Best:{' '}
                      <b className="text-ink">{fmt(d.stats.bestScore)}</b> u/
                      {d.stats.bestUser}
                    </>
                  )}
                </>
              ) : (
                'Be the first one home.'
              )}
            </p>
          </div>
        )}
      </div>
      <div className="w-full max-w-[640px]">
        {err && (
          <p className="mb-2 text-center text-sm font-bold">
            Couldn't load today's map.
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
          ) : isMap ? (
            'Play this map'
          ) : (
            'Load the truck'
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
          {d && !isMap && <span>Next in {countdown}</span>}
          {isMap && <span>Made in the map builder</span>}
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
