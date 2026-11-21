import type { LevelSpec } from '../../shared/engine';

export const TILE_FILL: Record<string, string> = {
  '.': '#a9cf7a',
  '#': '#c98d5b',
  '~': '#6fb7d6',
  M: '#9b7650',
  H: '#f2c14e',
  K: '#a9cf7a',
};

export const MiniMap = ({ level }: { level: LevelSpec }) => {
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
          const base = bridge ? '#6fb7d6' : (TILE_FILL[t] ?? '#a9cf7a');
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
