import { ALL_CARDS, ALL_PATRONS } from './cards';
import { mulberry32, shuffle } from './rng';
import { emptyTokens } from './rules';
import { GEMS, MARKET_SLOTS, type Card, type GameState, type PlayerState } from './types';

export interface SeatInfo {
  id: string;
  name: string;
}

/** Gem tokens per colour by player count. Gold is always 5. */
export function gemsPerColor(playerCount: number): number {
  if (playerCount <= 2) return 4;
  if (playerCount === 3) return 5;
  return 7;
}

export function createGame(seats: SeatInfo[], seed: number): GameState {
  if (seats.length < 2 || seats.length > 4) {
    throw new Error('Gemcrest needs 2 to 4 players');
  }
  const ids = new Set(seats.map((s) => s.id));
  if (ids.size !== seats.length) throw new Error('Player ids must be unique');

  const rand = mulberry32(seed);
  const perColor = gemsPerColor(seats.length);
  const bank = emptyTokens();
  for (const g of GEMS) bank[g] = perColor;
  bank.gold = 5;

  const decks: Card[][] = [1, 2, 3].map((tier) =>
    shuffle(
      ALL_CARDS.filter((c) => c.tier === tier),
      rand,
    ),
  );
  const market: (Card | null)[][] = decks.map((deck) => {
    const row: (Card | null)[] = [];
    for (let i = 0; i < MARKET_SLOTS; i++) row.push(deck.pop() ?? null);
    return row;
  });
  const patrons = shuffle(ALL_PATRONS, rand).slice(0, seats.length + 1);

  const players: PlayerState[] = seats.map((s) => ({
    id: s.id,
    name: s.name,
    tokens: emptyTokens(),
    cards: [],
    reserved: [],
    patrons: [],
  }));

  return {
    seed,
    players,
    bank,
    decks,
    market,
    patrons,
    current: 0,
    phase: 'turn',
    pendingPatrons: [],
    finalRound: false,
    round: 1,
    consecutivePasses: 0,
    winners: [],
    seq: 0,
    events: [],
    log: [{ seq: 0, round: 1, playerId: null, text: `Game started with ${seats.length} players.` }],
  };
}
