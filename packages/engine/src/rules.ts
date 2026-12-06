import { PATRON_BY_ID } from './cards';
import {
  GEMS,
  LOG_LIMIT,
  MARKET_SLOTS,
  MAX_RESERVED,
  MAX_ROUNDS,
  MAX_TOKENS,
  TOKEN_COLORS,
  WIN_POINTS,
  type Action,
  type AnyState,
  type Card,
  type GameEvent,
  type GameState,
  type Gem,
  type GemCounts,
  type Patron,
  type PlayerState,
  type Tier,
  type TokenColor,
  type TokenCounts,
} from './types';

// ---------------------------------------------------------------------------
// Small helpers (work on both full states and player views)
// ---------------------------------------------------------------------------

export function emptyTokens(): TokenCounts {
  return { ruby: 0, sapphire: 0, emerald: 0, amethyst: 0, pearl: 0, gold: 0 };
}

export function bonuses(p: Pick<PlayerState, 'cards'>): GemCounts {
  const b: GemCounts = { ruby: 0, sapphire: 0, emerald: 0, amethyst: 0, pearl: 0 };
  for (const c of p.cards) b[c.bonus]++;
  return b;
}

export function points(p: Pick<PlayerState, 'cards' | 'patrons'>): number {
  let total = 0;
  for (const c of p.cards) total += c.points;
  for (const n of p.patrons) total += n.points;
  return total;
}

export function tokenTotal(p: Pick<PlayerState, 'tokens'>): number {
  let total = 0;
  for (const c of TOKEN_COLORS) total += p.tokens[c];
  return total;
}

export function deckCount(s: AnyState, tier: Tier): number {
  const d = s.decks[tier - 1] as unknown;
  return Array.isArray(d) ? d.length : (d as number);
}

export function currentPlayer<S extends AnyState>(s: S): S['players'][number] {
  return s.players[s.current];
}

export function findPlayer<S extends AnyState>(s: S, playerId: string): S['players'][number] | undefined {
  return s.players.find((p) => p.id === playerId);
}

/** How a player would pay for a card: own gems first, gold covers the rest. null = cannot afford. */
export function paymentFor(p: Pick<PlayerState, 'tokens' | 'cards'>, card: Card): Partial<TokenCounts> | null {
  const b = bonuses(p);
  const pay: Partial<TokenCounts> = {};
  let goldNeeded = 0;
  for (const g of GEMS) {
    const owed = Math.max(0, card.cost[g] - b[g]);
    const fromGems = Math.min(owed, p.tokens[g]);
    if (fromGems > 0) pay[g] = fromGems;
    goldNeeded += owed - fromGems;
  }
  if (goldNeeded > p.tokens.gold) return null;
  if (goldNeeded > 0) pay.gold = goldNeeded;
  return pay;
}

export function canAfford(p: Pick<PlayerState, 'tokens' | 'cards'>, card: Card): boolean {
  return paymentFor(p, card) !== null;
}

/** Total tokens still missing to buy a card (0 = affordable now). */
export function deficit(p: Pick<PlayerState, 'tokens' | 'cards'>, card: Card): number {
  const b = bonuses(p);
  let missing = 0;
  for (const g of GEMS) missing += Math.max(0, card.cost[g] - b[g] - p.tokens[g]);
  return Math.max(0, missing - p.tokens.gold);
}

export function qualifiesForPatron(p: Pick<PlayerState, 'cards'>, patron: Patron): boolean {
  const b = bonuses(p);
  return GEMS.every((g) => b[g] >= patron.req[g]);
}

export function availableGemColors(s: AnyState): Gem[] {
  return GEMS.filter((g) => s.bank[g] > 0);
}

function combinations<T>(items: T[], k: number): T[][] {
  if (k === 0) return [[]];
  if (items.length < k) return [];
  const [first, ...rest] = items;
  return [...combinations(rest, k - 1).map((c) => [first, ...c]), ...combinations(rest, k)];
}

// ---------------------------------------------------------------------------
// Legal actions
// ---------------------------------------------------------------------------

/** Main-turn actions only (take / reserve / buy). Never includes pass. */
function mainActions(s: AnyState, p: AnyState['players'][number]): Action[] {
  const actions: Action[] = [];
  const colors = availableGemColors(s);
  const k = Math.min(3, colors.length);
  if (k > 0) {
    for (const gems of combinations(colors, k)) actions.push({ type: 'takeDifferent', gems });
  }
  for (const g of GEMS) if (s.bank[g] >= 4) actions.push({ type: 'takeSame', gem: g });

  const fullPlayer = p as PlayerState;
  for (let t = 0; t < 3; t++) {
    const tier = (t + 1) as Tier;
    for (let slot = 0; slot < MARKET_SLOTS; slot++) {
      const card = s.market[t][slot];
      if (!card) continue;
      if (p.reserved.length < MAX_RESERVED) actions.push({ type: 'reserve', source: { kind: 'market', tier, slot } });
      if (canAfford(fullPlayer, card)) actions.push({ type: 'buy', source: { kind: 'market', tier, slot } });
    }
    if (p.reserved.length < MAX_RESERVED && deckCount(s, tier) > 0) {
      actions.push({ type: 'reserve', source: { kind: 'deck', tier } });
    }
  }
  p.reserved.forEach((r, index) => {
    if (r.card && canAfford(fullPlayer, r.card)) actions.push({ type: 'buy', source: { kind: 'reserved', index } });
  });
  return actions;
}

/**
 * Every legal action for this player right now. In the 'discard' phase the only action is
 * a discard of exactly `excessTokens()` tokens, which is not enumerated (too many combinations):
 * check `s.phase === 'discard'` and build it yourself.
 */
export function getLegalActions(s: AnyState, playerId: string): Action[] {
  if (s.phase === 'finished') return [];
  const p = s.players[s.current];
  if (!p || p.id !== playerId) return [];
  if (s.phase === 'patron') return s.pendingPatrons.map((patronId) => ({ type: 'choosePatron', patronId }));
  if (s.phase === 'discard') return [];
  const actions = mainActions(s, p);
  return actions.length > 0 ? actions : [{ type: 'pass' }];
}

export function excessTokens(p: Pick<PlayerState, 'tokens'>): number {
  return Math.max(0, tokenTotal(p) - MAX_TOKENS);
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

const isGem = (x: unknown): x is Gem => typeof x === 'string' && (GEMS as readonly string[]).includes(x);
const isTier = (x: unknown): x is Tier => x === 1 || x === 2 || x === 3;
const isSlot = (x: unknown): x is number => Number.isInteger(x) && (x as number) >= 0 && (x as number) < MARKET_SLOTS;

/** Returns an error message, or null when the action is legal. Safe to call with untrusted input. */
export function validateAction(s: AnyState, playerId: string, action: Action): string | null {
  if (!action || typeof action !== 'object') return 'Malformed action';
  if (s.phase === 'finished') return 'The game is over';
  const p = s.players[s.current];
  if (!p || p.id !== playerId) return 'It is not your turn';

  if (s.phase === 'discard') {
    if (action.type !== 'discard') return 'You must return tokens down to 10 first';
    const tokens = action.tokens;
    if (!tokens || typeof tokens !== 'object') return 'Malformed discard';
    let sum = 0;
    for (const [color, n] of Object.entries(tokens)) {
      if (!(TOKEN_COLORS as readonly string[]).includes(color)) return `Unknown token ${color}`;
      if (!Number.isInteger(n) || (n as number) < 0) return 'Discard amounts must be whole numbers';
      if ((n as number) > p.tokens[color as TokenColor]) return `You do not have that many ${color}`;
      sum += n as number;
    }
    const need = excessTokens(p);
    if (sum !== need) return `Return exactly ${need} token${need === 1 ? '' : 's'}`;
    return null;
  }

  if (s.phase === 'patron') {
    if (action.type !== 'choosePatron') return 'Choose which patron visits you';
    if (!s.pendingPatrons.includes(action.patronId)) return 'That patron is not available to you';
    return null;
  }

  switch (action.type) {
    case 'takeDifferent': {
      const gems = action.gems;
      if (!Array.isArray(gems) || !gems.every(isGem)) return 'Malformed gem selection';
      if (new Set(gems).size !== gems.length) return 'Gems must all be different colours';
      if (gems.some((g) => s.bank[g] < 1)) return 'One of those piles is empty';
      const need = Math.min(3, availableGemColors(s).length);
      if (need === 0) return 'There are no gems left to take';
      if (gems.length !== need) return `Take ${need} different gem${need === 1 ? '' : 's'}`;
      return null;
    }
    case 'takeSame': {
      if (!isGem(action.gem)) return 'Malformed gem';
      if (s.bank[action.gem] < 4) return 'You can only take two from a pile of at least 4';
      return null;
    }
    case 'reserve': {
      if (p.reserved.length >= MAX_RESERVED) return 'You already have 3 reserved cards';
      const src = action.source;
      if (!src || !isTier(src.tier)) return 'Malformed source';
      if (src.kind === 'market') {
        if (!isSlot(src.slot)) return 'Malformed slot';
        if (!s.market[src.tier - 1][src.slot]) return 'That slot is empty';
        return null;
      }
      if (src.kind === 'deck') {
        if (deckCount(s, src.tier) === 0) return 'That deck is empty';
        return null;
      }
      return 'Malformed source';
    }
    case 'buy': {
      const src = action.source;
      if (!src) return 'Malformed source';
      let card: Card | null = null;
      if (src.kind === 'market') {
        if (!isTier(src.tier) || !isSlot(src.slot)) return 'Malformed source';
        card = s.market[src.tier - 1][src.slot];
      } else if (src.kind === 'reserved') {
        if (!Number.isInteger(src.index)) return 'Malformed source';
        card = p.reserved[src.index]?.card ?? null;
      } else return 'Malformed source';
      if (!card) return 'There is no card there';
      if (!canAfford(p as PlayerState, card)) return 'You cannot afford that card';
      return null;
    }
    case 'pass': {
      if (mainActions(s, p).length > 0) return 'You can only pass when no other action is possible';
      return null;
    }
    case 'discard':
      return 'You have no tokens to return';
    case 'choosePatron':
      return 'No patron is waiting for you';
    default:
      return 'Unknown action';
  }
}

// ---------------------------------------------------------------------------
// Applying actions
// ---------------------------------------------------------------------------

function fmtTokens(t: Partial<TokenCounts>): string {
  const parts = TOKEN_COLORS.filter((c) => (t[c] ?? 0) > 0).map((c) => `${t[c]} ${c}`);
  return parts.length ? parts.join(', ') : 'nothing';
}

function addLog(s: GameState, playerId: string | null, text: string): void {
  s.log.push({ seq: s.seq, round: s.round, playerId, text });
  if (s.log.length > LOG_LIMIT) s.log.splice(0, s.log.length - LOG_LIMIT);
}

function refill(s: GameState, tier: Tier, slot: number): void {
  const next = s.decks[tier - 1].pop() ?? null;
  s.market[tier - 1][slot] = next;
  if (next) s.events.push({ kind: 'refill', tier, slot, cardId: next.id });
}

/**
 * Returns a new state with the action applied. Throws if the action is illegal,
 * so always validate untrusted input with `validateAction` first.
 */
export function applyAction(state: GameState, playerId: string, action: Action): GameState {
  const err = validateAction(state, playerId, action);
  if (err) throw new Error(err);

  const s: GameState = structuredClone(state);
  s.seq++;
  s.events = [];
  const p = s.players[s.current];
  const name = p.name;

  switch (action.type) {
    case 'takeDifferent':
    case 'takeSame': {
      const taken: Partial<TokenCounts> = {};
      if (action.type === 'takeDifferent') for (const g of action.gems) taken[g] = 1;
      else taken[action.gem] = 2;
      for (const g of GEMS) {
        const n = taken[g] ?? 0;
        s.bank[g] -= n;
        p.tokens[g] += n;
      }
      s.consecutivePasses = 0;
      s.events.push({ kind: 'take', playerId, tokens: taken });
      addLog(s, playerId, `${name} took ${fmtTokens(taken)}.`);
      return afterMainAction(s);
    }
    case 'reserve': {
      const src = action.source;
      let card: Card;
      let event: GameEvent;
      const gold = s.bank.gold > 0;
      if (src.kind === 'market') {
        card = s.market[src.tier - 1][src.slot]!;
        s.market[src.tier - 1][src.slot] = null;
        p.reserved.push({ card, tier: src.tier, hidden: false });
        event = { kind: 'reserve', playerId, tier: src.tier, from: 'market', slot: src.slot, cardId: card.id, gold };
      } else {
        card = s.decks[src.tier - 1].pop()!;
        p.reserved.push({ card, tier: src.tier, hidden: true });
        event = { kind: 'reserve', playerId, tier: src.tier, from: 'deck', cardId: card.id, gold };
      }
      if (gold) {
        s.bank.gold--;
        p.tokens.gold++;
      }
      s.consecutivePasses = 0;
      s.events.push(event);
      if (src.kind === 'market') refill(s, src.tier, src.slot);
      addLog(
        s,
        playerId,
        src.kind === 'market'
          ? `${name} reserved ${card.title}${gold ? ' and took a gold' : ''}.`
          : `${name} reserved a tier ${src.tier} card from the deck${gold ? ' and took a gold' : ''}.`,
      );
      return afterMainAction(s);
    }
    case 'buy': {
      const src = action.source;
      let card: Card;
      if (src.kind === 'market') {
        card = s.market[src.tier - 1][src.slot]!;
      } else {
        card = p.reserved[src.index].card!;
      }
      const paid = paymentFor(p, card)!;
      for (const c of TOKEN_COLORS) {
        const n = paid[c] ?? 0;
        p.tokens[c] -= n;
        s.bank[c] += n;
      }
      p.cards.push(card);
      if (src.kind === 'market') {
        s.market[src.tier - 1][src.slot] = null;
        s.events.push({ kind: 'buy', playerId, cardId: card.id, from: 'market', tier: src.tier, slot: src.slot, paid });
        refill(s, src.tier, src.slot);
      } else {
        p.reserved.splice(src.index, 1);
        s.events.push({ kind: 'buy', playerId, cardId: card.id, from: 'reserved', tier: card.tier, paid });
      }
      s.consecutivePasses = 0;
      addLog(
        s,
        playerId,
        `${name} bought ${card.title}${card.points ? ` (+${card.points})` : ''} for ${fmtTokens(paid)}.`,
      );
      return afterMainAction(s);
    }
    case 'pass': {
      s.consecutivePasses++;
      s.events.push({ kind: 'pass', playerId });
      addLog(s, playerId, `${name} had no possible move and passed.`);
      return endTurn(s);
    }
    case 'discard': {
      const returned: Partial<TokenCounts> = {};
      for (const c of TOKEN_COLORS) {
        const n = action.tokens[c] ?? 0;
        if (n > 0) {
          p.tokens[c] -= n;
          s.bank[c] += n;
          returned[c] = n;
        }
      }
      s.events.push({ kind: 'discard', playerId, tokens: returned });
      addLog(s, playerId, `${name} returned ${fmtTokens(returned)}.`);
      s.phase = 'turn';
      return patronStep(s);
    }
    case 'choosePatron': {
      awardPatron(s, action.patronId);
      s.pendingPatrons = [];
      s.phase = 'turn';
      return endTurn(s);
    }
  }
}

function afterMainAction(s: GameState): GameState {
  const p = s.players[s.current];
  if (tokenTotal(p) > MAX_TOKENS) {
    s.phase = 'discard';
    return s;
  }
  return patronStep(s);
}

function patronStep(s: GameState): GameState {
  const p = s.players[s.current];
  const eligible = s.patrons.filter((n) => qualifiesForPatron(p, n));
  if (eligible.length === 1) {
    awardPatron(s, eligible[0].id);
  } else if (eligible.length > 1) {
    s.phase = 'patron';
    s.pendingPatrons = eligible.map((n) => n.id);
    return s;
  }
  return endTurn(s);
}

function awardPatron(s: GameState, patronId: string): void {
  const p = s.players[s.current];
  const idx = s.patrons.findIndex((n) => n.id === patronId);
  const patron = idx >= 0 ? s.patrons[idx] : PATRON_BY_ID.get(patronId);
  if (!patron) return;
  if (idx >= 0) s.patrons.splice(idx, 1);
  p.patrons.push(patron);
  s.events.push({ kind: 'patron', playerId: p.id, patronId });
  addLog(s, p.id, `${patron.name} became the patron of ${p.name} (+${patron.points}).`);
}

function endTurn(s: GameState): GameState {
  const p = s.players[s.current];
  if (!s.finalRound && points(p) >= WIN_POINTS) {
    s.finalRound = true;
    addLog(s, p.id, `${p.name} reached ${points(p)} prestige — this is the final round!`);
  }
  if (s.consecutivePasses >= s.players.length) {
    addLog(s, null, 'Nobody can move any more.');
    return finish(s);
  }
  s.current = (s.current + 1) % s.players.length;
  s.phase = 'turn';
  if (s.current === 0) {
    if (s.finalRound) return finish(s);
    if (s.round >= MAX_ROUNDS) {
      addLog(s, null, `The guild season ends after ${MAX_ROUNDS} rounds.`);
      return finish(s);
    }
    s.round++;
  }
  return s;
}

/** Winner = most points; ties broken by fewest purchased cards; remaining ties share the win. */
export function computeWinners(players: Pick<PlayerState, 'id' | 'cards' | 'patrons'>[]): string[] {
  let best: { pts: number; cards: number } | null = null;
  let winners: string[] = [];
  for (const p of players) {
    const pts = points(p);
    const cards = p.cards.length;
    if (!best || pts > best.pts || (pts === best.pts && cards < best.cards)) {
      best = { pts, cards };
      winners = [p.id];
    } else if (pts === best.pts && cards === best.cards) {
      winners.push(p.id);
    }
  }
  return winners;
}

function finish(s: GameState): GameState {
  s.phase = 'finished';
  s.winners = computeWinners(s.players);
  s.events.push({ kind: 'gameOver', winners: s.winners });
  const names = s.players.filter((p) => s.winners.includes(p.id)).map((p) => p.name);
  addLog(s, null, `Game over! ${names.join(' & ')} win${names.length === 1 ? 's' : ''}.`);
  return s;
}

/** Replaces a player's name (e.g. after reconnecting with a new nickname). */
export function renamePlayer(s: GameState, playerId: string, name: string): GameState {
  const next = structuredClone(s);
  const p = next.players.find((x) => x.id === playerId);
  if (p) p.name = name;
  return next;
}
