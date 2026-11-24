/** Crate panel colour by point value, so values read at a glance; fragile crates are red. */
const TINT = [0xb9b2a5, 0xf3e6c8, 0x86bde8, 0x92cf6c, 0xb993e3, 0xf6c437];

export const crateTint = (value: number, fragile: boolean): number =>
  fragile ? 0xe25b52 : (TINT[Math.max(0, Math.min(5, value))] ?? 0xf1dcb2);

export const crateCss = (value: number, fragile: boolean): string =>
  `#${crateTint(value, fragile).toString(16).padStart(6, '0')}`;

export const crates = (n: number): string => `${n} crate${n === 1 ? '' : 's'}`;

export const isFragile = (id: string): boolean => id === 'goose';
