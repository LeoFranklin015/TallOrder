import { useId } from 'react';
import type { LevelSpec } from '../../shared/engine';
import { crateCss, isFragile } from './crates';

export const TILE_FILL: Record<string, string> = {
  '.': '#a9cf7a',
  '#': '#a9cf7a',
  '~': '#6fb7d6',
  M: '#9b7650',
  H: '#a9cf7a',
  K: '#a9cf7a',
};

const INK = '#3b2f2a';

export const MiniMap = ({ level }: { level: LevelSpec }) => {
  const uid = useId().replace(/:/g, '');
  const barrier = `bar-${uid}`;
  const hazard = `hz-${uid}`;
  const grid = level.map.map((r) => r.trim().split(/\s+/));
  const h = grid.length;
  const w = grid[0]?.length ?? 0;
  const s = 20;
  return (
    <svg
      viewBox={`-2 -2 ${w * s + 4} ${h * s + 4}`}
      className="h-full w-auto max-w-full"
      role="img"
      aria-label={`${w} by ${h} road map`}
    >
      <defs>
        <pattern
          id={barrier}
          width={6}
          height={6}
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <rect width={6} height={6} fill="#ffffff" />
          <rect width={3} height={6} fill="#e25b52" />
        </pattern>
        <pattern
          id={hazard}
          width={4}
          height={4}
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <rect width={4} height={4} fill={INK} />
          <rect width={2} height={4} fill="#f6c437" />
        </pattern>
      </defs>
      <rect
        x={-2}
        y={-2}
        width={w * s + 4}
        height={h * s + 4}
        rx={8}
        fill={INK}
      />
      {grid.map((row, y) =>
        row.map((t, x) => {
          const gate = /^([BT])([1-4])$/.exec(t);
          const bridge = gate?.[1] === 'B';
          const def = level.items[t];
          const base = bridge ? '#6fb7d6' : (TILE_FILL[t] ?? '#a9cf7a');
          const x0 = x * s;
          const y0 = y * s;
          const cx = x0 + s / 2;
          const cy = y0 + s / 2;
          return (
            <g key={`${x}-${y}`}>
              <rect
                x={x0 + 0.75}
                y={y0 + 0.75}
                width={s - 1.5}
                height={s - 1.5}
                rx={4}
                fill={base}
              />
              {bridge && (
                <rect
                  x={x0 + 2}
                  y={y0 + 5}
                  width={s - 4}
                  height={s - 10}
                  rx={2}
                  fill="#b07a4a"
                />
              )}
              {gate && (
                <>
                  <rect
                    x={x0 + 2}
                    y={cy - 2.5}
                    width={s - 4}
                    height={5}
                    rx={1.5}
                    fill={`url(#${barrier})`}
                    stroke={INK}
                    strokeWidth={1}
                  />
                  <circle
                    cx={cx}
                    cy={y0 + 5}
                    r={4.2}
                    fill="#f6c437"
                    stroke={INK}
                    strokeWidth={1}
                  />
                  <text
                    x={cx}
                    y={y0 + 7.6}
                    textAnchor="middle"
                    fontSize={7}
                    fontWeight={900}
                    fill={INK}
                    fontFamily="Nunito, sans-serif"
                  >
                    {gate[2]}
                  </text>
                </>
              )}
              {t === '#' && (
                <>
                  <rect
                    x={x0 + 3}
                    y={y0 + 5}
                    width={s - 6}
                    height={s - 9}
                    rx={2}
                    fill="#c9c3b8"
                    stroke={INK}
                    strokeWidth={1.2}
                  />
                  <rect
                    x={x0 + 3.6}
                    y={y0 + 8}
                    width={s - 7.2}
                    height={3.5}
                    fill={`url(#${hazard})`}
                  />
                  <path
                    d={`M${x0 + s - 5} ${y0 + s - 3} l2 -6 l2 6 z`}
                    fill="#f08a2c"
                    stroke={INK}
                    strokeWidth={0.8}
                  />
                </>
              )}
              {t === 'H' && (
                <>
                  {[0, 1, 2, 3].flatMap((i) =>
                    [0, 1, 2, 3].map((j) => (
                      <rect
                        key={`${i}${j}`}
                        x={x0 + 2 + i * 4}
                        y={y0 + 2 + j * 4}
                        width={4}
                        height={4}
                        fill={(i + j) % 2 ? '#ffffff' : INK}
                      />
                    ))
                  )}
                  <path
                    d={`M${cx - 1} ${y0 + 16} V${y0 + 3}`}
                    stroke={INK}
                    strokeWidth={1.4}
                  />
                  <path
                    d={`M${cx - 1} ${y0 + 3} h7 l-2 2.5 l2 2.5 h-7 z`}
                    fill="#e25b52"
                    stroke={INK}
                    strokeWidth={0.8}
                  />
                </>
              )}
              {t === 'K' && (
                <path
                  d={`M${cx - 5} ${cy} q2.5 -4 5 0 q2.5 -4 5 0`}
                  fill="none"
                  stroke={INK}
                  strokeWidth={1.6}
                  strokeLinecap="round"
                />
              )}
              {def && (
                <>
                  <rect
                    x={cx - 7}
                    y={cy - 7}
                    width={14}
                    height={14}
                    rx={2.5}
                    fill={crateCss(def.value, isFragile(t))}
                    stroke={INK}
                    strokeWidth={1.4}
                  />
                  <text
                    x={cx}
                    y={cy + 3.4}
                    textAnchor="middle"
                    fontSize={10}
                    fontWeight={900}
                    fill={INK}
                    fontFamily="Nunito, sans-serif"
                  >
                    {def.value}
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
