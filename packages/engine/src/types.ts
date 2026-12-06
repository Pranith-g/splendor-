/** The five gem colours. Gold is the wild token and never appears on card costs. */
export const GEMS = ['ruby', 'sapphire', 'emerald', 'amethyst', 'pearl'] as const;
export type Gem = (typeof GEMS)[number];
export type TokenColor = Gem | 'gold';
export const TOKEN_COLORS: readonly TokenColor[] = [...GEMS, 'gold'];

export type GemCounts = Record<Gem, number>;
export type TokenCounts = Record<TokenColor, number>;

export type Tier = 1 | 2 | 3;

export interface Card {
  id: string;
  tier: Tier;
  /** Permanent discount this card grants once purchased. */
  bonus: Gem;
  points: number;
  cost: GemCounts;
  title: string;
}

export interface Patron {
  id: string;
  name: string;
  points: number;
  /** Card bonuses a player must own to attract this patron. */
  req: GemCounts;
}

export interface ReservedCard {
  /** null only inside a GameView, for another player's card reserved face-down from a deck. */
  card: Card | null;
  tier: Tier;
  /** true when it was reserved blind from the top of a deck (other players cannot see it). */
  hidden: boolean;
}

export interface PlayerState {
  id: string;
  name: string;
  tokens: TokenCounts;
  cards: Card[];
  reserved: ReservedCard[];
  patrons: Patron[];
}

export type Phase = 'turn' | 'discard' | 'patron' | 'finished';

export type CardSource =
  | { kind: 'market'; tier: Tier; slot: number }
  | { kind: 'deck'; tier: Tier }
  | { kind: 'reserved'; index: number };

export type Action =
  | { type: 'takeDifferent'; gems: Gem[] }
  | { type: 'takeSame'; gem: Gem }
  | { type: 'reserve'; source: Extract<CardSource, { kind: 'market' } | { kind: 'deck' }> }
  | { type: 'buy'; source: Extract<CardSource, { kind: 'market' } | { kind: 'reserved' }> }
  | { type: 'discard'; tokens: Partial<TokenCounts> }
  | { type: 'choosePatron'; patronId: string }
  | { type: 'pass' };

/** Describes what just happened, so clients can animate it. */
export type GameEvent =
  | { kind: 'take'; playerId: string; tokens: Partial<TokenCounts> }
  | {
      kind: 'reserve';
      playerId: string;
      tier: Tier;
      from: 'market' | 'deck';
      slot?: number;
      cardId: string | null;
      gold: boolean;
    }
  | {
      kind: 'buy';
      playerId: string;
      cardId: string;
      from: 'market' | 'reserved';
      tier: Tier;
      slot?: number;
      paid: Partial<TokenCounts>;
    }
  | { kind: 'discard'; playerId: string; tokens: Partial<TokenCounts> }
  | { kind: 'patron'; playerId: string; patronId: string }
  | { kind: 'pass'; playerId: string }
  | { kind: 'refill'; tier: Tier; slot: number; cardId: string }
  | { kind: 'gameOver'; winners: string[] };

export interface LogEntry {
  seq: number;
  round: number;
  playerId: string | null;
  text: string;
}

export interface GameState {
  seed: number;
  players: PlayerState[];
  bank: TokenCounts;
  /** decks[0] = tier 1. The last element is the top of the deck. */
  decks: Card[][];
  /** market[0] = tier 1, four slots each; null when the deck ran out. */
  market: (Card | null)[][];
  patrons: Patron[];
  current: number;
  phase: Phase;
  /** Patron ids the current player may choose from (phase 'patron'). */
  pendingPatrons: string[];
  finalRound: boolean;
  round: number;
  consecutivePasses: number;
  winners: string[];
  /** Incremented on every applied action. */
  seq: number;
  events: GameEvent[];
  log: LogEntry[];
}

/** What one player is allowed to see: no deck order, no other player's blind reserves. */
export interface GameView extends Omit<GameState, 'decks'> {
  decks: number[];
  viewerId: string | null;
}

export type AnyState = GameState | GameView;

export const WIN_POINTS = 15;
export const MAX_TOKENS = 10;
export const MAX_RESERVED = 3;
export const MARKET_SLOTS = 4;
export const LOG_LIMIT = 60;
/** Safety valve only: real games end in ~25-35 rounds. Prevents endless stalemates. */
export const MAX_ROUNDS = 100;
