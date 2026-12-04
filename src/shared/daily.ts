// Calendar, copy and twist metadata shared by client and server. No level data here:
// level JSON (with solutions) is server-only.

export const DAY_MS = 86_400_000;
export const absDay = (ms: number): number => Math.floor(ms / DAY_MS);
/** Monday = 0 ... Sunday = 6, in UTC. 1970-01-01 was a Thursday. */
export const weekdayOf = (abs: number): number => (abs + 3) % 7;
export const mondayOf = (abs: number): number => abs - weekdayOf(abs);

export const WEEKDAY_SHORT = [
  'Mon',
  'Tue',
  'Wed',
  'Thu',
  'Fri',
  'Sat',
  'Sun',
] as const;
const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export type TwistIcon =
  'bridge' | 'bridges' | 'goose' | 'bird' | 'stall' | 'mud' | 'crown';
export type TwistInfo = { name: string; rule: string; icon: TwistIcon };

export const TWISTS: readonly TwistInfo[] = [
  {
    name: 'Bridge Day',
    rule: 'Low bridges knock off crates above their max.',
    icon: 'bridge',
  },
  {
    name: 'Three Bridges',
    rule: "Three bridges, three heights. You can't take everything.",
    icon: 'bridges',
  },
  {
    name: 'Fragile Day',
    rule: 'While the red crate is on top, other crates break instead of loading.',
    icon: 'goose',
  },
  { name: 'Bird Day', rule: 'Birds steal your top item.', icon: 'bird' },
  {
    name: 'Market Day',
    rule: 'More stalls, low branches near the road home.',
    icon: 'stall',
  },
  {
    name: 'Long Haul',
    rule: 'Six crates, two bridges. Every step counts.',
    icon: 'bridges',
  },
  {
    name: 'Grand Haul',
    rule: 'Birds and mud on one big board.',
    icon: 'crown',
  },
];

export type RuleKey = 'fragile' | 'bird' | 'mud';
export const RULE_INFO: Record<RuleKey, { name: string; rule: string }> = {
  fragile: {
    name: 'Fragile',
    rule: 'While the red crate is on top, other crates break instead of loading.',
  },
  bird: {
    name: 'Bird',
    rule: 'Drive onto a bird and it steals your top crate.',
  },
  mud: { name: 'Mud', rule: 'A mud tile costs 2 steps.' },
};

/** The extra rules a board actually uses, on top of the 3 core rules. */
export const rulesOf = (spec: {
  rules: { gooseOnTop: boolean };
  map: readonly string[];
}): RuleKey[] => {
  const tiles = new Set(spec.map.join(' ').split(/\s+/));
  const out: RuleKey[] = [];
  if (spec.rules.gooseOnTop) out.push('fragile');
  if (tiles.has('K')) out.push('bird');
  if (tiles.has('M')) out.push('mud');
  return out;
};

export const twistFor = (abs: number): TwistInfo =>
  TWISTS[weekdayOf(abs)] ?? TWISTS[0]!;

export const dateLabel = (abs: number): string => {
  const d = new Date(abs * DAY_MS);
  return `${WEEKDAY_SHORT[weekdayOf(abs)]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
};

export const postTitle = (dayNo: number, abs: number): string =>
  `Tall Order #${dayNo} · ${WEEKDAY_SHORT[weekdayOf(abs)]} · ${twistFor(abs).name}`;

export const starsLabel = (n: number): string => '⭐'.repeat(n);

export type RunSummary = {
  haul: number;
  bestHaul: number;
  daylight: number;
  crown: boolean;
  stack: readonly string[];
  lost: { bonk: number; bird: number; honk: number };
};

export const farmerLine = (r: RunSummary): string => {
  const perfect = r.haul >= r.bestHaul;
  if (perfect && r.crown) return 'Not a single crate lost. Perfect run.';
  if (perfect) return 'Everything I wanted. Have a carrot.';
  if (r.stack.includes('mayor')) return 'The gold crate made it home.';
  if (r.stack.includes('goose'))
    return 'The fragile crate made it home in one piece.';
  if (r.stack.length === 1 && r.stack[0] === 'boot')
    return 'A boot. Wonderful. Just what I asked for.';
  if (r.stack.length === 0) return 'Nice drive though.';
  if (r.lost.bonk >= 3) return 'Did you take the long way under every bridge?';
  if (r.lost.bird > 0) return 'That bird owes me a pie.';
  if (r.haul >= Math.ceil(r.bestHaul * 0.75))
    return 'Not bad. Same time tomorrow?';
  return 'Well, you came home. That counts.';
};

export const shareText = (o: {
  dayNo: number;
  abs: number;
  stars: number;
  haul: number;
  bestHaul: number;
  daylight: number;
  stackSize: number;
  crown: boolean;
}): string =>
  [
    `Tall Order #${o.dayNo} · ${twistFor(o.abs).name}`,
    `${starsLabel(o.stars)}${o.crown ? ' 👑' : ''} Haul ${o.haul}/${o.bestHaul} · ${o.daylight} steps left`,
    `🚚 ${'▮'.repeat(o.stackSize) || '·'} (${o.stackSize} crate${o.stackSize === 1 ? '' : 's'})`,
  ].join('\n\n');

const ITEM_VALUES: Record<string, number> = {
  mayor: 5,
  goose: 3,
  melon: 3,
  cake: 2,
  pie: 2,
  cheese: 2,
  bread: 2,
  hat: 1,
  jam: 1,
  milk: 1,
  egg: 1,
  fish: 1,
  apple: 1,
  boot: 0,
  chest: 4,
  drum: 4,
  plum: 3,
};
export const itemName = (id: string): string =>
  id === 'goose' ? 'the fragile crate' : `the ${ITEM_VALUES[id] ?? 1} crate`;

export const mapShareText = (o: {
  name: string;
  author: string;
  stars: number;
  haul: number;
  bestHaul: number;
  daylight: number;
  stackSize: number;
  crown: boolean;
}): string =>
  [
    `Tall Order community map: ${o.name} (by u/${o.author})`,
    `${starsLabel(o.stars)}${o.crown ? ' 👑' : ''} Haul ${o.haul}/${o.bestHaul} · ${o.daylight} steps left`,
    `🚚 ${'▮'.repeat(o.stackSize) || '·'} (${o.stackSize} crate${o.stackSize === 1 ? '' : 's'})`,
  ].join('\n\n');
