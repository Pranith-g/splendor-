import { GEMS, type Card, type Gem, type GemCounts, type Patron, type Tier } from './types';

/**
 * Gemcrest's own card table.
 *
 * Every card is built from a "shape": a cost pattern expressed relative to the card's
 * bonus colour. Offset 0 is the bonus colour itself, offsets 1..4 walk around the
 * colour wheel (ruby → sapphire → emerald → amethyst → pearl → ruby). Each shape is
 * used once per colour, so every colour has the same number of cards per tier.
 */
type Shape = { cost: Partial<Record<0 | 1 | 2 | 3 | 4, number>>; points: number };

const TIER1: Shape[] = [
  { cost: { 1: 1, 2: 1, 3: 1 }, points: 0 },
  { cost: { 1: 1, 2: 1, 4: 2 }, points: 0 },
  { cost: { 2: 2, 3: 1 }, points: 0 },
  { cost: { 4: 3 }, points: 0 },
  { cost: { 0: 1, 1: 2, 4: 1 }, points: 0 },
  { cost: { 1: 1, 2: 1, 3: 1, 4: 1 }, points: 0 },
  { cost: { 3: 2, 4: 2 }, points: 0 },
  { cost: { 2: 4 }, points: 1 },
];

const TIER2: Shape[] = [
  { cost: { 1: 2, 2: 2, 3: 3 }, points: 1 },
  { cost: { 0: 2, 2: 3, 4: 2 }, points: 1 },
  { cost: { 1: 1, 3: 4, 4: 2 }, points: 2 },
  { cost: { 2: 5 }, points: 2 },
  { cost: { 1: 5, 4: 3 }, points: 2 },
  { cost: { 1: 6 }, points: 3 },
];

const TIER3: Shape[] = [
  { cost: { 1: 3, 2: 3, 3: 4, 4: 3 }, points: 3 },
  { cost: { 4: 7 }, points: 4 },
  { cost: { 0: 3, 3: 6, 4: 3 }, points: 4 },
  { cost: { 0: 3, 4: 7 }, points: 5 },
];

const TITLES: Record<Tier, Record<Gem, string[]>> = {
  1: {
    ruby: ['Crimson Quarry', 'Ember Seam', 'Garnet Wash', 'Red Hollow', 'Cinder Pit', 'Rose Vein', 'Flame Gully', 'Scarlet Ledge'],
    sapphire: ['Azure Grotto', 'Tidal Shaft', 'Blue Hollow', 'Glacier Seam', 'Cobalt Drift', 'Indigo Pit', 'Harbor Vein', 'Mist Ledge'],
    emerald: ['Verdant Mine', 'Moss Seam', 'Fern Gully', 'Jade Wash', 'Willow Pit', 'Ivy Vein', 'Grove Shaft', 'Olive Ledge'],
    amethyst: ['Violet Cavern', 'Dusk Seam', 'Plum Hollow', 'Lilac Pit', 'Mauve Drift', 'Iris Vein', 'Twilight Shaft', 'Heather Ledge'],
    pearl: ['Oyster Bay', 'Moon Shoal', 'Shell Cove', 'Ivory Wash', 'Foam Reef', 'Silver Strand', 'Lagoon Bed', 'Dawn Tide'],
  },
  2: {
    ruby: ['Ruby Cutter', 'Forge of Embers', 'Crimson Caravan', 'Red Lantern Guild', 'Furnace Hall', 'Cardinal Smithy'],
    sapphire: ['Sapphire Cutter', 'Harbor Exchange', 'Azure Galley', 'Tidewatch Guild', 'Glassblower Hall', 'Navigator House'],
    emerald: ['Emerald Cutter', 'Garden Exchange', 'Verdant Caravan', 'Herbalist Guild', 'Arbor Hall', 'Greenway Inn'],
    amethyst: ['Amethyst Cutter', 'Dyer Exchange', 'Violet Barge', 'Astrologer Guild', 'Velvet Hall', 'Twilight Inn'],
    pearl: ['Pearl Cutter', 'Diver Exchange', 'Ivory Galley', 'Silversmith Guild', 'Moonlit Hall', 'Seafarer House'],
  },
  3: {
    ruby: ['Palazzo Rosso', 'Crimson Cathedral', 'Ember Throne', 'Hall of Flames'],
    sapphire: ['Palazzo Azzurro', 'Admiralty Vault', 'Tide Throne', 'Hall of Waves'],
    emerald: ['Palazzo Verde', 'Garden Basilica', 'Grove Throne', 'Hall of Leaves'],
    amethyst: ['Palazzo Viola', 'Starwatch Tower', 'Dusk Throne', 'Hall of Stars'],
    pearl: ['Palazzo Bianco', 'Moon Treasury', 'Tide Crown', 'Hall of Moons'],
  },
};

export function emptyGems(): GemCounts {
  return { ruby: 0, sapphire: 0, emerald: 0, amethyst: 0, pearl: 0 };
}

function buildTier(tier: Tier, shapes: Shape[]): Card[] {
  const cards: Card[] = [];
  GEMS.forEach((bonus, colorIndex) => {
    shapes.forEach((shape, shapeIndex) => {
      const cost = emptyGems();
      for (const [offset, amount] of Object.entries(shape.cost)) {
        const gem = GEMS[(colorIndex + Number(offset)) % GEMS.length];
        cost[gem] += amount ?? 0;
      }
      cards.push({
        id: `t${tier}-${bonus}-${shapeIndex}`,
        tier,
        bonus,
        points: shape.points,
        cost,
        title: TITLES[tier][bonus][shapeIndex] ?? `${bonus} ${tier}-${shapeIndex}`,
      });
    });
  });
  return cards;
}

export const ALL_CARDS: Card[] = [
  ...buildTier(1, TIER1),
  ...buildTier(2, TIER2),
  ...buildTier(3, TIER3),
];

export const CARD_BY_ID: Map<string, Card> = new Map(ALL_CARDS.map((c) => [c.id, c]));

function req(parts: Partial<GemCounts>): GemCounts {
  return { ...emptyGems(), ...parts };
}

/** Ten fictional Renaissance patrons. Each is worth 3 points. */
export const ALL_PATRONS: Patron[] = [
  { id: 'p-alessandra', name: 'Duchess Alessandra', points: 3, req: req({ ruby: 4, emerald: 4 }) },
  { id: 'p-corvino', name: 'Banker Corvino', points: 3, req: req({ sapphire: 4, amethyst: 4 }) },
  { id: 'p-ottavio', name: 'Cardinal Ottavio', points: 3, req: req({ emerald: 4, pearl: 4 }) },
  { id: 'p-livia', name: 'Countess Livia', points: 3, req: req({ amethyst: 4, ruby: 4 }) },
  { id: 'p-matteo', name: 'Prince Matteo', points: 3, req: req({ pearl: 4, sapphire: 4 }) },
  { id: 'p-benedetto', name: 'Admiral Benedetto', points: 3, req: req({ ruby: 3, sapphire: 3, emerald: 3 }) },
  { id: 'p-serafina', name: 'Lady Serafina', points: 3, req: req({ sapphire: 3, emerald: 3, amethyst: 3 }) },
  { id: 'p-aurelio', name: 'Guildmaster Aurelio', points: 3, req: req({ emerald: 3, amethyst: 3, pearl: 3 }) },
  { id: 'p-beatrice', name: 'Marchesa Beatrice', points: 3, req: req({ amethyst: 3, pearl: 3, ruby: 3 }) },
  { id: 'p-silvano', name: 'Doge Silvano', points: 3, req: req({ pearl: 3, ruby: 3, sapphire: 3 }) },
];

export const PATRON_BY_ID: Map<string, Patron> = new Map(ALL_PATRONS.map((p) => [p.id, p]));
