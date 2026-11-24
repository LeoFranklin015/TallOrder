export const TruckIcon = ({ size = 64 }: { size?: number }) => (
  <svg
    width={size}
    height={size * 0.75}
    viewBox="0 0 64 48"
    aria-hidden="true"
    className="inline-block"
  >
    <rect
      x="6"
      y="6"
      width="16"
      height="14"
      rx="2"
      fill="#f6c437"
      stroke="#3b2f2a"
      strokeWidth="2.5"
    />
    <rect
      x="22"
      y="12"
      width="14"
      height="8"
      rx="2"
      fill="#86bde8"
      stroke="#3b2f2a"
      strokeWidth="2.5"
    />
    <path
      d="M4 20h34v12H4z"
      fill="#e25b52"
      stroke="#3b2f2a"
      strokeWidth="2.5"
      strokeLinejoin="round"
    />
    <path
      d="M38 14h10l8 9v9H38z"
      fill="#e25b52"
      stroke="#3b2f2a"
      strokeWidth="2.5"
      strokeLinejoin="round"
    />
    <path
      d="M42 17h5l5 6H42z"
      fill="#cfe9f7"
      stroke="#3b2f2a"
      strokeWidth="2"
      strokeLinejoin="round"
    />
    <circle cx="14" cy="34" r="6" fill="#3b2f2a" />
    <circle cx="14" cy="34" r="2.2" fill="#f3e6c8" />
    <circle cx="48" cy="34" r="6" fill="#3b2f2a" />
    <circle cx="48" cy="34" r="2.2" fill="#f3e6c8" />
  </svg>
);
