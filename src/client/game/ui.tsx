import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';

type IconProps = { size?: number; className?: string };
const svg = (
  size: number,
  className: string | undefined,
  children: ReactNode,
  vb = '0 0 24 24'
) => (
  <svg
    width={size}
    height={size}
    viewBox={vb}
    className={className}
    aria-hidden="true"
    fill="none"
    stroke="currentColor"
    strokeWidth={2.4}
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {children}
  </svg>
);

export const Icon = {
  Undo: ({ size = 22, className }: IconProps) =>
    svg(
      size,
      className,
      <>
        <path d="M9 14 4 9l5-5" />
        <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
      </>
    ),
  Restart: ({ size = 22, className }: IconProps) =>
    svg(
      size,
      className,
      <>
        <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
        <path d="M3 3v5h5" />
      </>
    ),
  Arrow: ({
    size = 26,
    className,
    dir,
  }: IconProps & { dir: 'U' | 'D' | 'L' | 'R' }) => {
    const rot = { U: 0, R: 90, D: 180, L: 270 }[dir];
    return svg(
      size,
      className,
      <path
        d="M12 5 5 13h4.5v6h5v-6H19z"
        fill="currentColor"
        strokeWidth={1.6}
        transform={`rotate(${rot} 12 12)`}
      />
    );
  },
  Help: ({ size = 20, className }: IconProps) =>
    svg(
      size,
      className,
      <>
        <circle cx="12" cy="12" r="9.5" />
        <path d="M9.3 9.2a2.8 2.8 0 0 1 5.4 1c0 1.9-2.7 2.4-2.7 4.1" />
        <circle cx="12" cy="17.6" r="0.6" fill="currentColor" />
      </>
    ),
  Sound: ({ size = 20, className, on }: IconProps & { on: boolean }) =>
    svg(
      size,
      className,
      <>
        <path d="M4 9.5h3.5L12 5v14l-4.5-4.5H4z" fill="currentColor" />
        {on ? (
          <>
            <path d="M15.5 9a4 4 0 0 1 0 6" />
            <path d="M18 6.5a7.5 7.5 0 0 1 0 11" />
          </>
        ) : (
          <path d="m16 9.5 5 5m0-5-5 5" />
        )}
      </>
    ),
  Back: ({ size = 22, className }: IconProps) =>
    svg(size, className, <path d="M15 5 8 12l7 7" />),
  Close: ({ size = 20, className }: IconProps) =>
    svg(size, className, <path d="M6 6l12 12M18 6 6 18" />),
  Trophy: ({ size = 20, className }: IconProps) =>
    svg(
      size,
      className,
      <>
        <path d="M7 4h10v5a5 5 0 0 1-10 0z" />
        <path d="M7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4M12 14v4M8 20h8" />
      </>
    ),
  Calendar: ({ size = 20, className }: IconProps) =>
    svg(
      size,
      className,
      <>
        <rect x="3.5" y="5" width="17" height="15" rx="3" />
        <path d="M3.5 10h17M8 3v4M16 3v4" />
      </>
    ),
  Share: ({ size = 20, className }: IconProps) =>
    svg(
      size,
      className,
      <>
        <path d="M5 12.5V18a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5.5" />
        <path d="M12 15V4M7.5 8.5 12 4l4.5 4.5" />
      </>
    ),
  Sun: ({ size = 28, className }: IconProps) => (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      className={className}
      aria-hidden="true"
    >
      <g stroke="#3B2F2A" strokeWidth="2">
        {Array.from({ length: 8 }, (_, i) => (
          <path
            key={i}
            d="M16 2.5v4"
            transform={`rotate(${i * 45} 16 16)`}
            strokeLinecap="round"
          />
        ))}
        <circle cx="16" cy="16" r="7.5" fill="#FFC94A" />
      </g>
      <circle cx="13.5" cy="15" r="1" fill="#3B2F2A" />
      <circle cx="18.5" cy="15" r="1" fill="#3B2F2A" />
      <path
        d="M13.5 18.2q2.5 2 5 0"
        stroke="#3B2F2A"
        strokeWidth="1.4"
        fill="none"
        strokeLinecap="round"
      />
    </svg>
  ),
  Moon: ({ size = 26, className }: IconProps) => (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M21 5a11 11 0 1 0 6.5 16A9 9 0 0 1 21 5z"
        fill="#F6E2BD"
        stroke="#3B2F2A"
        strokeWidth="2"
      />
    </svg>
  ),
  Flame: ({ size = 18, className }: IconProps) => (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M12 2.5c1 3.5 5.5 5.5 5.5 11a5.5 5.5 0 0 1-11 0c0-2.6 1.4-4 2.4-5.4.3 1.7 1.1 2.6 2 3-.4-3.2.3-6 1.1-8.6z"
        fill="#FF9F1C"
        stroke="#3B2F2A"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M12 13c.9 1.2 2.3 2 2.3 3.7a2.3 2.3 0 0 1-4.6 0c0-1.3.9-2.2 2.3-3.7z"
        fill="#FFC94A"
      />
    </svg>
  ),
  Star: ({
    size = 30,
    className,
    filled = true,
  }: IconProps & { filled?: boolean }) => (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M16 3.2l3.8 7.9 8.6 1.2-6.2 6 1.5 8.6L16 22.8l-7.7 4.1 1.5-8.6-6.2-6 8.6-1.2z"
        fill={filled ? '#FFC94A' : '#EADBC0'}
        stroke="#3B2F2A"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      {filled && (
        <path
          d="M11.5 12.8l2.8-.4"
          stroke="#fff"
          strokeWidth="1.8"
          strokeLinecap="round"
          opacity="0.8"
        />
      )}
    </svg>
  ),
  Crown: ({ size = 30, className }: IconProps) => (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M5 23 3.5 10l7 5.5L16 6l5.5 9.5 7-5.5L27 23z"
        fill="#FFC94A"
        stroke="#3B2F2A"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <rect
        x="5"
        y="23"
        width="22"
        height="4"
        rx="1.5"
        fill="#FF9F1C"
        stroke="#3B2F2A"
        strokeWidth="2.2"
      />
      <circle cx="16" cy="18" r="1.8" fill="#D9534F" />
    </svg>
  ),
  Mud: ({ size = 30, className }: IconProps) => (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      className={className}
      aria-hidden="true"
    >
      <ellipse
        cx="16"
        cy="20"
        rx="13"
        ry="7"
        fill="#8C6A4F"
        stroke="#3B2F2A"
        strokeWidth="2"
      />
      <ellipse cx="11" cy="19" rx="3" ry="1.3" fill="#6B4E38" />
      <ellipse cx="20" cy="22" rx="2.4" ry="1" fill="#6B4E38" />
      <circle cx="22" cy="17" r="1.3" fill="#A88468" />
    </svg>
  ),
};

export const Stars = ({
  n,
  size = 18,
  animate = false,
}: {
  n: number;
  size?: number;
  animate?: boolean;
}) => (
  <span
    className="inline-flex items-center"
    aria-label={`${n} star${n === 1 ? '' : 's'}`}
  >
    {[0, 1, 2].map((i) => (
      <span
        key={i}
        className={animate ? 'pop-in' : ''}
        style={animate ? { animationDelay: `${i * 250}ms` } : undefined}
      >
        <Icon.Star size={size} filled={i < n} />
      </span>
    ))}
  </span>
);

/** Shrinks a card with CSS zoom so it fits its scroll box without scrolling. */
export const useFit = (min = 0.72) => {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const box = el?.parentElement;
    if (!el || !box) return;
    const fit = () => {
      el.style.zoom = '';
      const cs = getComputedStyle(box);
      const avail =
        box.clientHeight -
        parseFloat(cs.paddingTop) -
        parseFloat(cs.paddingBottom) -
        2;
      const z = Math.max(min, Math.min(1, avail / el.scrollHeight));
      if (z < 0.995) el.style.zoom = String(z);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(box);
    return () => ro.disconnect();
  }, [min]);
  return ref;
};

export const Modal = ({
  children,
  onClose,
  label,
}: {
  children: ReactNode;
  onClose?: () => void;
  label: string;
}) => {
  const fit = useFit();
  return (
    <div
      className="no-scrollbar absolute inset-0 z-40 flex items-end sm:items-center justify-center bg-[rgba(59,47,42,0.35)] backdrop-blur-[3px] fade-in"
      role="dialog"
      aria-modal="true"
      aria-label={label}
      onClick={onClose}
    >
      <div
        ref={fit}
        className="no-scrollbar max-h-full w-full max-w-[460px] overflow-y-auto overscroll-contain p-3 slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
};

export const Toast = ({ text }: { text: string | null }) =>
  text ? (
    <div
      className="pointer-events-none absolute left-1/2 top-3 z-50 -translate-x-1/2 rounded-full border-2 border-ink bg-paper px-4 py-1.5 text-sm font-extrabold shadow-[0_3px_0_#3b2f2a] fade-in"
      role="status"
    >
      {text}
    </div>
  ) : null;

export const useCountdown = (target: number): string => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 20_000);
    return () => clearInterval(t);
  }, []);
  const ms = Math.max(0, target - now);
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  return `${h}h ${m}m`;
};

export const Avatar = ({
  name,
  url,
  size = 32,
}: {
  name: string;
  url: string | null;
  size?: number;
}) => {
  const hue = [...name].reduce((a, c) => a + c.charCodeAt(0), 0) % 360;
  return url ? (
    <img
      src={url}
      alt=""
      width={size}
      height={size}
      className="rounded-full border-2 border-ink bg-cream-2 object-cover"
      style={{ width: size, height: size }}
    />
  ) : (
    <span
      className="inline-flex items-center justify-center rounded-full border-2 border-ink font-display text-sm font-semibold text-ink"
      style={{ width: size, height: size, background: `hsl(${hue} 60% 78%)` }}
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
};

export const fmt = (n: number): string => n.toLocaleString('en-US');
