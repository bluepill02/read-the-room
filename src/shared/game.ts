import { decks, type Theme } from "./themes.ts";

export type Side = 0 | 1;
export type Entry = { side: Side; guess: number };
export type Round = {
  day: string;
  prompt: readonly [string, string, string];
  expired?: boolean;
  closed: boolean;
  signedIn: boolean;
  entry?: Entry;
  counts?: [number, number];
  yesterday?: { day: string; score: number | null };
  url: string;
  community: string;
};
export const dayOf = (time = Date.now()) =>
  new Date(time).toISOString().slice(0, 10);
export const offsetDay = (day: string, offset: number) =>
  dayOf(Date.parse(day) + offset * 86400000);
export function validEntry(value: unknown): value is Entry {
  if (!value || typeof value !== "object") return false;
  const entry = value as Entry;
  return (
    (entry.side === 0 || entry.side === 1) &&
    Number.isInteger(entry.guess) &&
    entry.guess >= 0 &&
    entry.guess <= 100
  );
}
export function percentage(count: number, total: number) {
  return total ? Math.round((count * 100) / total) : 0;
}
export function score(entry: Entry, counts: [number, number]) {
  const total = counts[0] + counts[1];
  return total < 2
    ? null
    : Math.round(
        100 - Math.abs(entry.guess - (counts[entry.side] * 100) / total),
      );
}
// Shuffle each cycle deterministically so retries and every server agree on the prompt.
export function promptFor(
  community: string,
  ordinal: number,
  theme: Theme = "general",
) {
  const prompts = decks[theme];
  const cycle = Math.floor(ordinal / prompts.length);
  let seed = 2166136261;
  for (const char of community + "/" + cycle)
    seed = Math.imul(seed ^ char.charCodeAt(0), 16777619);
  const deck = [...prompts];
  for (let i = deck.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = Math.floor((seed / 4294967296) * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck[ordinal % deck.length];
}
