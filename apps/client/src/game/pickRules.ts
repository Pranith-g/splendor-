import type { Gem, TokenCounts } from '@gemcrest/engine';

/**
 * What clicking a gem pile does to the gems picked so far this turn. Returns the new pick, or
 * null when the click is ignored (that pile is empty).
 *
 * - Click up to three different colours to take one of each.
 * - Click the same colour twice to take two, if its pile holds at least 4.
 * - Click a picked colour again to put it back (or, with a pair, to clear the pair).
 * - Clicking a new colour after a full pick starts a fresh pick with that colour.
 */
export function nextPick(picked: readonly Gem[], gem: Gem, bank: Pick<TokenCounts, Gem>): Gem[] | null {
  const count = picked.filter((g) => g === gem).length;
  let next: Gem[];
  if (picked.length === 1 && picked[0] === gem) next = bank[gem] >= 4 ? [gem, gem] : [];
  else if (count === 2) next = [];
  else if (count === 1) next = picked.filter((g) => g !== gem);
  else if (picked.length === 2 && picked[0] === picked[1]) next = [gem];
  else if (picked.length >= 3) next = [gem];
  else next = [...picked, gem];
  if (next.some((g) => bank[g] < 1)) return null;
  return next;
}
