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
    rule: "Low bridges knock off what's too tall.",
    icon: 'bridge',
  },
  {
    name: 'Three Bridges',
    rule: "Three bridges, three heights. You can't take everything.",
    icon: 'bridges',
  },
  {
    name: 'Goose Day',
    rule: 'The goose rides on top. Anything you put on her gets honked off.',
    icon: 'goose',
  },
  { name: 'Bird Day', rule: 'Birds steal your top item.', icon: 'bird' },
  {
    name: 'Market Day',
    rule: 'More stalls, low branches near the road home.',
    icon: 'stall',
  },
  { name: 'Mud Day', rule: 'Mud costs 2 daylight.', icon: 'mud' },
  { name: 'Grand Haul', rule: 'Everything at once.', icon: 'crown' },
];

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
  if (perfect && r.crown)
    return 'Not a single crumb lost. Biscuit, you legend.';
  if (perfect) return 'Everything I wanted. Have a carrot.';
  if (r.stack.includes('mayor'))
    return 'Why is the mayor on there? Never mind, he looks happy.';
  if (r.stack.includes('goose')) return 'You brought the goose. Brave.';
  if (r.stack.length === 1 && r.stack[0] === 'boot')
    return 'A boot. Wonderful. Just what I asked for.';
  if (r.stack.length === 0) return 'Nice walk though.';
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
    `${starsLabel(o.stars)}${o.crown ? ' 👑' : ''} Haul ${o.haul}/${o.bestHaul} · ${o.daylight} daylight left`,
    `🫏 ${'▮'.repeat(o.stackSize) || '·'} (stack of ${o.stackSize})`,
  ].join('\n\n');

export const ITEM_NAMES: Record<string, string> = {
  mayor: 'the mayor',
  goose: 'the goose',
  cake: 'the cake',
  pie: 'the pie',
  melon: 'the melon',
  cheese: 'the cheese',
  milk: 'the milk',
  jam: 'the jam',
  bread: 'the bread',
  egg: 'the eggs',
  fish: 'the fish',
  hat: 'the straw hat',
  apple: 'the apple',
  boot: 'the boot',
};
export const itemName = (id: string): string => ITEM_NAMES[id] ?? `the ${id}`;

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
    `${starsLabel(o.stars)}${o.crown ? ' 👑' : ''} Haul ${o.haul}/${o.bestHaul} · ${o.daylight} daylight left`,
    `🫏 ${'▮'.repeat(o.stackSize) || '·'} (stack of ${o.stackSize})`,
  ].join('\n\n');
