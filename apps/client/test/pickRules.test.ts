import { describe, expect, it } from 'vitest';
import type { Gem } from '@gemcrest/engine';
import { nextPick } from '../src/game/pickRules';

const full = { ruby: 4, sapphire: 4, emerald: 4, amethyst: 4, pearl: 4 };

/** Clicks the piles in order, starting from an empty pick. */
function clicks(gems: Gem[], bank = full): Gem[] | null {
  let picked: Gem[] = [];
  for (const g of gems) {
    const next = nextPick(picked, g, bank);
    if (!next) return null;
    picked = next;
  }
  return picked;
}

describe('gem picking', () => {
  it('collects up to three different colours', () => {
    expect(clicks(['ruby', 'sapphire', 'emerald'])).toEqual(['ruby', 'sapphire', 'emerald']);
  });

  it('a fourth colour starts a fresh pick', () => {
    expect(clicks(['ruby', 'sapphire', 'emerald', 'pearl'])).toEqual(['pearl']);
  });

  it('the same colour twice takes two when the pile has at least 4', () => {
    expect(clicks(['ruby', 'ruby'])).toEqual(['ruby', 'ruby']);
  });

  it('the same colour twice clears the pick when the pile has fewer than 4', () => {
    expect(clicks(['ruby', 'ruby'], { ...full, ruby: 3 })).toEqual([]);
  });

  it('clicking a pair again clears it', () => {
    expect(clicks(['ruby', 'ruby', 'ruby'])).toEqual([]);
  });

  it('a new colour after a pair starts over', () => {
    expect(clicks(['ruby', 'ruby', 'pearl'])).toEqual(['pearl']);
  });

  it('clicking a picked colour puts it back', () => {
    expect(clicks(['ruby', 'sapphire', 'ruby'])).toEqual(['sapphire']);
  });

  it('ignores an empty pile', () => {
    expect(nextPick([], 'emerald', { ...full, emerald: 0 })).toBeNull();
  });
});
